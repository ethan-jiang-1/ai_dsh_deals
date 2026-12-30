/**
 * Node FS evidence construction, excerpt verification, and containment-checked
 * source reading for the `ledger` deep module.
 *
 * Uses `SNAPSHOT_DIR` from `../contract.ts` (never imports `snapshot.ts`, so
 * the module graph remains strictly acyclic).
 */
import { createHash } from 'node:crypto'
import { lstat, readFile, stat } from 'node:fs/promises'
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import {
  TABLE_MONEY_FIELD_CODES,
  inferSourceCodeFromPath,
  sourceCodeFromTableName,
  tableFieldCodeFromHeader,
  type EvidenceStructuredField,
  type SourceCode,
} from '../../i18n-codes.ts'
import {
  MAX_REMOTE_CACHE_FILE_BYTES,
  parseRemoteFrontmatter,
  REMOTE_CACHE_L0_DIR,
  REMOTE_CACHE_L1_DIR,
  type RemoteProvenanceHeader,
} from '../../remote-cache-core.ts'
import { isPathInside, realpathIfExists } from '../../safe-path.ts'
import { TABLE_SPECS, xlsxFileOf } from '../../table-specs.ts'
import { MAX_SOURCE_BYTES, SNAPSHOT_DIR, VERIFIABLE_EXTENSIONS } from '../contract.ts'
import { parseDocumentLocatorOffsets, type EvidenceLocator } from './evidence-locator.ts'

const INTERMEDIATE_SOURCE_FILES = new Set(Object.values(TABLE_SPECS).flatMap((spec) => [spec.file, xlsxFileOf(spec)]))

export interface EvidenceLike {
  readonly kind?: string
  readonly file?: string
  readonly locator?: string
  readonly locatorMeta?: EvidenceLocator
  readonly sourceCode?: SourceCode
  readonly structuredFields?: readonly EvidenceStructuredField[]
  readonly excerpt?: string
  readonly sheet?: string
  readonly row?: number
  readonly verified?: boolean
  readonly reason?: string
  readonly format?: string
  readonly columns?: readonly string[]
  readonly origin?: string
  readonly sourceType?: string
  readonly provenanceHeader?: RemoteProvenanceHeader
  readonly evidenceId?: string
}

export interface EvidenceSourceMeta {
  readonly file: string
  readonly kind: 'document'
  readonly sourceCode: SourceCode
  readonly bytes: number
  readonly sha256: string
  readonly modifiedAt: string
}

export type ReadSourceFileResult =
  | { readonly ok: false; readonly code?: string; readonly reason: string }
  | {
    readonly ok: true
    readonly file: string
    readonly relativePath: string
    readonly content: string
    readonly meta: EvidenceSourceMeta
  }

export interface EvidenceSummary {
  readonly file: string
  checks: number
  verified: number
  failed: number
  reasons: string[]
}

/**
 * Legacy-stable evidence ID hash. Deliberately hashes only the original fields
 * so adding `locatorMeta` / `sourceCode` / `structuredFields` never shifts `ev_*` IDs.
 */
export function evidenceIdOf(evidence: EvidenceLike): string {
  const parts = [
    evidence.kind,
    evidence.file,
    evidence.locator ?? '',
    evidence.excerpt ?? '',
    evidence.sheet ?? '',
    evidence.row ?? '',
  ]
  return `ev_${createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 20)}`
}

export function decorateEvidenceIds(value: unknown, seen: WeakSet<object> = new WeakSet()): void {
  if (Array.isArray(value)) {
    for (const item of value) decorateEvidenceIds(item, seen)
    return
  }
  if (value === null || typeof value !== 'object' || seen.has(value)) return
  seen.add(value)
  const record = value as Record<string, unknown>
  if (
    typeof record.kind === 'string' && typeof record.file === 'string'
    && typeof record.excerpt === 'string' && typeof record.verified === 'boolean'
  ) {
    record.evidenceId = evidenceIdOf(record as EvidenceLike)
  }
  for (const child of Object.values(record)) decorateEvidenceIds(child, seen)
}

export function clipUtf16Safe(text: string, max = 700): string {
  if (text.length <= max) return text
  let end = max
  const unit = text.charCodeAt(end - 1)
  // Never leave half of a UTF-16 surrogate pair at the truncation boundary.
  if (unit >= 0xD800 && unit <= 0xDBFF) end -= 1
  return `${text.slice(0, end)}…`
}

function clip(text: string, max = 700): string {
  return clipUtf16Safe(text, max)
}

