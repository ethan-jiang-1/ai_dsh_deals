/**
 * Round-2 candidate: in a mapped heterogeneous opportunity table, stage
 * conversion uses `mapping.stageMap?.[rawStage]` (plain property lookup).
 * A raw stage equal to an Object.prototype key such as "constructor" yields
 * Object's constructor function as `fields.stage`. That function survives into
 * captureSnapshot: JSON.stringify drops the stage key, yet captureSnapshot
 * returns status "written", and the freshly written snapshot is then rejected
 * by its own listSnapshots validator ("金额或阶段无效").
 *
 * Baseline: 5fef2c2. Repro: node runtime/hunt2/engine-parsing/repro-mapped-stagemap-prototype.ts (exit 1)
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadTable } from '../../../../packages/dsh-deals-butler/src/engine/data.ts'
import { captureSnapshot, listSnapshots } from '../../../../packages/dsh-deals-butler/src/engine/snapshot.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-map-stage-proto-'))
try {
  mkdirSync(join(root, '销售'), { recursive: true })
  writeFileSync(join(root, '销售', '商机表.csv'),
    'deal_code,deal_title,account_name,amount_wan,deal_stage\nOPP-P,项目,客户,100,constructor\n')
  writeFileSync(join(root, '数据源映射.json'), JSON.stringify({
    schemaVersion: 1, unit: 'wan',
    fields: {
      id: { sourceColumn: 'deal_code' }, name: { sourceColumn: 'deal_title' }, customer: { sourceColumn: 'account_name' },
      amount: { sourceColumn: 'amount_wan' }, stage: { sourceColumn: 'deal_stage' },
      budgetSeen: { sourceColumn: null }, decisionMakerSeen: { sourceColumn: null },
    },
    // no stageMap entry for "constructor"; stageMap defaults to {}
  }))

  const table = await loadTable(root, 'opportunities')
  assert.equal(table.status, 'read', table.reason)
  assert.equal(typeof table.rows[0].fields.stage, 'string',
    `stage must remain the raw string "constructor" (or be reported as unknown), got ${typeof table.rows[0].fields.stage}`)

  const captured = await captureSnapshot(root, '2026-12-17')
  assert.equal(captured.status, 'written')
  const listed = await listSnapshots(root)
  assert.equal(listed.snapshots.length, 1,
    `captureSnapshot reported written, but its own reader skipped it: ${JSON.stringify(listed.skipped)}`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
