import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runOverview } from '../../packages/dsh-deals-butler/src/engine/overview.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const AS_OF = '2026-12-17'

test('M1 demo figures use code-computed cents, high-confidence deals, and gap candidates', async () => {
  const result = await runOverview(DEMO, { asOf: AS_OF })
  assert.equal(result.quarter, '2026Q4')
  assert.deepEqual(result.figures, {
    targetCents: 4000000000,
    signedCents: 1150000000,
    highConfidenceCents: 2000000000,
    gapCents: 850000000,
    confidence: { target: '已证实', signed: '已证实', highConfidence: '推断', gap: '推断' },
    confidenceCode: { target: 'confirmed', signed: 'confirmed', highConfidence: 'inferred', gap: 'inferred' },
  })
  assert.deepEqual(result.gapCoverage.deals.map((deal: any) => deal.opportunityId), ['OPP-1102', 'OPP-1105', 'OPP-1106'])
  assert.deepEqual(result.gapCoverage.deals.map((deal: any) => deal.missingCondition), [
    '预算口未确认；方案范围未锁定；决策人未见',
    '质保年限待谈；采购流程未走',
    '招标准入资质未确认；技术交流刚启动',
  ])
  assert.equal(result.collections.available, true)
  assert.equal(result.collections.dueCents, 655000000)
  assert.equal(result.collections.receivedCents, 340000000)
  assert.equal(result.collections.outstandingCents, 315000000)
  assert.equal(result.collections.overdueCents, 75000000)
  assert.deepEqual(result.unknowns, [])
})

test('M1 compares amount and stage with the latest earlier snapshot', async () => {
  const result = await runOverview(DEMO, { asOf: AS_OF })
  assert.equal(result.weekOverWeek.available, true)
  assert.equal(result.weekOverWeek.baselineFile, '快照/2026-12-10.json')
  assert.equal(result.weekOverWeek.changes.length, 2)
  assert.equal(result.weekOverWeek.changes[0].opportunityId, 'OPP-1101')
  assert.equal(result.weekOverWeek.changes[0].deltaCents, 200000000)
  assert.equal(result.weekOverWeek.changes[0].reason, '客户口头把二期纳入本期，尚未上会确认')
  assert.equal(result.weekOverWeek.changes[1].opportunityId, 'OPP-1102')
  assert.equal(result.weekOverWeek.changes[1].deltaCents, -100000000)
  const snapshotFile = result.weekOverWeek.changes[0].evidence[1].file
  assert.ok(typeof snapshotFile === 'string')
  assert.match(snapshotFile, /^快照\//)
})

test('M1 reports missing inputs instead of fabricating figures', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-overview-empty-'))
  try {
    const result = await runOverview(join(root, '生意管家'), { asOf: AS_OF })
    assert.equal(result.figures.targetCents, null)
    assert.equal(result.figures.signedCents, null)
    assert.equal(result.figures.highConfidenceCents, null)
    assert.equal(result.figures.gapCents, null)
    assert.equal(result.confidence, '缺失')
    assert.match(result.headline, /本季缺口暂时算不出来/)
    assert.ok(result.unknowns.some((item: any) => item.item === '本季目标'))
    assert.ok(result.sources.skipped.length >= 4)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('M1 gap wording does not call amount-sorted candidates a most-likely outcome', async () => {
  const result = await runOverview(DEMO, { asOf: AS_OF })
  assert.doesNotMatch(result.headline, /最可能/)
  assert.match(result.headline, /缺口/)
})

test('BUG-262: duplicate 合同ID rows are deduplicated, flagged in unknowns, and downgrade signed confidence', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug262-'))
  try {
    mkdirSync(join(root, '销售'), { recursive: true })
    writeFileSync(join(root, '销售/目标.csv'), '季度,目标金额\n2026Q4,1000000\n')
    writeFileSync(join(root, '销售/合同.csv'), [
      '合同ID,签约日,合同金额',
      'C-1,2026-11-01,400000',
      'C-1,2026-11-05,400000',
    ].join('\n'))
    writeFileSync(join(root, '销售/商机表.csv'), '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注\n')
    const result = await runOverview(root, { asOf: AS_OF, quarter: '2026Q4' })
    assert.equal(result.figures.signedCents, 40_000_000, 'BUG-262: duplicate 合同ID must not double count signed amount')
    assert.equal(result.figures.gapCents, 60_000_000)
    assert.equal(result.figures.confidence.signed, '推断')
    assert.ok(result.unknowns.some((u: any) => u.item === '合同表' && /C-1/.test(u.reason)), `BUG-262: expected duplicate contract unknown, got ${JSON.stringify(result.unknowns)}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-428: overview rejects negative receivable amounts with partial=true and unknowns while keeping zero and positive rows', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug428-overview-'))
  try {
    mkdirSync(join(root, '销售'), { recursive: true })
    writeFileSync(join(root, '销售/目标.csv'), '季度,目标金额\n2026Q4,1000000\n')
    writeFileSync(join(root, '销售/合同.csv'), [
      '合同ID,客户,合同名称,签约日,合同金额',
      'C-NEG-REC,甲,负已收,2026-11-01,1000000',
      'C-NEG-DUE,乙,负应收,2026-11-01,1000000',
      'C-ZERO,丙,零元,2026-11-01,1000000',
      'C-OK,丁,正常,2026-11-01,1000000',
    ].join('\n'))
    writeFileSync(join(root, '销售/回款计划.csv'), [
      '合同ID,应回款日,应回款金额,已回款金额',
      'C-NEG-REC,2026-12-01,500000,-200000',
      'C-NEG-DUE,2026-12-10,-100000,0',
      'C-ZERO,2026-12-15,0,0',
      'C-OK,2026-12-15,300000,100000',
    ].join('\n'))
    writeFileSync(join(root, '销售/商机表.csv'), '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注\n')
    const result = await runOverview(root, { asOf: AS_OF, quarter: '2026Q4' })
    assert.equal(result.collections.available, true)
    assert.equal(result.collections.partial, true)
    assert.equal(result.collections.dueCents, 30_000_000)
    assert.equal(result.collections.receivedCents, 10_000_000)
    assert.equal(result.collections.outstandingCents, 20_000_000)
    assert.equal(result.collections.items.length, 2, 'zero and positive milestones remain valid; negative rows excluded')
    assert.ok(result.unknowns.some((u: any) => u.item === '回款计划' && /负/.test(u.reason) && /C-NEG-REC/.test(u.reason)))
    assert.ok(result.unknowns.some((u: any) => u.item === '回款计划' && /负/.test(u.reason) && /C-NEG-DUE/.test(u.reason)))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
