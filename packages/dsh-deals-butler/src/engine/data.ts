import { createHash } from 'node:crypto'
import { lstat, readFile, realpath, stat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  applyConfirmedMappingDeterministic,
  dryRunMappingRows,
  parseMappingJson,
  type DataSourceMappingSpec,
  type EntityAliasEntry,
} from './connector-mapping.ts'
import { parseCsv } from './csv.ts'
import { loadRules } from './rules.ts'
import { isPathInside } from './safe-path.ts'
import { createNullProtoDict } from './schema-boundary.ts'
import { TABLE_NAMES, TABLE_SPECS, requiredHeaders, sheetNameOf, xlsxFileOf } from './table-specs.ts'
import { readXlsxTable } from './xlsx.ts'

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
  readonly aliases: readonly EntityAliasEntry[]
  readonly l1Caps: { maxDays?: number; maxSegmentsPerDeal?: number; maxBytesPerDeal?: number } | null
  readonly skipped?: { readonly file: string; readonly kind: 'config'; readonly reason: string }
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
    const realRoot = await realpath(rootDir)
    const realFile = await realpath(mappingFile)
    if (!isPathInside(realRoot, realFile)) {
      return fail('文件经符号链接指向数据目录之外，已拒绝加载')
    }
    const raw = await readFile(realFile, 'utf8')
    const parsed = parseMappingJson(raw)
    if (!parsed.ok) return fail(`数据源映射配置无效：${parsed.reason}`)
    const obj = JSON.parse(raw) as Record<string, any>
    const aliases: EntityAliasEntry[] = Array.isArray(obj.aliases)
      ? obj.aliases
        .filter((a: any) => a && typeof a === 'object' && typeof a.alias === 'string' && typeof a.entityId === 'string' && typeof a.confirmed === 'boolean')
        .map((a: any) => ({ alias: a.alias.trim(), entityId: a.entityId.trim(), confirmed: a.confirmed }))
      : []
    const rawCaps = obj.l1Caps && typeof obj.l1Caps === 'object' && !Array.isArray(obj.l1Caps) ? obj.l1Caps : null
    const l1Caps = rawCaps
      ? {
          ...(typeof rawCaps.maxDays === 'number' ? { maxDays: rawCaps.maxDays } : {}),
          ...(typeof rawCaps.maxSegmentsPerDeal === 'number' ? { maxSegmentsPerDeal: rawCaps.maxSegmentsPerDeal } : {}),
          ...(typeof rawCaps.maxBytesPerDeal === 'number' ? { maxBytesPerDeal: rawCaps.maxBytesPerDeal } : {}),
        }
      : null
    return { mapping: parsed.mapping, aliases, l1Caps }
  } catch (error) {
    return fail(`读取或解析失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

function emptyTable(name: string, file: string, status: string, reason: string, extra: any = {}): any {
  return { name, file, status, reason, rows: [], headers: [], ...extra }
}

async function fileInfo(rootDir: string, file: string): Promise<any> {
  try {
    await lstat(join(rootDir, file))
  } catch (error) {
    if (error && typeof error === 'object' && (error as any).code === 'ENOENT') return { exists: false }
    return { exists: false, error: `无法读取文件信息：${error instanceof Error ? error.message : String(error)}` }
  }
  try {
    const info = await stat(join(rootDir, file))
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
 *
 * @param {string} rootDir
 * @param {string} name
 */
export async function loadTable(rootDir: string, name: string): Promise<any> {
  const spec = (TABLE_SPECS as any)[name]
  if (spec === undefined) throw new Error(`未知的数据表：${name}`)
  const csvFile = spec.file
  const xlsxFile = xlsxFileOf(spec)
  const sheetName = sheetNameOf(spec)
  const xlsxInfo = await fileInfo(rootDir, xlsxFile)
  if (xlsxInfo.error !== undefined) return emptyTable(name, xlsxFile, 'error', xlsxInfo.error)
  const csvInfo = await fileInfo(rootDir, csvFile)
  if (csvInfo.error !== undefined && !xlsxInfo.exists) return emptyTable(name, csvFile, 'error', csvInfo.error)

  let chosen
  let unusedSources: any[] = []
  if (xlsxInfo.exists) {
    chosen = { file: xlsxFile, info: xlsxInfo.info, format: 'xlsx' }
    if (csvInfo.exists) {
      unusedSources = [{ file: csvFile, kind: 'table', reason: '同名 .xlsx 已存在，CSV 未使用（兼容入口）' }]
    } else if (csvInfo.error !== undefined) {
      unusedSources = [{ file: csvFile, kind: 'table', reason: csvInfo.error }]
    }
  } else if (csvInfo.exists) {
    chosen = { file: csvFile, info: csvInfo.info, format: 'csv' }
  } else {
    return emptyTable(name, csvFile, 'missing', '文件不存在（也没有同名 .xlsx）')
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
    realRoot = await realpath(rootDir)
    realFile = await realpath(join(rootDir, chosen.file))
  } catch (error) {
    return emptyTable(name, chosen.file, 'error', `无法解析文件真实路径：${error instanceof Error ? error.message : String(error)}`, extra)
  }
  if (!isPathInside(realRoot, realFile)) {
    return emptyTable(name, chosen.file, 'error', '文件经符号链接指向数据目录之外，已跳过', extra)
  }

  let buffer
  try {
    buffer = await readFile(realFile)
  } catch (error) {
    return emptyTable(name, chosen.file, 'error', `读取失败：${error instanceof Error ? error.message : String(error)}`, extra)
  }

  const hybridForOpp = name === 'opportunities' ? await loadHybridIntakeConfig(rootDir) : null
  const extraMappedCols = hybridForOpp?.mapping
    ? Object.values(hybridForOpp.mapping.fields)
      .map((f) => f?.sourceColumn)
      .filter((col): col is string => typeof col === 'string' && col !== '')
    : []

  let parsed
  if (chosen.format === 'xlsx') {
    try {
      const xlsx = readXlsxTable(buffer, {
        sheetName,
        columns: [...new Set([...Object.values(spec.fields), ...extraMappedCols])],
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
  // Extra columns are ignored (xlsx filters to contract/mapped columns before
  // its duplicate check). Mirror that here: duplicate EXTRA headers must not
  // reject the table, while duplicate contract or mapped source columns still do.
  const relevantHeaders = new Set<string>([...(Object.values(spec.fields) as string[]), ...extraMappedCols])
  const duplicateHeaders = parsed.headers.filter((header: any, index: any, all: any) => all.indexOf(header) !== index && relevantHeaders.has(header))
  if (duplicateHeaders.length > 0) {
    return emptyTable(name, chosen.file, 'error', `表头重复：${[...new Set(duplicateHeaders)].join('、')}`, extra)
  }

  const missing = requiredHeaders(name).filter((header) => !parsed.headers.includes(header))
  let activeMapping: DataSourceMappingSpec | null = null
  if (name === 'opportunities' && missing.length > 0 && hybridForOpp?.mapping !== null && hybridForOpp !== null) {
    const coreKeys: Array<keyof DataSourceMappingSpec['fields']> = ['id', 'name', 'customer', 'amount', 'stage']
    const allCorePresent = coreKeys.every((k) => {
      const col = hybridForOpp.mapping!.fields[k]?.sourceColumn
      return typeof col === 'string' && parsed.headers.includes(col)
    })
    if (allCorePresent) {
      activeMapping = hybridForOpp.mapping
    }
  }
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

  const rows: any[] = []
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
  return {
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
      // canonical field key -> source column, for evidence column letters.
      mappingColumns: Object.fromEntries(Object.entries(activeMapping.fields).map(([key, entry]) => [key, entry?.sourceColumn ?? null])),
    } : {}),
    ...(chosen.format === 'xlsx' ? {
      format: 'xlsx',
      sheet: (parsed as any).sheet ?? sheetName,
      columnLetters: (parsed as any).columnLetters,
      warnings: (parsed as any).warnings,
    } : {}),
    ...(unusedSources.length > 0 ? { unusedSources } : {}),
  }
}

function sourceOfTable(table: any): any {
  const base = {
    file: table.file,
    kind: 'table',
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
 *
 * @param {string} rootDir
 * @param {string[]} tableNames
 */
export async function loadContext(rootDir: string, tableNames: readonly string[]): Promise<any> {
  for (const name of tableNames) {
    if (!TABLE_NAMES.includes(name)) throw new Error(`未知的数据表：${name}`)
  }
  const tables = createNullProtoDict<any>()
  const read: any[] = []
  const skipped = []
  for (const name of tableNames) {
    const table = await loadTable(rootDir, name)
    tables[name] = table
    if (table.status === 'read') read.push(sourceOfTable(table))
    else skipped.push(sourceOfTable(table))
    for (const unused of table.unusedSources ?? []) skipped.push(unused)
  }

  const rulesResult: any = await loadRules(rootDir)
  if (rulesResult.source.status === 'read') {
    read.push({
      file: rulesResult.source.file,
      kind: 'rules',
      bytes: rulesResult.source.bytes,
      sha256: rulesResult.source.sha256,
      modifiedAt: rulesResult.source.modifiedAt,
    })
  } else if (rulesResult.source.status === 'error') {
    skipped.push({
      file: rulesResult.source.file,
      kind: 'rules',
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
    sources: { read, skipped },
  }
}

/**
 * Append source entries from another reader (for example a snapshot) to a
 * context's source summary without mutating the original arrays.
 * @param {{ read: unknown[], skipped: unknown[] }} sources
 * @param {unknown} entry
 */
export function addReadSource(sources: any, entry: any): any {
  return { read: [...sources.read, entry], skipped: [...sources.skipped] }
}
