// P1 candidate: previewPastedQuote silently clamps the user-stated warranty/funding to
// values far below the quote-core sandbox input bounds, so the pre-flight verdict can
// contradict the quote-core verdict for the same stated terms.
// Run: node runtime/hunt2/engine-analysis/repro-preview-warranty-clamp.ts
import assert from 'node:assert/strict'
import { buildHomeSnapshot } from '../../../../packages/dsh-deals-butler/src/engine/home.ts'
import { previewPastedQuote } from '../../../../packages/dsh-deals-butler/src/engine/session-matter-core.ts'
import { evaluateSingleQuote, SANDBOX_INPUT_BOUNDS } from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { copyDemo } from './helpers.ts'

const { dataDir, cleanup } = copyDemo()
try {
  const snap: any = await buildHomeSnapshot(dataDir, { asOf: '2026-12-17' })
  const q = snap.quotes.quotes[0]
  // A legal quote amount under SANDBOX_INPUT_BOUNDS.quoteAmountYuanMax.
  q.inputs.quoteAmountCents = 1_330_000_000
  const statedWarranty = 30 // SANDBOX_INPUT_BOUNDS.warrantyYearsMax === 100
  const statedFunding = 5000 // SANDBOX_INPUT_BOUNDS.fundingDaysMax === 36500
  assert.ok(statedWarranty <= SANDBOX_INPUT_BOUNDS.warrantyYearsMax)
  assert.ok(statedFunding <= SANDBOX_INPUT_BOUNDS.fundingDaysMax)

  const oracle = evaluateSingleQuote(
    { ...q.inputs, warrantyYears: statedWarranty, fundingDays: statedFunding },
    snap.effectiveRules.quote,
  )
  const preview = previewPastedQuote(`客户说质保 ${statedWarranty} 年、垫资 ${statedFunding} 天`, snap, q.quoteId)
  assert.ok(preview, 'preview must exist for a text that states warranty/funding')

  // Contract (EVIDENCE.md: "previewPastedQuote delegates directly to quote-core.ts with exact BigInt parity",
  // session-matter.contract.test.ts:57) and the sandbox input contract (quote-core SANDBOX_INPUT_BOUNDS)
  // require the stated in-range terms to be simulated as stated.
  assert.equal(preview.simWarrantyYears, statedWarranty,
    `stated warranty ${statedWarranty} was silently clamped to ${preview.simWarrantyYears}`)
  assert.equal(preview.simFundingDays, statedFunding,
    `stated funding ${statedFunding} was silently clamped to ${preview.simFundingDays}`)
  assert.equal(preview.simVerdict, oracle.verdict,
    `preview verdict ${preview.simVerdict} (margin ${preview.simMargin}) != quote-core verdict ${oracle.verdict} ` +
    `(margin ${String(oracle.costs.grossMarginBps)} bps) for the stated terms`)
} finally {
  cleanup()
}
