import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_QUOTE_ADJUSTER_FIXED_CENTS,
  SANDBOX_INPUT_BOUNDS,
  applyQuoteOverlayClauses,
  computeQuoteAdjusterDeltaBig,
  computeQuoteCostsBig,
  computeOverviewFiguresForThreshold,
  evaluateQuoteVerdictOnly,
  evaluateSingleQuote,
  parseMoneyYuanToCents,
  parsePersonDaysInputToHundredths,
  type QuoteCalcInput,
  type QuoteCostAdjusterSpec,
  type QuoteOverlayClauseRule,
  type QuoteRules,
} from '../../packages/dsh-deals-butler/src/engine/quote-core.ts'

// Boundary values for the ten `quote-core` comparison sites whose semantics are
// load-bearing at the exact equality point. A flipped operator (`<` vs `<=`)
// must fail one of these assertions; see checks/test-teeth.ts canaries.

const RULES: QuoteRules = {
  floorMarginBps: 1200,
  targetMarginBps: 1800,
  maxStandardWarrantyYears: 2,
  minAdvanceRatioBps: 3000,
  fundingDaysAlert: 120,
}

const BASE: QuoteCalcInput = {
  quoteAmountCents: 880_000_000,
  vatRateBps: 900,
  directCostCents: 460_000_000,
  personDaysHundredths: 120_000,
  dayRateCents: 180_000,
  warrantyYears: 3,
  warrantyRateBps: 150,
  avgFundedCents: 500_000_000,
  annualCapitalRateBps: 600,
  fundingDays: 180,
  surchargeRateBps: 1200,
  advanceRatioBps: 2000,
  scopeDefined: false,
  plannedDurationDays: 150,
}

function customClause(
  id: string,
  severity: QuoteOverlayClauseRule['severity'],
  when: QuoteOverlayClauseRule['when'],
): QuoteOverlayClauseRule {
  return { id, label: id, severity, when, negotiationScript: 'test clause', enabled: true }
}

test('input boundary equality: person-days max and -MAX_SAFE money are accepted on the exact edge', () => {
  const maxDays = SANDBOX_INPUT_BOUNDS.personDaysMax
  assert.deepEqual(parsePersonDaysInputToHundredths(String(maxDays)), { ok: true, value: maxDays * 100 })
  assert.deepEqual(parsePersonDaysInputToHundredths(String(maxDays - 1)), { ok: true, value: (maxDays - 1) * 100 })
  assert.equal(parsePersonDaysInputToHundredths(`${maxDays}.01`).ok, false)

  assert.equal(parseMoneyYuanToCents('-90071992547409.90'), -(Number.MAX_SAFE_INTEGER - 1))
  assert.equal(parseMoneyYuanToCents('-90071992547409.91'), -Number.MAX_SAFE_INTEGER)
  assert.throws(() => parseMoneyYuanToCents('-90071992547409.92'))
})

test('overlay clauses: a gte predicate matches at equality and an info severity survives', () => {
  const costs = computeQuoteCostsBig(BASE)
  const gte = customClause('clause.gte', 'warn', { op: 'gte', metric: 'fundingDays', value: 180 })
  assert.deepEqual(
    applyQuoteOverlayClauses([], BASE, costs, { customClauses: [gte] }).map((item) => item.key),
    ['clause.gte'],
  )

  const above = customClause('clause.gt', 'warn', { op: 'gte', metric: 'fundingDays', value: 181 })
  assert.deepEqual(applyQuoteOverlayClauses([], BASE, costs, { customClauses: [above] }), [])
  const below = customClause('clause.lt', 'warn', { op: 'gte', metric: 'fundingDays', value: 179 })
  assert.deepEqual(
    applyQuoteOverlayClauses([], BASE, costs, { customClauses: [below] }).map((item) => item.key),
    ['clause.lt'],
  )

  const info = customClause('clause.info', 'info', { op: 'eq', metric: 'always', value: true })
  const applied = applyQuoteOverlayClauses([], BASE, costs, { customClauses: [info] })
  assert.equal(applied.find((item) => item.key === 'clause.info')?.severity, 'info')
})

