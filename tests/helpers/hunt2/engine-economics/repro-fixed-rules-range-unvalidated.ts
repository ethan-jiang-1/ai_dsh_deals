/**
 * Repro: fixedDelivery.rules 的 floorMarginBps/targetMarginBps 没做 RULE_LIMITS 范围校验
 * （analyze-schema 只有 type:'integer'，evaluator 直接 BigInt 比较）。负阈值可把 不能接 翻成 能接。
 * bug 存在时 exit 1。
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { RULE_LIMITS } from '../../../../packages/dsh-deals-butler/src/engine/rules-core.ts'

const quoteInput = {
  quoteAmountCents: 1000, vatRateBps: 900, directCostCents: 950,
  personDaysHundredths: 0, dayRateCents: 0, warrantyYears: 0, warrantyRateBps: 0,
  avgFundedCents: 0, annualCapitalRateBps: 0, fundingDays: 0, surchargeRateBps: 0,
  advanceRatioBps: 10000, scopeDefined: true, plannedDurationDays: 0,
}
const base: any = {
  archetypeId: 'fixed-delivery', dealId: 'FD-RULES-RANGE', title: 'rules 越界', customer: 'C',
  asOf: '2026-12-21', fixedDelivery: { quoteInput }, unknowns: [], evidence: [],
}
const before = evaluateDealEconomics(base)
const after = evaluateDealEconomics({ ...base, fixedDelivery: { quoteInput, rules: { floorMarginBps: -1000, targetMarginBps: -1000 } } })
console.log('no rules  :', before.verdict, before.primaryMetric.valueBps)
console.log('rules -1000:', after.verdict, after.primaryMetric.valueBps, 'floorVal =', after.primaryMetric.floorVal)
console.log('RULE_LIMITS quote.floorMarginBps =', JSON.stringify(RULE_LIMITS['quote.floorMarginBps']))

if (after.verdict === '能接' && before.verdict === '不能接') {
  console.error('BUG: fixedDelivery.rules.floorMarginBps=-1000（越界，RULE_LIMITS 0..10000）被接受，不能接→能接')
  process.exit(1)
}
console.log('OK: rules 越界被拒')