interface EvidenceTableLike {
  readonly name?: string
  readonly file: string
  readonly format?: string
  readonly sheet?: string
  readonly headers?: readonly string[]
  readonly columnLetters?: readonly string[]
  readonly mappingApplied?: boolean
  readonly mappingColumns?: Readonly<Record<string, string | null>>
  readonly remoteProvenanceHeader?: RemoteProvenanceHeader
}

interface EvidenceRecordLike {
  readonly rowNumber: number
  readonly raw: Readonly<Record<string, string>>
  readonly fields?: Readonly<Record<string, string>>
  readonly origin?: 'local' | 'remote' | 'hybrid'
  readonly sourceFile?: string
  readonly remoteRowNumber?: number
  readonly provenanceHeader?: RemoteProvenanceHeader
}

function parseWholeYuanOrDecimalToCents(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^[0-9]{5,}$/.test(trimmed)) return null
  try {
    const cents = BigInt(trimmed) * 100n
    return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null
  } catch {
    return null
  }
}

/**
 * Evidence pointing at one readable contract table row. The row itself is the
 * source, so it is marked verified as soon as the table was read.
 */
export function tableEvidence(
  table: EvidenceTableLike,
  record: EvidenceRecordLike,
  options: { readonly columns?: readonly string[] } = {},
): {
  readonly kind: 'table' | 'remote-table'
  readonly file: string
  readonly sourceCode: SourceCode
  readonly format?: string
  readonly sheet?: string
  readonly row?: number
  readonly columns?: readonly string[]
  readonly locator: string
  readonly locatorMeta: EvidenceLocator
  readonly structuredFields?: readonly EvidenceStructuredField[]
  readonly excerpt: string
  readonly verified: boolean
  readonly provenanceHeader?: RemoteProvenanceHeader
} {
  const headers = options.columns ?? Object.keys(record.raw)
  const specMap = TABLE_SPECS as Readonly<Record<string, { readonly fields: Readonly<Record<string, string>> }>>
  const spec = table.name !== undefined && Object.hasOwn(specMap, table.name) ? specMap[table.name] : undefined
  const canonicalField = (header: string): string | undefined => spec?.fields
    ? Object.keys(spec.fields).find((key) => spec.fields[key] === header)
    : undefined
  const valueOf = (header: string): string | undefined => {
    const key = canonicalField(header)
    // When mapping is applied, calculations read record.fields. Canonical
    // excerpts must use that same source even if raw still has the pre-mapping
    // cell under a colliding standard header.
    if (table.mappingApplied && key !== undefined && record.fields) {
      return record.fields[key]
    }
    if (record.raw[header] !== undefined) return record.raw[header]
    return key !== undefined && record.fields ? record.fields[key] : undefined
  }
  const structuredFields: EvidenceStructuredField[] = []
  const excerptParts: string[] = []
  for (const header of headers) {
    const val = valueOf(header)
    if (val === undefined) continue
    const part = `${header}=${val}`
    if (part.endsWith('=')) continue
    excerptParts.push(part)
    const headerCode = tableFieldCodeFromHeader(header)
    const fieldCode = headerCode !== 'other' ? headerCode : (canonicalField(header) ?? 'other')
    const isMoney = TABLE_MONEY_FIELD_CODES.has(fieldCode) || TABLE_MONEY_FIELD_CODES.has(headerCode)
    const amountCents = isMoney ? parseWholeYuanOrDecimalToCents(val) : null
    structuredFields.push({
      key: header,
      fieldCode,
      rawValue: val,
      ...(amountCents !== null ? { amountCents, isCents: false } : {}),
    })
  }
  const excerpt = excerptParts.join('；')
  const isXlsx = table.format === 'xlsx'
  const sourceHeaderOf = (header: string): string => {
    if (Array.isArray(table.headers) && table.headers.includes(header)) return header
    const key = canonicalField(header)
    const mapped = key !== undefined && table.mappingColumns ? table.mappingColumns[key] : undefined
    return typeof mapped === 'string' && mapped !== '' ? mapped : header
  }
  const relevantHeaders = new Set<string>(headers.map(sourceHeaderOf))
  if (table.mappingApplied && table.mappingColumns && typeof table.mappingColumns === 'object') {
    for (const source of Object.values(table.mappingColumns)) {
      if (typeof source === 'string' && source !== '') relevantHeaders.add(source)
    }
  }
  const columns = isXlsx
    ? (Array.isArray(table.headers) ? table.headers : [])
        .map((header, index) => relevantHeaders.has(header) ? (table.columnLetters?.[index] ?? '') : '')
        .filter((letter) => letter !== '')
    : undefined
  const locatorMeta: EvidenceLocator = {
    kind: 'table',
    file: table.file,
    row: record.rowNumber,
    ...(table.name !== undefined ? { tableName: table.name } : {}),
    ...(isXlsx ? { format: 'xlsx' as const, ...(table.sheet !== undefined ? { sheet: table.sheet } : {}) } : { format: 'csv' as const }),
    ...(columns !== undefined && columns.length > 0 ? { columns } : {}),
  }
  const sourceCode: SourceCode = table.name !== undefined
    ? sourceCodeFromTableName(table.name)
    : inferSourceCodeFromPath(table.file, 'table')
  const effectiveFile = record.origin === 'remote' && typeof record.sourceFile === 'string'
    ? record.sourceFile
    : table.file
  const isRemoteTable = record.origin === 'remote' || effectiveFile.startsWith(`${REMOTE_CACHE_L0_DIR}/`)
  if (isRemoteTable) {
    const prov: RemoteProvenanceHeader = record.provenanceHeader ?? table.remoteProvenanceHeader ?? {
      providerLabel: '远端只读缓存',
      fetchedAt: '',
      readOnlyVerified: false,
      untrustedExternal: true,
    }
    const remoteRow = record.remoteRowNumber ?? record.rowNumber
    const remoteLocatorMeta: EvidenceLocator = {
      kind: 'remote-excerpt',
      file: effectiveFile,
      provider: prov.providerLabel,
      remoteKind: 'remote-table',
      row: remoteRow,
      ...(prov.sourceUri ? { sourceUri: prov.sourceUri } : {}),
      ...(prov.fetchedAt ? { fetchedAt: prov.fetchedAt } : {}),
    }
    return {
      kind: 'remote-table',
      file: effectiveFile,
      sourceCode,
      row: remoteRow,
      locator: `第 ${remoteRow} 行`,
      locatorMeta: remoteLocatorMeta,
      ...(structuredFields.length > 0 ? { structuredFields } : {}),
      excerpt: clip(excerpt || '（该行无文字内容）'),
      verified: true,
      provenanceHeader: prov,
    }
  }
  return {
    kind: 'table',
    file: table.file,
    sourceCode,
    ...(isXlsx ? {
      format: 'xlsx',
      sheet: table.sheet,
      row: record.rowNumber,
      ...(columns !== undefined && columns.length > 0 ? { columns } : {}),
    } : {}),
    locator: isXlsx ? `工作表「${table.sheet}」第 ${record.rowNumber} 行` : `第 ${record.rowNumber} 行`,
    locatorMeta,
    ...(structuredFields.length > 0 ? { structuredFields } : {}),
    excerpt: clip(excerpt || '（该行无文字内容）'),
    verified: true,
  }
}

