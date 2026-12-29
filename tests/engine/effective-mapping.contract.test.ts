import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { loadRemoteCache } from '../../packages/dsh-deals-butler/src/engine/remote-cache.ts'
import { buildXlsx, inlineRow, worksheetXml } from '../../tools/test/xlsx-builder.ts'

const standard = ['商机ID', '商机名称', '客户', '金额', '阶段', '预计签约日', '已见决策人', '已见预算口']
const standardRow = ['O1', '项目', '客户', '120', '商务谈判', '2026-12-30', '是', '是']
const mapped = ['deal_code', 'deal_title', 'account_name', 'amount_wan', 'deal_stage']
const mappedRow = ['O1', '项目', '客户', '120', 'Negotiation']
const mapping = { schemaVersion: 1, unit: 'wan', fields: {
  id: { sourceColumn: mapped[0] }, name: { sourceColumn: mapped[1] }, customer: { sourceColumn: mapped[2] },
  amount: { sourceColumn: mapped[3] }, stage: { sourceColumn: mapped[4] },
  budgetSeen: { sourceColumn: null }, decisionMakerSeen: { sourceColumn: null },
}, stageMap: { Negotiation: '商务谈判' } }

async function fixture(fn: (root: string) => Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), 'deals-effective-mapping-'))
  try {
    mkdirSync(join(root, '销售'), { recursive: true })
    mkdirSync(join(root, '缓存/L0'), { recursive: true })
    writeFileSync(join(root, '数据源映射.json'), JSON.stringify(mapping))
    await fn(root)
  } finally { rmSync(root, { recursive: true, force: true }) }
}
function csv(headers: string[], values: string[]) { return `${headers.join(',')}\n${values.join(',')}\n` }
function workbook(headers: string[], rowXml: string) {
  return buildXlsx({ sheets: [{ name: '商机表', xml: worksheetXml(inlineRow(1, headers) + rowXml) }] })
}

for (const header of standard) {
  test(`本地 CSV、XLSX 和远端缓存均拒绝重复必需列 ${header}`, async () => fixture(async (root) => {
    const headers = [...standard, header]
    const values = [...standardRow, '不同值']
    const content = csv(headers, values)
    writeFileSync(join(root, '销售/商机表.csv'), content)
    writeFileSync(join(root, '缓存/L0/商机表.csv'), content)
    const local = await loadTable(root, 'opportunities')
    assert.match(local.reason ?? '', /表头重复/)
    writeFileSync(join(root, '销售/商机表.xlsx'), workbook(headers, inlineRow(2, values)))
    const xlsx = await loadTable(root, 'opportunities')
    assert.match(xlsx.reason ?? '', /表头重复/)
    const remote = await loadRemoteCache(root, { asOf: '2026-12-27', localOpportunities: [] })
    assert.equal(remote.sources.length, 0, `远端不得接受重复必需列 ${header}`)
    assert.ok(remote.skipped.some((item) => item.reason.includes('表头重复')))
  }))
}

test('标准 CSV 和远端缓存忽略未生效映射的重复列，但拒绝实际使用列重复', async () => fixture(async (root) => {
  for (const [headers, values, shouldRead] of [
    [[...standard, 'deal_code', 'deal_code'], [...standardRow, 'x', 'y'], true],
    [[...standard, '金额'], [...standardRow, '999'], false],
    [[...mapped, 'deal_code'], [...mappedRow, 'other'], false],
    [mapped, mappedRow, true],
  ] as Array<[string[], string[], boolean]>) {
    const content = csv(headers, values)
    writeFileSync(join(root, '销售/商机表.csv'), content)
    writeFileSync(join(root, '缓存/L0/商机表.csv'), content)
    const local = await loadTable(root, 'opportunities')
    const remote = await loadRemoteCache(root, { asOf: '2026-12-27', localOpportunities: [] })
    assert.equal(local.status === 'read', shouldRead, `local ${headers.join(',')}: ${local.reason}`)
    assert.equal(remote.sources.length > 0, shouldRead, `remote ${headers.join(',')}: ${JSON.stringify(remote.skipped)}`)
    if (shouldRead) assert.equal(Boolean(local.mappingApplied), headers === mapped)
  }
}))

test('标准 xlsx 忽略未生效映射的坏格和重复列，实际映射列坏格仍拒绝', async () => fixture(async (root) => {
  const bad = '<c r="I2" t="e"><v>#N/A</v></c>'
  const standardXml = inlineRow(2, standardRow).replace('</row>', `${bad}</row>`)
  writeFileSync(join(root, '销售/商机表.xlsx'), workbook([...standard, 'deal_code'], standardXml))
  const standardTable = await loadTable(root, 'opportunities')
  assert.equal(standardTable.status, 'read', standardTable.reason)
  assert.equal(standardTable.rows[0].fields.amount, '120')
  assert.equal(standardTable.mappingApplied, undefined)
  writeFileSync(join(root, '销售/商机表.xlsx'), workbook([...standard, 'deal_code', 'deal_code'], inlineRow(2, [...standardRow, 'x', 'y'])))
  assert.equal((await loadTable(root, 'opportunities')).status, 'read')
  writeFileSync(join(root, '销售/商机表.xlsx'), workbook([...standard, '金额'], inlineRow(2, [...standardRow, '999'])))
  assert.match((await loadTable(root, 'opportunities')).reason ?? '', /表头重复/)
  const badRequired = inlineRow(2, standardRow).replace('<c r="D2" t="inlineStr"><is><t xml:space="preserve">120</t></is></c>', '<c r="D2" t="e"><v>#N/A</v></c>')
  writeFileSync(join(root, '销售/商机表.xlsx'), workbook(standard, badRequired))
  assert.match((await loadTable(root, 'opportunities')).reason ?? '', /错误值/)
  const badMapped = inlineRow(2, mappedRow).replace('<c r="A2" t="inlineStr"><is><t xml:space="preserve">O1</t></is></c>', '<c r="A2" t="e"><v>#N/A</v></c>')
  writeFileSync(join(root, '销售/商机表.xlsx'), workbook(mapped, badMapped))
  const rejected = await loadTable(root, 'opportunities')
  assert.equal(rejected.status, 'error')
  assert.match(rejected.reason ?? '', /错误值/)
  writeFileSync(join(root, '销售/商机表.xlsx'), workbook([...mapped, 'deal_code'], inlineRow(2, [...mappedRow, 'other'])))
  assert.match((await loadTable(root, 'opportunities')).reason ?? '', /表头重复/)
}))
