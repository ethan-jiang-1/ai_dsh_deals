import { createHash } from 'node:crypto'
import { readFile, realpath, stat } from 'node:fs/promises'
import { extname, relative, resolve, sep } from 'node:path'
import { SNAPSHOT_DIR } from './snapshot.js'
import { TABLE_SPECS } from './table-specs.js'

const VERIFIABLE_EXTENSIONS = new Set(['.md', '.markdown', '.txt', '.csv', '.json'])
const MAX_SOURCE_BYTES = 2 * 1024 * 1024
const INTERMEDIATE_SOURCE_FILES = new Set(Object.values(TABLE_SPECS).map((spec) => spec.file))

function clip(text, max = 700) {
  if (text.length <= max) return text
  return `${text.slice(0, max)}…`
}

/**
 * Evidence pointing at one readable contract table row. The row itself is the
 * source, so it is marked verified as soon as the table was read.
 *
 * @param {{ file: string }} table
 * @param {{ rowNumber: number, raw: Record<string, string> }} record
 * @param {{ columns?: string[] }} [options]
 */
export function tableEvidence(table, record, options = {}) {
  const headers = options.columns ?? Object.keys(record.raw)
  const excerpt = headers
    .filter((header) => record.raw[header] !== undefined)
    .map((header) => `${header}=${record.raw[header]}`)
    .filter((part) => !part.endsWith('='))
    .join('；')
  return {
    kind: 'table',
    file: table.file,
    locator: `第 ${record.rowNumber} 行`,
    excerpt: clip(excerpt || '（该行无文字内容）'),
    verified: true,
  }
}

/**
 * Evidence pointing at an original document. Verification is supplied by the
 * caller (usually a source checker).
 *
 * @param {{ file: string, locator?: string, excerpt: string, verified: boolean, reason?: string }} source
 */
export function documentEvidence(source) {
  return {
    kind: 'document',
    file: source.file,
    locator: source.locator ?? '',
    excerpt: clip(source.excerpt ?? ''),
    verified: source.verified,
    ...(source.reason === undefined ? {} : { reason: source.reason }),
  }
}

/**
 * Evidence pointing at one entry in a local weekly snapshot.
 * @param {string} snapshotFile
 * @param {string} opportunityId
 * @param {{ amountCents: number, stage: string }} entry
 */
export function snapshotEvidence(snapshotFile, opportunityId, entry) {
  return {
    kind: 'snapshot',
    file: snapshotFile,
    locator: `opportunities.${opportunityId}`,
    excerpt: `金额=${entry.amountCents} 分；阶段=${entry.stage}`,
    verified: true,
  }
}

/**
 * Check that an evidence excerpt actually occurs in the original file, without
 * allowing a table value to point outside the data folder or through a symlink.
 *
 * @param {string} rootDir
 */
export function createEvidenceChecker(rootDir) {
  const cache = new Map()
  const totals = new Map()
  const loadedSources = new Map()
  let rootPromise

  async function realRoot() {
    if (rootPromise === undefined) rootPromise = realpath(rootDir)
    return rootPromise
  }

  function record(file, verified, reason) {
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

  async function loadSource(file) {
    if (typeof file !== 'string' || file.trim() === '') return { ok: false, reason: '缺少来源文件' }
    const key = file.trim()
    if (cache.has(key)) return cache.get(key)
    const result = await (async () => {
      const target = resolve(rootDir, key)
      const root = resolve(rootDir)
      if (target !== root && !target.startsWith(`${root}${sep}`)) {
        return { ok: false, reason: '来源文件在数据目录之外' }
      }
      let real
      try {
        real = await realpath(target)
      } catch {
        return { ok: false, reason: '原文文件不存在或无法访问' }
      }
      let actualRoot
      try {
        actualRoot = await realRoot()
      } catch {
        return { ok: false, reason: '数据目录不存在' }
      }
      if (real !== actualRoot && !real.startsWith(`${actualRoot}${sep}`)) {
        return { ok: false, reason: '来源文件经符号链接指向数据目录之外' }
      }
      const relativePath = relative(actualRoot, real).split(sep).join('/')
      if (INTERMEDIATE_SOURCE_FILES.has(relativePath) || relativePath === SNAPSHOT_DIR || relativePath.startsWith(`${SNAPSHOT_DIR}/`)) {
        return { ok: false, reason: '来源文件是中间表或本地快照，不能作为原文证据' }
      }
      if (!VERIFIABLE_EXTENSIONS.has(extname(real).toLowerCase())) {
        return { ok: false, reason: `暂不能校验 ${extname(real) || '无扩展名'} 原文` }
      }
      let info
      try {
        info = await stat(real)
      } catch {
        return { ok: false, reason: '无法读取原文文件信息' }
      }
      if (!info.isFile()) return { ok: false, reason: '原文不是普通文件' }
      if (info.size > MAX_SOURCE_BYTES) return { ok: false, reason: '原文文件超过 2MB，未做摘录校验' }
      try {
        const buffer = await readFile(real)
        const meta = {
          file: key,
          kind: 'document',
          bytes: buffer.length,
          sha256: createHash('sha256').update(buffer).digest('hex'),
          modifiedAt: info.mtime.toISOString(),
        }
        loadedSources.set(key, meta)
        return { ok: true, content: buffer.toString('utf8').replace(/\r\n?/g, '\n') }
      } catch (error) {
        return { ok: false, reason: `原文读取失败：${error instanceof Error ? error.message : String(error)}` }
      }
    })()
    cache.set(key, result)
    return result
  }

  async function check({ file, excerpt }) {
    const text = typeof excerpt === 'string' ? excerpt.trim().replace(/\r\n?/g, '\n') : ''
    if (text === '') {
      record(file, false, '缺少原文摘录')
      return { verified: false, reason: '缺少原文摘录' }
    }
    const source = await loadSource(file)
    if (!source.ok) {
      record(file, false, source.reason)
      return { verified: false, reason: source.reason }
    }
    if (!source.content.includes(text)) {
      const reason = '原文摘录在当前原文文件中找不到'
      record(file, false, reason)
      return { verified: false, reason }
    }
    record(file, true)
    return { verified: true }
  }

  function summaries() {
    return [...totals.values()]
      .map((item) => ({ ...item, reasons: [...item.reasons] }))
      .sort((a, b) => a.file.localeCompare(b.file))
  }

  function sourceEntries() {
    return [...loadedSources.values()].sort((a, b) => a.file.localeCompare(b.file))
  }

  return { check, summaries, sourceEntries }
}
