// decodeXmlText replaces CDATA sections with their text and then runs entity
// decoding over the result. XML says CDATA content is literal, so "A &amp; B"
// in CDATA must stay "A &amp; B", not become "A & B".
import { finish, loadRepo } from '../repro-helpers.ts'

const { readXlsxTable } = await loadRepo('packages/dsh-deals-butler/src/engine/xlsx.ts')
const { buildXlsx, worksheetXml } = await loadRepo('tests/helpers/xlsx.ts')

const xml = '<row r="1"><c r="A1" t="inlineStr"><is><t>项目</t></is></c></row>' +
  '<row r="2"><c r="A2" t="inlineStr"><is><t><![CDATA[A &amp; B]]></t></is></c></row>'
const buffer = buildXlsx({ sheets: [{ name: 'S', xml: worksheetXml(xml) }] })
const parsed = readXlsxTable(buffer, { sheetName: 'S' })
const value = parsed.records[0].values[0]
console.log(`cell value=${JSON.stringify(value)}`)
const ok = value === 'A &amp; B'
finish(ok, `expected CDATA literal "A &amp; B", got ${JSON.stringify(value)}`)
