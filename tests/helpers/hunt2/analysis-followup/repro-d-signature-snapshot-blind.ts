// Candidate: ledgerSignature (the "账本已变" drift oracle) never hashes 快照/*.json.
// Adding a weekly snapshot changes weekOverWeek / pipelineInflation conclusions for
// the same dataDir+asOf+quarter, but the signature is byte-identical -> no drift warning.
// Run: node runtime/hunt2/analysis-followup/repro-d-signature-snapshot-blind.ts
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { computeLedgerSignature } from '../../../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'
import { captureSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/snapshot.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-sig-snapshot-'))
try {
  const data = join(root, '生意管家')
  cpSync(join(import.meta.dirname, '../../../../deals-workspace/生意管家'), data, { recursive: true })
  rmSync(join(data, '快照'), { recursive: true, force: true })
  const asOf = '2026-12-18'
  const sig1 = computeLedgerSignature(data, { asOf, quarter: '2026Q4' })
  const before: any = await buildHomeSnapshot(data, { asOf })
  assert.equal(before.overview.weekOverWeek.available, false)
  const cap: any = await captureSnapshot(data, '2026-12-11')
  assert.equal(cap.status, 'written')
  const sig2 = computeLedgerSignature(data, { asOf, quarter: '2026Q4' })
  const after: any = await buildHomeSnapshot(data, { asOf })
  assert.equal(after.overview.weekOverWeek.available, true, 'snapshot changed the overview conclusion')
  console.log({ sig1, sig2, beforeAvailable: before.overview.weekOverWeek.available, afterAvailable: after.overview.weekOverWeek.available })
  assert.notEqual(sig2, sig1,
    'adding 快照/2026-12-11.json changed weekOverWeek conclusions but ledgerSignature stayed identical')
} finally {
  rmSync(root, { recursive: true, force: true })
}
