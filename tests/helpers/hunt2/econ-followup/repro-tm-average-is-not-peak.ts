/**
 * Repro: time-material's peakCashOutCents uses totalPayroll/maxMonths (an average)
 * instead of the real front-loaded monthly burn when role durations differ.
 * The understated financing flips 不能接 → 能接 at the floor boundary.
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { capitalCostBig, marginBpsBig } from '../../../../packages/dsh-deals-butler/src/engine/deal-finance-core.ts'

const timeMaterial: any = {
  roles: [
    { role: 'lead', count: 1, months: 12, monthlyRateCents: 30_000_000, monthlyCostCents: 10_000_000 },
    { role: 'jr', count: 12, months: 1, monthlyRateCents: 1_000_000, monthlyCostCents: 1_000_000 },
  ],
  scaleBps: 10000, discountBps: 0, idleRateBps: 0, billingCycleDays: 90,
  vatRateBps: 600, surchargeRateBps: 1200, annualCapitalRateBps: 600,
  overtimeCappedFree: false, floorMarginBps: 6153, targetMarginBps: 6153,
}
const input: any = {
  archetypeId: 'time-material', dealId: 'TM-PEAK', title: '不等工期多角色', customer: 'C',
  asOf: '2026-12-22', timeMaterial, unknowns: [], evidence: [],
}
const res = evaluateDealEconomics(input)
console.log('verdict =', res.verdict, 'margin =', res.primaryMetric.valueBps, 'peakCashOut =', res.peakCashOutCents, 'financing =', res.timeMaterial!.financingCents)
console.log('last cashflow cumulative =', res.cashflow[res.cashflow.length - 1].cumulativeCents)

// Independent oracle: roles start at T0; all payroll due in each month of the first 90-day billing cycle.
let actualFirstCyclePayroll = 0n
for (let m = 1; m <= 3; m++) {
  for (const r of timeMaterial.roles) if (r.months >= m) actualFirstCyclePayroll += BigInt(r.count) * BigInt(r.monthlyCostCents)
}
const actualFinancing = capitalCostBig(actualFirstCyclePayroll, 600n, 90n)
const correctedProfit = res.netProfitCents - (actualFinancing - res.timeMaterial!.financingCents)
const correctedMargin = marginBpsBig(correctedProfit, res.revExVatCents)
console.log('actual first-90d payroll =', actualFirstCyclePayroll, '(code divides total 132,000,000 by maxMonths 12 -> 11,000,000/month * 3)')
console.log('actual financing =', actualFinancing, 'vs code financing =', res.timeMaterial!.financingCents)
console.log('corrected margin =', correctedMargin, 'floor =', 6153)

if (res.peakCashOutCents < actualFirstCyclePayroll && correctedMargin !== null && correctedMargin < 6153n) {
  console.error('BUG: time-material 以 totalPayroll/maxMonths=1100 万「月均」当峰值；多角色工期不等时首个 90 天真实薪资现金占用 4200 万被低估为 3300 万，融资 488219→621370，floor=6153 下 不能接 被算成 能接')
  process.exit(1)
}
console.log('OK: time-material peak reflects real per-month payroll')
