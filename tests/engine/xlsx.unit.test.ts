import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCsv } from '../../packages/dsh-deals-butler/src/engine/csv.ts'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { readOriginalEvidence } from '../../packages/dsh-deals-butler/src/engine/evidence-view.ts'
import { runScan } from '../../packages/dsh-deals-butler/src/engine/scan.ts'
import { sheetNameOf, TABLE_SPECS, xlsxFileOf } from '../../packages/dsh-deals-butler/src/engine/table-specs.ts'
import { readXlsxTable } from '../../packages/dsh-deals-butler/src/engine/xlsx.ts'
import { buildXlsx, inlineRow, makeZip, worksheetXml } from '../../tools/test/xlsx-builder.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const AS_OF = '2026-12-17'

function sharedCell(reference: any, index: any) {
  return `<c r="${reference}" t="s"><v>${index}</v></c>`
}

function smallWorkbook(buffer: any, sheetName: any) {
  return readXlsxTable(buffer, { sheetName })
}

test('xlsx reader converts shared/inline strings, numbers, booleans, dates, percents and formula caches', () => {
  const headers = ['商机ID', '金额', '是否', '日期', '比例', '公式']
  const headerRow = `<row r="1">${headers.map((_header, index) => sharedCell(`${String.fromCharCode(65 + index)}1`, index)).join('')}</row>`
  const dataRow = `<row r="2">
    <c r="A2" t="inlineStr"><is><t>OPP-1</t></is></c>
    <c r="B2"><v>123.45</v></c>
    <c r="C2" t="b"><v>1</v></c>
    <c r="D2" s="1"><v>25569</v></c>
    <c r="E2" s="2"><v>0.095</v></c>
    <c r="F2"><f>B2*2</f><v>246.9</v></c>
    <c r="G2"><v>999</v></c>
  </row>`
  const buffer = buildXlsx({
    sheets: [{ name: '数据', xml: worksheetXml(headerRow + dataRow) }],
    sharedStrings: headers,
    cellXfs: [0, 14, 10],
  })
  const parsed = smallWorkbook(buffer, '数据')
  assert.deepEqual(parsed.headers, headers)
  assert.deepEqual(parsed.columnLetters, ['A', 'B', 'C', 'D', 'E', 'F'])
  assert.equal(parsed.records.length, 1)
  assert.equal(parsed.records[0].rowNumber, 2)
  assert.deepEqual(parsed.records[0].values, ['OPP-1', '123.45', '是', '1970-01-01', '9.50%', '246.9'])
  assert.match(parsed.warnings.join(' '), /公式单元格/)
})

test('xlsx reader selects a named sheet, falls back for a single-sheet workbook, and rejects hidden sheets', () => {
  const multi = buildXlsx({
    sheets: [
      { name: '目标', xml: worksheetXml(inlineRow(1, ['ours'])) },
      { name: '其他', xml: worksheetXml(inlineRow(1, ['other'])) },
    ],
  })
  assert.equal(smallWorkbook(multi, '目标').headers[0], 'ours')
  assert.equal(smallWorkbook(multi, '其他').headers[0], 'other')
  assert.throws(() => smallWorkbook(multi, '不存在'), /没有名为/)

  const single = buildXlsx({ sheets: [{ name: 'Sheet1', xml: worksheetXml(inlineRow(1, ['only'])) }] })
  assert.equal(smallWorkbook(single, '目标').headers[0], 'only')

  const hidden = buildXlsx({
    sheets: [{ name: '目标', state: 'hidden', xml: worksheetXml(inlineRow(1, ['hidden'])) }],
  })
  assert.throws(() => smallWorkbook(hidden, '目标'), /隐藏表/)
})

