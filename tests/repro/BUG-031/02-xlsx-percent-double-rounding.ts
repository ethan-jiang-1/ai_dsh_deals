// A percentage cell is rounded to 6 decimals, then divided by 100 and rounded
// again to basis points. Double rounding changes 9.50499999% from 950 to 951 bp.
import { rmSync } from 'node:fs'
import { buildXlsxWithSharedXml, finish, loadRepo, tempData } from '../repro-helpers.ts'

const { readXlsxTable } = await loadRepo('packages/dsh-deals-butler/src/engine/xlsx.ts')
const { parsePercentToBps } = await loadRepo('packages/dsh-deals-butler/src/engine/money.ts')
const { buildXlsx, inlineRow, worksheetXml } = await loadRepo('tests/helpers/xlsx.ts')

const xml = inlineRow(1, ['项目', '比例']) + '<row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c><c r="B2" s="1"><v>0.0950499999</v></c></row>'
const buffer = buildXlsx({ sheets: [{ name: 'S', xml: worksheetXml(xml) }], cellXfs: [0, 10] })
const parsed = readXlsxTable(buffer, { sheetName: 'S' })
const cellText = parsed.records[0].values[1]
const xlsxBps = parsePercentToBps(cellText)
const csvBps = parsePercentToBps('9.50499999%')
console.log(`xlsx cell=${JSON.stringify(cellText)} bps=${JSON.stringify(xlsxBps)}; same value as CSV bps=${JSON.stringify(csvBps)}`)
// 0.0950499999 * 10000 = 950.499999 bp -> half-away-from-zero -> 950 bp -> "9.50%".
const ok = cellText === '9.50%' && JSON.stringify(xlsxBps) === JSON.stringify(csvBps)
finish(ok, `expected 9.50% (950 bp) from 0.0950499999, got ${JSON.stringify(cellText)}`)
