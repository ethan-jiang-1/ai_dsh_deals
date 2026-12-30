/**
 * Read-only Hybrid Ledger loader & merger for `缓存/L0/{商机表,合同,回款计划,报价单}.csv`.
 *
 * Strictly zero `ledger/` imports (acyclic DAG) so `ledger/lib/tables.ts` can
 * transparently serve Pure-Local, Pure-Cloud (0 local CSVs), and Hybrid views
 * across ALL 9 engine exits without split-brain.
 */
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import {
  applyConfirmedMappingDeterministic,
  arbitrateL0Conflict,
  dryRunMappingRows,
  resolveEntityAlias,
  type DataSourceMappingSpec,
  type EntityAliasEntry,
} from '../../connector-mapping.ts'
import { parseCsv } from '../../csv.ts'
import { parseMoneyToCents } from '../../money.ts'
import {
  MAX_REMOTE_CACHE_FILE_BYTES,
  parseReadOnlyVerified,
  REMOTE_CACHE_L0_DIR,
  REMOTE_CACHE_L0_FILES,
  REMOTE_CACHE_L0_META,
  sanitizeSourceUri,
  type RemoteCacheDomain,
  type RemoteProvenanceHeader,
} from '../../remote-cache-core.ts'
import { confineRootDir, isPathInside, realpathInside } from '../../safe-path.ts'
import { createNullProtoDict } from '../../schema-boundary.ts'
import { requiredHeaders, TABLE_SPECS } from '../../table-specs.ts'
import type { ConflictPreference, RemoteConflictRecord } from './types.ts'

const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER)
const MIN_SAFE_BIG = -MAX_SAFE_BIG

function isSafeBigInt(value: bigint): boolean {
  return value >= MIN_SAFE_BIG && value <= MAX_SAFE_BIG
}

function formatCentsExactYuan(cents: bigint): string {
  const neg = cents < 0n
  const abs = neg ? -cents : cents
  const yuan = abs / 100n
  const fen = (abs % 100n).toString().padStart(2, '0')
  return `${neg ? '-' : ''}${yuan.toString()}.${fen}`
}

function parseAmountBigCents(raw: string): bigint | null {
  const res = parseMoneyToCents(raw)
  if (!res.ok || typeof res.value !== 'number' || !Number.isSafeInteger(res.value)) return null
  return BigInt(res.value)
}

export interface HybridRowLike {
  readonly rowNumber: number
  readonly raw: Record<string, string>
  readonly fields: Record<string, string>
  readonly origin?: 'local' | 'remote' | 'hybrid'
  readonly sourceFile?: string
  readonly remoteRowNumber?: number
  readonly provenanceHeader?: RemoteProvenanceHeader
}

export interface HybridTableLike {
  readonly name: string
  readonly file: string
  readonly status: 'read' | 'missing' | 'error'
  readonly reason?: string
  readonly rows: HybridRowLike[]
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
  readonly remoteMerged?: boolean
  readonly remoteFile?: string
  readonly remoteProvenanceHeader?: RemoteProvenanceHeader
  readonly remoteConflicts?: readonly RemoteConflictRecord[]
  readonly remoteSkipped?: ReadonlyArray<{ readonly file: string; readonly reason: string }>
}

export interface RemoteL0LoadedTable {
  readonly domain: RemoteCacheDomain
  readonly file: string
  readonly headers: string[]
  readonly rows: HybridRowLike[]
  readonly bytes: number
  readonly sha256: string
  readonly modifiedAt: string
  readonly provenanceHeader: RemoteProvenanceHeader
  readonly skipped: ReadonlyArray<{ readonly file: string; readonly reason: string }>
}

async function checkNoSymlinkSegments(
  rootDir: string,
  relPath: string,
): Promise<{ ok: true } | { ok: false; missing: boolean; reason: string }> {
  const parts = relPath.split('/').filter(Boolean)
  let current = rootDir
  for (let i = 0; i < parts.length; i += 1) {
    current = join(current, parts[i]!)
    if (!isPathInside(rootDir, current)) {
      return { ok: false, missing: false, reason: '远端缓存路径越出数据目录，已拒绝' }
    }
    try {
      const lst = await lstat(current)
      if (lst.isSymbolicLink()) {
        return { ok: false, missing: false, reason: '远端缓存路径包含符号链接，已拒绝' }
      }
    } catch (err) {
      const code = err !== null && typeof err === 'object' && 'code' in err ? (err as { code?: unknown }).code : undefined
      if (code === 'ENOENT') return { ok: false, missing: true, reason: '文件不存在' }
      return { ok: false, missing: false, reason: '无法检查远端缓存路径状态' }
    }
  }
  return { ok: true }
}

