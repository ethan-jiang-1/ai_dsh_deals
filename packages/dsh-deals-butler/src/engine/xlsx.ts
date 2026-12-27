import { crc32, inflateRawSync } from 'node:zlib'
import { posix } from 'node:path'
import { mulDivRound, parseScaledDecimal } from './money.ts'

const MAX_ZIP_ENTRIES = 4096
const MAX_ENTRY_UNCOMPRESSED = 16 * 1024 * 1024
const MAX_TOTAL_UNCOMPRESSED = 64 * 1024 * 1024
const BUILTIN_PERCENT_FORMATS = new Set([9, 10])
const BUILTIN_DATE_FORMATS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22,
  27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
  45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58,
])

function fail(message: string): never {
  throw new Error(message)
}

function normalizeZipName(name: string): string {
  return name.replaceAll('\\', '/').replace(/^\/+/, '')
}

function decodeXml(text: string): string {
  return String(text).replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (match, code: string) => {
    if (code === 'amp') return '&'
    if (code === 'lt') return '<'
    if (code === 'gt') return '>'
    if (code === 'quot') return '"'
    if (code === 'apos') return "'"
    if (code.startsWith('#x') || code.startsWith('#X')) {
      const value = Number.parseInt(code.slice(2), 16)
      return Number.isFinite(value) ? String.fromCodePoint(value) : match
    }
    if (code.startsWith('#')) {
      const value = Number.parseInt(code.slice(1), 10)
      return Number.isFinite(value) ? String.fromCodePoint(value) : match
    }
    return match
  })
}

function decodeXmlText(text: string): string {
  const raw = String(text)
  let out = ''
  let last = 0
  const cdataRe = /<!\[CDATA\[([\s\S]*?)\]\]>/g
  let match: RegExpExecArray | null
  while ((match = cdataRe.exec(raw)) !== null) {
    out += decodeXml(raw.slice(last, match.index)) + match[1]
    last = cdataRe.lastIndex
  }
  return out + decodeXml(raw.slice(last))
}

function parseAttrs(text: string): Record<string, string> {
  const attrs = Object.create(null) as Record<string, string>
  const re = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let match: RegExpExecArray | null
  while ((match = re.exec(text)) !== null) {
    attrs[match[1]] = decodeXml(match[2] ?? match[3] ?? '')
  }
  return attrs
}

function stripExtension(name: string): string {
  const index = name.lastIndexOf('.')
  return index === -1 ? name : name.slice(0, index)
}

function findEocd(buffer: Buffer): number {
  if (buffer.length < 22) fail('xlsx 不是有效的 ZIP 文件')
  const start = Math.max(0, buffer.length - 22 - 0xffff)
  for (let offset = buffer.length - 22; offset >= start; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) return offset
  }
  fail('xlsx 不是有效的 ZIP 文件')
}

interface ZipEntry {
  readonly name: string
  readonly flags: number
  readonly method: number
  readonly crc: number
  readonly compressedSize: number
  readonly uncompressedSize: number
  readonly localOffset: number
}

interface ZipReader {
  readonly entries: Map<string, ZipEntry>
  readonly readEntry: (name: string) => Buffer | null
}

