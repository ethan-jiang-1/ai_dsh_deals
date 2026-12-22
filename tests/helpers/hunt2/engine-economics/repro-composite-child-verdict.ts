/**
 * Repro: composite 只聚合子包毛利，丢弃锁约子包的 verdict 与 must-negotiate 条款。
 * bug 存在时 exit 1（断言失败）；exit 0 表示已修复。
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { buildDealMustNegotiateText } from '../../../../packages/dsh-deals-butler/src/tools/render.ts'

const saas = {
  seats: 100, listAnnualPriceCents: 1_000_000, discountBps: 0, contractYears: 3, renewalLocked: true,
  onboardingFeeCents: 0, onboardingCostCents: 80_000_000, cacCents: 20_000_000,
  variableCloudOpsBps: 1000, vatRateBps: 600, surchargeRateBps: 1200, billingFrequency: 'annual' as const,
  annualCapitalRateBps: 600, maxPaybackMonthsTenths: 120, targetPaybackMonthsTenths: 120,
  floorMarginBps: 1000, targetMarginBps: 2000,
}
const fdQuote = {
  quoteAmountCents: 880_000_000, vatRateBps: 900, directCostCents: 100_000_000,
  personDaysHundredths: 100_000, dayRateCents: 180_000, warrantyYears: 1, warrantyRateBps: 100,
  avgFundedCents: 100_000_000, annualCapitalRateBps: 600, fundingDays: 30, surchargeRateBps: 1200,
  advanceRatioBps: 5000, scopeDefined: false, plannedDurationDays: 150,
}
const input: any = {
  archetypeId: 'composite', dealId: 'COMP-CHILD-VERDICT', title: '锁约子包不能接仍整体能接', customer: 'C',
  asOf: '2026-12-21', unknowns: [], evidence: [],
  composite: {
    floorMarginBps: 1000, targetMarginBps: 2000,
    subPackages: [
      { id: 'saas', label: 'SaaS 子包', lockedByContract: true, archetypeId: 'recurring-saas', recurringSaas: saas },
      { id: 'fd', label: '交付子包', lockedByContract: true, archetypeId: 'fixed-delivery', fixedDelivery: { quoteInput: fdQuote } },
    ],
  },
}
const res = evaluateDealEconomics(input)
const saasSub = res.composite!.subPackages.find((s) => s.id === 'saas')!
const fdSub = res.composite!.subPackages.find((s) => s.id === 'fd')!
console.log('composite verdict =', res.verdict, 'margin =', res.primaryMetric.valueBps)
console.log('locked saas child verdict =', saasSub.verdict, 'margin =', saasSub.marginBps, 'peak =', saasSub.peakCashOutCents)
console.log('locked fd child verdict =', fdSub.verdict)
console.log('composite clauses =', res.clauses.map((c) => c.key).join(','))
console.log('mustNegotiateText =', buildDealMustNegotiateText(res.clauses))

// 期望：锁约子包 verdict=不能接（回本 14.3 月 > 红线 12 月）时，composite 不得判 能接；
// 同时 fd 子包 scopeDefined=false 的「范围边界」必须谈条款必须出现在 composite 的 mustNegotiateText。
if (saasSub.verdict === '不能接') {
  if (res.verdict === '能接') {
    console.error('BUG: 锁约子包 verdict=不能接（回本 143 十分之一月 > 红线 120），composite 顶层仍判 能接')
    process.exit(1)
  }
}
if (fdSub.verdict === '有条件接' && res.verdict === '能接' && !/范围边界/.test(buildDealMustNegotiateText(res.clauses))) {
  console.error('BUG: 子包 有条件接（范围边界未写清）被 composite 丢弃，顶层 能接 且 mustNegotiateText 无范围边界条款')
  process.exit(1)
}
console.log('OK: composite 传播了子包 verdict / clauses')