async function safeReadRemoteL0File(
  rootDir: string,
  relPath: string,
  maxBytes = MAX_REMOTE_CACHE_FILE_BYTES,
): Promise<{ ok: true; buffer: Buffer; mtimeIso: string } | { ok: false; missing: boolean; reason: string }> {
  if (!relPath.startsWith(`${REMOTE_CACHE_L0_DIR}/`) || relPath.includes('..')) {
    return { ok: false, missing: false, reason: '路径不在 缓存/L0/ 内' }
  }
  const seg = await checkNoSymlinkSegments(rootDir, relPath)
  if (!seg.ok) return seg
  let realRoot: string
  let realTarget: string
  try {
    realRoot = await confineRootDir(rootDir)
    realTarget = await realpathInside(realRoot, join(rootDir, relPath))
  } catch {
    return { ok: false, missing: false, reason: '文件经符号链接指向数据目录之外，已拒绝' }
  }
  const relReal = relative(realRoot, realTarget).split(sep).join('/')
  if (!relReal.startsWith(`${REMOTE_CACHE_L0_DIR}/`)) {
    return { ok: false, missing: false, reason: '真实目标不在 缓存/L0/ 内，已拒绝' }
  }
  let fh
  try {
    fh = await open(realTarget, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  } catch (err) {
    const code = err !== null && typeof err === 'object' && 'code' in err ? (err as { code?: unknown }).code : undefined
    if (code === 'ENOENT') return { ok: false, missing: true, reason: '文件不存在' }
    if (code === 'ELOOP') return { ok: false, missing: false, reason: '远端缓存目录不允许符号链接，已跳过' }
    return { ok: false, missing: false, reason: '无法打开远端缓存文件' }
  }
  try {
    const info = await fh.stat()
    if (!info.isFile()) return { ok: false, missing: false, reason: '目标不是普通文件' }
    if (info.size > maxBytes) return { ok: false, missing: false, reason: '文件超过 2 MiB 上限，已跳过' }
    const buffer = await fh.readFile()
    if (buffer.length > maxBytes) return { ok: false, missing: false, reason: '文件超过 2 MiB 上限，已跳过' }
    return { ok: true, buffer, mtimeIso: info.mtime.toISOString() }
  } finally {
    await fh.close().catch(() => {
      // File handle close errors after read are non-fatal.
    })
  }
}

async function readRemoteMeta(rootDir: string): Promise<{
  providerLabel: string
  fetchedAt: string | null
  sourceUri?: string
  readOnlyVerified: boolean
}> {
  const res = await safeReadRemoteL0File(rootDir, REMOTE_CACHE_L0_META, 512 * 1024)
  if (!res.ok) {
    return { providerLabel: '远端只读缓存', fetchedAt: null, readOnlyVerified: false }
  }
  try {
    const parsed: unknown = JSON.parse(res.buffer.toString('utf8'))
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const rec = parsed as Record<string, unknown>
      if (rec.schemaVersion === undefined || rec.schemaVersion === 1) {
        const uri = sanitizeSourceUri(rec.sourceUri)
        return {
          providerLabel: typeof rec.providerLabel === 'string' && rec.providerLabel.trim() !== '' ? rec.providerLabel.trim() : '远端只读缓存',
          fetchedAt: typeof rec.fetchedAt === 'string' && rec.fetchedAt.trim() !== '' ? rec.fetchedAt.trim() : res.mtimeIso,
          ...(uri ? { sourceUri: uri } : {}),
          readOnlyVerified: parseReadOnlyVerified(rec.readOnlyVerified),
        }
      }
    }
  } catch {
    // Malformed metadata degrades to unverified default provenance.
  }
  return { providerLabel: '远端只读缓存', fetchedAt: null, readOnlyVerified: false }
}

function effectiveOppMapping(headers: readonly string[], mapping: DataSourceMappingSpec | null): DataSourceMappingSpec | null {
  if (mapping === null || requiredHeaders('opportunities').every((h) => headers.includes(h))) return null
  const core: Array<keyof DataSourceMappingSpec['fields']> = ['id', 'name', 'customer', 'amount', 'stage']
  return core.every((k) => {
    const col = mapping.fields[k]?.sourceColumn
    return typeof col === 'string' && headers.includes(col)
  }) ? mapping : null
}

