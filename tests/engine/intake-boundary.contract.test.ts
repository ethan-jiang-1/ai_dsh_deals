import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadTable } from '../../packages/dsh-deals-butler/src/engine/ledger/context.ts'
import { loadL1Sources } from '../../packages/dsh-deals-butler/src/engine/l1.ts'
import { createEvidenceChecker } from '../../packages/dsh-deals-butler/src/engine/ledger/evidence.ts'
import { loadRemoteCache } from '../../packages/dsh-deals-butler/src/engine/remote-cache.ts'
import { captureSnapshot, listSnapshots } from '../../packages/dsh-deals-butler/src/engine/snapshot.ts'
import { applyConfirmedMappingDeterministic, autoDraftColumnMapping } from '../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { parseMoneyToCents } from '../../packages/dsh-deals-butler/src/engine/money.ts'

function scratch(prefix: string): { root: string; data: string } {
  const root = mkdtempSync(join(tmpdir(), prefix))
  return { root, data: join(root, '生意管家') }
}

const MAP_HEADER = 'deal_code,deal_title,account_name,amount,deal_stage,预计签约日'

function writeMapping(data: string): void {
  mkdirSync(join(data, '销售'), { recursive: true })
  writeFileSync(join(data, '数据源映射.json'), JSON.stringify({
    schemaVersion: 1, unit: 'yuan', stageMap: {},
    fields: {
      id: { sourceColumn: 'deal_code' }, name: { sourceColumn: 'deal_title' }, customer: { sourceColumn: 'account_name' },
      amount: { sourceColumn: 'amount' }, stage: { sourceColumn: 'deal_stage' },
      budgetSeen: { sourceColumn: null }, decisionMakerSeen: { sourceColumn: null },
    },
  }))
}

