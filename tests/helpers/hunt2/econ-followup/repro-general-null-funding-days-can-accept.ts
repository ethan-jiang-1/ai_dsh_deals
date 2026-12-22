/**
 * Repro: general-fallback accepts knownFundingDays: null (the schema's only way to say
 * "funding days unknown") without adding an unknown or forcing 待核实; it silently uses
 * financing = 0 and returns 能接, violating the anti-self-deception promise.
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'

const generalFallback: any = {
  grossRevenueCents: 100_000_000, vatRateBps: 600, surchargeRateBps: 1200,
  knownCosts: [{ label: '已知成本', amountCents: 20_000_000, verified: true }],
  knownFundingDays: null, annualCapitalRateBps: 600,
  floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
}
const input: any = {
  archetypeId: 'general-fallback', dealId: 'GEN-NULL-DAYS', title: '回款账期未知仍能接', customer: 'C',
  asOf: '2026-12-22', generalFallback, unknowns: [], evidence: [],
}
const res = evaluateDealEconomics(input)
console.log('verdict =', res.verdict, 'confidence =', res.confidence, 'margin =', res.primaryMetric.valueBps)
console.log('financingCents =', res.generalFallback!.financingCents, 'uncertainUpperBoundOnly =', res.primaryMetric.uncertainUpperBoundOnly)
console.log('cashflow =', res.cashflow.map((m) => `${m.dayLabel}:${m.cumulativeCents}`).join(' | '))

// Same known numbers with an asserted funding period (90d) are still comfortably above target; the
// defect is that unknown days are treated as zero cost instead of 待核实.
if (res.verdict === '能接' && generalFallback.knownFundingDays === null && res.generalFallback!.financingCents === 0n) {
  console.error('BUG: general-fallback 的 knownFundingDays=null 表示回款账期未知，引擎却按 financing=0 直接判 能接（confidence 仅 推断），没有锁死 待核实')
  process.exit(1)
}
console.log('OK: unknown funding days never yields a green verdict')