test('xlsx reader rejects unsupported workbook features instead of guessing', () => {
  const rows = inlineRow(1, ['A', 'B']) + inlineRow(2, ['1', '2'])
  const merged = buildXlsx({
    sheets: [{ name: '目标', xml: worksheetXml(rows, { suffix: '<mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells>' }) }],
  })
  assert.throws(() => smallWorkbook(merged, '目标'), /合并单元格/)

  const hiddenRow = buildXlsx({
    sheets: [{ name: '目标', xml: worksheetXml('<row r="1" hidden="1"><c r="A1" t="inlineStr"><is><t>A</t></is></c></row>') }],
  })
  assert.throws(() => smallWorkbook(hiddenRow, '目标'), /隐藏行/)

  const hiddenColumn = buildXlsx({
    sheets: [{ name: '目标', xml: worksheetXml(rows, { prefix: '<cols><col min="1" max="1" hidden="1"/></cols>' }) }],
  })
  assert.throws(() => smallWorkbook(hiddenColumn, '目标'), /隐藏列/)

  const formulaWithoutCache = buildXlsx({
    sheets: [{
      name: '目标',
      xml: worksheetXml(`<row r="1"><c r="A1" t="inlineStr"><is><t>金额</t></is></c></row><row r="2"><c r="A2"><f>1+2</f></c></row>`),
    }],
  })
  assert.throws(() => smallWorkbook(formulaWithoutCache, '目标'), /缺少缓存值/)

  const errorCell = buildXlsx({
    sheets: [{
      name: '目标',
      xml: worksheetXml(`<row r="1"><c r="A1" t="inlineStr"><is><t>金额</t></is></c></row><row r="2"><c r="A2" t="e"><v>#DIV/0!</v></c></row>`),
    }],
  })
  assert.throws(() => smallWorkbook(errorCell, '目标'), /错误值/)

  const date1904 = buildXlsx({
    sheets: [{ name: '目标', xml: worksheetXml(rows) }],
    date1904: true,
  })
  assert.throws(() => smallWorkbook(date1904, '目标'), /1904/)

  const headerMissing = buildXlsx({
    sheets: [{ name: '目标', xml: worksheetXml(inlineRow(2, ['1'])) }],
  })
  assert.throws(() => smallWorkbook(headerMissing, '目标'), /第一行必须是表头/)

  assert.throws(() => smallWorkbook(Buffer.from('not a zip'), '目标'), /ZIP/)
})

