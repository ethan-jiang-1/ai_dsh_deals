// Candidate: two valid snapshots with the same capturedAt but different amounts:
// listSnapshots/latestSnapshotBefore silently take the filename-localeCompare-last one
// and weekOverWeek reports available=true with no unknown. The tie is not surfaced,
// although duplicate/ambiguous baseline data elsewhere in the repo goes to unknowns.
// Run: node runtime/hunt2/analysis-followup/repro-e-duplicate-snapshot-tie.ts
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-dup-snap-'))
try {
  const data = join(root, '生意管家')
  mkdirSync(join(data, '销售'), { recursive: true })
  mkdirSync(join(data, '快照'), { recursive: true })
  writeFileSync(join(data, '销售/目标.csv'), '季度,目标金额\n2026Q4,10000000\n')
  writeFileSync(join(data, '销售/合同.csv'), '合同ID,签约日,合同金额\n')
  writeFileSync(join(data, '销售/回款计划.csv'), '合同ID,应回款日,应回款金额,已回款金额\n')
  writeFileSync(join(data, '销售/商机表.csv'), [
    '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
    'OPP-1,测试单,客户A,张三,5000000,方案报价,2026-12-30,是,是,,,',
  ].join('\n'))
  const mk = (amount: number) => JSON.stringify({ format: 1, capturedAt: '2026-12-10', opportunities: { 'OPP-1': { amountCents: amount, stage: '方案报价' } } })
  writeFileSync(join(data, '快照/a.json'), mk(1000000))
  writeFileSync(join(data, '快照/z.json'), mk(5000000)) // filename-last wins
  const snap: any = await buildHomeSnapshot(data, { asOf: '2026-12-18' })
  const wow = snap.overview.weekOverWeek
  console.log('baseline', wow.baselineFile, 'changes', wow.changes.map((c: any) => c.opportunityId + ':' + c.field))
  console.log('unknowns', snap.overview.unknowns.map((u: any) => u.item + ' | ' + u.reason))
  assert.ok(snap.overview.unknowns.some((u: any) => /快照|capturedAt|基线/.test(u.item + u.reason)),
    'ambiguous same-capturedAt baseline snapshots must be surfaced as an unknown (a.json=1000000 vs z.json=5000000)')
} finally {
  rmSync(root, { recursive: true, force: true })
}