test('BUG-195: mapped amount parser supports scientific notation and 元 suffix like standard path', async () => {
  const { root, data } = scratch('deals-mapped-amount-')
  try {
    writeMapping(data)
    for (const raw of ['1.2E+6', '120000元']) {
      writeFileSync(join(data, '销售', '商机表.csv'), [
        '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口',
        `OPP-1,项目甲,客户甲,${raw},商务谈判,2026-12-30,是,是`,
      ].join('\n') + '\n')
      const standard = await loadTable(data, 'opportunities')
      writeFileSync(join(data, '销售', '商机表.csv'), [
        MAP_HEADER,
        `OPP-1,项目甲,客户甲,${raw},商务谈判,2026-12-30`,
      ].join('\n') + '\n')
      const mapped = await loadTable(data, 'opportunities')
      assert.deepEqual(
        parseMoneyToCents(mapped.rows?.[0]?.fields?.amount),
        parseMoneyToCents(standard.rows?.[0]?.fields?.amount),
        `BUG-195: ${raw} 映射后金额解析必须与标准读取一致`,
      )
    }
    const spec: any = {
      schemaVersion: 1, sourceId: 's', sourceLabel: 's', targetTable: '销售/商机表',
      unit: 'yuan', amountMultiplierToCents: 100, unmappedBehavior: 'degrade-to-unknown', stageMap: {},
      fields: {
        id: { sourceColumn: 'id' }, name: { sourceColumn: 'name' }, customer: { sourceColumn: 'c' },
        amount: { sourceColumn: 'amt' }, stage: { sourceColumn: 'st' },
        budgetSeen: { sourceColumn: null }, decisionMakerSeen: { sourceColumn: null },
      },
    }
    const res = applyConfirmedMappingDeterministic(spec, [{ id: '1', name: 'n', c: 'c', amt: '1200元', st: 's' }])
    assert.equal(res.rows[0].amountCents, 120000n)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-196: L1 paragraphs split on mid-block markdown headings so excerpts remain literal', async () => {
  const { root, data } = scratch('deals-l1-midheading-')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '原始资料', 'L1'), { recursive: true })
    const header = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注'
    writeFileSync(join(data, '销售', '商机表.csv'), `${header}\nOPP-A,项目甲,客户甲,张三,1000000,方案报价,2026-12-30,是,是,,,\n`)
    writeFileSync(join(data, '原始资料', 'L1', '2026-12-10-客户甲-沟通.md'), [
      '# 客户甲沟通纪要', '', '客户已经启动选型，', '## 竞品分析', '竞品已经进入第二期交流。', '',
    ].join('\n'))
    const opportunities = await loadTable(data, 'opportunities')
    const l1 = await loadL1Sources(data, { opportunities })
    const checker = createEvidenceChecker(data)
    const first = l1.signals[0] ?? l1.interactions[0]
    assert.ok(first, '应生成 L1 signal/interaction')
    const checked = await checker.check({ file: first.fields.sourceFile, excerpt: first.fields.excerpt })
    assert.ok(checked.verified, `合法 Markdown 中夹标题的摘录应通过字面校验：${JSON.stringify(checked.reason ?? checked)}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-197: L1 opportunity attribution deduplicates duplicate opportunity IDs', async () => {
  const { root, data } = scratch('deals-l1-dup-opp-')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '原始资料', 'L1'), { recursive: true })
    const header = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注'
    const row = 'OPP-A,项目甲,客户甲,张三,1000000,方案报价,2026-12-30,是,是,,,'
    writeFileSync(join(data, '销售', '商机表.csv'), `${header}\n${row}\n${row}\n`)
    writeFileSync(join(data, '原始资料', 'L1', '2026-12-10-客户甲-沟通.md'), '# 客户甲沟通\n\n客户表示竞品已经进入第二期交流。\n')
    const opportunities = await loadTable(data, 'opportunities')
    const l1 = await loadL1Sources(data, { opportunities })
    assert.equal(l1.sources.read.length, 1, `重复商机 ID 不得让整份 L1 skipped：${JSON.stringify(l1.sources.skipped)}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-198: remote L0 single unparseable amount skips only that row instead of whole table', async () => {
  const { root, data } = scratch('deals-remote-unit-parse-')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '缓存', 'L0'), { recursive: true })
    writeMapping(data)
    const csv = [
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口',
      'OPP-1,项目甲,客户甲,abc,商务谈判,2026-12-30,是,是',
      'OPP-2,项目乙,客户乙,200000,商务谈判,2026-12-30,是,是',
    ].join('\n') + '\n'
    const mapping = {
      schemaVersion: 1, unit: 'yuan', stageMap: {},
      fields: {
        id: { sourceColumn: '商机ID' }, name: { sourceColumn: '商机名称' }, customer: { sourceColumn: '客户' },
        amount: { sourceColumn: '金额' }, stage: { sourceColumn: '阶段' },
        budgetSeen: { sourceColumn: '已见预算口' }, decisionMakerSeen: { sourceColumn: '已见决策人' },
      },
    }
    writeFileSync(join(data, '数据源映射.json'), JSON.stringify(mapping))
    writeFileSync(join(data, '销售', '商机表.csv'), csv)
    writeFileSync(join(data, '缓存', 'L0', '商机表.csv'), csv)
    const remote = await loadRemoteCache(data, { asOf: '2026-12-17', localOpportunities: [{ opportunityId: 'OPP-2', name: '项目乙', amountCents: 100, stage: '商务谈判' }] })
    assert.ok(remote.conflicts.length > 0, `首行坏金额不应拦截整表：${JSON.stringify(remote.skipped)}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-199: remote L0 ignores duplicate extra headers like local table loader', async () => {
  const { root, data } = scratch('deals-remote-extra-dup-')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '缓存', 'L0'), { recursive: true })
    const csv = [
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口,内部备注,内部备注',
      'OPP-1,项目甲,客户甲,100,商务谈判,2026-12-30,是,是,a,b',
    ].join('\n') + '\n'
    writeFileSync(join(data, '缓存', 'L0', '商机表.csv'), csv)
    writeFileSync(join(data, '销售', '商机表.csv'), csv)
    const remote = await loadRemoteCache(data, { asOf: '2026-12-17', localOpportunities: [] })
    assert.ok(remote.sources.length > 0, `远端重复额外列表头不应导致整表 skipped：${JSON.stringify(remote.skipped)}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-200: captureSnapshot EEXIST branch refuses to follow symlink outside dataDir', async () => {
  const { root, data } = scratch('deals-snap-symlink-')
  const outside = mkdtempSync(join(tmpdir(), 'deals-snap-symlink-out-'))
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '快照'), { recursive: true })
    writeFileSync(join(data, '销售', '商机表.csv'), '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\nOPP-1,项目甲,客户甲,100,商务谈判,2026-12-30,是,是\n')
    writeFileSync(join(outside, 'secret.json'), JSON.stringify({ format: 1, capturedAt: '2026-12-17', opportunities: { OUTSIDE_1: { amountCents: 1, stage: 'x' }, OUTSIDE_2: { amountCents: 2, stage: 'y' }, OUTSIDE_3: { amountCents: 3, stage: 'z' } } }))
    symlinkSync(join(outside, 'secret.json'), join(data, '快照', '2026-12-17.json'))
    const listed = await listSnapshots(data)
    assert.equal(listed.skipped.length, 1, 'listSnapshots 应拒绝该符号链接快照')
    const cap: any = await captureSnapshot(data, '2026-12-17')
    assert.equal(cap.status, 'exists')
    assert.equal(cap.count, null)
    assert.ok(cap.existingError, '应返回拒绝读取原因')
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

