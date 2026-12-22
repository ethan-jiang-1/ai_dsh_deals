/**
 * Repro: fixed-delivery 的 peakCashOutCents 仍可小于自身 cashflow 的最低累计现金流
 * （亏损失败单/客户预付超过不含税收入时）。BUG-127 修后的「峰谷与 top-level 一致」不成立。
 * bug 存在时 exit 1。
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'

const quoteInput = {
  quoteAmountCents: 1000, vatRateBps: 900, directCostCents: 950,
  personDaysHundredths: 0, dayRateCents: 0, warrantyYears: 0, warrantyRateBps: 0,
  avgFundedCents: 0, annualCapitalRateBps: 0, fundingDays: 0, surchargeRateBps: 0,
  advanceRatioBps: 10000, scopeDefined: true, plannedDurationDays: 0,
}
const res = evaluateDealEconomics({
  archetypeId: 'fixed-delivery', dealId: 'FD-PEAK-TROUGH', title: '亏损单峰值垫资少算', customer: 'C',
  asOf: '2026-12-21', fixedDelivery: { quoteInput }, unknowns: [], evidence: [],
} as any)
const minCum = res.cashflow.reduce((a, m) => (m.cumulativeCents < a ? m.cumulativeCents : a), 0n)
console.log('peakCashOutCents =', res.peakCashOutCents)
console.log('cashflow =', res.cashflow.map((m) => `${m.dayLabel}:${m.cumulativeCents}`).join(' | '))
console.log('min cumulative =', minCum, '=> true peak =', -minCum)
console.log('verdict =', res.verdict, 'margin =', res.primaryMetric.valueBps)

if (res.peakCashOutCents !== -minCum) {
  console.error(`BUG: peakCashOutCents=${res.peakCashOutCents} 但 cashflow 最低累计=${minCum}（真实峰值 ${-minCum}）`)
  process.exit(1)
}
console.log('OK: peakCashOutCents == -min(cashflow cumulative)')
