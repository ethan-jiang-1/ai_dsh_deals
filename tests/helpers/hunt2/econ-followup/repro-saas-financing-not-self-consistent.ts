/**
 * Repro: after BUG-099, recurring-saas sets year1PeakOut = -min(m0, y1End BEFORE financing)
 * and then subtracts that financing from y1EndCum. Its own cashflow minimum therefore
 * undershoots peakCashOutCents by financingCents. Re-solving financing on the real trough
 * (fixed point) drops margin 4520→4519 and flips 能接→不能接 at floor=4520.
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { capitalCostBig, marginBpsBig } from '../../../../packages/dsh-deals-butler/src/engine/deal-finance-core.ts'

const saas: any = {
  seats: 18, listAnnualPriceCents: 3_528_394, discountBps: 560, contractYears: 4, renewalLocked: true,
  onboardingFeeCents: 17_986_878, onboardingCostCents: 19_337_754, cacCents: 37_184_042,
  variableCloudOpsBps: 2958, vatRateBps: 1536, surchargeRateBps: 1215, billingFrequency: 'annual',
  annualCapitalRateBps: 2039, maxPaybackMonthsTenths: 450, targetPaybackMonthsTenths: 291,
  floorMarginBps: 4520, targetMarginBps: 4520,
}
const res = evaluateDealEconomics({ archetypeId: 'recurring-saas', dealId: 'SAAS-FIN-FEEDBACK', title: '融资成本未进自己的垫资基数', customer: 'C', asOf: '2026-12-22', recurringSaas: saas, unknowns: [], evidence: [] })
const minCum = res.cashflow.reduce((a, m) => (m.cumulativeCents < a ? m.cumulativeCents : a), 0n)
const f0 = res.recurringSaas!.financingCents
console.log('verdict =', res.verdict, 'margin =', res.primaryMetric.valueBps, 'floor =', saas.floorMarginBps)
console.log('peakCashOut =', res.peakCashOutCents, 'financing =', f0, 'cashflow min =', minCum, 'gap =', -minCum - res.peakCashOutCents)

// One-step re-solve: financing on the trough that already includes financing.
const trough1 = -minCum
const f1 = capitalCostBig(trough1, 2039n, 90n)
const profit1 = res.netProfitCents - (f1 - f0)
const margin1 = marginBpsBig(profit1, res.revExVatCents)
console.log('financing on own cashflow trough =', f1, '=> margin =', margin1, '=> would be', (margin1 !== null && margin1 < 4520n) ? '不能接' : '能接')

// Fixed point: peak = peak0 + financing(peak)
let f = f0
for (let i = 0; i < 50; i++) { const next = capitalCostBig(res.peakCashOutCents + f, 2039n, 90n); if (next === f) break; f = next }
const fpPeak = res.peakCashOutCents + f
const fpMargin = marginBpsBig(res.netProfitCents - (f - f0), res.revExVatCents)
console.log('self-consistent peak =', fpPeak, 'financing =', f, 'margin =', fpMargin)

if (res.verdict === '能接' && -minCum > res.peakCashOutCents && margin1 !== null && margin1 < 4520n) {
  console.error('BUG: recurring-saas 的 financing 只按 financing 前低点算，扣完融资后自身 cashflow 最低累计 −5873482 比报告的 peakCashOut 5592319 还深 281163；按该垫资基数重算融资 → margin 4519 < floor 4520，本应 不能接 却判 能接')
  process.exit(1)
}
console.log('OK: recurring-saas cash trough includes financing in its own base')
