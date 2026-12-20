// Valid OOXML: a shared string table may contain a self-closing empty <si/>.
// The reader skips it, shifting every later shared-string index by one.
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { buildXlsxWithSharedXml, finish, loadRepo, tempData, writeDataFile } from '../repro-helpers.ts'

const { loadTable } = await loadRepo('packages/dsh-deals-butler/src/engine/data.ts')

const shared = `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="10" uniqueCount="10"><si/><si><t>占位</t></si><si><t>季度</t></si><si><t>季度</t></si><si><t>目标金额</t></si><si><t>目标金额</t></si><si><t>2026Q4</t></si><si><t>9999</t></si><si><t>100</t></si><si><t>8888</t></si></sst>`
const sheet = `<row r="1"><c r="A1" t="s"><v>2</v></c><c r="B1" t="s"><v>4</v></c></row><row r="2"><c r="A2" t="s"><v>6</v></c><c r="B2" t="s"><v>8</v></c></row>`
const root = tempData('hunt-01-')
try {
  writeDataFile(root, '销售/目标.xlsx', await buildXlsxWithSharedXml(shared, sheet, '目标'))
  const table = await loadTable(root, 'targets')
  const row = table.rows?.[0]
  console.log(`table.status=${table.status} reason=${table.reason ?? ''}`)
  console.log(`quarter=${JSON.stringify(row?.fields?.quarter)} target=${JSON.stringify(row?.fields?.target)}`)
  // Excel/XML semantics: A2 uses shared string 6 ("2026Q4"), B2 uses 8 ("100").
  const ok = table.status === 'read' && row?.fields?.quarter === '2026Q4' && row?.fields?.target === '100'
  finish(ok, `expected target "100", got ${JSON.stringify(row?.fields?.target)} (and quarter ${JSON.stringify(row?.fields?.quarter)})`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