function readZip(buffer: Buffer): ZipReader {
  const eocd = findEocd(buffer)
  const entriesOnDisk = buffer.readUInt16LE(eocd + 8)
  const totalEntries = buffer.readUInt16LE(eocd + 10)
  const centralSize = buffer.readUInt32LE(eocd + 12)
  const centralOffset = buffer.readUInt32LE(eocd + 16)
  if (entriesOnDisk !== totalEntries) fail('不支持分卷 ZIP')
  if (totalEntries === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) fail('不支持 ZIP64')
  if (totalEntries > MAX_ZIP_ENTRIES) fail('工作簿条目数量超过限制')
  if (centralOffset + centralSize > buffer.length) fail('ZIP 中央目录损坏')
  const entries = new Map<string, ZipEntry>()
  let offset = centralOffset
  let totalUncompressed = 0
  for (let index = 0; index < totalEntries; index += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) fail('ZIP 中央目录损坏')
    const flags = buffer.readUInt16LE(offset + 8)
    const method = buffer.readUInt16LE(offset + 10)
    const crc = buffer.readUInt32LE(offset + 16)
    const compressedSize = buffer.readUInt32LE(offset + 20)
    const uncompressedSize = buffer.readUInt32LE(offset + 24)
    const nameLength = buffer.readUInt16LE(offset + 28)
    const extraLength = buffer.readUInt16LE(offset + 30)
    const commentLength = buffer.readUInt16LE(offset + 32)
    const localOffset = buffer.readUInt32LE(offset + 42)
    if (offset + 46 + nameLength + extraLength + commentLength > buffer.length) fail('ZIP 中央目录损坏')
    if ((flags & 0x1) !== 0) fail('工作簿已加密，V0.1 不读取加密文件')
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) fail('不支持 ZIP64')
    if (method !== 0 && method !== 8) fail('不支持的 ZIP 压缩方式')
    if (uncompressedSize > MAX_ENTRY_UNCOMPRESSED) fail('工作簿内文件过大')
    totalUncompressed += uncompressedSize
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED) fail('工作簿解压后超过大小限制')
    const name = normalizeZipName(buffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8'))
    if (name !== '' && !name.endsWith('/')) {
      if (entries.has(name)) fail(`工作簿内出现重复 ZIP 条目：${name}`)
      entries.set(name, { name, flags, method, crc, compressedSize, uncompressedSize, localOffset })
    }
    offset += 46 + nameLength + extraLength + commentLength
  }

  function readEntry(name: string): Buffer | null {
    const entry = entries.get(normalizeZipName(name))
    if (entry === undefined) return null
    const headerOffset = entry.localOffset
    if (headerOffset + 30 > buffer.length || buffer.readUInt32LE(headerOffset) !== 0x04034b50) fail('ZIP 本地文件头损坏')
    const localFlags = buffer.readUInt16LE(headerOffset + 6)
    const localMethod = buffer.readUInt16LE(headerOffset + 8)
    const localCrc = buffer.readUInt32LE(headerOffset + 14)
    const localCompressedSize = buffer.readUInt32LE(headerOffset + 18)
    const localUncompressedSize = buffer.readUInt32LE(headerOffset + 22)
    if ((localFlags & 0x1) !== 0) fail('工作簿已加密，V0.1 不读取加密文件')
    if (localMethod !== entry.method) fail(`ZIP 本地头压缩方式与中央目录不符：${entry.name}`)
    if ((localFlags & 0x08) === 0) {
      if (localCrc !== entry.crc) fail(`ZIP 本地头 CRC32 与中央目录不符：${entry.name}`)
      if (localCompressedSize !== entry.compressedSize || localUncompressedSize !== entry.uncompressedSize) {
        fail(`ZIP 本地头大小与中央目录不符：${entry.name}`)
      }
    }
    const nameLength = buffer.readUInt16LE(headerOffset + 26)
    const extraLength = buffer.readUInt16LE(headerOffset + 28)
    const dataStart = headerOffset + 30 + nameLength + extraLength
    if (dataStart + entry.compressedSize > buffer.length) fail('ZIP 压缩数据越界')
    const compressed = buffer.subarray(dataStart, dataStart + entry.compressedSize)
    let data
    if (entry.method === 0) {
      data = Buffer.from(compressed)
    } else {
      try {
        data = inflateRawSync(compressed, { maxOutputLength: Math.max(1, entry.uncompressedSize) })
      } catch (error) {
        fail(`ZIP 解压失败：${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (data.length !== entry.uncompressedSize) fail(`ZIP 条目大小不符：${entry.name}`)
    if ((crc32(data) >>> 0) !== (entry.crc >>> 0)) fail(`ZIP 条目 CRC32 校验失败：${entry.name}`)
    return data
  }

  return { entries, readEntry }
}

function readXml(zip: ZipReader, name: string, required: true): string
function readXml(zip: ZipReader, name: string, required?: false): string | null
function readXml(zip: ZipReader, name: string, required = false): string | null {
  const buffer = zip.readEntry(name)
  if (buffer === null) {
    if (required) fail(`xlsx 缺少 ${name}`)
    return null
  }
  if (buffer.length > MAX_ENTRY_UNCOMPRESSED) fail(`${name} 过大`)
  return buffer.toString('utf8').replace(/^\uFEFF/, '')
}

function readWorkbook(zip: ZipReader) {
  const workbookXml = readXml(zip, 'xl/workbook.xml', true)
  const properties = /<(?:[A-Za-z0-9]+:)?workbookPr\b([^>]*?)\/?>/.exec(workbookXml)
  if (properties !== null) {
    const attrs = parseAttrs(properties[1])
    const date1904 = attrs.date1904?.trim().toLowerCase()
    if (date1904 === '1' || date1904 === 'true') fail('不支持 1904 日期系统')
  }
  const sheets: Array<{ name: string; relId: string; state: string }> = []
  const sheetRe = /<(?:[A-Za-z0-9]+:)?sheet\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?sheet>)/g
  let match: RegExpExecArray | null
  while ((match = sheetRe.exec(workbookXml)) !== null) {
    const attrs = parseAttrs(match[1])
    const name = attrs.name
    const relId = attrs['r:id'] ?? attrs.id
    if (typeof name !== 'string' || name === '' || typeof relId !== 'string' || relId === '') {
      fail('工作簿工作表缺少名称或关系 ID')
    }
    sheets.push({ name, relId, state: attrs.state ?? 'visible' })
  }
  if (sheets.length === 0) fail('工作簿没有工作表')
  const relsXml = readXml(zip, 'xl/_rels/workbook.xml.rels', true)
  const relationships = new Map<string, string>()
  const relRe = /<(?:[A-Za-z0-9]+:)?Relationship\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?Relationship>)/g
  while ((match = relRe.exec(relsXml)) !== null) {
    const attrs = parseAttrs(match[1])
    if (typeof attrs.Id !== 'string' || typeof attrs.Target !== 'string') continue
    if (typeof attrs.Type === 'string' && !attrs.Type.endsWith('/worksheet')) continue
    relationships.set(attrs.Id, attrs.Target)
  }
  return { sheets, relationships }
}

function resolveRelationshipTarget(target: string): string {
  const raw = target.replaceAll('\\', '/')
  const resolved = raw.startsWith('/')
    ? posix.normalize(raw.replace(/^\/+/, ''))
    : posix.normalize(posix.join('xl', raw))
  if (resolved.startsWith('..') || resolved.startsWith('/')) fail('工作簿关系指向非法路径')
  return normalizeZipName(resolved)
}

function readSharedStrings(zip: ZipReader): string[] {
  const xml = readXml(zip, 'xl/sharedStrings.xml')
  if (xml === null) return []
  const strings: string[] = []
  const siRe = /<(?:[A-Za-z0-9]+:)?si\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?si>)/g
  let match: RegExpExecArray | null
  while ((match = siRe.exec(xml)) !== null) {
    strings.push(extractTextRuns(match[2] ?? ''))
  }
  return strings
}

function classifyNumberFormat(numFmtId: number, formatCode: string | undefined): 'percent' | 'date' | 'number' {
  if (BUILTIN_PERCENT_FORMATS.has(numFmtId)) return 'percent'
  if (BUILTIN_DATE_FORMATS.has(numFmtId)) return 'date'
  if (typeof formatCode !== 'string' || formatCode === '') return 'number'
  let cleaned = ''
  let inQuotes = false
  let inBrackets = false
  for (let i = 0; i < formatCode.length; i += 1) {
    const ch = formatCode[i]
    if (ch === '\\' && i + 1 < formatCode.length) {
      i += 1
      continue
    }
    if (inQuotes) {
      if (ch === '"') inQuotes = false
      continue
    }
    if (inBrackets) {
      if (ch === ']') inBrackets = false
      continue
    }
    if (ch === '"') {
      inQuotes = true
      continue
    }
    if (ch === '[') {
      inBrackets = true
      continue
    }
    cleaned += ch
  }
  if (cleaned.includes('%')) return 'percent'
  if (/[ymdhs]/i.test(cleaned)) return 'date'
  return 'number'
}

function readStyles(zip: ZipReader): Array<'percent' | 'date' | 'number'> {
  const xml = readXml(zip, 'xl/styles.xml')
  if (xml === null) return []
  const numFmts = new Map<number, string>()
  const numFmtsBlock = /<(?:[A-Za-z0-9]+:)?numFmts\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?numFmts>/.exec(xml)
  if (numFmtsBlock !== null) {
    const numFmtRe = /<(?:[A-Za-z0-9]+:)?numFmt\b([^>]*?)\/?>/g
    let match: RegExpExecArray | null
    while ((match = numFmtRe.exec(numFmtsBlock[1])) !== null) {
      const attrs = parseAttrs(match[1])
      const id = Number.parseInt(attrs.numFmtId ?? '', 10)
      if (Number.isInteger(id)) numFmts.set(id, attrs.formatCode ?? '')
    }
  }
  const cellXfsBlock = /<(?:[A-Za-z0-9]+:)?cellXfs\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?cellXfs>/.exec(xml)
  if (cellXfsBlock === null) return []
  const styles: Array<'percent' | 'date' | 'number'> = []
  const xfRe = /<(?:[A-Za-z0-9]+:)?xf\b([^>]*?)(?:\/>|>)/g
  let match: RegExpExecArray | null
  while ((match = xfRe.exec(cellXfsBlock[1])) !== null) {
    const attrs = parseAttrs(match[1])
    const numFmtId = Number.parseInt(attrs.numFmtId ?? '0', 10)
    styles.push(classifyNumberFormat(Number.isInteger(numFmtId) ? numFmtId : 0, numFmts.get(numFmtId)))
  }
  return styles
}

function columnIndexFromLetters(letters: string): number | null {
  let value = 0
  for (const character of letters.toUpperCase()) {
    const code = character.charCodeAt(0)
    if (code < 65 || code > 90) return null
    value = value * 26 + (code - 64)
  }
  return value - 1
}

function columnLetter(index: number): string {
  let value = index + 1
  let letters = ''
  while (value > 0) {
    const remainder = (value - 1) % 26
    letters = String.fromCharCode(65 + remainder) + letters
    value = Math.floor((value - 1) / 26)
  }
  return letters
}

function parseCellReference(reference: string | undefined): { column: number; row: number } | null {
  const match = /^([A-Z]+)(\d+)$/i.exec(reference ?? '')
  if (match === null) return null
  const column = columnIndexFromLetters(match[1])
  const row = Number.parseInt(match[2], 10)
  if (column === null || !Number.isSafeInteger(row) || row < 1) return null
  return { column, row }
}

function extractElementText(xml: string, name: string): string | null {
  const match = new RegExp(`<(?:[A-Za-z0-9]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[A-Za-z0-9]+:)?${name}>`).exec(xml)
  return match === null ? null : decodeXmlText(match[1])
}

function extractTextRuns(xml: string): string {
  const withoutPhonetic = String(xml).replace(/<(?:[A-Za-z0-9]+:)?rPh\b[\s\S]*?<\/(?:[A-Za-z0-9]+:)?rPh>/g, '')
  const runs: string[] = []
  const re = /<(?:[A-Za-z0-9]+:)?t\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?t>/g
  let match: RegExpExecArray | null
  while ((match = re.exec(withoutPhonetic)) !== null) runs.push(decodeXmlText(match[1]))
  return runs.join('')
}

function excelSerialToDate(serial: number): string | null {
  if (!Number.isFinite(serial)) return null
  const days = Math.floor(serial)
  if (days < 1) return null
  // Excel's 1900 date-system bug reserves serial 60 for the non-existent
  // 1900-02-29. JS cannot represent that date; clamp to 1900-02-28 instead
  // of rejecting the whole workbook (DATA-CONTRACT: serial >= 1 is valid).
  if (days === 60) return '1900-02-28'
  const base = days < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30)
  const date = new Date(base + days * 86400000)
  if (Number.isNaN(date.getTime())) return null
  const year = date.getUTCFullYear()
  if (year < 1000 || year > 9999) return null
  return `${year}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

function percentFromNumber(raw: string, cellReference: string): string {
  const parsed = parseScaledDecimal(raw, 4)
  if (!parsed.ok) fail(`单元格 ${cellReference} 的百分比无法解析：${parsed.reason}`)
  const bps = Number(parsed.value)
  const sign = bps < 0 ? '-' : ''
  const abs = Math.abs(bps)
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}%`
}

interface XlsxReadContext {
  readonly sheet: string
  readonly sharedStrings: readonly string[]
  readonly styles: ReadonlyArray<'percent' | 'date' | 'number'>
  formulaCount: number
  readonly columns?: ReadonlySet<string>
  readonly selectColumns?: (headers: readonly string[]) => readonly string[]
}

function cellValue(cellAttrs: Record<string, string>, content: string, context: XlsxReadContext, cellReference: string): string {
  const type = cellAttrs.t ?? 'n'
  const styleIndex = Number.parseInt(cellAttrs.s ?? '0', 10)
  const style = context.styles[Number.isInteger(styleIndex) ? styleIndex : 0] ?? 'number'
  const rawValue = extractElementText(content, 'v')
  const hasFormula = /<(?:[A-Za-z0-9]+:)?f\b/.test(content)
  if (hasFormula) context.formulaCount += 1

  if (type === 'inlineStr') {
    if (hasFormula && rawValue === null) fail(`公式单元格 ${cellReference} 缺少缓存值`)
    return extractTextRuns(content)
  }
  if (type === 's') {
    if (rawValue === null || rawValue === '') fail(`单元格 ${cellReference} 缺少共享字符串索引`)
    const index = Number.parseInt(rawValue, 10)
    if (!Number.isInteger(index) || index < 0 || index >= context.sharedStrings.length) {
      fail(`单元格 ${cellReference} 的共享字符串索引无效`)
    }
    return context.sharedStrings[index]
  }
  if (type === 'b') {
    if (rawValue === '1' || rawValue === 'true') return '是'
    if (rawValue === '0' || rawValue === 'false') return '否'
    fail(`单元格 ${cellReference} 的布尔值无法解析`)
  }
  if (type === 'e') fail(`单元格 ${cellReference} 含错误值 ${rawValue ?? ''}`)
  if (type === 'str' || type === 'd') {
    if (hasFormula && rawValue === null) fail(`公式单元格 ${cellReference} 缺少缓存值`)
    return rawValue === null ? '' : rawValue
  }
  if (type !== 'n' && type !== '') fail(`单元格 ${cellReference} 的类型不支持：${type}`)
  if (rawValue === null || rawValue.trim() === '') {
    if (hasFormula) fail(`公式单元格 ${cellReference} 缺少缓存值`)
    return ''
  }
  const value = rawValue.trim()
  if (style === 'date') {
    const date = excelSerialToDate(Number(value))
    if (date === null) fail(`单元格 ${cellReference} 的日期值无法转换`)
    return date
  }
  if (style === 'percent') return percentFromNumber(value, cellReference)
  return value
}

function readWorksheet(sheetXml: string, context: XlsxReadContext) {
  if (/<(?:[A-Za-z0-9]+:)?mergeCell\b/i.test(sheetXml)) fail('工作表含合并单元格，V0.1 不读取')
  if (/<(?:[A-Za-z0-9]+:)?col\b[^>]*\bhidden\s*=\s*["'](?:1|true)["']/i.test(sheetXml)) fail('工作表含隐藏列，V0.1 不读取')
  if (/<(?:[A-Za-z0-9]+:)?row\b[^>]*\bhidden\s*=\s*["'](?:1|true)["']/i.test(sheetXml)) fail('工作表含隐藏行，V0.1 不读取')
  const sheetDataMatch = /<(?:[A-Za-z0-9]+:)?sheetData\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?sheetData>/.exec(sheetXml)
  if (sheetDataMatch === null) fail('工作表没有数据区域')
  const sheetData = sheetDataMatch[1]
  const rows = new Map<number, string>()
  const rowRe = /<(?:[A-Za-z0-9]+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?row>)/g
  let rowMatch: RegExpExecArray | null
  let lastRow = 0
  while ((rowMatch = rowRe.exec(sheetData)) !== null) {
    const rowAttrs = parseAttrs(rowMatch[1])
    if (rowAttrs.hidden === '1' || rowAttrs.hidden === 'true') fail('工作表含隐藏行，V0.1 不读取')
    const rowNumber = rowAttrs.r === undefined ? lastRow + 1 : Number.parseInt(rowAttrs.r, 10)
    if (!Number.isSafeInteger(rowNumber) || rowNumber < 1) fail('工作表行号无效')
    lastRow = rowNumber
    rows.set(rowNumber, rowMatch[2] ?? '')
  }

  function rowCells(rowNumber: number, columnFilter: ReadonlySet<number> | undefined = undefined, tolerateCellErrors = false): Map<number, string> {
    const cells = new Map<number, string>()
    const rowContent = rows.get(rowNumber) ?? ''
    const cellRe = /<(?:[A-Za-z0-9]+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?c>)/g
    let cellMatch: RegExpExecArray | null
    let lastColumn = -1
    while ((cellMatch = cellRe.exec(rowContent)) !== null) {
      const cellAttrs = parseAttrs(cellMatch[1])
      const ref = parseCellReference(cellAttrs.r)
      const column = ref === null ? lastColumn + 1 : ref.column
      lastColumn = column
      if (columnFilter !== undefined && !columnFilter.has(column)) continue
      const cellReference = cellAttrs.r ?? `${columnLetter(column)}${rowNumber}`
      const content = cellMatch[2] ?? ''
      try {
        cells.set(column, cellValue(cellAttrs, content, context, cellReference))
      } catch (error) {
        if (!tolerateCellErrors) throw error
      }
    }
    return cells
  }

  if (!rows.has(1)) fail('工作表第一行必须是表头')
  const headerRow = rowCells(1, undefined, true)
  const selectedColumns = context.selectColumns === undefined ? context.columns : new Set(context.selectColumns(
    [...headerRow.entries()].sort((left, right) => left[0] - right[0]).map(([, name]) => name.trim()).filter(Boolean),
  ))
  const headers: Array<{ name: string; column: number; letter: string }> = []
  for (const [column, name] of [...headerRow.entries()].sort((left, right) => left[0] - right[0])) {
    if (typeof name === 'string' && name.trim() !== '') {
      const headerName = name.trim()
      if (selectedColumns === undefined || selectedColumns.has(headerName)) {
        headers.push({ name: headerName, column, letter: columnLetter(column) })
      }
    }
  }
  if (headers.length === 0) fail('工作表第一行没有表头')
  const headerColumns = new Set<number>(headers.map((header) => header.column))
  const records: Array<{ rowNumber: number; values: string[] }> = []
  for (const rowNumber of [...rows.keys()].filter((number) => number > 1).sort((left, right) => left - right)) {
    const cells = rowCells(rowNumber, headerColumns)
    const values = headers.map((header) => cells.get(header.column) ?? '')
    if (values.every((value) => String(value).trim() === '')) continue
    records.push({ rowNumber, values })
  }
  const warnings = context.formulaCount > 0
    ? [`工作表含 ${context.formulaCount} 个公式单元格，按缓存值读取，未重算`]
    : []
  return {
    format: 'xlsx',
    sheet: context.sheet,
    headers: headers.map((header) => header.name),
    columnLetters: headers.map((header) => header.letter),
    records,
    warnings,
  }
}

export interface ReadXlsxTableOptions {
  readonly sheetName?: string
  readonly columns?: readonly string[]
  readonly selectColumns?: (headers: readonly string[]) => readonly string[]
}

export function readXlsxTable(buffer: Buffer, options: ReadXlsxTableOptions = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) fail('xlsx 文件为空')
  const zip = readZip(buffer)
  const workbook = readWorkbook(zip)
  const sheetName = options.sheetName ?? stripExtension('sheet')
  let sheet = workbook.sheets.find((item) => item.name === sheetName)
  if (sheet === undefined && workbook.sheets.length === 1) sheet = workbook.sheets[0]
  if (sheet === undefined) {
    fail(`工作簿里没有名为「${sheetName}」的工作表（现有：${workbook.sheets.map((item) => item.name).join('、')}）`)
  }
  if (sheet.state === 'hidden' || sheet.state === 'veryHidden') fail(`工作表「${sheet.name}」是隐藏表，V0.1 不读取`)
  const target = workbook.relationships.get(sheet.relId)
  if (typeof target !== 'string') fail(`工作表「${sheet.name}」缺少关系目标`)
  const sheetXml = readXml(zip, resolveRelationshipTarget(target), true)
  const sharedStrings = readSharedStrings(zip)
  const styles = readStyles(zip)
  const context: XlsxReadContext = {
    sheet: sheet.name,
    sharedStrings,
    styles,
    formulaCount: 0,
    ...(Array.isArray(options.columns) ? { columns: new Set(options.columns) } : {}),
    ...(options.selectColumns === undefined ? {} : { selectColumns: options.selectColumns }),
  }
  return readWorksheet(sheetXml, context)
}

/**
 * Derive the sheet name the contract expects from a table's CSV path.
 */
export function sheetNameFromCsvPath(file: string): string {
  const base = file.split('/').at(-1) ?? file
  return stripExtension(base)
}
