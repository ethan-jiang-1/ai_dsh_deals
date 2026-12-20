/**
 * Candidate 06 (P2) — captureSnapshot stores entries in a plain `{}` keyed by
 * the user-supplied 商机ID. An opportunity whose ID is `__proto__` hits the
 * Object.prototype setter instead of creating an own property: it is silently
 * dropped from 快照/YYYY-MM-DD.json and from `count` (no skipped entry, no
 * unknown). Validation still reads that opportunity everywhere else, so the
 * baseline silently loses one deal.
 *
 * Root cause: packages/dsh-deals-butler/src/engine/snapshot.ts:175-195
 *   (const entries: Record<string, any> = {}; entries[row.id] = {...})
 * Contract anchor: docs/design/DATA-CONTRACT.md#周快照 (快照记录商机金额与阶段;
 *   duplicate/坏行进入 skipped/unknown, 不静默丢数据)
 *
 * Exit 1 == reproduced.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { captureSnapshot } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/engine/snapshot.ts'
import { runScan } from '/Users/bowhead/ai_dsh_deals/packages/dsh-deals-butler/src/engine/scan.ts'
import { REPO } from './lib.ts'

const root = mkdtempSync(join(REPO, 'runtime/hunt/tools-host-evidence/ws-snapshot-proto-'))
const data = join(root, '生意管家')
let failures = 0
try {
  mkdirSync(join(data, '销售'), { recursive: true })
  writeFileSync(join(data, '销售/商机表.csv'),
    '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注\n'
    + 'OPP-1,正常单,客户甲,张三,1000000,方案报价,2026-12-30,是,是,,,\n'
    + '__proto__,边界单,客户乙,李四,2000000,需求确认,2026-12-31,是,是,,,\n')
  const scan = await runScan(data)
  console.log('商机表 rows read =', scan.tables.find((t: any) => t.name === 'opportunities')?.rows)
  const result = await captureSnapshot(data, '2026-12-17')
  console.log('captureSnapshot result =', JSON.stringify({ status: result.status, count: result.count, skipped: result.skipped }))
  const raw = JSON.parse(readFileSync(join(data, '快照/2026-12-17.json'), 'utf8'))
  console.log('snapshot opportunity keys =', Object.keys(raw.opportunities), '| has own __proto__ =', Object.prototype.hasOwnProperty.call(raw.opportunities, '__proto__'))
  if (result.status !== 'written' || result.count !== 2 || !Object.prototype.hasOwnProperty.call(raw.opportunities, '__proto__')) {
    failures++
    console.log('  FAIL: one of the 2 valid opportunities (ID __proto__) vanished from the snapshot with no skipped/unknown entry')
  }
} finally {
  rmSync(root, { recursive: true, force: true })
}

if (failures > 0) {
  console.error('\nREPRO: an opportunity with ID __proto__ is silently dropped from deals_snapshot.')
  process.exitCode = 1
} else {
  console.log('\nOK: both opportunities are written (own __proto__ key).')
}
