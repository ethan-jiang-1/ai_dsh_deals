/**
 * Zero-dependency read-only consumer for optional remote-synced cache files
 * under `<rootDir>/缓存/L0/` (structured remote L0 tables + source metadata)
 * and `<rootDir>/缓存/L1/` (remote cached text/markdown excerpts).
 *
 * Security invariants:
 * - Strictly read-only: never writes to disk or mutates local tables.
 * - Containment: every file passes `lstat` + `realpath` + `isPathInside`
 *   (fail-closed on symlinks escaping `rootDir`, traversal `../`, or oversized files).
 * - Money math: 100% BigInt integer cents via `connector-mapping.ts` / `money.ts`.
 * - Untrusted boundary: every remote evidence item carries `provenanceHeader`
 *   with `untrustedExternal: true`, `http(s)`-only `sourceUri`, and deterministic
 *   `<= 32 KiB` UTF-8 text truncation.
 */
import { constants } from 'node:fs'
import { lstat, open, readdir } from 'node:fs/promises'
import { extname, join, posix, relative, sep } from 'node:path'
import {
  applyConfirmedMappingDeterministic,
  arbitrateL0Conflict,
  dryRunMappingRows,
  evaluateSourceFreshnessAndSwr,
} from './connector-mapping.ts'
import { parseCsv } from './csv.ts'
import { loadHybridIntakeConfig } from './ledger/context.ts'
import type { EvidenceLocator } from './ledger/contract.ts'
import { effectiveOpportunityMapping, mappedSourceColumns } from './ledger/io.ts'
import { inferSourceCodeFromPath, type SourceCode } from './i18n-codes.ts'
import { parseMoneyToCents } from './money.ts'
import {
  MAX_REMOTE_CACHE_FILE_BYTES,
  MAX_REMOTE_EVIDENCE_BYTES,
  parseReadOnlyVerified,
  parseRemoteFrontmatter,
  REMOTE_CACHE_L0_DIR,
  REMOTE_CACHE_L0_DOMAIN_BY_FILE,
  REMOTE_CACHE_L0_META,
  REMOTE_CACHE_L0_TABLE,
  REMOTE_CACHE_L1_DIR,
  sanitizeSourceUri,
  truncateUtf8Bytes,
  type RemoteProvenanceHeader,
} from './remote-cache-core.ts'
import type { ConflictPreference, RemoteConflictRecord } from './connectors/index.ts'
import { confineRootDir, isPathInside, realpathInside } from './safe-path.ts'
import { requiredHeaders } from './table-specs.ts'
import { createNullProtoDict } from './schema-boundary.ts'

export {
  MAX_REMOTE_CACHE_FILE_BYTES,
  MAX_REMOTE_EVIDENCE_BYTES,
  parseRemoteFrontmatter,
  REMOTE_CACHE_L0_DIR,
  REMOTE_CACHE_L0_META,
  REMOTE_CACHE_L0_TABLE,
  REMOTE_CACHE_L1_DIR,
  truncateUtf8Bytes,
  type RemoteProvenanceHeader,
}

const REMOTE_DOC_EXTENSIONS = new Set(['.md', '.markdown', '.txt'])
const MAX_SCAN_DEPTH = 2
const MAX_REMOTE_DOCS = 50

export interface RemoteCacheSourceSummary {
  readonly id: string
  readonly providerLabel: string
  readonly fetchedAt: string | null
  readonly sourceUri?: string
  readonly readOnlyVerified: boolean
  readonly state: 'fresh' | 'stale-cache' | 'offline-cache' | 'unavailable'
  readonly file: string
}

export interface RemoteCacheConflictItem {
  readonly id: string
  readonly dealId: string
  readonly dealName: string
  readonly selectedSide?: 'local' | 'remote'
  readonly localSource: {
    readonly label: string
    readonly amountCents: number
    readonly stage: string
    readonly updatedAt: string
  }
  readonly remoteSource: {
    readonly label: string
    readonly amountCents: number
    readonly stage: string
    readonly updatedAt: string
    readonly verified: boolean
  }
  readonly deltaCents: number
  readonly conflictNote: string
  readonly compareMarkdown: string
  readonly remoteEvidence: {
    readonly kind: 'remote-table'
    readonly file: string
    readonly row: number
    readonly locator: string
    readonly locatorMeta?: EvidenceLocator
    readonly sourceCode?: SourceCode
    readonly excerpt: string
    readonly verified: true
    readonly provenanceHeader: RemoteProvenanceHeader
    readonly evidenceId?: string
  }
}

