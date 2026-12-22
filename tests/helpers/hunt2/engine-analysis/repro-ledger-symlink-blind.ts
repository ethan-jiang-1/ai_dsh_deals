// P2 candidate: loadTable reads a table that is an in-dataDir symlink (realpath stays
// inside root), but computeLedgerSignature skips every symlinked path component, so a
// content change to that table never changes ledgerSignature (drift detection blind).
// Run: node runtime/hunt2/engine-analysis/repro-ledger-symlink-blind.ts
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { computeLedgerSignature } from '../../../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'
import { loadTable } from '../../../../packages/dsh-deals-butler/src/engine/data.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-sig-'))
try {
  const data = join(root, '生意管家')
  mkdirSync(join(data, '销售'), { recursive: true })
  mkdirSync(join(data, '原始资料'), { recursive: true })
  const real = join(data, '原始资料/真实商机表.csv')
  const header = '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口\n'
  writeFileSync(real, header + 'OPP-1,单,甲,1000,方案报价,2026-12-30,是,是\n')
  symlinkSync('../原始资料/真实商机表.csv', join(data, '销售/商机表.csv'))
  const t1: any = await loadTable(data, 'opportunities')
  assert.equal(t1.status, 'read', 'in-root symlinked table is accepted by loadTable')
  assert.equal(t1.rows[0].fields.amount, '1000')
  const s1 = computeLedgerSignature(data, { asOf: '2026-12-18', quarter: '2026Q4' })
  writeFileSync(real, header + 'OPP-1,单,甲,999999,方案报价,2026-12-30,是,是\n')
  const t2: any = await loadTable(data, 'opportunities')
  assert.equal(t2.rows[0].fields.amount, '999999')
  const s2 = computeLedgerSignature(data, { asOf: '2026-12-18', quarter: '2026Q4' })
  // EVIDENCE.md:25 requires ledgerSignature to cover the 20 key table/rule/state files
  // and detect same-day edits for the drift warning.
  assert.notEqual(s2, s1,
    `ledgerSignature stayed ${s1} after the table content changed from amount 1000 to 999999 ` +
    'through an in-root symlink; the change is invisible to drift detection')
} finally {
  rmSync(root, { recursive: true, force: true })
}
