// Candidate A: the quarter component of ledgerSignature diverges between the host
// snapshot and presentationMeta when `quarter` is explicit but != the quarter of asOf.
// (a) host snapshot without ?quarter (UI default) uses quarterOfDate(asOf)=2026Q4,
//     deals_overview({asOf, quarter:'2026Q1'}) uses the explicit quarter -> signatures differ.
// (b) host snapshot ?quarter=2026Q1 vs deals_health({asOf}) uses quarterOfDate(asOf)=2026Q4.
// Same data, same asOf: isSessionDrifted() returns true -> false "底表已变" banner.
// Run: node runtime/hunt2/analysis-followup/repro-a-quarter-signature-drift.ts
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'
import { runOverview } from '../../../../packages/dsh-deals-butler/src/engine/overview.ts'
import { runHealth } from '../../../../packages/dsh-deals-butler/src/engine/health.ts'
import { buildOverviewMeta, buildHealthMeta } from '../../../../packages/dsh-deals-butler/src/tools/presentation-meta.ts'
import { isSessionDrifted } from '../../../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'
import { computeLedgerSignature } from '../../../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-quarter-sig-'))
try {
  const data = join(root, '生意管家')
  cpSync(join(import.meta.dirname, '../../../../deals-workspace/生意管家'), data, { recursive: true })
  const asOf = '2026-12-18' // Q4

  // (a) UI-default host snapshot (quarter inferred from asOf = 2026Q4) vs an explicit-quarter
  // deals_overview call (2026Q1) on the exact same data/asOf.
  const snap: any = await buildHomeSnapshot(data, { asOf })
  const hostSig = computeLedgerSignature(data, { asOf: snap.asOf, quarter: snap.quarter })
  const ovArgs = { asOf, quarter: '2026Q1' }
  const ovValue: any = await runOverview(data, ovArgs)
  const ovMeta: any = buildOverviewMeta(ovArgs, ovValue, data, data)
  console.log('host sig (2026Q4)', hostSig, 'overview meta sig (2026Q1)', ovMeta.ledgerSignature)
  const matter: any = {
    matterKind: 'overview', anchorType: 'contract', anchorId: 'HT-2026-047', anchorLabel: 'x',
    lastAsOf: asOf, lastLedgerSignature: ovMeta.ledgerSignature, lastVerdict: '',
    lastHeadline: '', evidenceRouteCompatible: true,
  }
  const driftedA = isSessionDrifted(matter, { asOf: snap.asOf, ledgerSignature: hostSig })
  console.log('explicit quarter -> isSessionDrifted:', driftedA)
  // (b) host snapshot with ?quarter=2026Q1 vs deals_health (no quarter arg, asOf=2026-12-18).
  const snapQ1: any = await buildHomeSnapshot(data, { asOf, quarter: '2026Q1' })
  const hostQ1Sig = computeLedgerSignature(data, { asOf: snapQ1.asOf, quarter: snapQ1.quarter })
  const hArgs = { asOf }
  const hValue: any = await runHealth(data, hArgs)
  const hMeta: any = buildHealthMeta(hArgs, hValue, data, data)
  console.log('host ?quarter=2026Q1 sig', hostQ1Sig, 'health meta sig', hMeta.ledgerSignature)
  const driftedB = isSessionDrifted({ ...matter, matterKind: 'deal', anchorType: 'opportunity', lastLedgerSignature: hMeta.ledgerSignature },
    { asOf: snapQ1.asOf, ledgerSignature: hostQ1Sig })
  console.log('host ?quarter -> isSessionDrifted:', driftedB)
  assert.equal(driftedA, false,
    'same data/asOf: explicit quarter=2026Q1 overview meta must not be marked drifted against the 2026Q4 host snapshot')

  assert.equal(driftedB, false,
    'same data/asOf: host snapshot with ?quarter=2026Q1 must share deals_health presentationMeta ledgerSignature')
} finally {
  rmSync(root, { recursive: true, force: true })
}