test('BUG-209: autoDraftColumnMapping does not map foreign-currency columns as CNY wan', () => {
  for (const header of ['金额（万美金）', '金额（万港元）', '金额（万新币）', '金额（万越南盾）']) {
    const draft = autoDraftColumnMapping(['商机ID', '商机名称', '客户', header, '阶段'], { sourceId: 's', sourceLabel: 's' })
    assert.equal(draft.fields.amount.sourceColumn, null, `BUG-209: ${header} must not auto-map as CNY`)
  }
})

test('BUG-210: CSV rows with content only in extra columns are skipped like xlsx', async () => {
  const { root, data } = scratch('deals-csv-extra-only-')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    writeFileSync(join(data, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口,内部备注',
      'OPP-1,项目甲,客户甲,1000,商务谈判,2026-12-30,是,是,ok',
      ',,,,,,,,仅备注有值',
    ].join('\n') + '\n')
    const table = await loadTable(data, 'opportunities')
    assert.equal(table.rows.length, 1, `BUG-210: extra-only row should be skipped, got ${table.rows.length}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-211: deals_health pipeline unknown forwards snapshot tie reason', async () => {
  const { root, data } = scratch('deals-health-snap-tie-')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '快照'), { recursive: true })
    writeFileSync(join(data, '销售', '商机表.csv'), '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\nOPP-1,甲,客户甲,1000,商务谈判,2026-12-30,是,是\n')
    writeFileSync(join(data, '快照', 'a.json'), JSON.stringify({ format: 1, capturedAt: '2026-12-10', opportunities: { 'OPP-1': { amountCents: 100000, stage: '商务谈判' } } }))
    writeFileSync(join(data, '快照', 'z.json'), JSON.stringify({ format: 1, capturedAt: '2026-12-10', opportunities: { 'OPP-1': { amountCents: 100000, stage: '商务谈判' } } }))
    const health: any = await runHealth(data, { asOf: '2026-12-17' })
    const pipeUnknown = health.unknowns.find((u: any) => u.item === 'Pipeline 虚高')
    assert.ok(pipeUnknown?.reason?.includes('capturedAt 相同'), `BUG-211: expected tie reason, got ${JSON.stringify(pipeUnknown)}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-212: remote L0 duplicate ID with invalid first row does not accept later duplicate row', async () => {
  const { root, data } = scratch('deals-remote-dup-first-invalid-')
  try {
    mkdirSync(join(data, '销售'), { recursive: true })
    mkdirSync(join(data, '缓存', 'L0'), { recursive: true })
    const csv = [
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口',
      'OPP-1,项目甲,客户甲,abc,商务谈判,2026-12-30,是,是',
      'OPP-1,项目甲,客户甲,200,商务谈判,2026-12-30,是,是',
    ].join('\n') + '\n'
    writeFileSync(join(data, '销售', '商机表.csv'), csv)
    writeFileSync(join(data, '缓存', 'L0', '商机表.csv'), csv)
    const remote = await loadRemoteCache(data, {
      asOf: '2026-12-17',
      localOpportunities: [{ opportunityId: 'OPP-1', name: '项目甲', amountCents: 100, stage: '商务谈判' }],
    })
    assert.equal(remote.conflicts.length, 0, `BUG-212: later duplicate row should not be accepted, got ${JSON.stringify(remote.conflicts)}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
