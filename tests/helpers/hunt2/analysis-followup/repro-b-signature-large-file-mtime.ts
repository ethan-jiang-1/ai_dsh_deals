// Candidate: for a legal table file > 2 MiB computeLedgerSignature hashes only
// size+mtimeMs, not the content. loadTable still reads the full file (up to 5 MiB).
// A same-size content edit that preserves mtime (e.g. rsync -t / utimes) leaves
// ledgerSignature unchanged -> drift detection misses the change.
// Run: node runtime/hunt2/analysis-followup/repro-b-signature-large-file-mtime.ts
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { computeLedgerSignature } from '../../../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'
import { loadTable } from '../../../../packages/dsh-deals-butler/src/engine/data.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-sig-large-'))
try {
  const data = join(root, '生意管家')
  mkdirSync(join(data, '销售'), { recursive: true })
  const header = '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注\n'
  const pad = '甲'.repeat(300)
  let body = ''
  for (let i = 0; i < 3000; i++) body += `OPP-${i},${pad}${i},客户,张三,1000000,方案报价,2026-12-30,是,是,,,\n`
  const file = join(data, '销售/商机表.csv')
  writeFileSync(file, header + body)
  const size = statSync(file).size
  assert.ok(size > 2 * 1024 * 1024, `need >2MiB table, got ${size}`)
  const asOf = '2026-12-18'
  const sig1 = computeLedgerSignature(data, { asOf, quarter: '2026Q4' })
  const st = statSync(file)
  // same-size edit: OPP-0 amount 1000000 -> 9000000 (same byte length)
  const body2 = body.replace('OPP-0,' + pad + '0,客户,张三,1000000,', 'OPP-0,' + pad + '0,客户,张三,9000000,')
  writeFileSync(file, header + body2)
  utimesSync(file, st.atimeMs / 1000, st.mtimeMs / 1000) // e.g. rsync -t preserves mtime
  const st2 = statSync(file)
  assert.equal(st2.size, st.size)
  assert.equal(st2.mtimeMs, st.mtimeMs)
  const t: any = await loadTable(data, 'opportunities')
  assert.equal(t.rows[0].fields.amount, '9000000')
  const sig2 = computeLedgerSignature(data, { asOf, quarter: '2026Q4' })
  console.log({ size, sig1, sig2 })
  assert.notEqual(sig2, sig1, 'ledgerSignature must change after a same-size content edit of a legal >2MiB table (mtime restored)')
} finally {
  rmSync(root, { recursive: true, force: true })
}