/**
 * Evidence pointing at an original document. Verification is supplied by the
 * caller (usually a source checker).
 */
export function documentEvidence(source: {
  readonly file: string
  readonly locator?: string
  readonly excerpt: string
  readonly verified: boolean
  readonly reason?: string
}) {
  const offsets = parseDocumentLocatorOffsets(source.locator)
  const locatorMeta: EvidenceLocator = {
    kind: 'document',
    file: source.file,
    ...(offsets.paragraph !== undefined ? { paragraph: offsets.paragraph } : {}),
    ...(offsets.line !== undefined ? { line: offsets.line } : {}),
  }
  return {
    kind: 'document',
    file: source.file,
    sourceCode: 'document' as const,
    locator: source.locator ?? '',
    locatorMeta,
    excerpt: clip(source.excerpt ?? ''),
    verified: source.verified,
    ...(source.reason === undefined ? {} : { reason: source.reason }),
  }
}

/**
 * Evidence pointing at one entry in a local weekly snapshot.
 */
export function snapshotEvidence(
  snapshotFile: string,
  opportunityId: string,
  entry: { readonly amountCents: number; readonly stage: string },
) {
  const locatorMeta: EvidenceLocator = {
    kind: 'snapshot',
    file: snapshotFile,
    opportunityId,
  }
  const structuredFields: readonly EvidenceStructuredField[] = [
    {
      key: '金额',
      fieldCode: 'amount',
      rawValue: String(entry.amountCents),
      amountCents: entry.amountCents,
      isCents: true,
    },
    {
      key: '阶段',
      fieldCode: 'stage',
      rawValue: entry.stage,
    },
  ]
  return {
    kind: 'snapshot',
    file: snapshotFile,
    sourceCode: 'snapshot' as const,
    locator: `opportunities.${opportunityId}`,
    locatorMeta,
    structuredFields,
    excerpt: `金额=${entry.amountCents} 分；阶段=${entry.stage}`,
    verified: true,
  }
}

