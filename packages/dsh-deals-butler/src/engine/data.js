import { createHash } from 'node:crypto'
import { readFile, realpath, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { parseCsv } from './csv.js'
import { loadRules } from './rules.js'
import { isPathInside } from './safe-path.js'
import { TABLE_NAMES, TABLE_SPECS, requiredHeaders } from './table-specs.js'

const MAX_TABLE_BYTES = 5 * 1024 * 1024

function emptyTable(name, file, status, reason) {
  return { name, file, status, reason, rows: [], headers: [] }
}

/**
 * Read one contract table. Missing files and invalid headers are results, not
 * exceptions: the caller should be able to say "this file was skipped and why".
 *
 * @param {string} rootDir
 * @param {string} name
 */
export async function loadTable(rootDir, name) {
  const spec = TABLE_SPECS[name]
  if (spec === undefined) throw new Error(`未知的数据表：${name}`)
  const file = spec.file
  const absolute = join(rootDir, file)
  let info
  try {
    info = await stat(absolute)
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      return emptyTable(name, file, 'missing', '文件不存在')
    }
    return emptyTable(name, file, 'error', `无法读取文件信息：${error instanceof Error ? error.message : String(error)}`)
  }
  if (!info.isFile()) return emptyTable(name, file, 'error', '目标不是普通文件')
  if (info.size > MAX_TABLE_BYTES) return emptyTable(name, file, 'error', `文件超过 5MB，V0.1 不直接解析（实际 ${info.size} 字节）`)

  let realRoot
  let realFile
  try {
    realRoot = await realpath(rootDir)
    realFile = await realpath(absolute)
  } catch (error) {
    return emptyTable(name, file, 'error', `无法解析文件真实路径：${error instanceof Error ? error.message : String(error)}`)
  }
  if (!isPathInside(realRoot, realFile)) {
    return emptyTable(name, file, 'error', '文件经符号链接指向数据目录之外，已跳过')
  }

  let raw
  try {
    raw = await readFile(realFile, 'utf8')
  } catch (error) {
    return emptyTable(name, file, 'error', `读取失败：${error instanceof Error ? error.message : String(error)}`)
  }

  let parsed
  try {
    parsed = parseCsv(raw)
  } catch (error) {
    return emptyTable(name, file, 'error', `CSV 解析失败：${error instanceof Error ? error.message : String(error)}`)
  }

  if (parsed.headers.length === 0) return emptyTable(name, file, 'error', '文件为空或没有表头')
  const missing = requiredHeaders(name).filter((header) => !parsed.headers.includes(header))
  if (missing.length > 0) {
    return emptyTable(name, file, 'error', `缺少必需列：${missing.join('、')}`)
  }
  const duplicateHeaders = parsed.headers.filter((header, index, all) => all.indexOf(header) !== index)
  if (duplicateHeaders.length > 0) {
    return emptyTable(name, file, 'error', `表头重复：${[...new Set(duplicateHeaders)].join('、')}`)
  }

  const rows = []
  for (const record of parsed.records) {
    const rawFields = {}
    for (let index = 0; index < parsed.headers.length; index += 1) {
      rawFields[parsed.headers[index]] = record.values[index] ?? ''
    }
    if (Object.values(rawFields).every((value) => String(value).trim() === '')) continue
    const fields = {}
    for (const [canonical, header] of Object.entries(spec.fields)) {
      fields[canonical] = String(rawFields[header] ?? '').trim()
    }
    rows.push({ rowNumber: record.rowNumber, raw: rawFields, fields })
  }

  const bytes = Buffer.byteLength(raw, 'utf8')
  const sha256 = createHash('sha256').update(raw, 'utf8').digest('hex')
  return {
    name,
    file,
    status: 'read',
    rows,
    headers: parsed.headers,
    bytes,
    sha256,
    modifiedAt: info.mtime.toISOString(),
  }
}

function sourceOfTable(table) {
  if (table.status === 'read') {
    return {
      file: table.file,
      kind: 'table',
      rows: table.rows.length,
      bytes: table.bytes,
      sha256: table.sha256,
      modifiedAt: table.modifiedAt,
    }
  }
  return { file: table.file, kind: 'table', reason: table.reason }
}

/**
 * Load a set of tables plus the optional rule file.
 *
 * @param {string} rootDir
 * @param {string[]} tableNames
 */
export async function loadContext(rootDir, tableNames) {
  for (const name of tableNames) {
    if (!TABLE_NAMES.includes(name)) throw new Error(`未知的数据表：${name}`)
  }
  const tables = {}
  const read = []
  const skipped = []
  for (const name of tableNames) {
    const table = await loadTable(rootDir, name)
    tables[name] = table
    if (table.status === 'read') read.push(sourceOfTable(table))
    else skipped.push(sourceOfTable(table))
  }

  const rulesResult = await loadRules(rootDir)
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
export function addReadSource(sources, entry) {
  return { read: [...sources.read, entry], skipped: [...sources.skipped] }
}
