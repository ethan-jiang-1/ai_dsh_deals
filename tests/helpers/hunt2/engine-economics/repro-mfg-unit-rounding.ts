/**
 * Repro: milestone-mfg 仍先按「单台」舍入不含税收入 / 附加税 / 废品成本再 × 批量，
 * 与整单口径（含税总额 ÷ (1+税率)、增值税额 × 附加税费率）不一致；本输入下把 不能接 判成 能接。
 * bug 存在时 exit 1。
 */
import { evaluateDealEconomics } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { stripVatBig, vatSurchargeBig } from '../../../../packages/dsh-deals-butler/src/engine/deal-finance-core.ts'

const QTY = 1000
const UNIT_PRICE = 100
const VAT_BPS = 1300
const SURCHARGE_BPS = 1200
const FLOOR_BPS = 9860
const input: any = {
  archetypeId: 'milestone-mfg', dealId: 'OEM-UNIT-ROUNDING', title: '单台先舍入×批量', customer: 'C',
  asOf: '2026-12-21', unknowns: [], evidence: [],
  milestoneMfg: {
    orderQty: QTY, unitPriceCents: UNIT_PRICE, unitMaterialProcessCostCents: 0, scrapRateBps: 0,
    nreCostCents: 0, customerNreShareBps: 0, vatRateBps: VAT_BPS, surchargeRateBps: SURCHARGE_BPS,
    customerAdvanceBps: 0, prepayMaterialDays: 0, annualCapitalRateBps: 0,
    moqBindingClause: true, floorMarginBps: FLOOR_BPS, targetMarginBps: FLOOR_BPS,
  },
}
const res = evaluateDealEconomics(input)

// 独立 oracle：整单含税收入 × QTY，按合同公式「不含税收入 = 含税报价 ÷ (1 + 增值税率)」一次性舍入。
const gross = BigInt(UNIT_PRICE) * BigInt(QTY)
const whole = stripVatBig(gross, BigInt(VAT_BPS))
const wholeSurcharge = vatSurchargeBig(whole.vatCents, BigInt(SURCHARGE_BPS))
const oracleProfit = whole.exVatCents - wholeSurcharge
const oracleMargin = (oracleProfit * 10000n) / whole.exVatCents

console.log('actual  revExVatCents =', res.revExVatCents, 'profit =', res.netProfitCents, 'margin =', res.primaryMetric.valueBps, 'verdict =', res.verdict)
console.log('oracle  revExVatCents =', whole.exVatCents, 'profit =', oracleProfit, 'margin ~', oracleMargin, 'verdict =', oracleMargin < BigInt(FLOOR_BPS) ? '不能接' : '能接')
console.log('actual total surcharge =', res.milestoneMfg!.unitSurchargeCents * BigInt(QTY), 'oracle =', wholeSurcharge)
console.log('per-unit unitRevExVat =', res.milestoneMfg!.unitRevExVatCents, 'whole-order =', whole.exVatCents)

if (res.revExVatCents !== whole.exVatCents) {
  console.error('BUG: totalRevExVat = unitRevExVat×qty', res.revExVatCents, '≠ 整单含税 ÷(1+税率)', whole.exVatCents)
  console.error('     verdict:', res.verdict, 'vs oracle', oracleMargin < BigInt(FLOOR_BPS) ? '不能接' : '能接')
  process.exit(1)
}
console.log('OK: milestone-mfg 整单口径一致')
