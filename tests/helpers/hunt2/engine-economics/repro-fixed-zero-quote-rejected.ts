/**
 * Repro: deals_quote / quote-core 合法接受的 0 元含税报价，deals_analyze_deal fixed-delivery
 * 直接 assertSafeInt(min:1) 拒绝；违反「100% 委托 quote-core（与 deals_quote 同口径零误差）」。
 * bug 存在时 exit 1。
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { evaluateQuoteSandbox } from '../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import { DEFAULT_RULES } from '../../../../packages/dsh-deals-butler/src/engine/rules-core.ts'

const quoteInput = {
  quoteAmountCents: 0, vatRateBps: 900, directCostCents: 0,
  personDaysHundredths: 0, dayRateCents: 0, warrantyYears: 0, warrantyRateBps: 0,
  avgFundedCents: 0, annualCapitalRateBps: 0, fundingDays: 0, surchargeRateBps: 0,
  advanceRatioBps: 0, scopeDefined: true, plannedDurationDays: 0,
}
const direct = evaluateQuoteSandbox(quoteInput, {}, DEFAULT_RULES.quote, null)
console.log('quote-core verdict for 0-yuan quote =', direct.sim.verdict, 'margin =', direct.sim.costs.grossMarginBps)
try {
  const res = evaluateDealEconomics({
    archetypeId: 'fixed-delivery', dealId: 'FD-ZERO', title: '0 元报价', customer: 'C', asOf: '2026-12-21',
    fixedDelivery: { quoteInput, rules: DEFAULT_RULES.quote }, unknowns: [], evidence: [],
  } as any)
  console.log('analyze verdict =', res.verdict)
  console.log('OK: both accept the 0-yuan quote')
} catch (e) {
  console.error('BUG: quote-core 接受 0 元报价（verdict=' + direct.sim.verdict + '）但 evaluateDealEconomics fixed-delivery 抛错：', (e as Error).message)
  process.exit(1)
}