export interface RemoteCacheDocumentItem {
  readonly kind: 'remote-document'
  readonly file: string
  readonly locator: string
  readonly locatorMeta?: EvidenceLocator
  readonly sourceCode?: SourceCode
  readonly excerpt: string
  readonly verified: true
  readonly opportunityId?: string
  readonly provenanceHeader: RemoteProvenanceHeader
  readonly evidenceId?: string
}

export interface RemoteCacheSnapshot {
  readonly configured: boolean
  readonly sources: readonly RemoteCacheSourceSummary[]
  readonly conflicts: readonly RemoteCacheConflictItem[]
  readonly documents: readonly RemoteCacheDocumentItem[]
  readonly skipped: ReadonlyArray<{ readonly file: string; readonly reason: string }>
}

const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER)
const MIN_SAFE_BIG = -MAX_SAFE_BIG

function isSafeBigInt(value: bigint): boolean {
  return value >= MIN_SAFE_BIG && value <= MAX_SAFE_BIG
}

async function checkNoSymlinkSegments(rootDir: string, relPath: string): Promise<{ ok: true } | { ok: false; missing: boolean; reason: string }> {
  const parts = relPath.split('/').filter(Boolean)
  let current = rootDir
  for (let i = 0; i < parts.length; i += 1) {
    current = join(current, parts[i])
    if (!isPathInside(rootDir, current)) {
      return { ok: false, missing: false, reason: '远端缓存路径越出数据目录，已拒绝' }
    }
    try {
      const lst = await lstat(current)
      if (lst.isSymbolicLink()) {
        return { ok: false, missing: false, reason: '远端缓存路径包含符号链接，已拒绝' }
      }
    } catch (error) {
      const errCode = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
      if (errCode === 'ENOENT') {
        return { ok: false, missing: true, reason: '文件不存在' }
      }
      return { ok: false, missing: false, reason: `无法检查路径状态：${error instanceof Error ? error.message : String(error)}` }
    }
  }
  return { ok: true }
}

async function safeReadContainedFile(
  rootDir: string,
  relPath: string,
  maxBytes = MAX_REMOTE_CACHE_FILE_BYTES,
): Promise<
  | { ok: true; buffer: Buffer; mtimeIso: string }
  | { ok: false; missing: boolean; reason: string }
