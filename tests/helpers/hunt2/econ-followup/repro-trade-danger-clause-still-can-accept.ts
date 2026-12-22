/**
 * Repro: trade-epc emits a danger-severity must-negotiate clause
 * (trade.backToBackTerms when customerPayDays - supplierPayDays > 30)
 * yet still returns verdict 能接.
 * Per DATA-CONTRACT:244-245 能接 requires "没有必须谈的条款".
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { buildDealMustNegotiateText } from '../../../../packages/dsh-deals-butler/src/tools/render.ts'

const tradeEpc: any = {
  quoteAmountCents: 100_000_000, vatRateBps: 1300, bomCostCents: 40_000_000, bomVatRateBps: 1300,
  logisticsAndInstallCents: 0, logisticsVatRateBps: 600, surchargeRateBps: 1200,
  rebateRateBps: 0, rebateLocked: true, customerAdvanceBps: 0, retentionBps: 0,
  upstreamPrepayBps: 0, supplierPayDays: 30, customerPayDays: 61, retentionExtraDays: 60,
  annualCapitalRateBps: 600, floorNetMarginBps: 1000, targetNetMarginBps: 2000, peakCashCapCents: 1_000_000_000,
}
const input: any = {
  archetypeId: 'trade-epc', dealId: 'TRADE-CLAUSE', title: '背靠背账期危险仍能接', customer: 'C',
  asOf: '2026-12-22', tradeEpc, unknowns: [], evidence: [],
}
const res = evaluateDealEconomics(input)
console.log('verdict =', res.verdict, 'netMarginBps =', res.primaryMetric.valueBps, 'peakCard =', res.peakCashOutCents, 'cap =', tradeEpc.peakCashCapCents)
console.log('clauses =', JSON.stringify(res.clauses))
console.log('mustNegotiateText =', buildDealMustNegotiateText(res.clauses))

// Adjacent variant: retention > 0 also adds a must-negotiate clause but leaves 能接.
const withRetention = evaluateDealEconomics({ ...input, tradeEpc: { ...tradeEpc, customerPayDays: 30, retentionBps: 1000 } })
console.log('retention variant verdict =', withRetention.verdict, 'clauses =', withRetention.clauses.map((c) => c.key).join(','))

const danger = res.clauses.some((c) => c.key === 'trade.backToBackTerms' && c.severity === 'danger')
if (danger && res.verdict === '能接') {
  console.error('BUG: trade-epc 已生成 danger 级必须谈条款 trade.backToBackTerms（客户 61 天 vs 供应商 30 天），verdict 仍是 能接，与「能接=没有必须谈的条款」矛盾')
  process.exit(1)
}
console.log('OK: must-negotiate clause downgrades verdict')
