import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildXlsx, inlineRow, worksheetXml } from '../../tools/test/xlsx-builder.ts'
import { loadL1Sources } from '../../packages/dsh-deals-butler/src/engine/l1.ts'
import { parseRemoteFrontmatter } from '../../packages/dsh-deals-butler/src/engine/remote-cache.ts'
import {
  applyConfirmedMappingDeterministic,
  autoDraftColumnMapping,
  enforceL1FetchCaps,
} from '../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'

test('BUG-136: L1 frontmatter 带空格的日期规范化为 YYYY-MM-DD，未来接触不算最近实质接触', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug136-'))
  try {
    mkdirSync(join(root, '原始资料', 'L1'), { recursive: true })
    writeFileSync(join(root, '原始资料', 'L1', '客户甲-沟通.md'), [
      '---', 'date: " 2026-12-01 "', 'opportunityId: OPP-1', '---', '', '客户确认预算。', '',
    ].join('\n'))
    const loaded: any = await loadL1Sources(root, {
      opportunities: { status: 'read', rows: [{ fields: { id: 'OPP-1', name: '项目甲', customer: '客户甲' } }] },
    })
    assert.equal(loaded.interactions.length, 1)
    assert.equal(loaded.interactions[0].fields.date, '2026-12-01')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-137: 远端缓存 frontmatter 剥离 YAML 行内注释，readOnlyVerified=false 不被读成 true', () => {
  const commented = parseRemoteFrontmatter([
    '---', 'providerLabel: 腾讯文档 # 只读缓存', 'readOnlyVerified: false # 未核验', '---', '', 'body',
  ].join('\n'))
  assert.equal(commented.data.providerLabel, '腾讯文档')
  assert.equal(commented.data.readOnlyVerified, 'false')
  const plain = parseRemoteFrontmatter('---\nreadOnlyVerified: true\n---\n\nbody')
  assert.equal(plain.data.readOnlyVerified, 'true')
})

test('BUG-138: stageMap 只按自有属性命中，constructor 等原型键保持原字符串', () => {
  const fields = Object.fromEntries(
    ['id', 'name', 'customer', 'amount', 'stage', 'budgetSeen', 'decisionMakerSeen']
      .map((key) => [key, { sourceColumn: key === 'stage' ? 'deal_stage' : null }]),
  ) as any
  const mapping = {
    schemaVersion: 1, sourceId: 'x', sourceLabel: 'x', targetTable: '销售/商机表', unit: 'wan',
    amountMultiplierToCents: 1_000_000, unmappedBehavior: 'degrade-to-unknown',
    fields, stageMap: { Negotiation: '商务谈判' },
  } as any
  const out = applyConfirmedMappingDeterministic(mapping, [{ deal_stage: 'constructor' }, { deal_stage: 'Negotiation' }])
  assert.equal(out.rows[0].stage, 'constructor')
  assert.equal(out.rows[1].stage, '商务谈判')
})

test('BUG-153: CSV 重复额外列表头被忽略，重复必需列仍拒绝', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug153-'))
  try {
    mkdirSync(join(root, '销售'), { recursive: true })
    writeFileSync(join(root, '销售', '商机表.csv'),
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口,无关列,无关列\n'
      + 'OPP-1,项目甲,客户甲,1000,方案报价,2026-12-30,是,是,a,b\n')
    const okTable = await loadTable(root, 'opportunities')
    assert.equal(okTable.status, 'read')

    writeFileSync(join(root, '销售', '商机表.csv'),
      '商机ID,商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
      + 'OPP-1,OPP-2,项目甲,客户甲,1000,方案报价,2026-12-30,是,是\n')
    const table = await loadTable(root, 'opportunities')
    assert.equal(table.status, 'error')
    assert.match(String(table.reason), /表头重复/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-154: 映射 xlsx 证据 columns 并入映射源列字母', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug154-'))
  try {
    mkdirSync(join(root, '销售'), { recursive: true })
    writeFileSync(join(root, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1, unit: 'wan',
      fields: {
        id: { sourceColumn: 'deal_code' }, name: { sourceColumn: 'deal_title' }, customer: { sourceColumn: 'account_name' },
        amount: { sourceColumn: 'amount_wan' }, stage: { sourceColumn: 'deal_stage' },
        budgetSeen: { sourceColumn: null }, decisionMakerSeen: { sourceColumn: null },
      },
      stageMap: { Negotiation: '商务谈判' },
    }))
    const xml = worksheetXml(
      inlineRow(1, ['deal_code', 'deal_title', 'account_name', 'amount_wan', 'deal_stage', '预计签约日'])
      + inlineRow(2, ['OPP-X', '智慧港口', '岚山港务', '960.5', 'Negotiation', '2026-12-28']))
    writeFileSync(join(root, '销售', '商机表.xlsx'), buildXlsx({ sheets: [{ name: '商机表', xml }] }))
    const table = await loadTable(root, 'opportunities')
    assert.equal(table.status, 'read', table.reason)
    const health = await runHealth(root, { asOf: '2026-12-18' })
    const evidence: any = health.opportunities[0].evidence[0]
    assert.equal(evidence.format, 'xlsx')
    assert.deepEqual(evidence.columns, ['A', 'B', 'C', 'D', 'E', 'F'])
    assert.match(evidence.excerpt, /商机ID=OPP-X/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-155: autoDraftColumnMapping 精确匹配优先且一列只映射一个字段', () => {
  const draft = autoDraftColumnMapping(['商机ID', '商机名称', '客户', '金额', '阶段'], { sourceId: 'crm', sourceLabel: 'CRM' })
  for (const key of ['id', 'name', 'customer', 'amount', 'stage'] as const) {
    assert.equal(draft.fields[key].status, 'mapped')
  }
  const columns = Object.values(draft.fields).map((field) => field.sourceColumn).filter((column) => column !== null)
  assert.equal(new Set(columns).size, columns.length)
})