> {
  if (
    typeof relPath !== 'string'
    || relPath.trim() === ''
    || relPath.includes('..')
    || relPath.startsWith('/')
    || (!relPath.startsWith(`${REMOTE_CACHE_L0_DIR}/`) && !relPath.startsWith(`${REMOTE_CACHE_L1_DIR}/`))
  ) {
    return { ok: false, missing: false, reason: '路径非法或不在 缓存/L0/ 与 缓存/L1/ 内' }
  }
  const segCheck = await checkNoSymlinkSegments(rootDir, relPath)
  if (!segCheck.ok) return segCheck

  const target = join(rootDir, relPath)
  let realRoot
  let realTarget
  try {
    realRoot = await confineRootDir(rootDir)
    realTarget = await realpathInside(realRoot, target)
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    if (msg.includes('允许目录之外')) {
      return { ok: false, missing: false, reason: '文件经符号链接指向数据目录之外，已拒绝' }
    }
    return { ok: false, missing: false, reason: '无法解析文件真实路径' }
  }
  const relReal = relative(realRoot, realTarget).split(sep).join('/')
  if (!relReal.startsWith(`${REMOTE_CACHE_L0_DIR}/`) && !relReal.startsWith(`${REMOTE_CACHE_L1_DIR}/`)) {
    return { ok: false, missing: false, reason: '真实目标不在 缓存/L0/ 或 缓存/L1/ 内，已拒绝' }
  }

  let fh
  try {
    fh = await open(realTarget, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  } catch (error) {
    const errCode = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
    if (errCode === 'ELOOP') {
      return { ok: false, missing: false, reason: '远端缓存目录不允许符号链接，已跳过' }
    }
    if (errCode === 'ENOENT') {
      return { ok: false, missing: true, reason: '文件不存在' }
    }
    return { ok: false, missing: false, reason: `读取失败：${error instanceof Error ? error.message : String(error)}` }
  }
  try {
    const info = await fh.stat()
    if (!info.isFile()) return { ok: false, missing: false, reason: '目标不是普通文件' }
    if (info.size > maxBytes) {
      return { ok: false, missing: false, reason: `文件超过 ${Math.round(maxBytes / 1024)} KiB 上限，已跳过` }
    }
    const buffer = await fh.readFile()
    if (buffer.length > maxBytes) {
      return { ok: false, missing: false, reason: `文件超过 ${Math.round(maxBytes / 1024)} KiB 上限，已跳过` }
    }
    return { ok: true, buffer, mtimeIso: info.mtime.toISOString() }
  } catch (error) {
    return { ok: false, missing: false, reason: `读取失败：${error instanceof Error ? error.message : String(error)}` }
  } finally {
    await fh.close().catch(() => {})
  }
}

function parseAmountToBigCents(raw: string): bigint | null {
  const res = parseMoneyToCents(raw)
  if (!res.ok || typeof res.value !== 'number' || !Number.isSafeInteger(res.value)) return null
  return BigInt(res.value)
}

function firstExcerpt(body: string): string {
  const para = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .find((p) => p !== '' && !/^#{1,6}\s/.test(p))
  const text = (para ?? body.trim()).replace(/\s+/g, ' ')
  return text.length <= 240 ? text : `${text.slice(0, 240)}…`
}

async function scanRemoteL1Docs(
  rootDir: string,
  skipped: Array<{ file: string; reason: string }>,
): Promise<RemoteCacheDocumentItem[]> {
  const docs: RemoteCacheDocumentItem[] = []
  const baseAbs = join(rootDir, REMOTE_CACHE_L1_DIR)
  let realRoot: string
  try {
    realRoot = await confineRootDir(rootDir)
  } catch {
    return docs
  }

  async function walk(relDir: string, depth: number): Promise<void> {
    if (depth > MAX_SCAN_DEPTH || docs.length >= MAX_REMOTE_DOCS) return
    const absDir = join(realRoot, relDir)
    if (!isPathInside(realRoot, absDir)) {
      skipped.push({ file: relDir, reason: '远端缓存目录越出数据目录，已跳过' })
      return
    }
    let dirLstat
    try {
      dirLstat = await lstat(absDir)
    } catch {
      return
    }
    if (dirLstat.isSymbolicLink() || !dirLstat.isDirectory()) {
      skipped.push({ file: relDir, reason: '远端缓存子目录为符号链接或非目录，已跳过' })
      return
    }
    let realDir
    try {
      realDir = await realpathInside(realRoot, absDir)
    } catch {
      skipped.push({ file: relDir, reason: '远端缓存目录越出数据目录，已跳过' })
      return
    }
    let entries
    try {
      entries = await readdir(realDir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (docs.length >= MAX_REMOTE_DOCS) break
      const childRel = posix.join(relDir, entry.name)
      if (entry.isSymbolicLink()) {
        skipped.push({ file: childRel, reason: '远端缓存目录不允许符号链接，已跳过' })
        continue
      }
      if (entry.isDirectory()) {
        await walk(childRel, depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      if (!REMOTE_DOC_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue
      const readRes = await safeReadContainedFile(rootDir, childRel, MAX_REMOTE_CACHE_FILE_BYTES)
      if (!readRes.ok) {
        if (!readRes.missing) skipped.push({ file: childRel, reason: readRes.reason })
        continue
      }
      const { data, body } = parseRemoteFrontmatter(readRes.buffer.toString('utf8'))
      if (body === '') {
        skipped.push({ file: childRel, reason: '远端缓存文档正文为空，已跳过' })
        continue
      }
      const providerLabel = (data.providerLabel || data.provider || '云端只读缓存').trim()
      const fetchedAt = (data.fetchedAt || readRes.mtimeIso).trim()
      const sourceUri = sanitizeSourceUri(data.sourceUri)
      const readOnlyVerified = parseReadOnlyVerified(data.readOnlyVerified)
      const opportunityId = typeof data.opportunityId === 'string' && data.opportunityId.trim() !== ''
        ? data.opportunityId.trim()
        : undefined
      docs.push({
        kind: 'remote-document',
        file: childRel,
        locator: '远端缓存原文',
        locatorMeta: {
          kind: 'remote-excerpt',
          file: childRel,
          provider: providerLabel,
          remoteKind: 'remote-document',
          ...(sourceUri ? { sourceUri } : {}),
          ...(fetchedAt ? { fetchedAt } : {}),
        },
        sourceCode: inferSourceCodeFromPath(childRel, 'document'),
        excerpt: firstExcerpt(body),
        verified: true,
        ...(opportunityId ? { opportunityId } : {}),
        provenanceHeader: {
          providerLabel,
          fetchedAt,
          ...(sourceUri ? { sourceUri } : {}),
          readOnlyVerified,
          untrustedExternal: true,
        },
      })
    }
  }

  const prefixCheck = await checkNoSymlinkSegments(rootDir, REMOTE_CACHE_L1_DIR)
  if (!prefixCheck.ok) {
    if (!prefixCheck.missing) skipped.push({ file: REMOTE_CACHE_L1_DIR, reason: prefixCheck.reason })
    return docs
  }
  await walk(REMOTE_CACHE_L1_DIR, 0)
  return docs
}

interface LocalOpportunityLite {
  readonly opportunityId?: unknown
  readonly amountCents?: unknown
  readonly stage?: unknown
  readonly name?: unknown
}

export async function loadRemoteCache(
  rootDir: string,
  options: {
    asOf: string
    localOpportunities?: readonly LocalOpportunityLite[]
    localModifiedAt?: string
    conflictPreference?: ConflictPreference
    precomputedConflicts?: readonly RemoteConflictRecord[]
  },
): Promise<RemoteCacheSnapshot> {
  const skipped: Array<{ file: string; reason: string }> = []
  const sources: RemoteCacheSourceSummary[] = []
  const conflicts: RemoteCacheConflictItem[] = []

  // 1. Optional 缓存/L0/来源元数据.json
  let meta: {
    sourceId: string
    providerLabel: string
    fetchedAt: string | null
    sourceUri?: string
    readOnlyVerified: boolean
  } = {
    sourceId: 'remote-l0-cache',
    providerLabel: '远端只读缓存',
    fetchedAt: null,
    readOnlyVerified: false,
  }
  let metaLoaded = false
  const metaRes = await safeReadContainedFile(rootDir, REMOTE_CACHE_L0_META, 512 * 1024)
  if (metaRes.ok) {
    try {
      const parsed: unknown = JSON.parse(metaRes.buffer.toString('utf8'))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rec = parsed as Record<string, unknown>
        if (rec.schemaVersion !== undefined && rec.schemaVersion !== 1) {
          skipped.push({ file: REMOTE_CACHE_L0_META, reason: '来源元数据.json 的 schemaVersion 不受支持（仅支持 1）' })
        } else {
          metaLoaded = true
          meta = {
            sourceId: typeof rec.sourceId === 'string' && rec.sourceId.trim() !== '' ? rec.sourceId.trim() : 'remote-l0-cache',
            providerLabel: typeof rec.providerLabel === 'string' && rec.providerLabel.trim() !== '' ? rec.providerLabel.trim() : '远端只读缓存',
            fetchedAt: typeof rec.fetchedAt === 'string' && rec.fetchedAt.trim() !== '' ? rec.fetchedAt.trim() : metaRes.mtimeIso,
            ...(sanitizeSourceUri(rec.sourceUri) ? { sourceUri: sanitizeSourceUri(rec.sourceUri) } : {}),
            readOnlyVerified: parseReadOnlyVerified(rec.readOnlyVerified),
          }
        }
      } else {
        skipped.push({ file: REMOTE_CACHE_L0_META, reason: '来源元数据.json 必须是 JSON 对象' })
      }
    } catch {
      skipped.push({ file: REMOTE_CACHE_L0_META, reason: '来源元数据.json 不是合法 JSON' })
    }
  } else if (!metaRes.missing) {
    skipped.push({ file: REMOTE_CACHE_L0_META, reason: metaRes.reason })
  }

  // 2. Optional 缓存/L0/商机表.csv
  const tableRes = await safeReadContainedFile(rootDir, REMOTE_CACHE_L0_TABLE, MAX_REMOTE_CACHE_FILE_BYTES)
  if (tableRes.ok) {
    const fetchedAt = meta.fetchedAt ?? tableRes.mtimeIso
    let parsedCsv
    try {
      parsedCsv = parseCsv(tableRes.buffer.toString('utf8'))
    } catch (error) {
      skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: `CSV 解析失败：${error instanceof Error ? error.message : String(error)}` })
      parsedCsv = null
    }

    if (parsedCsv && parsedCsv.headers.length === 0) {
      skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: '远端商机表为空或没有表头，已跳过' })
    }
    if (parsedCsv && parsedCsv.headers.length > 0) {
      const hybrid = await loadHybridIntakeConfig(rootDir)
      const activeMapping = effectiveOpportunityMapping(parsedCsv.headers, hybrid.mapping)
      const standardCols = requiredHeaders('opportunities')
      const extraMappedCols = mappedSourceColumns(activeMapping)
      const relevantHeaders = new Set<string>([...standardCols, ...extraMappedCols])
      const duplicateHeaders = parsedCsv.headers.filter((h: string, i: number, all: string[]) => all.indexOf(h) !== i && relevantHeaders.has(h))
      if (duplicateHeaders.length > 0) {
        skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: `远端商机表表头重复：${[...new Set(duplicateHeaders)].join('、')}，已整表跳过` })
        parsedCsv = null
      }
      if (parsedCsv) {
      const hasStandard = requiredHeaders('opportunities').every((c) => parsedCsv!.headers.includes(c))

      if (!hasStandard && activeMapping === null) {
        skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: '远端商机表缺少标准列且未命中 数据源映射.json' })
      } else {
        let unitBlocked = false
        if (activeMapping !== null) {
          const sampleRows: Record<string, string>[] = []
          for (const rec of parsedCsv.records) {
            if (sampleRows.length >= 3) break
            const rawFields = createNullProtoDict<string>()
            for (let i = 0; i < parsedCsv.headers.length; i += 1) rawFields[parsedCsv.headers[i]] = rec.values[i] ?? ''
            if (Object.values(rawFields).every((v) => v.trim() === '')) continue
            sampleRows.push(rawFields)
          }
          const dryRun = dryRunMappingRows(activeMapping, sampleRows)
          const alertCode = dryRun.unitAlert?.code
          if (
            !dryRun.ok
            && (alertCode === 'UNIT_MISMATCH_10000X'
              || alertCode === 'UNSUPPORTED_UNIT_MULTIPLIER'
              || alertCode === 'FOREIGN_CURRENCY_UNSUPPORTED')
          ) {
            unitBlocked = true
            skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: `单位守卫拦截：${dryRun.unitAlert!.message}` })
          }
        }

        if (!unitBlocked) {
          const swr = evaluateSourceFreshnessAndSwr(
            [{ id: meta.sourceId, plane: 'hybrid-ledger', lastSyncAt: fetchedAt, error: null }],
            { offline: false },
          ).sources[0]
          sources.push({
            id: meta.sourceId,
            providerLabel: meta.providerLabel,
            fetchedAt,
            ...(meta.sourceUri ? { sourceUri: meta.sourceUri } : {}),
            readOnlyVerified: meta.readOnlyVerified,
            state: swr?.state ?? 'fresh',
            file: REMOTE_CACHE_L0_TABLE,
          })
          const precomputed = options.precomputedConflicts
          if (Array.isArray(precomputed) && precomputed.length > 0) {
            for (const c of precomputed) {
              conflicts.push({
                id: c.id,
                dealId: c.dealId,
                dealName: c.dealName,
                selectedSide: c.selectedSide,
                localSource: c.localSource,
                remoteSource: c.remoteSource,
                deltaCents: c.deltaCents,
                conflictNote: c.conflictNote,
                compareMarkdown: c.compareMarkdown,
                remoteEvidence: {
                  kind: 'remote-table',
                  file: c.remoteFile,
                  row: c.remoteRowNumber,
                  locator: `第 ${c.remoteRowNumber} 行`,
                  locatorMeta: {
                    kind: 'remote-excerpt',
                    file: c.remoteFile,
                    provider: c.provenanceHeader.providerLabel,
                    remoteKind: 'remote-table',
                    row: c.remoteRowNumber,
                    ...(c.provenanceHeader.sourceUri ? { sourceUri: c.provenanceHeader.sourceUri } : {}),
                    ...(c.provenanceHeader.fetchedAt ? { fetchedAt: c.provenanceHeader.fetchedAt } : {}),
                  },
                  sourceCode: 'opportunities',
                  excerpt: c.remoteExcerpt.length <= 700 ? c.remoteExcerpt : `${c.remoteExcerpt.slice(0, 700)}…`,
                  verified: true,
                  provenanceHeader: c.provenanceHeader,
                },
              })
            }
          }
          const precomputedDealIds = new Set((precomputed ?? []).map((c) => c.dealId))
          const localById = new Map<string, LocalOpportunityLite>()
          for (const opp of options.localOpportunities ?? []) {
            if (opp && typeof opp.opportunityId === 'string' && opp.opportunityId !== '') {
              localById.set(opp.opportunityId, opp)
            }
          }
          const seenRemoteIds = new Set<string>()
          for (const rec of parsedCsv.records) {
            const rawFields = createNullProtoDict<string>()
            for (let i = 0; i < parsedCsv.headers.length; i += 1) rawFields[parsedCsv.headers[i]] = rec.values[i] ?? ''
            if (Object.values(rawFields).every((v) => v.trim() === '')) continue

            let id = ''
            let name = ''
            let amountCents: bigint | null = null
            let stage = ''
            if (activeMapping !== null) {
              const mapped = applyConfirmedMappingDeterministic(activeMapping, [rawFields]).rows[0]
              if (!mapped) continue
              id = mapped.id
              name = mapped.name
              amountCents = mapped.amountCents
              stage = mapped.stage
            } else {
              id = String(rawFields['商机ID'] ?? '').trim()
              name = String(rawFields['商机名称'] ?? '').trim()
              amountCents = parseAmountToBigCents(String(rawFields['金额'] ?? ''))
              stage = String(rawFields['阶段'] ?? '').trim()
            }
            if (id === '') {
              skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: `远端商机表第 ${rec.rowNumber} 行缺少商机ID，已跳过` })
              continue
            }
            if (seenRemoteIds.has(id)) {
              skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: `远端商机表第 ${rec.rowNumber} 行商机 ${id} 重复，已跳过` })
              continue
            }
            seenRemoteIds.add(id)
            if (amountCents === null) {
              skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: `远端商机表第 ${rec.rowNumber} 行商机 ${id} 金额无法解析，已跳过` })
              continue
            }

            if (!isSafeBigInt(amountCents)) {
              skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: `商机 ${id} 远端金额超出安全整数范围，已跳过` })
              continue
            }
            if (precomputedDealIds.has(id)) continue
            const local = localById.get(id)
            if (!local || typeof local.amountCents !== 'number' || !Number.isSafeInteger(local.amountCents)) continue
            const localCents = BigInt(local.amountCents)
            const localStage = String(local.stage ?? '')
            if (localCents === amountCents && localStage === stage) continue

            const localUpdatedAt = options.localModifiedAt ?? options.asOf
            const arb = arbitrateL0Conflict({
              id: `conflict-remote-${id}`,
              dealId: id,
              dealName: String(local.name ?? (name || id)),
              localSource: {
                label: '本机表格',
                amountCents: localCents,
                stage: localStage,
                updatedAt: localUpdatedAt,
              },
              remoteSource: {
                label: meta.providerLabel,
                amountCents,
                stage,
                updatedAt: fetchedAt,
                verified: meta.readOnlyVerified,
              },
              preference: options.conflictPreference ?? 'prefer-newer-verified',
            })
            if (!isSafeBigInt(arb.deltaCents)) {
              skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: `商机 ${id} 跨源金额差额超出安全整数范围，已跳过` })
              continue
            }
            const excerpt = parsedCsv.headers
              .map((h: string) => `${h}=${rawFields[h] ?? ''}`)
              .filter((part: string) => !part.endsWith('='))
              .join('；')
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
                label: meta.providerLabel,
                amountCents: Number(amountCents),
                stage,
                updatedAt: fetchedAt,
                verified: meta.readOnlyVerified,
              },
              deltaCents: Number(arb.deltaCents),
              conflictNote: arb.conflictNote,
              compareMarkdown: arb.compareMarkdown,
              remoteEvidence: {
                kind: 'remote-table',
                file: REMOTE_CACHE_L0_TABLE,
                row: rec.rowNumber,
                locator: `第 ${rec.rowNumber} 行`,
                locatorMeta: {
                  kind: 'remote-excerpt',
                  file: REMOTE_CACHE_L0_TABLE,
                  provider: meta.providerLabel,
                  remoteKind: 'remote-table',
                  row: rec.rowNumber,
                  ...(meta.sourceUri ? { sourceUri: meta.sourceUri } : {}),
                  ...(fetchedAt ? { fetchedAt } : {}),
                },
                sourceCode: 'opportunities',
                excerpt: excerpt.length <= 700 ? excerpt : `${excerpt.slice(0, 700)}…`,
                verified: true,
                provenanceHeader: {
                  providerLabel: meta.providerLabel,
                  fetchedAt,
                  ...(meta.sourceUri ? { sourceUri: meta.sourceUri } : {}),
                  readOnlyVerified: meta.readOnlyVerified,
                  untrustedExternal: true,
                },
              },
            })
          }
        }
      }
      }
    }
  } else if (!tableRes.missing) {
    skipped.push({ file: REMOTE_CACHE_L0_TABLE, reason: tableRes.reason })
  }

  // 3. Optional 缓存/L1/*.md|*.txt
  const documents = await scanRemoteL1Docs(rootDir, skipped)

  const configured = metaLoaded || sources.length > 0 || documents.length > 0
  return {
    configured,
    sources,
    conflicts,
    documents,
    skipped,
  }
}