/**
 * Read a source file with the same data-folder containment and size checks as
 * evidence verification. Callers choose whether contract tables and local
 * snapshots are allowed; those files are never valid excerpt sources.
 */
export async function readSourceFile(
  rootDir: string,
  file: string,
  options: { readonly allowIntermediate?: boolean; readonly maxBytes?: number; readonly preserveFrontmatter?: boolean } = {},
): Promise<ReadSourceFileResult> {
  const allowIntermediate = options.allowIntermediate === true
  const maxBytes = typeof options.maxBytes === 'number' && Number.isSafeInteger(options.maxBytes) && options.maxBytes > 0
    ? options.maxBytes
    : MAX_SOURCE_BYTES
  if (typeof file !== 'string' || file.trim() === '') return { ok: false, reason: '缺少来源文件' }
  const key = file.trim()
  const root = resolve(rootDir)
  const target = resolve(root, key)
  if (!isPathInside(root, target)) {
    return { ok: false, reason: '来源文件在数据目录之外' }
  }
  const rawCandidate = isAbsolute(key) ? key : (root.endsWith(sep) ? `${root}${key}` : `${root}${sep}${key}`)
  let real
  try {
    real = await realpathIfExists(rawCandidate)
  } catch {
    return { ok: false, reason: '原文文件不存在或无法访问' }
  }
  if (real === null) {
    return { ok: false, reason: '原文文件不存在或无法访问' }
  }
  let actualRoot
  try {
    actualRoot = await realpathIfExists(root)
  } catch {
    return { ok: false, reason: '数据目录不存在' }
  }
  if (actualRoot === null) {
    return { ok: false, reason: '数据目录不存在' }
  }
  if (!isPathInside(actualRoot, real)) {
    return { ok: false, reason: '来源文件经符号链接指向数据目录之外' }
  }
  const relativePath = relative(actualRoot, real).split(sep).join('/')
  if (!allowIntermediate && (INTERMEDIATE_SOURCE_FILES.has(relativePath)
    || relativePath === SNAPSHOT_DIR
    || relativePath.startsWith(`${SNAPSHOT_DIR}/`))) {
    return { ok: false, reason: '来源文件是中间表或本地快照，不能作为原文证据' }
  }
  const isRemoteL1 = relativePath.startsWith(`${REMOTE_CACHE_L1_DIR}/`)
  if (!allowIntermediate && relativePath !== '原始资料' && !relativePath.startsWith('原始资料/') && !isRemoteL1) {
    return { ok: false, reason: '来源文件不在 原始资料/ 下，不能作为原文证据' }
  }
  if (isRemoteL1) {
    // Reject symlinks on every segment under 缓存/L1/ using normalized relative path from root.
    const segs = relative(root, target).split(sep).filter(Boolean)
    let curSeg = root
    for (const seg of segs) {
      curSeg = join(curSeg, seg)
      if (!isPathInside(root, curSeg)) return { ok: false, reason: '来源文件在数据目录之外' }
      try {
        if ((await lstat(curSeg)).isSymbolicLink()) {
          return { ok: false, reason: '远端缓存目录不允许符号链接，已拒绝' }
        }
      } catch {
        return { ok: false, reason: '原文文件不存在或无法访问' }
      }
    }
  }
  const ext = extname(real).toLowerCase()
  if (ext === '.pdf') {
    return {
      ok: false,
      code: 'EVIDENCE_KIND_UNSUPPORTED',
      reason: '暂不能校验 .pdf 原文（需 V0.2 M3 二进制解析器）',
    }
  }
  if (!VERIFIABLE_EXTENSIONS.has(ext)) {
    return { ok: false, reason: `暂不能校验 ${extname(real) || '无扩展名'} 原文` }
  }
  let info
  try {
    info = await stat(real)
  } catch {
    return { ok: false, reason: '无法读取原文文件信息' }
  }
  if (!info.isFile()) return { ok: false, reason: '原文不是普通文件' }
  const effectiveMaxBytes = isRemoteL1 ? Math.min(maxBytes, MAX_REMOTE_CACHE_FILE_BYTES) : maxBytes
  if (info.size > effectiveMaxBytes) {
    return { ok: false, reason: `原文文件超过 ${Math.max(1, Math.round(effectiveMaxBytes / 1024 / 1024))}MB，未读取` }
  }
  try {
    const buffer = await readFile(real)
    const rawUtf8 = buffer.toString('utf8').replace(/\r\n?/g, '\n')
    const content = isRemoteL1 && options.preserveFrontmatter !== true
      ? parseRemoteFrontmatter(rawUtf8).body
      : rawUtf8
    return {
      ok: true,
      file: key,
      relativePath,
      content,
      meta: {
        file: key,
        kind: 'document',
        sourceCode: 'document',
        bytes: buffer.length,
        sha256: createHash('sha256').update(buffer).digest('hex'),
        modifiedAt: info.mtime.toISOString(),
      },
    }
  } catch (error) {
    return { ok: false, reason: `原文读取失败：${error instanceof Error ? error.message : String(error)}` }
  }
}