test('BUG-156: enforceL1FetchCaps 接受四位低年份 asOf，非法日期仍拒', () => {
  const ok = enforceL1FetchCaps([{ id: 'doc', oppId: 'OPP-1', date: '0099-01-01', byteLength: 10 }], { asOf: '0099-01-10' })
  assert.equal(ok.kept.length, 1)
  const invalid = enforceL1FetchCaps([{ id: 'doc', oppId: 'OPP-1', date: '0099-01-01', byteLength: 10 }], { asOf: '2026-02-30' })
  assert.equal(invalid.kept.length, 0)
  assert.match(invalid.dropped[0].reason, /基准日期无效/)
  const tooOld = enforceL1FetchCaps([{ id: 'old', oppId: 'OPP-1', date: '0098-01-01', byteLength: 10 }], { asOf: '0099-01-02' })
  assert.equal(tooOld.kept.length, 0)
  assert.match(tooOld.dropped[0].reason, /超出近 30 天窗口/)
})

test('BUG-259: standard Chinese opportunity headers take priority over 数据源映射.json', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug259-'))
  try {
    mkdirSync(join(root, '销售'), { recursive: true })
    writeFileSync(join(root, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1,
      sourceId: 'crm-wan',
      sourceLabel: 'CRM',
      targetTable: '销售/商机表',
      unit: 'wan',
      amountMultiplierToCents: 1_000_000,
      unmappedBehavior: 'degrade-to-unknown',
      fields: {
        id: { canonicalField: 'id', canonicalLabel: '商机ID', required: true, sourceColumn: '商机ID', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        name: { canonicalField: 'name', canonicalLabel: '商机名称', required: true, sourceColumn: '商机名称', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        customer: { canonicalField: 'customer', canonicalLabel: '客户', required: true, sourceColumn: '客户', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        amount: { canonicalField: 'amount', canonicalLabel: '金额', required: true, sourceColumn: '金额', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        stage: { canonicalField: 'stage', canonicalLabel: '阶段', required: true, sourceColumn: '阶段', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        budgetSeen: { canonicalField: 'budgetSeen', canonicalLabel: '已见预算口', required: false, sourceColumn: null, status: 'unmapped', degradeBehavior: 'degrade-to-unknown' },
        decisionMakerSeen: { canonicalField: 'decisionMakerSeen', canonicalLabel: '已见决策人', required: false, sourceColumn: null, status: 'unmapped', degradeBehavior: 'degrade-to-unknown' },
      },
      stageMap: { 商务谈判: '已中标待签约' },
    }))
    writeFileSync(join(root, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
      'OPP-1,项目甲,客户甲,张三,1200000,商务谈判,2026-12-30,是,是,,,',
    ].join('\n'))
    const table = await loadTable(root, 'opportunities')
    assert.equal(table.status, 'read', `BUG-259: standard table must not be rejected by mapping: ${table.reason}`)
    assert.equal(table.mappingApplied, undefined, 'BUG-259: mapping must not override complete standard headers')
    assert.equal(table.rows[0].fields.amount, '1200000')
    assert.equal(table.rows[0].fields.stage, '商务谈判')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