export interface RemoteEvidenceRequest {
  readonly kind?: unknown
  readonly file?: unknown
  readonly row?: unknown
  readonly locator?: unknown
  readonly excerpt?: unknown
  readonly verified?: unknown
  readonly provenanceHeader?: {
    readonly providerLabel?: unknown
    readonly fetchedAt?: unknown
    readonly sourceUri?: unknown
    readonly cacheTag?: unknown
    readonly readOnlyVerified?: unknown
  }
}

export async function readRemoteCachedEvidence(rootDir: string, evidence: RemoteEvidenceRequest | null | undefined): Promise<Record<string, unknown>> {
  if (!evidence || typeof evidence !== 'object' || typeof evidence.file !== 'string') {
    return { ok: false, code: 'EVIDENCE_INVALID', message: '远端证据缺少来源文件' }
  }
  const file = evidence.file.trim()
  const baseProv: RemoteProvenanceHeader = {
    providerLabel: String(evidence.provenanceHeader?.providerLabel ?? '云端只读缓存'),
    fetchedAt: String(evidence.provenanceHeader?.fetchedAt ?? ''),
    ...(sanitizeSourceUri(evidence.provenanceHeader?.sourceUri) ? { sourceUri: sanitizeSourceUri(evidence.provenanceHeader?.sourceUri) } : {}),
    ...(typeof evidence.provenanceHeader?.cacheTag === 'string' && evidence.provenanceHeader.cacheTag !== ''
      ? { cacheTag: evidence.provenanceHeader.cacheTag }
      : {}),
    readOnlyVerified: parseReadOnlyVerified(evidence.provenanceHeader?.readOnlyVerified),
    untrustedExternal: true,
  }

  if (evidence.kind === 'remote-table') {
    if (!Object.hasOwn(REMOTE_CACHE_L0_DOMAIN_BY_FILE, file)) {
      return { ok: false, code: 'EVIDENCE_SOURCE_UNAVAILABLE', message: '远端表格证据必须位于 缓存/L0/ 受控表文件内' }
    }
    const readRes = await safeReadContainedFile(rootDir, file, MAX_REMOTE_CACHE_FILE_BYTES)
    if (!readRes.ok) {
      return { ok: false, code: 'EVIDENCE_SOURCE_UNAVAILABLE', message: readRes.reason }
    }
    let parsed
    try {
      parsed = parseCsv(readRes.buffer.toString('utf8'))
    } catch (error) {
      return { ok: false, code: 'EVIDENCE_SOURCE_UNAVAILABLE', message: `远端缓存表解析失败：${error instanceof Error ? error.message : String(error)}` }
    }
    const rowNumber = typeof evidence.row === 'number' && Number.isInteger(evidence.row) ? evidence.row : null
    const record = rowNumber === null ? undefined : parsed.records.find((r: { readonly rowNumber: number }) => r.rowNumber === rowNumber)
    if (!record) {
      return { ok: false, code: 'EVIDENCE_ROW_NOT_FOUND', message: `远端缓存表找不到定位行：${evidence.locator ?? '未提供'}` }
    }
    return {
      ok: true,
      kind: 'table',
      file,
      locator: evidence.locator ?? `第 ${record.rowNumber} 行`,
      excerpt: evidence.excerpt ?? '',
      verified: true,
      provenanceHeader: baseProv,
      row: {
        headers: parsed.headers,
        values: parsed.headers.map((_h: string, idx: number) => record.values[idx] ?? ''),
        rowNumber: record.rowNumber,
      },
    }
  }

  if (evidence.kind === 'remote-document') {
    if (!file.startsWith(`${REMOTE_CACHE_L1_DIR}/`)) {
      return { ok: false, code: 'EVIDENCE_SOURCE_UNAVAILABLE', message: '远端文档证据必须位于 缓存/L1/ 下' }
    }
    const readRes = await safeReadContainedFile(rootDir, file, MAX_REMOTE_CACHE_FILE_BYTES)
    if (!readRes.ok) {
      return { ok: false, code: 'EVIDENCE_SOURCE_UNAVAILABLE', message: readRes.reason }
    }
    const { data: fm, body } = parseRemoteFrontmatter(readRes.buffer.toString('utf8'))
    const { text, truncated } = truncateUtf8Bytes(body, MAX_REMOTE_EVIDENCE_BYTES)
    const fmProvider = typeof fm.providerLabel === 'string' && fm.providerLabel.trim() !== '' ? fm.providerLabel.trim() : null
    const fmFetchedAt = typeof fm.fetchedAt === 'string' && fm.fetchedAt.trim() !== '' ? fm.fetchedAt.trim() : null
    const fmUri = sanitizeSourceUri(fm.sourceUri)
    const reqProvider = typeof evidence.provenanceHeader?.providerLabel === 'string' && evidence.provenanceHeader.providerLabel.trim() !== ''
      ? evidence.provenanceHeader.providerLabel.trim()
      : null
    const reqFetchedAt = typeof evidence.provenanceHeader?.fetchedAt === 'string' && evidence.provenanceHeader.fetchedAt.trim() !== ''
      ? evidence.provenanceHeader.fetchedAt.trim()
      : null
    const resolvedProv: RemoteProvenanceHeader = {
      providerLabel: reqProvider ?? fmProvider ?? baseProv.providerLabel,
      fetchedAt: reqFetchedAt ?? fmFetchedAt ?? baseProv.fetchedAt,
      ...(baseProv.sourceUri ? { sourceUri: baseProv.sourceUri } : (fmUri ? { sourceUri: fmUri } : {})),
      ...(baseProv.cacheTag ? { cacheTag: baseProv.cacheTag } : {}),
      readOnlyVerified: evidence.provenanceHeader?.readOnlyVerified !== undefined
        ? parseReadOnlyVerified(evidence.provenanceHeader.readOnlyVerified)
        : parseReadOnlyVerified(fm.readOnlyVerified),
      untrustedExternal: true,
      ...(truncated ? { truncated: true } : {}),
    }
    return {
      ok: true,
      kind: 'document',
      file,
      locator: evidence.locator ?? '远端缓存原文',
      excerpt: evidence.excerpt ?? '',
      verified: evidence.verified !== false,
      text,
      ...(truncated ? { truncated: true } : {}),
      provenanceHeader: resolvedProv,
    }
  }

  return { ok: false, code: 'EVIDENCE_KIND_UNSUPPORTED', message: `暂不支持打开该远端证据类型：${evidence.kind ?? '未知'}` }
}