type CachedSource =
  | { readonly ok: false; readonly code?: string; readonly reason: string }
  | { readonly ok: true; readonly content: string }

/**
 * Check that an evidence excerpt actually occurs in the original file, without
 * allowing a table value to point outside the data folder or through a symlink.
 */
export function createEvidenceChecker(rootDir: string) {
  const cache = new Map<string, CachedSource>()
  const totals = new Map<string, EvidenceSummary>()
  const loadedSources = new Map<string, EvidenceSourceMeta>()

  function record(file: string | undefined, verified: boolean, reason?: string): void {
    const key = typeof file === 'string' && file.trim() !== '' ? file : '(未提供来源文件)'
    const current = totals.get(key) ?? { file: key, checks: 0, verified: 0, failed: 0, reasons: [] }
    current.checks += 1
    if (verified) current.verified += 1
    else {
      current.failed += 1
      if (reason && !current.reasons.includes(reason)) current.reasons.push(reason)
    }
    totals.set(key, current)
  }

  async function loadSource(file: string | undefined): Promise<CachedSource> {
    if (typeof file !== 'string' || file.trim() === '') return { ok: false, reason: '缺少来源文件' }
    const key = file.trim()
    const cached = cache.get(key)
    if (cached !== undefined) return cached
    const result = await readSourceFile(rootDir, key)
    if (result.ok) {
      loadedSources.set(key, result.meta)
      const slim: CachedSource = { ok: true, content: result.content }
      cache.set(key, slim)
      return slim
    }
    cache.set(key, result)
    return result
  }

  async function inspect(
    { file, excerpt }: { readonly file?: string; readonly excerpt?: string },
    options: { readonly allowClippedPrefix?: boolean } = {},
  ): Promise<
    | { readonly verified: false; readonly code?: string; readonly reason: string; readonly content?: string }
    | { readonly verified: true; readonly content: string; readonly matchStart: number; readonly matchEnd: number; readonly reason?: undefined }
  > {
    const text = typeof excerpt === 'string' ? excerpt.trim().replace(/\r\n?/g, '\n') : ''
    const source = await loadSource(file)
    if (!source.ok) return { verified: false, ...(source.code ? { code: source.code } : {}), reason: source.reason }
    if (text === '') return { verified: false, reason: '缺少原文摘录', content: source.content }
    let matchText = text
    if (options.allowClippedPrefix === true && !source.content.includes(text) && text.endsWith('…')) {
      const prefix = text.slice(0, -1)
      if (prefix !== '' && source.content.includes(prefix)) matchText = prefix
    }
    const index = source.content.indexOf(matchText)
    if (index === -1) {
      return { verified: false, reason: '原文摘录在当前原文文件中找不到', content: source.content }
    }
    return {
      verified: true,
      content: source.content,
      matchStart: index,
      matchEnd: index + matchText.length,
    }
  }

  async function check({ file, excerpt }: { readonly file?: string; readonly excerpt?: string }): Promise<{ verified: boolean; code?: string; reason?: string }> {
    const text = typeof excerpt === 'string' ? excerpt.trim().replace(/\r\n?/g, '\n') : ''
    if (text === '') {
      record(file, false, '缺少原文摘录')
      return { verified: false, reason: '缺少原文摘录' }
    }
    const source = await loadSource(file)
    if (!source.ok) {
      record(file, false, source.reason)
      return { verified: false, ...(source.code ? { code: source.code } : {}), reason: source.reason }
    }
    if (!source.content.includes(text)) {
      const reason = '原文摘录在当前原文文件中找不到'
      record(file, false, reason)
      return { verified: false, reason }
    }
    record(file, true)
    return { verified: true }
  }

  function summaries(): EvidenceSummary[] {
    return [...totals.values()]
      .map((item) => ({ ...item, reasons: [...item.reasons] }))
      .sort((a, b) => a.file.localeCompare(b.file))
  }

  function sourceEntries(): EvidenceSourceMeta[] {
    return [...loadedSources.values()].sort((a, b) => a.file.localeCompare(b.file))
  }

  return { check, inspect, summaries, sourceEntries }
}
