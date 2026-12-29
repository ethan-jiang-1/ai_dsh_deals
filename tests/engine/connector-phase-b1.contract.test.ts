import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { runScan } from '../../packages/dsh-deals-butler/src/engine/scan.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger/workspace.ts'
import { buildXlsx, inlineRow, worksheetXml } from '../../tools/test/xlsx-builder.ts'

function makeMappingWorkspace() {
  const root = mkdtempSync(join(tmpdir(), 'deals-b1-engine-'))
  const data = join(root, '生意管家')
  mkdirSync(join(data, '销售'), { recursive: true })
  mkdirSync(join(data, '原始资料', 'L1'), { recursive: true })
  return { root, data }
}

test('Phase B1: loadTable applies 数据源映射.json to heterogeneous opportunity CSV with wan BigInt scaling, stageMap, and degrade-to-unknown', async () => {
  const { root, data } = makeMappingWorkspace()
  try {
    // Heterogeneous CRM export (no standard Chinese headers; amount in 万元; no budget/decisionMaker columns)
    writeFileSync(join(data, '销售', '商机表.csv'), [
      'deal_code,deal_title,account_name,amount_wan,deal_stage,预计签约日',
      'OPP-901,智慧港口二期,岚山港务集团,960.5,Negotiation,2026-12-28',
    ].join('\n'))

    const mapping = {
      schemaVersion: 1,
      unit: 'wan',
      amountMultiplierToCents: 1_000_000,
      stageMap: { Negotiation: '商务谈判' },
      fields: {
        id: { sourceColumn: 'deal_code' },
        name: { sourceColumn: 'deal_title' },
        customer: { sourceColumn: 'account_name' },
        amount: { sourceColumn: 'amount_wan' },
        stage: { sourceColumn: 'deal_stage' },
        budgetSeen: { sourceColumn: null, missingPolicy: 'degrade-to-unknown' },
        decisionMakerSeen: { sourceColumn: null, missingPolicy: 'degrade-to-unknown' },
      },
    }
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify(mapping, null, 2))

    const table = await loadTable(data, 'opportunities')
    assert.equal(table.status, 'read')
    assert.equal(table.mappingApplied, true)
    assert.equal(table.rows.length, 1)
    assert.equal(table.rows[0].fields.id, 'OPP-901')
    assert.equal(table.rows[0].fields.name, '智慧港口二期')
    assert.equal(table.rows[0].fields.customer, '岚山港务集团')
    assert.equal(table.rows[0].fields.amount, '9605000.00')
    assert.equal(table.rows[0].fields.stage, '商务谈判')
    // Unmapped yes/no columns MUST stay blank (degrading to 待核实, never fake 是/否)
    assert.equal(table.rows[0].fields.budgetSeen, '')
    assert.equal(table.rows[0].fields.decisionMakerSeen, '')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Phase B1: symlinked 数据源映射.json escaping dataDir is rejected fail-closed', async () => {
  const { root, data } = makeMappingWorkspace()
  try {
    const outside = join(root, 'outside-mapping.json')
    writeFileSync(outside, JSON.stringify({
      schemaVersion: 1,
      unit: 'yuan',
      fields: {
        id: { sourceColumn: 'deal_code' },
        name: { sourceColumn: 'deal_title' },
        customer: { sourceColumn: 'account_name' },
        amount: { sourceColumn: 'amt' },
        stage: { sourceColumn: 'st' },
        budgetSeen: { sourceColumn: null },
        decisionMakerSeen: { sourceColumn: null },
      },
    }))
    symlinkSync(outside, join(data, '数据源映射.json'))
    writeFileSync(join(data, '销售', '商机表.csv'), 'deal_code,deal_title,account_name,amt,st\nOPP-1,A,B,100,商务谈判\n')

    const table = await loadTable(data, 'opportunities')
    assert.equal(table.status, 'error', 'escaping symlink mapping must not be applied')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Phase B1: scan.ts and health.ts wire confirmed aliases and l1Caps from 数据源映射.json', async () => {
  const { root, data } = makeMappingWorkspace()
  try {
    writeFileSync(join(data, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
      'OPP-701,港口调度升级,岚山港务集团有限公司,张三,5000000,商务谈判,2026-12-29,是,是,,,',
    ].join('\n'))

    // File 1 uses short alias "岚山老港" (confirmed -> OPP-701) within 30d window
    writeFileSync(join(data, '原始资料', 'L1', '2026-12-10-岚山老港-会议.md'), '# 岚山老港 沟通\n\n客户提到友商已给出比价方案。\n')
    // File 2 is older than 30 days (should be dropped by l1Caps)
    writeFileSync(join(data, '原始资料', 'L1', '2026-10-01-岚山老港-旧纪要.md'), '# 岚山老港 旧纪要\n\n关键联系人离职。\n')

    const mappingWithAliasesAndCaps = {
      schemaVersion: 1,
      unit: 'yuan',
      fields: {
        id: { sourceColumn: '商机ID' },
        name: { sourceColumn: '商机名称' },
        customer: { sourceColumn: '客户' },
        amount: { sourceColumn: '金额' },
        stage: { sourceColumn: '阶段' },
        budgetSeen: { sourceColumn: '已见预算口' },
        decisionMakerSeen: { sourceColumn: '已见决策人' },
      },
      aliases: [
        { alias: '岚山老港', entityId: 'OPP-701', confirmed: true },
        { alias: '未确认别名', entityId: 'OPP-701', confirmed: false },
      ],
      l1Caps: { maxDays: 30, maxSegmentsPerDeal: 5, maxBytesPerDeal: 2 * 1024 * 1024 },
    }
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify(mappingWithAliasesAndCaps, null, 2))

    const health = await runHealth(data, { asOf: '2026-12-17' })
    const opp = health.opportunities[0]
    const comp = opp.risks.find((r) => r.id === 'competitor')
    assert.equal(comp?.state, '已发现', 'confirmed alias must map L1 document to OPP-701')
    // Stale Oct-01 document must be dropped by l1Caps
    assert.ok(health.sources.skipped.some((s: any) => s.file.includes('2026-10-01') && /封顶/.test(s.reason)))

    const scan = await runScan(data)
    assert.ok(scan.l1.read >= 1, 'scan.ts must resolve confirmed aliases into L1 count')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Phase B1: computeLedgerSignature changes when 数据源映射.json or readonly-guard-policy.json changes', () => {
  const { root, data } = makeMappingWorkspace()
  try {
    const sig0 = computeLedgerSignature(data, { asOf: '2026-12-21', quarter: '2026Q4' })
    writeFileSync(join(data, '数据源映射.json'), '{"schemaVersion":1,"unit":"wan"}')
    const sig1 = computeLedgerSignature(data, { asOf: '2026-12-21', quarter: '2026Q4' })
    assert.notEqual(sig1, sig0, 'ledgerSignature must detect 数据源映射.json changes')

    writeFileSync(join(data, 'readonly-guard-policy.json'), '{"allowedMcpTools":["mcp__crm__list"]}')
    const sig2 = computeLedgerSignature(data, { asOf: '2026-12-21', quarter: '2026Q4' })
    assert.notEqual(sig2, sig1, 'ledgerSignature must detect readonly-guard-policy.json changes')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Phase B1 (P1-4): loadTable maps heterogeneous .xlsx, applies unit:wan even on canonical headers, and blocks 10,000x unit mismatch fail-closed', async () => {
  const { root, data } = makeMappingWorkspace()
  try {
    // 1. Heterogeneous .xlsx workbook with non-canonical columns in 万元
    const xlsxBuf = buildXlsx({
      sheets: [{
        name: '商机表',
        xml: worksheetXml(
          inlineRow(1, ['项目编号', '单子叫啥', '客户名称', '金额（万元）', '进度'])
          + inlineRow(2, ['OPP-X1', '智慧运维二期', '江北机场', '880', '快签了']),
        ),
      }],
    })
    writeFileSync(join(data, '销售', '商机表.xlsx'), xlsxBuf)
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1,
      unit: 'wan',
      amountMultiplierToCents: 1_000_000,
      stageMap: { 快签了: '商务谈判' },
      fields: {
        id: { sourceColumn: '项目编号' },
        name: { sourceColumn: '单子叫啥' },
        customer: { sourceColumn: '客户名称' },
        amount: { sourceColumn: '金额（万元）' },
        stage: { sourceColumn: '进度' },
        budgetSeen: { sourceColumn: null },
        decisionMakerSeen: { sourceColumn: null },
      },
    }))

    const xlsxTable = await loadTable(data, 'opportunities')
    assert.equal(xlsxTable.status, 'read', `expected xlsx read, got ${xlsxTable.reason}`)
    assert.equal(xlsxTable.mappingApplied, true)
    assert.equal(xlsxTable.rows.length, 1)
    assert.equal(xlsxTable.rows[0].fields.id, 'OPP-X1')
    assert.equal(xlsxTable.rows[0].fields.amount, '8800000.00')
    assert.equal(xlsxTable.rows[0].fields.stage, '商务谈判')

    // 2. Canonical-header CSV with unit: "wan" in 数据源映射.json MUST still scale by 10,000x
    // AND preserve present canonical 已见预算口/已见决策人 columns when sourceColumn is null (Round 2 P2-2)
    rmSync(join(data, '销售', '商机表.xlsx'))
    writeFileSync(join(data, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段,已见决策人,已见预算口',
      'OPP-C1,标准列万元表,星海集团,500,快签了,是,是',
    ].join('\n'))
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1,
      unit: 'wan',
      amountMultiplierToCents: 1_000_000,
      stageMap: { 快签了: '商务谈判' },
      fields: {
        id: { sourceColumn: '商机ID' },
        name: { sourceColumn: '商机名称' },
        customer: { sourceColumn: '客户' },
        amount: { sourceColumn: '金额' },
        stage: { sourceColumn: '阶段' },
        budgetSeen: { sourceColumn: null },
        decisionMakerSeen: { sourceColumn: null },
      },
    }))
    const canonicalWan = await loadTable(data, 'opportunities')
    assert.equal(canonicalWan.status, 'read')
    assert.equal(canonicalWan.mappingApplied, true)
    assert.equal(canonicalWan.rows[0].fields.amount, '5000000.00')
    assert.equal(canonicalWan.rows[0].fields.stage, '商务谈判')
    assert.equal(canonicalWan.rows[0].fields.decisionMakerSeen, '是', 'present canonical column must not be erased by null sourceColumn')
    assert.equal(canonicalWan.rows[0].fields.budgetSeen, '是', 'present canonical column must not be erased by null sourceColumn')

    // 3. 10,000x unit mismatch (unit: "wan" declared against yuan-scale 9,600,000) MUST block fail-closed
    writeFileSync(join(data, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段',
      'OPP-BAD,错配金额,星海集团,9600000,商务谈判',
    ].join('\n'))
    const blocked = await loadTable(data, 'opportunities')
    assert.equal(blocked.status, 'error', '10,000x unit mismatch must be blocked fail-closed')
    assert.match(String(blocked.reason ?? ''), /单位守卫|10,000/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('mapped opportunity evidence excerpts use mapped canonical fields, not a placeholder (BUG-103)', async () => {
  const { root, data } = makeMappingWorkspace()
  try {
    writeFileSync(join(data, '销售', '商机表.csv'), [
      'deal_code,deal_title,account_name,amount_wan,deal_stage,预计签约日',
      'OPP-901,智慧港口二期,岚山港务集团,960.5,Negotiation,2026-12-28',
    ].join('\n'))
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1, unit: 'wan', stageMap: { Negotiation: '商务谈判' },
      fields: {
        id: { sourceColumn: 'deal_code' }, name: { sourceColumn: 'deal_title' },
        customer: { sourceColumn: 'account_name' }, amount: { sourceColumn: 'amount_wan' },
        stage: { sourceColumn: 'deal_stage' },
        budgetSeen: { sourceColumn: null }, decisionMakerSeen: { sourceColumn: null },
      },
    }))
    const health = await runHealth(data, { asOf: '2026-12-18' })
    const ev = health.opportunities[0]?.evidence?.[0]
    assert.ok(ev, 'health opportunity evidence exists')
    assert.notEqual(ev.excerpt, '（该行无文字内容）')
    assert.ok(ev.excerpt.includes('OPP-901'), `excerpt must include mapped id: ${ev.excerpt}`)
    assert.ok(ev.excerpt.includes('商务谈判'), `excerpt must include mapped stage: ${ev.excerpt}`)
    assert.equal(ev.verified, true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('runScan honours 数据源映射.json l1Caps exactly like runHealth (BUG-104)', async () => {
  const { root, data } = makeMappingWorkspace()
  try {
    writeFileSync(join(data, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
      'OPP-701,港口调度升级,华东客户,张三,5000000,商务谈判,2026-12-29,是,是,,,',
    ].join('\n'))
    writeFileSync(join(data, '原始资料', 'L1', '2026-12-17-华东客户-会议.md'), '# 华东客户沟通\n\n客户提到友商已给出比价方案。\n')
    writeFileSync(join(data, '原始资料', 'L1', '2026-10-01-华东客户-旧纪要.md'), '# 华东客户旧纪要\n\n关键联系人离职。\n')
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1, unit: 'yuan',
      fields: {
        id: { sourceColumn: '商机ID' }, name: { sourceColumn: '商机名称' }, customer: { sourceColumn: '客户' },
        amount: { sourceColumn: '金额' }, stage: { sourceColumn: '阶段' },
        budgetSeen: { sourceColumn: '已见预算口' }, decisionMakerSeen: { sourceColumn: '已见决策人' },
      },
      l1Caps: { maxDays: 30 },
    }))
    const health = await runHealth(data, { asOf: '2026-12-18' })
    assert.ok(health.sources.skipped.some((s: any) => /封顶/.test(String(s.reason))))
    const scan = await runScan(data, { asOf: '2026-12-18' })
    assert.equal(scan.l1.read, 1, 'scan must drop the >30d L1 file like health')
    assert.ok(!JSON.stringify(scan.filesRead).includes('2026-10-01'))
    assert.ok(JSON.stringify(scan.filesSkipped).includes('2026-10-01'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('mapped opportunity row with empty id stays visible as invalid, not silently dropped (BUG-124)', async () => {
  const { root, data } = makeMappingWorkspace()
  try {
    writeFileSync(join(data, '销售', '商机表.csv'), [
      'deal_code,deal_title,account_name,amount_wan,deal_stage,预计签约日',
      'OPP-901,智慧港口二期,岚山港务集团,960.5,Negotiation,2026-12-28',
      ',漏填ID商机,岚山港务集团,500,Negotiation,2026-12-28',
    ].join('\n'))
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1, unit: 'wan', stageMap: { Negotiation: '商务谈判' },
      fields: {
        id: { sourceColumn: 'deal_code' }, name: { sourceColumn: 'deal_title' },
        customer: { sourceColumn: 'account_name' }, amount: { sourceColumn: 'amount_wan' },
        stage: { sourceColumn: 'deal_stage' }, budgetSeen: { sourceColumn: null }, decisionMakerSeen: { sourceColumn: null },
      },
    }))
    const table: any = await loadTable(data, 'opportunities')
    assert.equal(table.rows.length, 2, 'the empty-id row must remain a record')
    const health: any = await runHealth(data, { asOf: '2026-12-18' })
    const text = JSON.stringify(health)
    assert.ok(text.includes('第 3 行'), 'health must mention row 3')
    assert.ok(text.includes('无法完整解析'), 'health must report the invalid row in unknowns')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
