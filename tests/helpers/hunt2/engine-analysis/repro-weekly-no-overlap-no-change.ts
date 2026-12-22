// P1 candidate: with a baseline snapshot whose entries do not overlap the current
// opportunity table (all deals new / snapshot empty), weekOverWeek is "available"
// with zero changes and the model-visible render claims "金额和阶段都没有变化。"
// while the snapshot proves the old deal is gone and the new one is unseen.
// Run: node runtime/hunt2/engine-analysis/repro-weekly-no-overlap-no-change.ts
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runOverview } from '../../../../packages/dsh-deals-butler/src/engine/overview.ts'
import { renderOverview } from '../../../../packages/dsh-deals-butler/src/tools/render.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-weekly-'))
try {
  const data = join(root, '生意管家')
  mkdirSync(join(data, '销售'), { recursive: true })
  mkdirSync(join(data, '快照'), { recursive: true })
  writeFileSync(join(data, '销售/目标.csv'), '季度,目标金额\n2026Q4,1000000\n')
  writeFileSync(join(data, '销售/合同.csv'), '合同ID,签约日,合同金额\n')
  writeFileSync(join(data, '销售/商机表.csv'),
    '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
    + 'OPP-NEW,新单,甲,500000,方案报价,2026-12-20,是,是\n')
  writeFileSync(join(data, '快照/2026-12-10.json'), JSON.stringify({
    format: 1, capturedAt: '2026-12-10',
    opportunities: { 'OPP-OLD': { amountCents: 100, stage: '方案报价' } },
  }))
  const result: any = await runOverview(data, { asOf: '2026-12-17' })
  assert.equal(result.weekOverWeek.available, true)
  assert.equal(result.weekOverWeek.changes.length, 0)
  const text = renderOverview(result)
  // Contract DATA-CONTRACT.md:196: 周环比 compares against the latest earlier snapshot.
  // There is no overlapping opportunity: no comparison happened, so "no change" is an
  // unsupported conclusion (the baseline has OPP-OLD which is absent now; OPP-NEW is new).
  assert.ok(!text.includes('金额和阶段都没有变化'),
    'render claims "金额和阶段都没有变化" although zero opportunities were compared; '
    + `baseline has OPP-OLD, current table has only OPP-NEW. weekOverWeek=${JSON.stringify(result.weekOverWeek)}`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
