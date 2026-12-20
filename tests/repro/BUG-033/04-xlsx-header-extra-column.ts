// Regression of BUG-007 in the header row: readWorksheet calls rowCells(1)
// without a column filter, so an error value in an empty/extra header column
// still throws before the header can be filtered (DATA-CONTRACT: 额外列/空表头列
// 中的错误值、公式或日期单元格不参与校验).
import { rmSync } from 'node:fs'
import { finish, loadRepo, tempData, writeDataFile } from '../repro-helpers.ts'

const { loadTable } = await loadRepo('packages/dsh-deals-butler/src/engine/data.ts')
let buildXlsxFn, worksheetXmlFn, inlineRowFn
{
  const helper = await loadRepo('tests/helpers/xlsx.ts')
  buildXlsxFn = helper.buildXlsx
  worksheetXmlFn = helper.worksheetXml
  inlineRowFn = helper.inlineRow
}

const header = '<row r="1"><c r="A1" t="inlineStr"><is><t>季度</t></is></c><c r="B1" t="inlineStr"><is><t>目标金额</t></is></c><c r="C1" t="e"><v>#N/A</v></c></row>'
const buffer = buildXlsxFn({ sheets: [{ name: '目标', xml: worksheetXmlFn(header + inlineRowFn(2, ['2026Q4', '100'])) }] })
const root = tempData('hunt-04-')
try {
  writeDataFile(root, '销售/目标.xlsx', buffer)
  const table = await loadTable(root, 'targets')
  console.log(`status=${table.status} reason=${table.reason ?? ''} target=${JSON.stringify(table.rows?.[0]?.fields?.target)}`)
  // C1 is an empty-header column (its null header would be ignored); the row is valid.
  const ok = table.status === 'read' && table.rows?.[0]?.fields?.target === '100'
  finish(ok, `expected status read / target "100" with an error value in the empty-header column C1, got ${table.status}: ${table.reason ?? ''}`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
