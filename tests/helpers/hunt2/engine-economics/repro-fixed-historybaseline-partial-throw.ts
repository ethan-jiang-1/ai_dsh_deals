/**
 * Repro: analyze-schema 的 historyBaseline 只列 properties、没有 required；schema-valid 的
 * 部分对象（只给 personDaysHundredths）会让 evaluateQuoteSandbox 里 BigInt(undefined) 抛错。
 * bug 存在时 exit 1。
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'

const quoteInput = {
  quoteAmountCents: 880_000_000, vatRateBps: 900, directCostCents: 460_000_000,
  personDaysHundredths: 120_000, dayRateCents: 180_000, warrantyYears: 3, warrantyRateBps: 150,
  avgFundedCents: 500_000_000, annualCapitalRateBps: 600, fundingDays: 180, surchargeRateBps: 1200,
  advanceRatioBps: 2000, scopeDefined: false, plannedDurationDays: 150,
}
try {
  const res = evaluateDealEconomics({
    archetypeId: 'fixed-delivery', dealId: 'FD-HISTORY-PARTIAL', title: 'partial historyBaseline', customer: 'C',
    asOf: '2026-12-21', fixedDelivery: { quoteInput, historyBaseline: { personDaysHundredths: 160_000 } },
    unknowns: [], evidence: [],
  } as any)
  console.log('verdict =', res.verdict, 'OK')
} catch (e) {
  console.error('BUG: schema-valid partial historyBaseline 抛错：', (e as Error).message)
  process.exit(1)
}
