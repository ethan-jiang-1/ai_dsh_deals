import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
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
  })
  assert.deepEqual(result.gapCoverage.deals.map((deal: any) => deal.opportunityId), ['OPP-1102', 'OPP-1105', 'OPP-1106'])
  assert.deepEqual(result.gapCoverage.deals.map((deal: any) => deal.missingCondition), [
    '预算口未确认；方案范围未锁定；决策人未见',
    '质保年限待谈；采购流程未走',
    '招标准入资质未确认；技术交流刚启动',
  ])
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
  assert.match(result.weekOverWeek.changes[0].evidence[1].file, /^快照\//)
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
