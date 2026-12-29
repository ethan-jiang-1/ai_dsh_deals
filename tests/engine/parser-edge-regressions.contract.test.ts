import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { buildXlsx, inlineRow, makeZip, worksheetXml } from '../../tools/test/xlsx-builder.ts'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { loadL1Sources } from '../../packages/dsh-deals-butler/src/engine/l1.ts'
import { readXlsxTable } from '../../packages/dsh-deals-butler/src/engine/xlsx.ts'
import { parseMoneyToCents, parsePercentToBps } from '../../packages/dsh-deals-butler/src/engine/money.ts'

function tempDir(prefix: string) {
  const root = mkdtempSync(join(tmpdir(), prefix))
  return { root, dir: join(root, 'data') }
}
function write(root: string, rel: string, content: string | Buffer) {
  const target = join(root, rel)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
}
function xmlEscape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}
function buildWithShared(sharedXml: string, sheetRows: string, sheetName = 'Sheet1') {
  const workbook = `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`
  const rels = '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
  const styles = '<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>'
  const types = '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>'
  const rootRels = '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
  return makeZip([
    { name: '[Content_Types].xml', data: types }, { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbook }, { name: 'xl/_rels/workbook.xml.rels', data: rels },
    { name: 'xl/styles.xml', data: styles }, { name: 'xl/sharedStrings.xml', data: sharedXml },
    { name: 'xl/worksheets/sheet1.xml', data: worksheetXml(sheetRows) },
  ])
}

test('BUG-030 a self-closing empty shared string keeps later string indexes aligned', async () => {
  const shared = `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="10" uniqueCount="10"><si/><si><t>占位</t></si><si><t>季度</t></si><si><t>季度</t></si><si><t>目标金额</t></si><si><t>目标金额</t></si><si><t>2026Q4</t></si><si><t>9999</t></si><si><t>100</t></si><si><t>8888</t></si></sst>`
  const sheet = `<row r="1"><c r="A1" t="s"><v>2</v></c><c r="B1" t="s"><v>4</v></c></row><row r="2"><c r="A2" t="s"><v>6</v></c><c r="B2" t="s"><v>8</v></c></row>`
  const { root, dir } = tempDir('deals-hunt-030-')
  try {
    write(dir, '销售/目标.xlsx', buildWithShared(shared, sheet, '目标'))
    const table = await loadTable(dir, 'targets')
    assert.equal(table.status, 'read')
    assert.equal(table.rows[0].fields.quarter, '2026Q4')
    assert.equal(table.rows[0].fields.target, '100')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('BUG-031 xlsx percentage rounding matches the CSV percent parser (single rounding)', () => {
  const xml = inlineRow(1, ['项目', '比例']) + '<row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c><c r="B2" s="1"><v>0.0950499999</v></c></row>'
  const parsed = readXlsxTable(buildXlsx({ sheets: [{ name: 'S', xml: worksheetXml(xml) }], cellXfs: [0, 10] }), { sheetName: 'S' })
  const cell = parsed.records[0].values[1]
  assert.equal(cell, '9.50%')
  assert.deepEqual(parsePercentToBps(cell), parsePercentToBps('9.50499999%'))
})

test('BUG-032 xlsx numeric cells accept valid scientific notation', () => {
  const numeric = buildXlsx({ sheets: [{ name: '目标', xml: worksheetXml(inlineRow(1, ['季度', '目标金额']) + '<row r="2"><c r="A2" t="inlineStr"><is><t>2026Q4</t></is></c><c r="B2"><v>1.2E+6</v></c></row>') }] })
  const parsed = readXlsxTable(numeric, { sheetName: '目标' })
  assert.equal(parseMoneyToCents(parsed.records[0].values[1]).value, 120000000)
  const pct = buildXlsx({ sheets: [{ name: 'S', xml: worksheetXml(inlineRow(1, ['项目', '比例']) + '<row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c><c r="B2" s="1"><v>1.3E-1</v></c></row>') }], cellXfs: [0, 10] })
  assert.equal(readXlsxTable(pct, { sheetName: 'S' }).records[0].values[1], '13.00%')
})

test('BUG-033 an error in an empty-header extra column does not reject the header row or whole table', async () => {
  const header = '<row r="1"><c r="A1" t="inlineStr"><is><t>季度</t></is></c><c r="B1" t="inlineStr"><is><t>目标金额</t></is></c><c r="C1" t="e"><v>#N/A</v></c></row>'
  const buffer = buildXlsx({ sheets: [{ name: '目标', xml: worksheetXml(header + inlineRow(2, ['2026Q4', '100'])) }] })
  const { root, dir } = tempDir('deals-hunt-033-')
  try {
    write(dir, '销售/目标.xlsx', buffer)
    const table = await loadTable(dir, 'targets')
    assert.equal(table.status, 'read')
    assert.equal(table.rows[0].fields.target, '100')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('BUG-034 a dangling same-name xlsx symlink blocks CSV fallback', async () => {
  const { root, dir } = tempDir('deals-hunt-034-')
  try {
    write(dir, '销售/目标.csv', '季度,目标金额\n2026Q4,100\n')
    symlinkSync('missing.xlsx', join(dir, '销售', '目标.xlsx'))
    const table = await loadTable(dir, 'targets')
    assert.equal(table.status, 'error')
    assert.equal(table.file, '销售/目标.xlsx')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('BUG-035 L1 does not silently disappear dot/tilde-prefixed markdown files', async () => {
  const { root, dir } = tempDir('deals-hunt-035-')
  try {
    write(dir, '销售/商机表.csv', '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\nOPP-A,项目甲,客户甲,1000000,方案报价,2026-12-30,是,是\n')
    write(dir, '原始资料/L1/.2026-12-01-客户甲-沟通.md', '# 沟通\n\n客户提到竞品已经进入。\n')
    const opportunities = await loadTable(dir, 'opportunities')
    const l1 = await loadL1Sources(dir, { opportunities })
    const all = [...l1.sources.read, ...l1.sources.skipped].map((item: any) => item.file)
    assert.equal(all.some((f: string) => f.includes('.2026-12-01-客户甲-沟通.md')), true)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('BUG-036 xlsx CDATA text is not entity-decoded a second time', () => {
  const xml = '<row r="1"><c r="A1" t="inlineStr"><is><t>项目</t></is></c></row>'
    + '<row r="2"><c r="A2" t="inlineStr"><is><t><![CDATA[A &amp; B]]></t></is></c></row>'
  const parsed = readXlsxTable(buildXlsx({ sheets: [{ name: 'S', xml: worksheetXml(xml) }] }), { sheetName: 'S' })
  assert.equal(parsed.records[0].values[0], 'A &amp; B')
})

test('BUG-037 L1 frontmatter accepts a YAML inline comment after a value', async () => {
  const { root, dir } = tempDir('deals-hunt-037-')
  try {
    write(dir, '销售/商机表.csv', '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\nOPP-A,项目甲,客户甲,1000000,方案报价,2026-12-30,是,是\n')
    write(dir, '原始资料/L1/2026-12-01-客户甲-邮件.md', ['---', 'source: email # 来源类型', 'date: 2026-12-01', 'opportunityId: OPP-A', 'substantive: true', '---', '# 跟进', '', '客户提到竞品已经进入。', ''].join('\n'))
    const opportunities = await loadTable(dir, 'opportunities')
    const l1 = await loadL1Sources(dir, { opportunities })
    assert.equal(l1.sources.read.length, 1)
    assert.equal(l1.sources.skipped.length, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
