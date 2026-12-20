// Hunt EMQ-01: solvePriceAtMarginBig returns a price above the true lowest
// rounded-margin price because the binary search assumes a monotonic predicate
// (rounded margin dips by 1 bp at floor-1 after an earlier qualifying price).
// Exit 1 = defect reproduced (script is intentionally red on the current build).
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const quoteCore = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/quote-core.ts')).href)
const quoteEngine = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/quote.ts')).href)
const rulesCore = await import(pathToFileURL(join(repoRoot, 'packages/dsh-deals-butler/src/engine/rules-core.ts')).href)

const rules = {
  floorMarginBps: 1200,
  targetMarginBps: 1800,
  maxStandardWarrantyYears: 2,
  minAdvanceRatioBps: 3000,
  fundingDaysAlert: 120,
}
// A normal-scale quote: 50,000,000 分 direct cost, 100 days at 500 元/day,
// 13% VAT, 6% surcharge, no warranty, no funding days, 30% advance.
// We set the quoted amount to 76515850 分, which the shared cost formula gives
// exactly 1800 bps (the target margin) with no must-negotiate clauses.
const input = {
  quoteAmountCents: 76515850,
  vatRateBps: 1300,
  directCostCents: 50000000,
  personDaysHundredths: 10_000,
  dayRateCents: 50_000,
  warrantyYears: 0,
  warrantyRateBps: 1500,
  avgFundedCents: 1000,
  annualCapitalRateBps: 300,
  fundingDays: 0,
  surchargeRateBps: 600,
  advanceRatioBps: 3000,
  scopeDefined: true,
  plannedDurationDays: 100,
}

const evaluated = quoteCore.evaluateSingleQuote(input, rules)
const target = evaluated.target.priceCents
if (target === null) {
  console.log('NEGATIVE CONTROL FAILED: solver unexpectedly returned no target price')
  process.exit(2)
}
const t = Number(target)
function marginAt(price: number) {
  return quoteCore.computeQuoteCostsBig({ ...input, quoteAmountCents: price }).grossMarginBps
}
let earlier: number | null = null
for (let q = Math.max(0, t - 1000); q < t; q++) {
  const m = marginAt(q)
  if (m !== null && m >= BigInt(rules.targetMarginBps)) { earlier = q; break }
}

// Show the user-visible consequence through the real server quote engine.
const ctx = {
  rules: structuredClone(rulesCore.DEFAULT_RULES),
  history: { status: 'missing', file: '报价/历史项目.csv', reason: 'test' },
  historyRows: [],
  asOf: '2026-12-18',
  quotesTable: { status: 'read', file: '报价/报价单.csv', headers: [] },
}
const quote = quoteEngine.computeQuote({
  quoteId: 'Q-TARGET', project: '目标价边界', customer: '客户甲', projectType: '工程',
  values: { ...input, quoteDate: '2026-12-18' }, record: { rowNumber: 2, fields: {}, raw: {} },
}, ctx)

console.log(JSON.stringify({
  quoteAmountCents: input.quoteAmountCents,
  verdict: quote.verdict,
  trueMarginBps: quote.trueMarginBps,
  solverTargetPriceCents: t,
  targetPriceMinus1Margin: String(marginAt(t - 1)),
  earliestQualifyingTargetPrice: earlier,
  marginAtEarliest: earlier === null ? null : String(marginAt(earlier)),
  priceVsTargetCents: quote.priceVsTargetCents,
  mustNegotiate: quote.mustNegotiate.map((x: any) => x.key),
}, null, 2))

if (earlier !== null) {
  console.log('DEFECT EMQ-01: contract says the target price is the LOWEST integer-cent price whose rounded margin >= target; an earlier qualifying price exists, so the reported target price is not minimal (and quote.verdict is 能接 while priceVsTargetCents is negative).')
  process.exit(1)
}
console.log('no defect')