export async function loadRemoteL0Table(
  rootDir: string,
  tableName: string,
  options: { readonly mapping?: DataSourceMappingSpec | null } = {},
): Promise<RemoteL0LoadedTable | null> {
  if (!Object.hasOwn(REMOTE_CACHE_L0_FILES, tableName)) return null
  const domain = tableName as RemoteCacheDomain
  const relFile = REMOTE_CACHE_L0_FILES[domain]
  const readRes = await safeReadRemoteL0File(rootDir, relFile, MAX_REMOTE_CACHE_FILE_BYTES)
  if (!readRes.ok) return null

  const skipped: Array<{ file: string; reason: string }> = []
  let parsedCsv
  try {
    parsedCsv = parseCsv(readRes.buffer.toString('utf8'))
  } catch {
    return null
  }
  if (parsedCsv.headers.length === 0) return null

  const spec = TABLE_SPECS[domain]
  const activeMapping = domain === 'opportunities' ? effectiveOppMapping(parsedCsv.headers, options.mapping ?? null) : null
  const standardHeaders = Object.values(spec.fields) as string[]
  const mappedCols = activeMapping
    ? Object.values(activeMapping.fields).map((f) => f?.sourceColumn).filter((c): c is string => typeof c === 'string' && c !== '')
    : []
  const relevant = new Set<string>([...standardHeaders, ...mappedCols])
  const dupHeaders = parsedCsv.headers.filter((h, i, all) => all.indexOf(h) !== i && relevant.has(h))
  if (dupHeaders.length > 0) return null

  const hasRequired = requiredHeaders(domain).every((h) => parsedCsv.headers.includes(h))
  if (!hasRequired && activeMapping === null) return null

  if (activeMapping !== null) {
    const sampleRows: Record<string, string>[] = []
    for (const rec of parsedCsv.records) {
      if (sampleRows.length >= 3) break
      const rawFields = createNullProtoDict<string>()
      for (let i = 0; i < parsedCsv.headers.length; i += 1) rawFields[parsedCsv.headers[i]!] = rec.values[i] ?? ''
      if (Object.values(rawFields).every((v) => v.trim() === '')) continue
      sampleRows.push(rawFields)
    }
    const dry = dryRunMappingRows(activeMapping, sampleRows)
    const alertCode = dry.unitAlert?.code
    if (
      !dry.ok
      && (alertCode === 'UNIT_MISMATCH_10000X'
        || alertCode === 'UNSUPPORTED_UNIT_MULTIPLIER'
        || alertCode === 'FOREIGN_CURRENCY_UNSUPPORTED')
    ) {
      return null
    }
  }

  const meta = await readRemoteMeta(rootDir)
  const fetchedAt = meta.fetchedAt ?? readRes.mtimeIso
  const provenanceHeader: RemoteProvenanceHeader = {
    providerLabel: meta.providerLabel,
    fetchedAt,
    ...(meta.sourceUri ? { sourceUri: meta.sourceUri } : {}),
    readOnlyVerified: meta.readOnlyVerified,
    untrustedExternal: true,
  }

  const rows: HybridRowLike[] = []
  const seenOppIds = new Set<string>()
  for (const rec of parsedCsv.records) {
    const rawFields = createNullProtoDict<string>()
    for (let i = 0; i < parsedCsv.headers.length; i += 1) rawFields[parsedCsv.headers[i]!] = rec.values[i] ?? ''
    if ([...relevant].every((h) => String(rawFields[h] ?? '').trim() === '')) continue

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
      if (mapped.amountCents === null || !isSafeBigInt(mapped.amountCents)) {
        skipped.push({ file: relFile, reason: `远端商机表第 ${rec.rowNumber} 行金额无效或溢出，已跳过` })
        continue
      }
      fields.amount = formatCentsExactYuan(mapped.amountCents)
      fields.stage = mapped.stage
      if (activeMapping.fields.budgetSeen?.sourceColumn !== null) fields.budgetSeen = mapped.budgetSeen ?? ''
      if (activeMapping.fields.decisionMakerSeen?.sourceColumn !== null) fields.decisionMakerSeen = mapped.decisionMakerSeen ?? ''
    } else {
      for (const [canonical, header] of Object.entries(spec.fields)) {
        fields[canonical] = String(rawFields[String(header)] ?? '').trim()
      }
    }

    if (domain === 'opportunities') {
      const id = fields.id ?? ''
      if (id === '' || seenOppIds.has(id)) {
        skipped.push({ file: relFile, reason: `远端商机表第 ${rec.rowNumber} 行商机ID缺失或重复，已跳过` })
        continue
      }
      const amtBig = parseAmountBigCents(fields.amount ?? '')
      if (amtBig === null || !isSafeBigInt(amtBig)) {
        skipped.push({ file: relFile, reason: `远端商机表第 ${rec.rowNumber} 行商机 ${id} 金额无法解析或溢出，已跳过` })
        continue
      }
      seenOppIds.add(id)
    }

    rows.push({
      rowNumber: rec.rowNumber,
      raw: rawFields,
      fields,
      origin: 'remote',
      sourceFile: relFile,
      remoteRowNumber: rec.rowNumber,
      provenanceHeader,
    })
  }

  return {
    domain,
    file: relFile,
    headers: parsedCsv.headers,
    rows,
    bytes: readRes.buffer.length,
    sha256: createHash('sha256').update(readRes.buffer).digest('hex'),
    modifiedAt: fetchedAt,
    provenanceHeader,
    skipped,
  }
}

