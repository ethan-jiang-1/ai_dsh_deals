/**
 * Low-level Node FS table and hybrid-intake loader for the `ledger` deep module.
 * Zero imports from `l1.ts`, `snapshot.ts`, or `remote-cache.ts` (cycle-free DAG).
 */
import { createHash } from 'node:crypto'
import type { Stats } from 'node:fs'
import { lstat, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  applyConfirmedMappingDeterministic,
  dryRunMappingRows,
  parseMappingJson,
  type DataSourceMappingSpec,
  type EntityAliasEntry,
} from '../../connector-mapping.ts'
import {
  loadRemoteL0Table,
  mergeLocalAndRemoteTable,
  type ConflictPreference,
  type RemoteConflictRecord,
} from '../../connectors/index.ts'
import { parseCsv } from '../../csv.ts'
import { sourceCodeFromTableName, type SourceCode } from '../../i18n-codes.ts'
import { loadRules } from '../../rules.ts'
import { recordTableRead } from '../../read-audit.ts'
import { REMOTE_CACHE_L0_FILES, type RemoteProvenanceHeader } from '../../remote-cache-core.ts'
import { confineRootDir, isPathInside, realpathInside } from '../../safe-path.ts'
import { createNullProtoDict } from '../../schema-boundary.ts'
import { TABLE_NAMES, TABLE_SPECS, requiredHeaders, sheetNameOf, xlsxFileOf } from '../../table-specs.ts'
import { readXlsxTable } from '../../xlsx.ts'

const MAX_TABLE_BYTES = 5 * 1024 * 1024
const MAX_MAPPING_BYTES = 512 * 1024

function formatCentsAsExactYuan(cents: bigint): string {
  const neg = cents < 0n
  const abs = neg ? -cents : cents
  const yuan = abs / 100n
  const fen = (abs % 100n).toString().padStart(2, '0')
  return `${neg ? '-' : ''}${yuan.toString()}.${fen}`
}

export interface HybridIntakeConfig {
  readonly mapping: DataSourceMappingSpec | null
  readonly conflictPreference?: ConflictPreference
  readonly aliases: readonly EntityAliasEntry[]
  readonly l1Caps: { maxDays?: number; maxSegmentsPerDeal?: number; maxBytesPerDeal?: number } | null
  readonly skipped?: { readonly file: string; readonly kind: 'config'; readonly reason: string }
}

/** Decide once from headers whether a configured mapping is actually used. */
export function effectiveOpportunityMapping(headers: readonly string[], mapping: DataSourceMappingSpec | null): DataSourceMappingSpec | null {
  if (mapping === null || requiredHeaders('opportunities').every((header) => headers.includes(header))) return null
  const core: Array<keyof DataSourceMappingSpec['fields']> = ['id', 'name', 'customer', 'amount', 'stage']
  return core.every((key) => {
    const column = mapping.fields[key]?.sourceColumn
    return typeof column === 'string' && headers.includes(column)
  }) ? mapping : null
}

export function mappedSourceColumns(mapping: DataSourceMappingSpec | null): string[] {
  return mapping === null ? [] : Object.values(mapping.fields)
    .map((field) => field?.sourceColumn)
    .filter((column): column is string => typeof column === 'string' && column !== '')
}