test('xlsx tables take precedence over CSV and report the unused compatibility file', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-xlsx-precedence-'))
  try {
    mkdirSync(join(root, '销售'), { recursive: true })
    writeFileSync(join(root, '销售/目标.csv'), '季度,目标金额\n2026Q4,111\n')
    const xlsx = buildXlsx({
      sheets: [{ name: '目标', xml: worksheetXml(inlineRow(1, ['季度', '目标金额']) + inlineRow(2, ['2026Q4', '222'])) }],
    })
    writeFileSync(join(root, '销售/目标.xlsx'), xlsx)
    const table = await loadTable(root, 'targets')
    assert.equal(table.status, 'read')
    assert.equal(table.file, '销售/目标.xlsx')
    assert.equal(table.format, 'xlsx')
    assert.equal(table.sheet, '目标')
    assert.equal(table.rows[0].raw['目标金额'], '222')
    assert.equal(table.unusedSources![0].file, '销售/目标.csv')

    const scan = await runScan(root)
    const target = scan.tables.find((item) => item.name === 'targets')
    assert.equal(target!.format, 'xlsx')
    assert.equal(target!.sheet, '目标')
    assert.ok(scan.filesRead.some((item) => item.file === '销售/目标.xlsx' && 'sheet' in item && item.sheet === '目标'))
    assert.ok(scan.filesSkipped.some((item) => item.file === '销售/目标.csv' && /CSV 未使用/.test(item.reason ?? '')))

    rmSync(join(root, '销售/目标.xlsx'))
    const csvOnly = await loadTable(root, 'targets')
    assert.equal(csvOnly.status, 'read')
    assert.equal(csvOnly.file, '销售/目标.csv')
    assert.equal(csvOnly.format, undefined)

    writeFileSync(join(root, '销售/目标.xlsx'), Buffer.from('not a zip'))
    const broken = await loadTable(root, 'targets')
    assert.equal(broken.status, 'error')
    assert.equal(broken.file, '销售/目标.xlsx')
    assert.match(broken.reason ?? '', /xlsx 读取失败/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('demo tables as xlsx produce the same three-question snapshot and xlsx evidence', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-xlsx-demo-'))
  const data = join(root, '生意管家')
  cpSync(DEMO, data, { recursive: true })
  try {
    const expected = await buildHomeSnapshot(DEMO, { asOf: AS_OF })
    for (const spec of Object.values(TABLE_SPECS)) {
      const csvPath = join(data, spec.file)
      if (!existsSync(csvPath)) continue
      const parsed = parseCsv(readFileSync(csvPath, 'utf8'))
      const rows = [
        { rowNumber: 1, values: parsed.headers },
        ...parsed.records.map((record) => ({ rowNumber: record.rowNumber, values: record.values })),
      ]
      const xml = worksheetXml(rows.map((row) => inlineRow(row.rowNumber, row.values)).join(''))
      writeFileSync(join(data, xlsxFileOf(spec)), buildXlsx({ sheets: [{ name: sheetNameOf(spec), xml }] }))
      rmSync(csvPath)
    }
    const snapshot = await buildHomeSnapshot(data, { asOf: AS_OF })
    assert.deepEqual(snapshot.overview.figures, expected.overview.figures)
    assert.equal(snapshot.health.attention.length, expected.health.attention.length)
    assert.equal(snapshot.quotes.quotes[0].verdict, expected.quotes.quotes[0].verdict)

    const target = snapshot.overview.figureEvidence.target[0]
    assert.equal(target.format, 'xlsx')
    assert.equal(target.sheet, '目标')
    assert.match(target.locator ?? '', /工作表「目标」第 3 行/)
    assert.deepEqual(target.columns, ['A', 'B'])
    assert.ok(snapshot.overview.sources.read.some((item: any) => item.file === '销售/目标.xlsx' && item.format === 'xlsx' && item.sheet === '目标'))

    const quote = snapshot.quotes.quotes[0]
    const quoteEvidence = quote.evidence[0]
    assert.equal(quoteEvidence.format, 'xlsx')
    assert.equal(quoteEvidence.sheet, '报价单')
    assert.deepEqual(quoteEvidence.columns!.slice(0, 2), ['A', 'B'])
    const original = await readOriginalEvidence(data, quoteEvidence)
    assert.equal(original.ok, true)
    assert.equal(original.kind, 'table')
    assert.equal(original.format, 'xlsx')
    assert.equal(original.sheet, '报价单')
    const row = original.row as { headers: readonly string[] }
    assert.equal(row.headers[0], '报价ID')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-287: xlsx rejects date1904 regardless of letter casing', () => {
  for (const attr of ['TRUE', 'True', 'true', '1']) {
    const buf = makeZip([
      { name: '[Content_Types].xml', data: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
      { name: 'xl/workbook.xml', data: `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr date1904="${attr}"/><sheets><sheet name="商机表" sheetId="1" r:id="rId1"/></sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
      { name: 'xl/worksheets/sheet1.xml', data: worksheetXml(inlineRow(1, ['商机ID', '日期']) + inlineRow(2, ['OPP-1', '2026-12-01'])) },
    ])
    assert.throws(() => smallWorkbook(buf, '商机表'), /1904/, `BUG-287: date1904="${attr}" must be rejected`)
  }
})

test('BUG-288: classifyNumberFormat respects escaped quotes inside formatCode', () => {
  const cases = [
    { code: '0.00"\\"%"', expected: '50000' },
    { code: '0.00"\\"y\\""', expected: '50000' },
    { code: '0.00"a\\"%"', expected: '50000' },
    { code: '0.00\\%', expected: '50000' },
    { code: '0.00"a\\\\"%', expected: '5000000.00%' },
  ]
  for (const item of cases) {
    const buf = buildXlsx({
      sheets: [{
        name: '数据',
        xml: worksheetXml(
          inlineRow(1, ['金额'])
          + '<row r="2"><c r="A2" s="1"><v>50000</v></c></row>',
        ),
      }],
      numFmts: [{ id: 164, code: item.code }],
      cellXfs: [0, 164],
    })
    const parsed = smallWorkbook(buf, '数据')
    assert.equal(parsed.records[0].values[0], item.expected, `BUG-288: code=${item.code}`)
  }
})

test('BUG-289: inlineStr strips rPh phonetic runs identically to sharedStrings', () => {
  const richXml = '<t>上海</t><rPh sb="0" eb="2"><t>シャンハイ</t></rPh>'
  const inlineBuf = buildXlsx({
    sheets: [{
      name: '数据',
      xml: worksheetXml(
        inlineRow(1, ['商机ID', '客户'])
        + `<row r="2"><c r="A2" t="inlineStr"><is><t>OPP-1</t></is></c><c r="B2" t="inlineStr"><is>${richXml}</is></c></row>`,
      ),
    }],
  })
  const sharedBuf = makeZip([
    { name: '[Content_Types].xml', data: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
    { name: 'xl/workbook.xml', data: '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="数据" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/sharedStrings.xml', data: `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si>${richXml}</si></sst>` },
    { name: 'xl/worksheets/sheet1.xml', data: worksheetXml(inlineRow(1, ['商机ID', '客户']) + '<row r="2"><c r="A2" t="inlineStr"><is><t>OPP-1</t></is></c><c r="B2" t="s"><v>0</v></c></row>') },
  ])
  const inlineVal = smallWorkbook(inlineBuf, '数据').records[0].values[1]
  const sharedVal = smallWorkbook(sharedBuf, '数据').records[0].values[1]
  assert.equal(sharedVal, '上海')
  assert.equal(inlineVal, '上海')
})

test('BUG-298: readZip rejects tampered local file header encryption flag, method mismatch, and bad CRC32', () => {
  const base = buildXlsx({
    sheets: [{ name: '数据', xml: worksheetXml(inlineRow(1, ['商机ID', '金额']) + inlineRow(2, ['OPP-1', '100'])) }],
    compress: false,
  })
  // Locate the central directory entry and local file header offset for xl/workbook.xml
  const targetName = Buffer.from('xl/workbook.xml', 'utf8')
  let cdEntryOffset = -1
  let localHeaderOffset = -1
  let scan = base.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
  while (scan !== -1) {
    const nameLen = base.readUInt16LE(scan + 28)
    const extraLen = base.readUInt16LE(scan + 30)
    const commentLen = base.readUInt16LE(scan + 32)
    const name = base.subarray(scan + 46, scan + 46 + nameLen)
    if (name.equals(targetName)) {
      cdEntryOffset = scan
      localHeaderOffset = base.readUInt32LE(scan + 42)
      break
    }
    scan += 46 + nameLen + extraLen + commentLen
  }
  assert.ok(cdEntryOffset !== -1 && localHeaderOffset !== -1)

  // Flip local file header encryption bit (offset 6 of local header)
  const encryptedLocal = Buffer.from(base)
  encryptedLocal.writeUInt16LE(encryptedLocal.readUInt16LE(localHeaderOffset + 6) | 0x0001, localHeaderOffset + 6)
  assert.throws(() => smallWorkbook(encryptedLocal, '数据'), /加密/)

  // Flip local file header compression method (offset 8 of local header)
  const badMethod = Buffer.from(base)
  badMethod.writeUInt16LE(8, localHeaderOffset + 8)
  assert.throws(() => smallWorkbook(badMethod, '数据'), /压缩方式/)

  // Corrupt local header CRC32 (offset 14 of local header)
  const badLocalCrc = Buffer.from(base)
  badLocalCrc.writeUInt32LE((badLocalCrc.readUInt32LE(localHeaderOffset + 14) ^ 0xffffffff) >>> 0, localHeaderOffset + 14)
  assert.throws(() => smallWorkbook(badLocalCrc, '数据'), /CRC32/)

  // Corrupt both local and central CRC32 so actual decompressed payload CRC32 check fails
  const badPayloadCrc = Buffer.from(base)
  const badVal = (badPayloadCrc.readUInt32LE(localHeaderOffset + 14) ^ 0x12345678) >>> 0
  badPayloadCrc.writeUInt32LE(badVal, localHeaderOffset + 14)
  badPayloadCrc.writeUInt32LE(badVal, cdEntryOffset + 16)
  assert.throws(() => smallWorkbook(badPayloadCrc, '数据'), /CRC32/)
})


test('BUG-496: Excel 1900 serial 60 (fake leap day) maps to a valid date instead of rejecting the whole sheet', () => {
  const headerRow = inlineRow(1, ['日期'])
  const dataRow = [
    '<row r="2"><c r="A2" s="1"><v>59</v></c></row>',
    '<row r="3"><c r="A3" s="1"><v>60</v></c></row>',
    '<row r="4"><c r="A4" s="1"><v>61</v></c></row>',
  ].join('')
  const buffer = buildXlsx({
    sheets: [{ name: '数据', xml: worksheetXml(headerRow + dataRow) }],
    cellXfs: [0, 14],
  })
  const parsed = readXlsxTable(buffer, { sheetName: '数据' })
  assert.deepEqual(parsed.records.map((r) => r.values[0]), ['1900-02-28', '1900-02-28', '1900-03-01'])
})
