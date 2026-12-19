import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { runHealth } from '../../packages/dsh-deals-butler/src/engine/health.ts'
import { captureSnapshot, listSnapshots } from '../../packages/dsh-deals-butler/src/engine/snapshot.ts'

const OPP_HEADER = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注'
const AS_OF = '2026-12-17'

function makeData() {
  const root = mkdtempSync(join(tmpdir(), 'deals-same-fact-'))
  const data = join(root, '生意管家')
  mkdirSync(join(data, '销售'), { recursive: true })
  writeFileSync(join(data, '销售/商机表.csv'), `${OPP_HEADER}\n`
    + 'OPP-1,原始行,客户A,张三,1000000,方案报价,2026-12-30,是,是,,,\n'
    + 'OPP-1,重复行,客户A,张三,9000000,商务谈判,2026-12-30,是,是,,,\n')
  return { root, data }
}

test('same fact: snapshot write, snapshot read and health read agree on the first duplicate opportunity', async () => {
  const { root, data } = makeData()
  try {
    const captured = await captureSnapshot(data, AS_OF)
    assert.equal(captured.status, 'written')

    const { snapshots } = await listSnapshots(data)
    assert.equal(snapshots.length, 1)
    const entry = snapshots[0].entries['OPP-1']
    assert.deepEqual(entry, { amountCents: 100000000, stage: '方案报价' })

    const health = await runHealth(data, { asOf: AS_OF })
    const opportunity = health.opportunities.find((item: any) => item.opportunityId === 'OPP-1')
    assert.ok(opportunity)
    assert.equal(opportunity.amountCents, entry.amountCents)
    assert.equal(opportunity.stage, entry.stage)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
