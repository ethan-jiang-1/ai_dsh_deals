import { createHash } from 'node:crypto'
import { lstat, readdir, realpath, stat } from 'node:fs/promises'
import { basename, extname, join, posix } from 'node:path'
import { enforceL1FetchCaps, resolveEntityAlias, type EntityAliasEntry } from './connector-mapping.ts'
import { parseIsoDate } from './dates.ts'
import { readSourceFile } from './ledger/context.ts'
import {
  parseReadOnlyVerified,
  REMOTE_CACHE_L1_DIR,
  sanitizeSourceUri,
  type RemoteProvenanceHeader,
} from './remote-cache-core.ts'
import { isPathInside } from './safe-path.ts'
import { createNullProtoDict, getDictEntry, hasDictEntry, setDictEntry } from './schema-boundary.ts'
import { stripYamlInlineComment } from './values.ts'

export const L1_DIR = '原始资料/L1'

export const L1_SIGNAL_RULES = Object.freeze([
  Object.freeze({ type: '竞品提及', pattern: /(竞品|友商|竞争对手|竞对)/ }),
  Object.freeze({ type: '比价', pattern: /(比价|比较[^。！？\n]{0,8}报价|两家报价|报价[^。！？\n]{0,6}比较)/ }),
  Object.freeze({ type: '关键人失联', pattern: /(离职|失联|联系不上|退信|换岗|换人)/ }),
  Object.freeze({ type: '销售承诺', pattern: /(承诺|保证|答应)/ }),
  Object.freeze({ type: '事实进展', pattern: /(完成|已提交|提交了|中标|已收到|通过评审|评审通过|验收通过|已确认)/ }),
])

const L1_EXTENSIONS = new Set(['.md', '.markdown', '.txt'])
const MAX_DEPTH = 5
const COURTESY = /(感谢|问候|礼节|致谢|祝好)/

function hashId(prefix: string, parts: readonly unknown[]): string {
  return `${prefix}-${createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 12)}`
}

function metaValue(data: Record<string, string>, names: readonly string[]): string | undefined {
  for (const name of names) {
    const key = Object.keys(data).find((item) => item.toLowerCase() === name.toLowerCase())
    if (key !== undefined && hasDictEntry(data, key)) return getDictEntry(data, key)
  }
  return undefined
}

const YAML_KEY_RE = /^[A-Za-z0-9_\u4e00-\u9fff-]+$/
const ASCII_ALNUM_RE = /[A-Za-z0-9]/

function containsWithBoundary(haystack: string, needle: string): boolean {
  if (needle === '') return false
  const needStartBoundary = ASCII_ALNUM_RE.test(needle[0])
  const needEndBoundary = ASCII_ALNUM_RE.test(needle[needle.length - 1])
  if (!needStartBoundary && !needEndBoundary) return haystack.includes(needle)
  let from = 0
  while (from <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, from)
    if (idx === -1) return false
    const beforeOk = !needStartBoundary || idx === 0 || !ASCII_ALNUM_RE.test(haystack[idx - 1])
    const afterIdx = idx + needle.length
    const afterOk = !needEndBoundary || afterIdx === haystack.length || !ASCII_ALNUM_RE.test(haystack[afterIdx])
    if (beforeOk && afterOk) return true
    from = idx + 1
  }
  return false
}