function buildExcerpt(headers: readonly string[], raw: Readonly<Record<string, string>>): string {
  const full = headers
    .map((h) => `${h}=${Object.hasOwn(raw, h) ? (raw[h] ?? '') : ''}`)
    .filter((part) => !part.endsWith('='))
    .join('；')
  return full.length <= 700 ? full : `${full.slice(0, 700)}…`
}

export function mergeLocalAndRemoteTable<T extends HybridTableLike>(
  localTable: T,
  remote: RemoteL0LoadedTable | null,
  options: {
    readonly conflictPreference?: ConflictPreference
    readonly aliases?: readonly EntityAliasEntry[]
  } = {},
): T {
  // Never mask a broken local table; only merge into `read` (Hybrid) or `missing` (Pure-Cloud).
  if (remote === null || localTable.status === 'error') {
    return localTable
  }

  // Case 1: Pure-Cloud mode (local CSV missing, remote L0 present)
  if (localTable.status === 'missing') {
    return {
      ...localTable,
      file: remote.file,
      status: 'read',
      reason: undefined,
      rows: remote.rows,
      headers: remote.headers,
      bytes: remote.bytes,
      sha256: remote.sha256,
      modifiedAt: remote.modifiedAt,
      remoteMerged: true,
      remoteFile: remote.file,
      remoteProvenanceHeader: remote.provenanceHeader,
      ...(remote.skipped.length > 0 ? { remoteSkipped: remote.skipped } : {}),
    }
  }

  // Case 2: Hybrid mode (both local and remote tables present)
  const preference: ConflictPreference = options.conflictPreference === 'prefer-local'
    ? 'prefer-local'
    : 'prefer-newer-verified'

  if (localTable.name === 'opportunities') {
    const localUpdatedAt = localTable.modifiedAt ?? ''
    const mergedRows: HybridRowLike[] = localTable.rows.map((r) => ({ ...r, origin: r.origin ?? 'local' }))
    const localIndexById = new Map<string, number>()
    const localEntities: Array<{ id: string; name?: string; customer?: string }> = []
    for (let i = 0; i < mergedRows.length; i += 1) {
      const f = mergedRows[i]!.fields
      if (f.id) {
        localIndexById.set(f.id, i)
        localEntities.push({ id: f.id, name: f.name, customer: f.customer })
      }
    }
    const confirmedAliases = (options.aliases ?? []).filter((a) => a.confirmed)
    const conflicts: RemoteConflictRecord[] = []

    for (const remoteRow of remote.rows) {
      let targetId = remoteRow.fields.id ?? ''
      let matchedIndex = localIndexById.get(targetId)
      if (matchedIndex === undefined && confirmedAliases.length > 0) {
        const customerQuery = remoteRow.fields.customer ?? ''
        const nameQuery = remoteRow.fields.name ?? ''
        const byCustomer = customerQuery ? resolveEntityAlias(customerQuery, localEntities, confirmedAliases) : { status: 'unmatched' as const }
        const matchedAlias = byCustomer.status === 'matched' && byCustomer.via === 'alias'
          ? byCustomer
          : (nameQuery ? resolveEntityAlias(nameQuery, localEntities, confirmedAliases) : { status: 'unmatched' as const })
        if (matchedAlias.status === 'matched' && matchedAlias.via === 'alias' && localIndexById.has(matchedAlias.entityId)) {
          targetId = matchedAlias.entityId
          matchedIndex = localIndexById.get(targetId)
        }
      }

      if (matchedIndex === undefined) {
        mergedRows.push(remoteRow)
        if (targetId) localIndexById.set(targetId, mergedRows.length - 1)
        continue
      }

      // Overlapping opportunity: arbitrate without silent overwrite
      const localRow = mergedRows[matchedIndex]!
      const localCents = parseAmountBigCents(localRow.fields.amount ?? '')
      const remoteCents = parseAmountBigCents(remoteRow.fields.amount ?? '')
      const localStage = localRow.fields.stage ?? ''
      const remoteStage = remoteRow.fields.stage ?? ''
      if (localCents === null || remoteCents === null) continue
      if (localCents === remoteCents && localStage === remoteStage) continue

      const arb = arbitrateL0Conflict({
        id: `conflict-remote-${targetId}`,
        dealId: targetId,
        dealName: localRow.fields.name || remoteRow.fields.name || targetId,
        localSource: {
          label: '本机表格',
          amountCents: localCents,
          stage: localStage,
          updatedAt: localUpdatedAt,
        },
        remoteSource: {
          label: remote.provenanceHeader.providerLabel,
          amountCents: remoteCents,
          stage: remoteStage,
          updatedAt: remote.provenanceHeader.fetchedAt,
          verified: remote.provenanceHeader.readOnlyVerified,
        },
        preference,
      })
      if (!isSafeBigInt(arb.deltaCents) || !isSafeBigInt(localCents) || !isSafeBigInt(remoteCents)) continue

      conflicts.push({
        id: arb.id,
        dealId: arb.dealId,
        dealName: arb.dealName,
        selectedSide: arb.selectedSide,
        localSource: {
          label: '本机表格',
          amountCents: Number(localCents),
          stage: localStage,
          updatedAt: localUpdatedAt,
        },
        remoteSource: {
          label: remote.provenanceHeader.providerLabel,
          amountCents: Number(remoteCents),
          stage: remoteStage,
          updatedAt: remote.provenanceHeader.fetchedAt,
          verified: remote.provenanceHeader.readOnlyVerified,
        },
        deltaCents: Number(arb.deltaCents),
        conflictNote: arb.conflictNote,
        compareMarkdown: arb.compareMarkdown,
        remoteRowNumber: remoteRow.rowNumber,
        remoteFile: remote.file,
        remoteExcerpt: buildExcerpt(remote.headers, remoteRow.raw),
        provenanceHeader: remote.provenanceHeader,
      })

      if (arb.selectedSide === 'remote') {
        const nextFields = createNullProtoDict<string>()
        for (const [k, v] of Object.entries(localRow.fields)) nextFields[k] = v
        nextFields.amount = formatCentsExactYuan(remoteCents)
        if (remoteStage !== '') nextFields.stage = remoteStage
        if (!nextFields.expectedClose && remoteRow.fields.expectedClose) nextFields.expectedClose = remoteRow.fields.expectedClose
        mergedRows[matchedIndex] = {
          ...localRow,
          fields: nextFields,
          origin: 'hybrid',
          provenanceHeader: remote.provenanceHeader,
        }
      } else {
        mergedRows[matchedIndex] = {
          ...localRow,
          origin: 'hybrid',
          provenanceHeader: remote.provenanceHeader,
        }
      }
    }

    return {
      ...localTable,
      rows: mergedRows,
      remoteMerged: true,
      remoteFile: remote.file,
      remoteProvenanceHeader: remote.provenanceHeader,
      remoteConflicts: conflicts,
      ...(remote.skipped.length > 0 ? { remoteSkipped: remote.skipped } : {}),
    }
  }

  // Contracts / Quotes: merge cloud-only IDs without overwriting local IDs
  if (localTable.name === 'contracts' || localTable.name === 'quotes') {
    const existingIds = new Set(localTable.rows.map((r) => r.fields.id).filter(Boolean))
    const mergedRows: HybridRowLike[] = [...localTable.rows]
    for (const remoteRow of remote.rows) {
      const id = remoteRow.fields.id ?? ''
      if (id === '' || existingIds.has(id)) continue
      existingIds.add(id)
      mergedRows.push(remoteRow)
    }
    return {
      ...localTable,
      rows: mergedRows,
      remoteMerged: true,
      remoteFile: remote.file,
      remoteProvenanceHeader: remote.provenanceHeader,
    }
  }

  // Receivables: merge by composite (contractId, dueDate)
  if (localTable.name === 'receivables') {
    const existingKeys = new Set(localTable.rows.map((r) => `${r.fields.contractId ?? ''}\u0000${r.fields.dueDate ?? ''}`))
    const mergedRows: HybridRowLike[] = [...localTable.rows]
    for (const remoteRow of remote.rows) {
      const key = `${remoteRow.fields.contractId ?? ''}\u0000${remoteRow.fields.dueDate ?? ''}`
      if (existingKeys.has(key)) continue
      existingKeys.add(key)
      mergedRows.push(remoteRow)
    }
    return {
      ...localTable,
      rows: mergedRows,
      remoteMerged: true,
      remoteFile: remote.file,
      remoteProvenanceHeader: remote.provenanceHeader,
    }
  }

  return localTable
}