test('adjuster boundaries: fixed cents edges and a quoteGross adjuster with an exact expected floor', () => {
  const bases = { revExVatCents: 100n, quoteGrossCents: 113n, directCostCents: 50n }
  const atMax: QuoteCostAdjusterSpec = {
    id: 'adj.max',
    label: 'max',
    kind: 'cost',
    basis: 'fixedCents',
    fixedCents: MAX_QUOTE_ADJUSTER_FIXED_CENTS,
    enabled: true,
  }
  assert.equal(computeQuoteAdjusterDeltaBig([atMax], bases).totalAdjusterCostCents, BigInt(MAX_QUOTE_ADJUSTER_FIXED_CENTS))
  assert.equal(
    computeQuoteAdjusterDeltaBig([{ ...atMax, fixedCents: MAX_QUOTE_ADJUSTER_FIXED_CENTS - 1 }], bases).totalAdjusterCostCents,
    BigInt(MAX_QUOTE_ADJUSTER_FIXED_CENTS - 1),
  )
  assert.equal(
    computeQuoteAdjusterDeltaBig([{ ...atMax, fixedCents: MAX_QUOTE_ADJUSTER_FIXED_CENTS + 1 }], bases).totalAdjusterCostCents,
    0n,
  )

  const quoteGross: QuoteCostAdjusterSpec = {
    id: 'adj.quote-gross',
    label: '2% of quote gross',
    kind: 'cost',
    basis: 'quoteGross',
    rateBps: 200,
    enabled: true,
  }
  const unadjusted = evaluateSingleQuote(BASE, RULES)
  const adjusted = evaluateSingleQuote(BASE, RULES, [quoteGross])
  // 913_516_565 comes from the existing hand-checked floor case; a 2% quote-gross
  // cost raises the price needed for the 12% floor to 938_333_888 (not an echo).
  assert.equal(unadjusted.floor.priceCents, 913_516_565n)
  assert.equal(adjusted.floor.priceCents, 938_333_888n)
  assert.equal(adjusted.floor.marginBps, BigInt(RULES.floorMarginBps))
})

test('threshold equality: fundingDays at the alert line adds no term; the exact floor margin is 有条件接', () => {
  for (const [fundingDays, hasTerm] of [
    [RULES.fundingDaysAlert - 1, false],
    [RULES.fundingDaysAlert, false],
    [RULES.fundingDaysAlert + 1, true],
  ] as const) {
    const evaluated = evaluateSingleQuote({ ...BASE, fundingDays }, RULES)
    assert.equal(evaluated.mustNegotiate.some((item) => item.key === 'terms'), hasTerm, `fundingDays=${fundingDays}`)
  }

  const belowFloor = evaluateQuoteVerdictOnly({ ...BASE, quoteAmountCents: 913_516_564 }, RULES)
  assert.equal(belowFloor.costs.grossMarginBps, BigInt(RULES.floorMarginBps - 1))
  assert.equal(belowFloor.verdict, '不能接')
  const atFloor = evaluateQuoteVerdictOnly({ ...BASE, quoteAmountCents: 913_516_565 }, RULES)
  assert.equal(atFloor.costs.grossMarginBps, BigInt(RULES.floorMarginBps))
  assert.equal(atFloor.verdict, '有条件接')
  const aboveFloor = evaluateQuoteVerdictOnly({ ...BASE, quoteAmountCents: 913_627_565 }, RULES)
  assert.equal(aboveFloor.costs.grossMarginBps, BigInt(RULES.floorMarginBps + 1))
  assert.equal(aboveFloor.verdict, '有条件接')
})

test('quarter-end equality: Q1 3/31 and Q4 12/31 are inside the window; a -MAX_SAFE gap is representable', () => {
  const stage = 'stage'
  const q1Count = (date: string) =>
    computeOverviewFiguresForThreshold(0, 0, [{ expectedCloseDate: date, stage, amountCents: 100 }], '2026Q1', { [stage]: 5000 }, 3000)?.includedCount
  const q4Count = (date: string) =>
    computeOverviewFiguresForThreshold(0, 0, [{ expectedCloseDate: date, stage, amountCents: 100 }], '2026Q4', { [stage]: 5000 }, 3000)?.includedCount
  assert.equal(q1Count('2026-03-30'), 1)
  assert.equal(q1Count('2026-03-31'), 1)
  assert.equal(q1Count('2026-04-01'), 0)
  assert.equal(q4Count('2026-12-30'), 1)
  assert.equal(q4Count('2026-12-31'), 1)
  assert.equal(q4Count('2027-01-01'), 0)

  const gap = computeOverviewFiguresForThreshold(0, Number.MAX_SAFE_INTEGER, [], '2026Q1', {}, 3000)
  assert.ok(gap !== null)
  assert.equal(gap.gapCents, -Number.MAX_SAFE_INTEGER)
  const gapNeighbor = computeOverviewFiguresForThreshold(0, Number.MAX_SAFE_INTEGER - 1, [], '2026Q1', {}, 3000)
  assert.equal(gapNeighbor?.gapCents, -Number.MAX_SAFE_INTEGER + 1)
  const tooLarge = computeOverviewFiguresForThreshold(
    0,
    Number.MAX_SAFE_INTEGER,
    [{ expectedCloseDate: '2026-01-05', stage, amountCents: 1 }],
    '2026Q1',
    { [stage]: 5000 },
    3000,
  )
  assert.equal(tooLarge, null)
})