function matchFenceOpen(line: string): { char: string; len: number } | null {
  const m = /^\s*(`{3,}|~{3,})/.exec(line)
  if (!m) return null
  return { char: m[1][0], len: m[1].length }
}

function isFenceClose(line: string, fence: { char: string; len: number }): boolean {
  const re = new RegExp(`^\\s*${fence.char === '`' ? '`' : '~'}{${fence.len},}\\s*$`)
  return re.test(line)
}

const FORBIDDEN_META_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function parseFrontmatter(text: string): { data: Record<string, string>; body: string } {
  const normalized = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  if (lines[0]?.trim() !== '---') return { data: createNullProtoDict<string>(), body: normalized }
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---')
  if (end === -1) return { data: createNullProtoDict<string>(), body: normalized }
  const data = createNullProtoDict<string>()
  let mappingCount = 0
  for (let index = 1; index < end; index += 1) {
    const line = lines[index].trim()
    if (line === '' || line.startsWith('#')) continue
    const colon = line.indexOf(':')
    if (colon <= 0) return { data: createNullProtoDict<string>(), body: normalized }
    const key = line.slice(0, colon).trim()
    if (!YAML_KEY_RE.test(key)) return { data: createNullProtoDict<string>(), body: normalized }
    const afterColon = line.slice(colon + 1)
    if (afterColon !== '' && !/^\s/.test(afterColon)) return { data: createNullProtoDict<string>(), body: normalized }
    if (FORBIDDEN_META_KEYS.has(key)) continue
    const rawVal = stripYamlInlineComment(afterColon.trim())
    let value = rawVal
    if (rawVal.startsWith('"') && rawVal.endsWith('"') && rawVal.length >= 2) {
      try {
        const unescaped: unknown = JSON.parse(rawVal)
        value = typeof unescaped === 'string' ? unescaped : rawVal.slice(1, -1)
      } catch {
        value = rawVal.slice(1, -1)
      }
    } else if (rawVal.startsWith("'") && rawVal.endsWith("'") && rawVal.length >= 2) {
      value = rawVal.slice(1, -1)
    }
    setDictEntry(data, key, value)
    mappingCount += 1
  }
  if (mappingCount === 0) return { data: createNullProtoDict<string>(), body: normalized }
  return { data, body: lines.slice(end + 1).join('\n') }
}

function normalizeSourceKind(value: unknown): 'email' | 'meeting' | 'phone' | 'document' | null {
  const normalized = String(value ?? '').trim().toLowerCase()
  if (['email', 'mail', '邮件'].includes(normalized)) return 'email'
  if (['meeting', '会议', '纪要', '沟通', '拜访'].includes(normalized)) return 'meeting'
  if (['phone', 'call', '电话'].includes(normalized)) return 'phone'
  if (['document', 'doc', '文本', '文档'].includes(normalized)) return 'document'
  return null
}

function inferSourceKind(relativePath: string, title: string | null): 'email' | 'meeting' | 'phone' | 'document' {
  const text = `${basename(relativePath)} ${title ?? ''}`.toLowerCase()
  if (text.includes('邮件') || text.includes('mail') || text.includes('email')) return 'email'
  if (text.includes('电话') || text.includes('phone') || text.includes('call')) return 'phone'
  if (text.includes('纪要') || text.includes('会议') || text.includes('meeting') || text.includes('沟通') || text.includes('拜访')) return 'meeting'
  return 'document'
}

function parseSubstantive(value: unknown): '是' | '否' | null {
  const normalized = String(value ?? '').trim().toLowerCase()
  if (['true', '1', '是', 'yes'].includes(normalized)) return '是'
  if (['false', '0', '否', 'no'].includes(normalized)) return '否'
  return null
}

function interactionType(sourceKind: string): string {
  if (sourceKind === 'email') return '邮件'
  if (sourceKind === 'meeting') return '会议'
  if (sourceKind === 'phone') return '电话'
  return '文本'
}

function firstHeading(body: string): string | null {
  let fence: { char: string; len: number } | null = null
  for (const line of body.split('\n')) {
    if (fence !== null) {
      if (isFenceClose(line, fence)) fence = null
      continue
    }
    const open = matchFenceOpen(line)
    if (open !== null) {
      fence = open
      continue
    }
    const trimmed = line.trim()
    if (/^#{1,6}\s/.test(trimmed)) return trimmed.replace(/^#{1,6}\s+/, '')
  }
  return null
}

function paragraphsOf(body: string): string[] {
  const paragraphs: string[] = []
  const pushRun = (lines: string[]) => {
    const nonEmpty = lines.map((line: string) => line.trim()).filter((line: string) => line !== '')
    if (nonEmpty.length === 0) return
    if (nonEmpty.every((line: string) => /^([-*_])\1{2,}$/.test(line))) return
    if (nonEmpty.every((line: string) => /^<!--[\s\S]*-->$/.test(line))) return
    paragraphs.push(lines.join('\n').trim())
  }
  let fence: { char: string; len: number } | null = null
  let run: string[] = []
  for (const line of body.split('\n')) {
    if (fence !== null) {
      if (isFenceClose(line, fence)) fence = null
      continue
    }
    const open = matchFenceOpen(line)
    if (open !== null) {
      pushRun(run)
      run = []
      fence = open
      continue
    }
    if (line.trim() === '' || /^\s*#{1,6}\s/.test(line)) {
      pushRun(run)
      run = []
      continue
    }
    run.push(line)
  }
  pushRun(run)
  return paragraphs
}

function mapOpportunity({ opportunities, relativePath, relativeFromL1, title, data, aliases }: {
  readonly opportunities?: L1TableLike
  readonly relativePath: string
  readonly relativeFromL1: string
  readonly body: string
  readonly title: string | null
  readonly data: Record<string, string>
  readonly aliases?: readonly EntityAliasEntry[]
}): { readonly id: string; readonly error?: undefined } | { readonly error: string; readonly id?: undefined } {
  const rows = opportunities?.status === 'read' && Array.isArray(opportunities.rows) ? opportunities.rows : []
  const explicitId = metaValue(data, ['opportunityId', '商机ID', '商机'])
  if (explicitId !== undefined && explicitId.trim() !== '') {
    const id = explicitId.trim()
    const row = rows.find((item) => item.fields.id === id)
    return row === undefined ? { error: `frontmatter opportunityId 不存在：${id}` } : { id }
  }
  if (opportunities?.status !== 'read') {
    return { error: '没有读到商机表，无法归属 L1 来源' }
  }
  const search = `${basename(relativePath)} ${title ?? ''}`
  const candidates = rows.filter((row) => {
    const fields = row.fields
    if (typeof fields.id !== 'string' || fields.id === '') return false
    if (fields.customer && containsWithBoundary(search, fields.customer)) return true
    if (fields.name && containsWithBoundary(search, fields.name)) return true
    return containsWithBoundary(search, fields.id)
  })
  const uniqueCandidateIds = [...new Set(candidates.map((row) => row.fields.id))]
  if (uniqueCandidateIds.length === 1) return { id: uniqueCandidateIds[0] }
  if (uniqueCandidateIds.length > 1) {
    return { error: `匹配到多个商机（${uniqueCandidateIds.join('、')}）；可在 frontmatter 写 opportunityId` }
  }
  // Check explicit confirmed aliases strictly (never guesses ambiguous or unconfirmed entries)
  const confirmedAliases: EntityAliasEntry[] = Array.isArray(aliases)
    ? aliases.filter((a): a is EntityAliasEntry => Boolean(a?.confirmed) && typeof a?.alias === 'string' && a.alias.trim() !== '')
    : []
  if (confirmedAliases.length > 0) {
    const entities = rows.map((row) => ({ id: row.fields.id, name: row.fields.name, customer: row.fields.customer }))
    const hitIds = new Set<string>()
    for (const aliasEntry of confirmedAliases) {
      const needle = aliasEntry.alias.trim()
      if (!containsWithBoundary(search, needle)) continue
      const res = resolveEntityAlias(needle, entities, confirmedAliases)
      if (res.status === 'matched') hitIds.add(res.entityId)
      else if (res.status === 'ambiguous') {
        return { error: `别名匹配到多个商机（${res.candidates.join('、')}）；可在 frontmatter 写 opportunityId` }
      }
    }
    if (hitIds.size === 1) return { id: [...hitIds][0] }
    if (hitIds.size > 1) {
      return { error: `别名匹配到多个商机（${[...hitIds].join('、')}）；可在 frontmatter 写 opportunityId` }
    }
  }
  return { error: `无法归属到商机：文件名/标题没有客户名或商机ID（${relativeFromL1}）；可在 frontmatter 写 opportunityId` }
}

interface L1TableRowLike {
  readonly fields: Record<string, string>
}

interface L1TableLike {
  readonly status?: string
  readonly rows?: readonly L1TableRowLike[]
}

export interface L1ContractDocument {
  readonly id: string
  readonly contractId: string
  readonly date: string
  readonly sourceType: string
  readonly title: string
  readonly file: string
  readonly locator: string
  readonly excerpt: string
  readonly paragraphs: readonly string[]
  readonly origin: 'l1'
}

function mapContract(
  contracts: L1TableLike | undefined,
  relativePath: string,
  title: string,
  data: Record<string, string>,
): { readonly contractId: string } | { readonly error: string } | null {
  const rows = contracts?.status === 'read' && Array.isArray(contracts.rows) ? contracts.rows : []
  const explicitContractId = metaValue(data, ['contractId', '合同ID', '合同'])
  if (explicitContractId !== undefined && explicitContractId.trim() !== '') {
    const id = explicitContractId.trim()
    if (contracts?.status !== 'read') {
      return { error: `没有读到合同表，无法校验 frontmatter contractId：${id}` }
    }
    const row = rows.find((item) => String(item.fields.id ?? '').trim() === id)
    return row === undefined ? { error: `frontmatter contractId 不存在：${id}` } : { contractId: id }
  }
  if (contracts?.status !== 'read' || rows.length === 0) return null
  const search = `${basename(relativePath)} ${title}`
  const candidates = rows.filter((row) => {
    const fields = row.fields
    const cid = String(fields.id ?? '').trim()
    if (cid === '') return false
    const customer = String(fields.customer ?? '').trim()
    const name = String(fields.name ?? '').trim()
    if (customer !== '' && containsWithBoundary(search, customer)) return true
    if (name !== '' && containsWithBoundary(search, name)) return true
    return containsWithBoundary(search, cid)
  })
  const uniqueIds = [...new Set(candidates.map((row) => String(row.fields.id ?? '').trim()))]
  if (uniqueIds.length === 1) return { contractId: uniqueIds[0] }
  if (uniqueIds.length > 1) {
    return { error: `匹配到多个合同（${uniqueIds.join('、')}）；可在 frontmatter 写 contractId` }
  }
  return null
}

function parseExport({ text, relativePath, relativeFromL1, body: _body, opportunities, contracts, aliases, isRemote }: {
  readonly text: string
  readonly relativePath: string
  readonly relativeFromL1: string
  readonly body?: string
  readonly opportunities?: L1TableLike
  readonly contracts?: L1TableLike
  readonly aliases?: readonly EntityAliasEntry[]
  readonly isRemote?: boolean
}) {
  const normalized = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const { data, body } = parseFrontmatter(normalized)
  const fetchedAtRaw = metaValue(data, ['fetchedAt'])
  const fetchedDateFallback = isRemote && typeof fetchedAtRaw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(fetchedAtRaw.trim())
    ? fetchedAtRaw.trim().slice(0, 10)
    : undefined
  const rawDate = metaValue(data, ['date', '日期'])
    ?? /^(\d{4}-\d{2}-\d{2})/.exec(basename(relativePath))?.[1]
    ?? fetchedDateFallback
  if (typeof rawDate !== 'string' || parseIsoDate(rawDate) === null) {
    return { error: '缺少或无效的日期（frontmatter date 或文件名 YYYY-MM-DD）' }
  }
  // parseIsoDate accepts surrounding whitespace; store the canonical trimmed
  // value so every downstream string comparison sees the real date.
  const date = rawDate.trim()
  const requestedSource = metaValue(data, ['source', 'sourceType', '来源'])
  const sourceKind = requestedSource === undefined
    ? inferSourceKind(relativePath, firstHeading(body))
    : normalizeSourceKind(requestedSource)
  if (sourceKind === null) return { error: `source 不支持：${requestedSource}（可用 email/meeting/phone/document）` }
  const requestedSubstantive = metaValue(data, ['substantive', '是否实质'])
  let substantive: '是' | '否' | null
  if (requestedSubstantive === undefined) {
    substantive = sourceKind === 'email' && COURTESY.test(`${basename(relativePath)}\n${body}`) ? '否' : '是'
  } else {
    substantive = parseSubstantive(requestedSubstantive)
    if (substantive === null) return { error: `substantive 不支持：${requestedSubstantive}（可用 true/false/是/否）` }
  }
  const paragraphs = paragraphsOf(body)
  if (paragraphs.length === 0) return { error: '没有正文段落' }
  const title = metaValue(data, ['title'])?.trim() || firstHeading(body) || basename(relativePath)
  const provenanceHeader: RemoteProvenanceHeader | undefined = isRemote
    ? {
        providerLabel: metaValue(data, ['providerLabel', 'provider'])?.trim() || '云端只读缓存',
        fetchedAt: fetchedAtRaw?.trim() || date,
        ...(sanitizeSourceUri(metaValue(data, ['sourceUri'])) ? { sourceUri: sanitizeSourceUri(metaValue(data, ['sourceUri'])) } : {}),
        readOnlyVerified: parseReadOnlyVerified(metaValue(data, ['readOnlyVerified'])),
        untrustedExternal: true,
      }
    : undefined
  const explicitOppId = metaValue(data, ['opportunityId', '商机ID', '商机'])
  const explicitContractId = metaValue(data, ['contractId', '合同ID', '合同'])
  const hasExplicitOpp = explicitOppId !== undefined && explicitOppId.trim() !== ''
  const hasExplicitContract = explicitContractId !== undefined && explicitContractId.trim() !== ''
  if (hasExplicitOpp && hasExplicitContract) {
    return { error: 'frontmatter 不能同时填写 opportunityId 与 contractId；请只保留一个归属目标' }
  }
  if (hasExplicitContract) {
    const mappedContract = mapContract(contracts, relativePath, title, data)
    if (mappedContract && 'error' in mappedContract) return { error: mappedContract.error }
    if (mappedContract) {
      return { date, sourceKind, substantive, paragraphs, oppId: undefined as string | undefined, contractId: mappedContract.contractId, title, provenanceHeader }
    }
  }
  // Prefer an explicit contract ID in the filename/title (e.g. `2026-12-16-青禾食品-HT-2026-039-催款.md`)
  // before fuzzy customer-name matching onto an opportunity.
  if (!hasExplicitOpp && contracts?.status === 'read' && Array.isArray(contracts.rows)) {
    const search = `${basename(relativePath)} ${title ?? ''}`
    const explicitIdHits = [...new Set(
      contracts.rows
        .map((row: { fields: { id?: unknown } }) => String(row.fields.id ?? '').trim())
        .filter((id: string) => id !== '' && containsWithBoundary(search, id)),
    )]
    if (explicitIdHits.length === 1) {
      return { date, sourceKind, substantive, paragraphs, oppId: undefined as string | undefined, contractId: explicitIdHits[0], title, provenanceHeader }
    }
    if (explicitIdHits.length > 1) {
      return { error: `匹配到多个合同ID（${explicitIdHits.join('、')}）；可在 frontmatter 写 contractId` }
    }
  }
  const mapped = mapOpportunity({ opportunities, relativePath, relativeFromL1, body, title, data, aliases })
  if (mapped.error === undefined) {
    return { date, sourceKind, substantive, paragraphs, oppId: mapped.id, contractId: undefined as string | undefined, title, provenanceHeader }
  }
  if (!hasExplicitOpp && !String(mapped.error).startsWith('匹配到多个商机') && !String(mapped.error).startsWith('别名匹配到多个商机')) {
    const fallbackContract = mapContract(contracts, relativePath, title, data)
    if (fallbackContract && 'contractId' in fallbackContract) {
      return { date, sourceKind, substantive, paragraphs, oppId: undefined as string | undefined, contractId: fallbackContract.contractId, title, provenanceHeader }
    }
    if (fallbackContract && 'error' in fallbackContract) {
      return { error: fallbackContract.error }
    }
  }
  return { error: mapped.error }
}

interface L1FileRef {
  readonly relativePath: string
  readonly relativeFromL1: string
  readonly isRemote?: boolean
}

interface L1SkippedEntry {
  readonly file: string
  readonly kind: 'document'
  readonly reason: string
}

interface L1SourceEntry {
  readonly file: string
  readonly kind: string
  readonly bytes: number
  readonly sha256: string
  readonly modifiedAt: string
  readonly origin: 'l1'
  readonly sourceType: string
}

interface L1DerivedRow {
  readonly rowNumber: number
  readonly raw: Record<string, string>
  readonly fields: Record<string, string>
  readonly provenanceHeader?: RemoteProvenanceHeader
}

interface ParsedExportSuccess {
  readonly error?: undefined
  readonly date: string
  readonly sourceKind: 'email' | 'meeting' | 'phone' | 'document'
  readonly substantive: '是' | '否'
  readonly paragraphs: string[]
  readonly oppId: string | undefined
  readonly contractId: string | undefined
  readonly title: string
  readonly provenanceHeader?: RemoteProvenanceHeader
}

type ParsedExportResult = { readonly error: string } | ParsedExportSuccess

export interface LoadL1SourcesOptions {
  readonly opportunities?: L1TableLike
  readonly contracts?: L1TableLike
  readonly aliases?: readonly EntityAliasEntry[]
  readonly caps?: { readonly asOf: string; readonly maxDays?: number; readonly maxSegmentsPerDeal?: number; readonly maxBytesPerDeal?: number }
}

async function collectFiles(rootDir: string): Promise<{ read: L1FileRef[]; skipped: L1SkippedEntry[] }> {
  const read: L1FileRef[] = []
  const skipped: L1SkippedEntry[] = []
  let rootReal: string
  try {
    rootReal = await realpath(rootDir)
  } catch (error) {
    return { read, skipped: [{ file: L1_DIR, kind: 'document', reason: `无法解析数据目录：${error instanceof Error ? error.message : String(error)}` }] }
  }
  let dirReal: string
  try {
    dirReal = await realpath(join(rootDir, L1_DIR))
  } catch (error) {
    if (error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT') return { read, skipped }
    return { read, skipped: [{ file: L1_DIR, kind: 'document', reason: `无法读取 L1 目录：${error instanceof Error ? error.message : String(error)}` }] }
  }
  if (!isPathInside(rootReal, dirReal)) {
    return { read, skipped: [{ file: L1_DIR, kind: 'document', reason: 'L1 目录经符号链接指向数据目录之外' }] }
  }
  let info
  try {
    info = await stat(dirReal)
  } catch (error) {
    return { read, skipped: [{ file: L1_DIR, kind: 'document', reason: `无法读取 L1 目录信息：${error instanceof Error ? error.message : String(error)}` }] }
  }
  if (!info.isDirectory()) return { read, skipped: [{ file: L1_DIR, kind: 'document', reason: 'L1 路径不是文件夹' }] }

  const files: L1FileRef[] = []
  async function walk(dir: string, relativeDir: string, depth: number): Promise<void> {
    if (!isPathInside(rootReal, dir)) {
      skipped.push({
        file: relativeDir === '' ? L1_DIR : posix.join(L1_DIR, relativeDir),
        kind: 'document',
        reason: 'L1 目录越出数据目录，已跳过',
      })
      return
    }
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch (error) {
      skipped.push({
        file: relativeDir === '' ? L1_DIR : posix.join(L1_DIR, relativeDir),
        kind: 'document',
        reason: `无法读取 L1 目录：${error instanceof Error ? error.message : String(error)}`,
      })
      return
    }
    entries.sort((left, right) => left.name.localeCompare(right.name))
    for (const entry of entries) {
      const relativeFromL1 = relativeDir === '' ? entry.name : posix.join(relativeDir, entry.name)
      const relativePath = posix.join(L1_DIR, relativeFromL1)
      if (entry.isSymbolicLink()) {
        skipped.push({ file: relativePath, kind: 'document', reason: '符号链接未扫描' })
        continue
      }
      if (entry.isDirectory()) {
        if (depth >= MAX_DEPTH) skipped.push({ file: relativePath, kind: 'document', reason: 'L1 子目录层级超过限制' })
        else await walk(join(dir, entry.name), relativeFromL1, depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      const extension = extname(entry.name).toLowerCase()
      if (!L1_EXTENSIONS.has(extension)) {
        skipped.push({ file: relativePath, kind: 'document', reason: `L1 只读取 Markdown/文本导出（.md/.markdown/.txt），跳过 ${extension || '无扩展名'} 文件` })
        continue
      }
      files.push({ relativePath, relativeFromL1 })
    }
  }
  await walk(dirReal, '', 0)
  return { read: files, skipped }
}

async function collectRemoteL1Files(rootDir: string): Promise<{ read: L1FileRef[]; skipped: L1SkippedEntry[] }> {
  const read: L1FileRef[] = []
  const skipped: L1SkippedEntry[] = []
  let rootReal: string
  try {
    rootReal = await realpath(rootDir)
  } catch {
    return { read, skipped }
  }
  // Reject symlinked 缓存 or 缓存/L1 directories before scanning
  let cur = rootReal
  for (const seg of REMOTE_CACHE_L1_DIR.split('/')) {
    cur = join(cur, seg)
    if (!isPathInside(rootReal, cur)) return { read, skipped }
    try {
      const lst = await lstat(cur)
      if (lst.isSymbolicLink() || !lst.isDirectory()) {
        return { read, skipped: [{ file: REMOTE_CACHE_L1_DIR, kind: 'document', reason: '远端缓存 L1 目录包含符号链接，已拒绝' }] }
      }
    } catch (err) {
      if (err && typeof err === 'object' && (err as NodeJS.ErrnoException).code === 'ENOENT') return { read, skipped }
      return { read, skipped }
    }
  }
  const MAX_REMOTE_L1_DEPTH = 2
  const MAX_REMOTE_L1_FILES = 50
  async function walkRemote(dir: string, relDir: string, depth: number): Promise<void> {
    if (depth > MAX_REMOTE_L1_DEPTH || read.length >= MAX_REMOTE_L1_FILES) return
    if (!isPathInside(rootReal, dir)) return
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (read.length >= MAX_REMOTE_L1_FILES) break
      const relFromL1 = relDir === '' ? entry.name : posix.join(relDir, entry.name)
      const relPath = posix.join(REMOTE_CACHE_L1_DIR, relFromL1)
      if (entry.isSymbolicLink()) {
        skipped.push({ file: relPath, kind: 'document', reason: '远端缓存符号链接未扫描' })
        continue
      }
      if (entry.isDirectory()) {
        await walkRemote(join(dir, entry.name), relFromL1, depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      if (!L1_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue
      read.push({ relativePath: relPath, relativeFromL1: relFromL1, isRemote: true })
    }
  }
  await walkRemote(cur, '', 0)
  return { read, skipped }
}

/**
 * Read local, read-only L1 exports under 原始资料/L1 and optional verified remote
 * L1 caches under 缓存/L1, deriving signal / interaction rows from keyword rules.
 */
export async function loadL1Sources(rootDir: string, options: LoadL1SourcesOptions = {}) {
  const [localCollected, remoteCollected] = await Promise.all([
    collectFiles(rootDir),
    collectRemoteL1Files(rootDir),
  ])
  const collected = {
    read: [...localCollected.read, ...remoteCollected.read],
    skipped: [...localCollected.skipped, ...remoteCollected.skipped],
  }
  const opportunities = options.opportunities
  const contracts = options.contracts
  const aliases = options.aliases
  const caps = options.caps
  const sourcesRead: L1SourceEntry[] = []
  const opportunitySourcesRead: L1SourceEntry[] = []
  const contractSourcesRead: L1SourceEntry[] = []
  const skipped: L1SkippedEntry[] = [...collected.skipped]
  const signals: L1DerivedRow[] = []
  const interactions: L1DerivedRow[] = []
  const contractDocuments: L1ContractDocument[] = []
  const parsedEntries: Array<{
    file: L1FileRef
    result: Extract<Awaited<ReturnType<typeof readSourceFile>>, { ok: true }>
    parsed: ParsedExportSuccess
    byteLength: number
  }> = []
  let signalRow = 0
  let interactionRow = 0
  for (const file of collected.read) {
    const result = await readSourceFile(rootDir, file.relativePath, file.isRemote ? { preserveFrontmatter: true } : {})
    if (!result.ok) {
      skipped.push({ file: file.relativePath, kind: 'document', reason: result.reason })
      continue
    }
    let parsed: ParsedExportResult
    try {
      parsed = parseExport({
        text: result.content,
        relativePath: file.relativePath,
        relativeFromL1: file.relativeFromL1,
        opportunities,
        contracts,
        aliases,
        isRemote: file.isRemote === true,
      })
    } catch (error) {
      skipped.push({ file: file.relativePath, kind: 'document', reason: error instanceof Error ? error.message : String(error) })
      continue
    }
    if (parsed.error !== undefined) {
      skipped.push({ file: file.relativePath, kind: 'document', reason: parsed.error })
      continue
    }
    parsedEntries.push({
      file,
      result,
      parsed,
      byteLength: Buffer.byteLength(String(result.content ?? ''), 'utf8'),
    })
  }

  let activeEntries = parsedEntries
  if (caps && typeof caps === 'object' && typeof caps.asOf === 'string') {
    const byId = new Map(parsedEntries.map((entry) => [entry.file.relativePath, entry]))
    const capRes = enforceL1FetchCaps(
      parsedEntries.map((entry) => ({
        id: entry.file.relativePath,
        oppId: entry.parsed.contractId ? `contract:${entry.parsed.contractId}` : (entry.parsed.oppId ?? ''),
        date: entry.parsed.date,
        byteLength: entry.byteLength,
      })),
      caps,
    )
    activeEntries = capRes.kept.map((item) => byId.get(item.id)!).filter(Boolean)
    for (const d of capRes.dropped) {
      skipped.push({ file: d.id, kind: 'document', reason: `L1 拉取封顶跳过：${d.reason}` })
    }
  }

  for (const { file, result, parsed } of activeEntries) {
    const sourceMeta: L1SourceEntry = { ...result.meta, origin: 'l1', sourceType: parsed.sourceKind }
    sourcesRead.push(sourceMeta)
    if (typeof parsed.contractId === 'string' && parsed.contractId !== '') {
      contractSourcesRead.push(sourceMeta)
      contractDocuments.push({
        id: hashId('L1-DOC', [file.relativePath, parsed.contractId, parsed.date]),
        contractId: parsed.contractId,
        date: parsed.date,
        sourceType: parsed.sourceKind,
        title: parsed.title,
        file: file.relativePath,
        locator: '第 1 段',
        excerpt: parsed.paragraphs[0],
        paragraphs: parsed.paragraphs,
        origin: 'l1',
      })
      continue
    }
    opportunitySourcesRead.push(sourceMeta)
    const oppId = parsed.oppId ?? ''
    parsed.paragraphs.forEach((paragraph: string, index: number) => {
      const locator = `第 ${index + 1} 段`
      for (const rule of L1_SIGNAL_RULES) {
        if (!rule.pattern.test(paragraph)) continue
        signalRow += 1
        const id = hashId('L1-SIG', [file.relativePath, oppId, parsed.date, rule.type, locator, paragraph])
        signals.push({
          rowNumber: signalRow,
          raw: {},
          fields: {
            id,
            oppId,
            date: parsed.date,
            type: rule.type,
            content: paragraph,
            sourceFile: file.relativePath,
            locator,
            excerpt: paragraph,
            origin: file.isRemote ? 'remote-l1' : 'l1',
            sourceType: parsed.sourceKind,
          },
          ...(parsed.provenanceHeader ? { provenanceHeader: parsed.provenanceHeader } : {}),
        })
      }
    })
    interactionRow += 1
    interactions.push({
      rowNumber: interactionRow,
      raw: {},
      fields: {
        id: hashId('L1-INT', [file.relativePath, oppId, parsed.date]),
        oppId,
        date: parsed.date,
        type: interactionType(parsed.sourceKind),
        substantive: parsed.substantive,
        roles: '',
        summary: parsed.title,
        sourceFile: file.relativePath,
        locator: '第 1 段',
        excerpt: parsed.paragraphs[0],
        origin: file.isRemote ? 'remote-l1' : 'l1',
        sourceType: parsed.sourceKind,
      },
      ...(parsed.provenanceHeader ? { provenanceHeader: parsed.provenanceHeader } : {}),
    })
  }
  const byFile = (left: { file: string }, right: { file: string }) => left.file.localeCompare(right.file)
  const sortedOpportunityRead = opportunitySourcesRead.sort(byFile)
  const sortedContractRead = contractSourcesRead.sort(byFile)
  return {
    directory: L1_DIR,
    sources: {
      read: sourcesRead.sort(byFile),
      opportunityRead: sortedOpportunityRead,
      contractRead: sortedContractRead,
      skipped: skipped.sort(byFile),
    },
    hasOpportunityL1: sortedOpportunityRead.length > 0,
    signals,
    interactions,
    contractDocuments,
  }
}
