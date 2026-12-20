// OOXML numeric cells use xsd:double lexical values, so 1.2E+6 / 1.3E-1 are valid.
// parseScaledDecimal only accepts plain decimals; percentage cells fail the table.
import { rmSync } from 'node:fs'
import { finish, loadRepo } from '../repro-helpers.ts'

const { loadTable } = await loadRepo('packages/dsh-deals-butler/src/engine/data.ts')
const { readXlsxTable } = await loadRepo('packages/dsh-deals-butler/src/engine/xlsx.ts')
const { parseMoneyToCents } = await loadRepo('packages/dsh-deals-butler/src/engine/money.ts')
const { buildXlsx, inlineRow, worksheetXml } = await loadRepo('tests/helpers/xlsx.ts')

let moneyValue = ''
let percentError = ''
try {
  const numeric = buildXlsx({ sheets: [{ name: '目标', xml: worksheetXml(inlineRow(1, ['季度', '目标金额']) + '<row r="2"><c r="A2" t="inlineStr"><is><t>2026Q4</t></is></c><c r="B2"><v>1.2E+6</v></c></row>') }] })
  const parsedNum = readXlsxTable(numeric, { sheetName: '目标' })
  moneyValue = parsedNum.records[0].values[1]
  const pct = buildXlsx({ sheets: [{ name: 'S', xml: worksheetXml(inlineRow(1, ['项目', '比例']) + '<row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c><c r="B2" s="1"><v>1.3E-1</v></c></row>') }], cellXfs: [0, 10] })
  readXlsxTable(pct, { sheetName: 'S' })
} catch (error) {
  percentError = error instanceof Error ? error.message : String(error)
}
console.log(`money cell=${JSON.stringify(moneyValue)} parse=${JSON.stringify(parseMoneyToCents(moneyValue))}`)
console.log(`percent cell error=${JSON.stringify(percentError)}`)
const parsedMoney = parseMoneyToCents(moneyValue)
const ok = parsedMoney.ok === true && parsedMoney.value === 120000000 && percentError === ''
finish(ok, `expected numeric 1.2E+6 -> 120000000 cents and 1.3E-1 percent -> 13.00%, got parse=${JSON.stringify(parsedMoney)} percentError=${JSON.stringify(percentError)}`)
