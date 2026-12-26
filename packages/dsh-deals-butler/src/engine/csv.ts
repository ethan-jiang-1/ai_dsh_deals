/**
 * Small RFC-4180-style CSV reader used by the deal data contract.
 *
 * The reader deliberately does not guess encodings, separators, or type
 * conversions. Callers get the raw cell text and row numbers; table-specific
 * parsing lives above this module.
 */

export class CsvError extends Error {
  /**
   * @param {string} message
   */
  constructor(message: string) {
    super(message)
    this.name = 'CsvError'
  }
}

/**
 * Parse a CSV document.
 *
 * The first non-empty record is the header. Blank records are skipped, but the
 * original record position is kept so evidence can point at the logical row
 * number (header = row 1).
 *
 * @param {string} text
 * @returns {{ headers: string[], records: { rowNumber: number, values: string[] }[] }}
 */
export function parseCsv(text: string): { headers: string[]; records: { rowNumber: number; values: string[] }[] } {
  if (typeof text !== 'string') throw new CsvError('CSV 内容必须是文本')
  let input = text
  if (input.charCodeAt(0) === 0xfeff) input = input.slice(1)

  const records: { rowNumber: number; values: string[] }[] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let recordNumber = 1
  let index = 0

  const pushRecord = () => {
    row.push(field)
    records.push({ rowNumber: recordNumber, values: row })
    recordNumber += 1
    row = []
    field = ''
  }

  while (index < input.length) {
    const char = input[index]
    if (inQuotes) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"'
          index += 2
          continue
        }
        inQuotes = false
        const next = input[index + 1]
        if (next !== undefined && next !== ',' && next !== '\r' && next !== '\n') {
          throw new CsvError(`CSV 第 ${recordNumber} 条记录闭合引号后存在非法字符：${next}`)
        }
        index += 1
        continue
      }
      field += char
      index += 1
      continue
    }

    if (char === '"') {
      if (field === '') {
        inQuotes = true
        index += 1
        continue
      }
      throw new CsvError(`CSV 第 ${recordNumber} 条记录未加引号的字段内出现裸引号`)
    }
    if (char === ',') {
      row.push(field)
      field = ''
      index += 1
      continue
    }
    if (char === '\r' || char === '\n') {
      pushRecord()
      if (char === '\r' && input[index + 1] === '\n') index += 2
      else index += 1
      continue
    }
    field += char
    index += 1
  }

  if (inQuotes) throw new CsvError(`CSV 第 ${recordNumber} 条记录存在未闭合的引号`)
  if (field !== '' || row.length > 0) pushRecord()

  const headerIndex = records.findIndex((record) => record.values.some((value) => value.trim() !== ''))
  if (headerIndex === -1) return { headers: [], records: [] }

  const headers = records[headerIndex].values.map((value) => value.trim())
  const rowOffset = records[headerIndex].rowNumber - 1
  const body: { rowNumber: number; values: string[] }[] = []
  for (const record of records.slice(headerIndex + 1)) {
    if (record.values.every((value) => value.trim() === '')) continue
    const values = record.values.length > headers.length
      ? record.values.slice(0, headers.length)
      : [...record.values, ...Array<string>(headers.length - record.values.length).fill('')]
    body.push({ rowNumber: record.rowNumber - rowOffset, values })
  }
  return { headers, records: body }
}