/** Safely load optional `<rootDir>/数据源映射.json` inside dataDir containment (fail-closed on symlinks/bad JSON). */
export async function loadHybridIntakeConfig(rootDir: string): Promise<HybridIntakeConfig> {
  const mappingFileName = '数据源映射.json'
  const mappingFile = join(rootDir, mappingFileName)
  const fail = (reason: string): HybridIntakeConfig => ({
    mapping: null,
    aliases: [],
    l1Caps: null,
    skipped: { file: mappingFileName, kind: 'config', reason },
  })
  if (!isPathInside(rootDir, mappingFile)) {
    return fail('路径不在允许的数据目录内')
  }
  try {
    await lstat(mappingFile)
  } catch (error) {
    if (error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { mapping: null, aliases: [], l1Caps: null }
    }
    return fail(`无法读取配置文件状态：${error instanceof Error ? error.message : String(error)}`)
  }
  try {
    const info = await stat(mappingFile)
    if (!info.isFile()) return fail('目标不是普通文件')
    if (info.size > MAX_MAPPING_BYTES) return fail(`文件超过 512 KiB 上限（实际 ${info.size} 字节）`)
    const realRoot = await confineRootDir(rootDir)
    const realFile = await realpathInside(realRoot, mappingFile)
    const raw = await readFile(realFile, 'utf8')
    const parsed = parseMappingJson(raw)
    if (!parsed.ok) return fail(`数据源映射配置无效：${parsed.reason}`)
    const obj = JSON.parse(raw) as Record<string, unknown>
    const aliases: EntityAliasEntry[] = Array.isArray(obj.aliases)
      ? obj.aliases
        .filter((a): a is Record<string, unknown> => Boolean(a) && typeof a === 'object' && !Array.isArray(a))
        .filter((a) => typeof a.alias === 'string' && typeof a.entityId === 'string' && typeof a.confirmed === 'boolean')
        .map((a) => ({ alias: String(a.alias).trim(), entityId: String(a.entityId).trim(), confirmed: Boolean(a.confirmed) }))
      : []
    const rawCaps = obj.l1Caps && typeof obj.l1Caps === 'object' && !Array.isArray(obj.l1Caps)
      ? obj.l1Caps as Record<string, unknown>
      : null
    const l1Caps = rawCaps
      ? {
          ...(typeof rawCaps.maxDays === 'number' ? { maxDays: rawCaps.maxDays } : {}),
          ...(typeof rawCaps.maxSegmentsPerDeal === 'number' ? { maxSegmentsPerDeal: rawCaps.maxSegmentsPerDeal } : {}),
          ...(typeof rawCaps.maxBytesPerDeal === 'number' ? { maxBytesPerDeal: rawCaps.maxBytesPerDeal } : {}),
        }
      : null
    const conflictPreference: ConflictPreference = obj.conflictPreference === 'prefer-local'
      ? 'prefer-local'
      : 'prefer-newer-verified'
    return { mapping: parsed.mapping, conflictPreference, aliases, l1Caps }
  } catch (error) {
    return fail(`读取或解析失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

export interface TableRowRecord {
  readonly rowNumber: number
  readonly raw: Record<string, string>
  readonly fields: Record<string, string>
  readonly origin?: 'local' | 'remote' | 'hybrid'
  readonly sourceFile?: string
  readonly remoteRowNumber?: number
  readonly provenanceHeader?: RemoteProvenanceHeader
}

export interface TableSourceEntry {
  readonly file: string
  readonly kind: string
  readonly tableName?: string
  readonly sourceCode?: SourceCode
  readonly format?: string
  readonly sheet?: string
  readonly warnings?: readonly string[]
  readonly rows?: number
  readonly bytes?: number
  readonly sha256?: string
  readonly modifiedAt?: string
  readonly reason?: string
  readonly origin?: string
  readonly sourceType?: string
}

export interface LoadedTable {
  readonly name: string
  readonly file: string
  readonly status: 'read' | 'missing' | 'error'
  readonly reason?: string
  readonly rows: TableRowRecord[]
  readonly headers: string[]
  readonly bytes?: number
  readonly sha256?: string
  readonly modifiedAt?: string
  readonly format?: string
  readonly sheet?: string
  readonly columnLetters?: string[]
  readonly warnings?: string[]
  readonly mappingApplied?: boolean
  readonly mappingFile?: string
  readonly mappingColumns?: Record<string, string | null>
  readonly unusedSources?: TableSourceEntry[]
  readonly remoteMerged?: boolean
  readonly remoteFile?: string
  readonly remoteProvenanceHeader?: RemoteProvenanceHeader
  readonly remoteConflicts?: readonly RemoteConflictRecord[]
  readonly remoteSkipped?: ReadonlyArray<{ readonly file: string; readonly reason: string }>
}

export interface LoadedContext {
  readonly rootDir: string
  readonly tables: Record<string, LoadedTable>
  readonly rules: Awaited<ReturnType<typeof loadRules>>['rules']
  readonly rulesInfo: {
    readonly warnings: string[]
    readonly source: Awaited<ReturnType<typeof loadRules>>['source']
  }
  /** Raw `规则.json` overrides (same value as `loadRules().overrides`). */
  readonly rulesOverrides: Record<string, unknown>
  readonly sources: {
    readonly read: TableSourceEntry[]
    readonly skipped: TableSourceEntry[]
  }
}

type FileInfoResult =
  | { readonly exists: false; readonly error?: string; readonly info?: undefined }
  | { readonly exists: true; readonly info: Stats; readonly error?: undefined }
  | { readonly exists: true; readonly error: string; readonly info?: undefined }

function emptyTable(
  name: string,
  file: string,
  status: 'missing' | 'error',
  reason: string,
  extra: Partial<Pick<LoadedTable, 'format' | 'sheet' | 'unusedSources'>> = {},
): LoadedTable {
  return { name, file, status, reason, rows: [], headers: [], ...extra }
}

async function fileInfo(rootDir: string, file: string): Promise<FileInfoResult> {
  const target = join(rootDir, file)
  if (!isPathInside(rootDir, target)) return { exists: false, error: '路径不在允许的数据目录内' }
  try {
    await lstat(target)
  } catch (error) {
    if (error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT') return { exists: false }
    return { exists: false, error: `无法读取文件信息：${error instanceof Error ? error.message : String(error)}` }
  }
  try {
    const info = await stat(target)
    return { exists: true, info }
  } catch (error) {
    return { exists: true, error: `无法读取文件信息：${error instanceof Error ? error.message : String(error)}` }
  }
}

/**
 * Read one contract table. A same-named .xlsx takes precedence over the CSV
 * compatibility entry; an existing .xlsx never falls back silently to CSV.
 * Missing files and invalid headers are results, not exceptions: the caller
 * should be able to say "this file was skipped and why".
 */
export async function loadTable(rootDir: string, name: string): Promise<LoadedTable> {
  recordTableRead(name)
  const specMap = TABLE_SPECS as Record<string, (typeof TABLE_SPECS)[keyof typeof TABLE_SPECS]>
  const spec = Object.hasOwn(specMap, name) ? specMap[name] : undefined
  if (spec === undefined) throw new Error(`未知的数据表：${name}`)
  const csvFile = spec.file
  const xlsxFile = xlsxFileOf(spec)
  const sheetName = sheetNameOf(spec)
  const xlsxInfo = await fileInfo(rootDir, xlsxFile)
  if (xlsxInfo.error !== undefined) return emptyTable(name, xlsxFile, 'error', xlsxInfo.error)
  const csvInfo = await fileInfo(rootDir, csvFile)
  if (csvInfo.error !== undefined && !xlsxInfo.exists) return emptyTable(name, csvFile, 'error', csvInfo.error)

  let chosen: { file: string; info: Stats; format: 'xlsx' | 'csv' }
  let unusedSources: TableSourceEntry[] = []
  if (xlsxInfo.exists && xlsxInfo.info !== undefined) {
    chosen = { file: xlsxFile, info: xlsxInfo.info, format: 'xlsx' }
    if (csvInfo.exists) {
      unusedSources = [{
        file: csvFile,
        kind: 'table',
        tableName: name,
        sourceCode: sourceCodeFromTableName(name),
        reason: '同名 .xlsx 已存在，CSV 未使用（兼容入口）',
      }]
    } else if (csvInfo.error !== undefined) {
      unusedSources = [{
        file: csvFile,
        kind: 'table',
        tableName: name,
        sourceCode: sourceCodeFromTableName(name),
        reason: csvInfo.error,
      }]
    }
  } else if (csvInfo.exists && csvInfo.info !== undefined) {
    chosen = { file: csvFile, info: csvInfo.info, format: 'csv' }
  } else {
    const missingTable = emptyTable(name, csvFile, 'missing', '文件不存在（也没有同名 .xlsx）')
    if (Object.hasOwn(REMOTE_CACHE_L0_FILES, name)) {
      const hybrid = name === 'opportunities' ? await loadHybridIntakeConfig(rootDir) : null
      const remote = await loadRemoteL0Table(rootDir, name, { mapping: hybrid?.mapping ?? null })
      if (remote !== null) {
        return mergeLocalAndRemoteTable(missingTable, remote, {
          conflictPreference: hybrid?.conflictPreference,
          aliases: hybrid?.aliases,
        })
      }
    }
    return missingTable
  }

  const extra = {
    ...(chosen.format === 'xlsx' ? { format: 'xlsx', sheet: sheetName } : {}),
    ...(unusedSources.length > 0 ? { unusedSources } : {}),
  }
  if (!chosen.info.isFile()) return emptyTable(name, chosen.file, 'error', '目标不是普通文件', extra)
  if (chosen.info.size > MAX_TABLE_BYTES) {
    return emptyTable(name, chosen.file, 'error', `文件超过 5MB，V0.1 不直接解析（实际 ${chosen.info.size} 字节）`, extra)
  }

  let realRoot
  let realFile
  try {
    realRoot = await confineRootDir(rootDir)
    realFile = await realpathInside(realRoot, join(rootDir, chosen.file))
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    if (msg.includes('允许目录之外')) {
      return emptyTable(name, chosen.file, 'error', '文件经符号链接指向数据目录之外，已跳过', extra)
    }
    return emptyTable(name, chosen.file, 'error', `无法解析文件真实路径：${msg}`, extra)
  }

  let buffer
  try {
    buffer = await readFile(realFile)
  } catch (error) {
    return emptyTable(name, chosen.file, 'error', `读取失败：${error instanceof Error ? error.message : String(error)}`, extra)
  }

  const hybridForOpp = name === 'opportunities' ? await loadHybridIntakeConfig(rootDir) : null
  const selection: { mapping: DataSourceMappingSpec | null } = { mapping: null }
  const chooseMapping = (headers: readonly string[]) => {
    selection.mapping = name === 'opportunities' ? effectiveOpportunityMapping(headers, hybridForOpp?.mapping ?? null) : null
    return [...new Set([...(Object.values(spec.fields) as string[]), ...mappedSourceColumns(selection.mapping)])]
  }

  let parsed: {
    sheet?: string
    headers: string[]
    records: { rowNumber: number; values: string[] }[]
    columnLetters?: string[]
    warnings?: string[]
  }
  if (chosen.format === 'xlsx') {
    try {
      const xlsx = readXlsxTable(buffer, {
        sheetName,
        selectColumns: chooseMapping,
      })
      parsed = {
        sheet: xlsx.sheet,
        headers: xlsx.headers,
        records: xlsx.records,
        columnLetters: xlsx.columnLetters,
        warnings: xlsx.warnings,
      }
    } catch (error) {
      return emptyTable(name, chosen.file, 'error', `xlsx 读取失败：${error instanceof Error ? error.message : String(error)}`, extra)
    }
  } else {
    let raw
    try {
      raw = buffer.toString('utf8')
    } catch (error) {
      return emptyTable(name, chosen.file, 'error', `读取失败：${error instanceof Error ? error.message : String(error)}`, extra)
    }
    try {
      parsed = parseCsv(raw)
    } catch (error) {
      return emptyTable(name, chosen.file, 'error', `CSV 解析失败：${error instanceof Error ? error.message : String(error)}`, extra)
    }
  }

  if (parsed.headers.length === 0) return emptyTable(name, chosen.file, 'error', '文件为空或没有表头', extra)
  const relevantHeaders = new Set<string>(chosen.format === 'xlsx'
    ? [...(Object.values(spec.fields) as string[]), ...mappedSourceColumns(selection.mapping)]
    : chooseMapping(parsed.headers))
  const activeMapping = selection.mapping
  // Extra columns are ignored (xlsx filters to contract/mapped columns before
  // its duplicate check). Mirror that here: duplicate EXTRA headers must not
  // reject the table, while duplicate contract or mapped source columns still do.
  const duplicateHeaders = parsed.headers.filter((header, index, all) => all.indexOf(header) !== index && relevantHeaders.has(header))
  if (duplicateHeaders.length > 0) {
    return emptyTable(name, chosen.file, 'error', `表头重复：${[...new Set(duplicateHeaders)].join('、')}`, extra)
  }

  const missing = requiredHeaders(name).filter((header) => !parsed.headers.includes(header))
  if (missing.length > 0 && activeMapping === null) {
    return emptyTable(name, chosen.file, 'error', `缺少必需列：${missing.join('、')}`, extra)
  }

  // Enforce 10,000x unit mismatch guard on mapped opportunity tables before scaling
  if (activeMapping !== null) {
    const sampleRawRows: Record<string, string>[] = []
    for (const record of parsed.records) {
      if (sampleRawRows.length >= 3) break
      const rawFields = createNullProtoDict<string>()
      for (let index = 0; index < parsed.headers.length; index += 1) {
        rawFields[parsed.headers[index]] = record.values[index] ?? ''
      }
      if (Object.values(rawFields).every((value) => String(value).trim() === '')) continue
      sampleRawRows.push(rawFields)
    }
    const dryRun = dryRunMappingRows(activeMapping, sampleRawRows)
    const alertCode = dryRun.unitAlert?.code
    if (
      !dryRun.ok
      && (alertCode === 'UNIT_MISMATCH_10000X'
        || alertCode === 'UNSUPPORTED_UNIT_MULTIPLIER'
        || alertCode === 'FOREIGN_CURRENCY_UNSUPPORTED')
    ) {
      return emptyTable(name, chosen.file, 'error', `数据源映射.json 单位守卫拦截：${dryRun.unitAlert!.message}`, extra)
    }
  }

  const rows: TableRowRecord[] = []
  for (const record of parsed.records) {
    const rawFields = createNullProtoDict<string>()
    for (let index = 0; index < parsed.headers.length; index += 1) {
      rawFields[parsed.headers[index]] = record.values[index] ?? ''
    }
    if ([...relevantHeaders].every((header) => String(rawFields[header] ?? '').trim() === '')) continue
    const fields = createNullProtoDict<string>()
    if (activeMapping !== null) {
      const mapped = applyConfirmedMappingDeterministic(activeMapping, [rawFields]).rows[0]
      if (!mapped) continue
      for (const [canonical, header] of Object.entries(spec.fields)) {
        fields[canonical] = String(rawFields[String(header)] ?? '').trim()
      }
      fields.id = mapped.id
      fields.name = mapped.name
      fields.customer = mapped.customer
      fields.amount = mapped.amountCents !== null ? formatCentsAsExactYuan(mapped.amountCents) : ''
      fields.stage = mapped.stage
      if (activeMapping.fields.budgetSeen?.sourceColumn !== null) {
        fields.budgetSeen = mapped.budgetSeen ?? ''
      }
      if (activeMapping.fields.decisionMakerSeen?.sourceColumn !== null) {
        fields.decisionMakerSeen = mapped.decisionMakerSeen ?? ''
      }
    } else {
      for (const [canonical, header] of Object.entries(spec.fields)) {
        fields[canonical] = String(rawFields[String(header)] ?? '').trim()
      }
    }
    rows.push({ rowNumber: record.rowNumber, raw: rawFields, fields })
  }

  const bytes = buffer.length
  const sha256 = createHash('sha256').update(buffer).digest('hex')
  const localLoaded: LoadedTable = {
    name,
    file: chosen.file,
    status: 'read',
    rows,
    headers: parsed.headers,
    bytes,
    sha256,
    modifiedAt: chosen.info.mtime.toISOString(),
    ...(activeMapping !== null ? {
      mappingApplied: true,
      mappingFile: '数据源映射.json',
      mappingColumns: Object.fromEntries(Object.entries(activeMapping.fields).map(([key, entry]) => [key, entry?.sourceColumn ?? null])),
    } : {}),
    ...(chosen.format === 'xlsx' ? {
      format: 'xlsx',
      sheet: parsed.sheet ?? sheetName,
      columnLetters: parsed.columnLetters,
      warnings: parsed.warnings,
    } : {}),
    ...(unusedSources.length > 0 ? { unusedSources } : {}),
  }
  if (Object.hasOwn(REMOTE_CACHE_L0_FILES, name)) {
    const hybridCfg = hybridForOpp ?? (name === 'opportunities' ? await loadHybridIntakeConfig(rootDir) : null)
    const remote = await loadRemoteL0Table(rootDir, name, { mapping: hybridCfg?.mapping ?? null })
    if (remote !== null) {
      return mergeLocalAndRemoteTable(localLoaded, remote, {
        conflictPreference: hybridCfg?.conflictPreference,
        aliases: hybridCfg?.aliases,
      })
    }
  }
  return localLoaded
}

function sourceOfTable(table: LoadedTable): TableSourceEntry {
  const base: TableSourceEntry = {
    file: table.file,
    kind: 'table',
    tableName: table.name,
    sourceCode: sourceCodeFromTableName(table.name),
    ...(table.format === undefined ? {} : { format: table.format }),
    ...(table.sheet === undefined ? {} : { sheet: table.sheet }),
    ...(Array.isArray(table.warnings) && table.warnings.length > 0 ? { warnings: table.warnings } : {}),
  }
  if (table.status === 'read') {
    return {
      ...base,
      rows: table.rows.length,
      bytes: table.bytes,
      sha256: table.sha256,
      modifiedAt: table.modifiedAt,
    }
  }
  return { ...base, reason: table.reason }
}

/**
 * Load a set of tables plus the optional rule file.
 */
export async function loadContext(rootDir: string, tableNames: readonly string[]): Promise<LoadedContext> {
  for (const name of tableNames) {
    if (!TABLE_NAMES.includes(name)) throw new Error(`未知的数据表：${name}`)
  }
  const tables = createNullProtoDict<LoadedTable>()
  const read: TableSourceEntry[] = []
  const skipped: TableSourceEntry[] = []
  for (const name of tableNames) {
    const table = await loadTable(rootDir, name)
    tables[name] = table
    if (table.status === 'read') read.push(sourceOfTable(table))
    else skipped.push(sourceOfTable(table))
    for (const unused of table.unusedSources ?? []) skipped.push(unused)
  }

  const rulesResult = await loadRules(rootDir)
  if (rulesResult.source.status === 'read') {
    read.push({
      file: rulesResult.source.file,
      kind: 'rules',
      sourceCode: 'rules',
      bytes: rulesResult.source.bytes,
      sha256: rulesResult.source.sha256,
      modifiedAt: rulesResult.source.modifiedAt,
    })
  } else if (rulesResult.source.status === 'error') {
    skipped.push({
      file: rulesResult.source.file,
      kind: 'rules',
      sourceCode: 'rules',
      reason: rulesResult.source.reason ?? '读取失败',
    })
  }

  return {
    rootDir,
    tables,
    rules: rulesResult.rules,
    rulesInfo: {
      warnings: rulesResult.warnings,
      source: rulesResult.source,
    },
    rulesOverrides: rulesResult.overrides,
    sources: { read, skipped },
  }
}

/**
 * Derive the exact `loadContext(rootDir, tableNames)` view from a context that
 * already loaded all tables: same table objects, same rules, and source lists
 * filtered/reordered to the requested table order.
 */
export function sliceLoadedContext(context: LoadedContext, tableNames: readonly string[]): LoadedContext {
  const wanted = new Set(tableNames)
  const tables = createNullProtoDict<LoadedTable>()
  for (const name of tableNames) {
    const table = context.tables[name]
    if (table === undefined) throw new Error(`sliceLoadedContext: 未加载的数据表 ${name}`)
    tables[name] = table
  }
  const rank = new Map(tableNames.map((name, index) => [name, index] as const))
  const orderEntries = (entries: readonly TableSourceEntry[]): TableSourceEntry[] => {
    const selected = entries
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => entry.kind === 'rules' || (entry.tableName !== undefined && wanted.has(entry.tableName)))
    selected.sort((a, b) => {
      const rankA = a.entry.kind === 'rules' ? tableNames.length : (rank.get(a.entry.tableName ?? '') ?? -1)
      const rankB = b.entry.kind === 'rules' ? tableNames.length : (rank.get(b.entry.tableName ?? '') ?? -1)
      return rankA - rankB || a.index - b.index
    })
    return selected.map(({ entry }) => entry)
  }
  return {
    rootDir: context.rootDir,
    tables,
    rules: context.rules,
    rulesInfo: context.rulesInfo,
    rulesOverrides: context.rulesOverrides,
    sources: {
      read: orderEntries(context.sources.read),
      skipped: orderEntries(context.sources.skipped),
    },
  }
}

/**
 * Append source entries from another reader (for example a snapshot) to a
 * context's source summary without mutating the original arrays.
 */
export function addReadSource(
  sources: { readonly read: readonly TableSourceEntry[]; readonly skipped: readonly TableSourceEntry[] },
  entry: TableSourceEntry,
): { read: TableSourceEntry[]; skipped: TableSourceEntry[] } {
  return { read: [...sources.read, entry], skipped: [...sources.skipped] }
}
