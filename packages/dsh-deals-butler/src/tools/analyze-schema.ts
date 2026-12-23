/**
 * Field-level JSON schemas for `deals_analyze_deal`'s nested payloads.
 *
 * These are the model-visible contract for the six closed archetypes. Amounts
 * are integer cents and ratios are basis points (10000 = 100%) everywhere.
 */
import { RULE_LIMITS } from '../engine/rules-core.ts'

const quoteInput = {
  type: 'object',
  description: 'QuoteCalcInput：金额为整数分，比例为基点（10000 = 100%）。',
  properties: {
    quoteAmountCents: { type: 'integer', description: '含税报价（分）' },
    vatRateBps: { type: 'integer', description: '增值税率（基点，900 = 9%）' },
    directCostCents: { type: 'integer', description: '直接成本（分）' },
    personDaysHundredths: { type: 'integer', description: '实施人天 × 100（120000 = 1200 人天）' },
    dayRateCents: { type: 'integer', description: '人天单价（分 / 天）' },
    warrantyYears: { type: 'integer', description: '质保年数' },
    warrantyRateBps: { type: 'integer', description: '质保年费率（基点，按不含税收入计）' },
    avgFundedCents: { type: 'integer', description: '平均垫资额（分）' },
    annualCapitalRateBps: { type: 'integer', description: '年化资金成本率（基点）' },
    fundingDays: { type: 'integer', description: '垫资天数' },
    surchargeRateBps: { type: 'integer', description: '按增值税额计的附加税费率（基点）' },
    advanceRatioBps: { type: 'integer', description: '首付款比例（基点）' },
    scopeDefined: { oneOf: [{ type: 'boolean' }, { type: 'null' }], description: '范围边界是否已写清：true / false / null（未知）' },
    plannedDurationDays: { type: 'integer', description: '计划工期（天）' },
  },
  required: [
    'quoteAmountCents', 'vatRateBps', 'directCostCents', 'personDaysHundredths', 'dayRateCents',
    'warrantyYears', 'warrantyRateBps', 'avgFundedCents', 'annualCapitalRateBps', 'fundingDays',
    'surchargeRateBps', 'advanceRatioBps',
  ],
  additionalProperties: false,
}

const quoteRules = {
  type: 'object',
  description: '可选规则覆盖（QuoteRules，全部为基点/年数）。',
  properties: {
    floorMarginBps: {
      type: 'integer', minimum: RULE_LIMITS['quote.floorMarginBps'].min, maximum: RULE_LIMITS['quote.floorMarginBps'].max,
      description: '底线毛利率（基点）',
    },
    targetMarginBps: {
      type: 'integer', minimum: RULE_LIMITS['quote.targetMarginBps'].min, maximum: RULE_LIMITS['quote.targetMarginBps'].max,
      description: '目标毛利率（基点）',
    },
    maxStandardWarrantyYears: {
      type: 'integer', minimum: RULE_LIMITS['quote.maxStandardWarrantyYears'].min, maximum: RULE_LIMITS['quote.maxStandardWarrantyYears'].max,
      description: '标准质保年数上限',
    },
    minAdvanceRatioBps: {
      type: 'integer', minimum: RULE_LIMITS['quote.minAdvanceRatioBps'].min, maximum: RULE_LIMITS['quote.minAdvanceRatioBps'].max,
      description: '首付款比例下限（基点）',
    },
    fundingDaysAlert: {
      type: 'integer', minimum: RULE_LIMITS['quote.fundingDaysAlert'].min, maximum: RULE_LIMITS['quote.fundingDaysAlert'].max,
      description: '垫资天数预警线',
    },
  },
  additionalProperties: false,
}

const historyBaseline = {
  type: 'object',
  description: '可选历史同类中位基线（用于历史人天压力）。',
  properties: {
    projectType: { type: 'string', description: '项目类型' },
    sampleSize: { type: 'integer', description: '样本数' },
    personDaysHundredths: { type: 'integer', description: '历史人天中位 × 100' },
    dayRateCents: { type: 'integer', description: '历史人天单价中位（分）' },
    durationDays: { type: 'integer', description: '历史工期中位（天）' },
    thresholdBps: { type: 'integer', description: '明显偏差阈值（基点）' },
  },
  required: ['projectType', 'sampleSize', 'personDaysHundredths', 'dayRateCents', 'durationDays', 'thresholdBps'],
  additionalProperties: false,
}

const fixedDelivery = {
  type: 'object',
  description: '定制交付 / 工程：100% 委托 quote-core（与 deals_quote 同口径）。',
  properties: { quoteInput, rules: quoteRules, historyBaseline },
  required: ['quoteInput'],
  additionalProperties: false,
}

const tradeEpc = {
  type: 'object',
  description: '设备分销 / 背靠背贸易：BOM 进销项增值税净额、返点锁约、客户预付与账期现金流。',
  properties: {
    quoteAmountCents: { type: 'integer', description: '含税合同额（分）' },
    vatRateBps: { type: 'integer', description: '销项增值税率（基点）' },
    bomCostCents: { type: 'integer', description: 'BOM 采购含税成本（分）' },
    bomVatRateBps: { type: 'integer', description: 'BOM 进项增值税率（基点）' },
    logisticsAndInstallCents: { type: 'integer', description: '物流 + 安装含税成本（分）' },
    logisticsVatRateBps: { type: 'integer', description: '物流安装进项税率（基点，默认 600）' },
    surchargeRateBps: { type: 'integer', description: '按净增值税额计的附加税费率（基点）' },
    rebateRateBps: { type: 'integer', description: '厂商返点率（基点，按 BOM 不含税成本）' },
    rebateLocked: { type: 'boolean', description: '返点是否已书面锁约；未锁返点不计入利润' },
    customerAdvanceBps: { type: 'integer', description: '客户预付款比例（基点）' },
    retentionBps: { type: 'integer', description: '质保金比例（基点）；与 customerAdvanceBps 之和 ≤ 10000' },
    upstreamPrepayBps: { type: 'integer', description: '上游预付比例（基点）' },
    supplierPayDays: { type: 'integer', description: '上游付款账期（天）' },
    customerPayDays: { type: 'integer', description: '客户回款账期（天）' },
    retentionExtraDays: { type: 'integer', description: '质保金到期额外天数（默认 60）' },
    annualCapitalRateBps: { type: 'integer', description: '年化资金成本率（基点）' },
    floorNetMarginBps: { type: 'integer', description: '净利率底线（基点）' },
    targetNetMarginBps: { type: 'integer', description: '净利率目标（基点）' },
    peakCashCapCents: { type: 'integer', description: '允许的峰值垫资上限（分）' },
  },
  required: [
    'quoteAmountCents', 'vatRateBps', 'bomCostCents', 'bomVatRateBps', 'logisticsAndInstallCents',
    'surchargeRateBps', 'rebateRateBps', 'rebateLocked', 'customerAdvanceBps', 'retentionBps',
    'upstreamPrepayBps', 'supplierPayDays', 'customerPayDays', 'annualCapitalRateBps',
    'floorNetMarginBps', 'targetNetMarginBps', 'peakCashCapCents',
  ],
  additionalProperties: false,
}

const recurringSaas = {
  type: 'object',
  description: '订阅 / 续费 / 托管运维：按 billingFrequency 核算首年现金缺口、回本与锁约期净贡献。',
  properties: {
    seats: { type: 'integer', description: '席位数（1..10000000）' },
    listAnnualPriceCents: { type: 'integer', description: '单席年挂牌价（分，≥1）' },
    discountBps: { type: 'integer', description: '折扣（基点，0..9500）' },
    contractYears: { type: 'integer', description: '合同年数（1..10）' },
    renewalLocked: { type: 'boolean', description: '续约是否已锁约' },
    onboardingFeeCents: { type: 'integer', description: '首年实施费（含税，分）' },
    onboardingCostCents: { type: 'integer', description: '首年实施成本（分）' },
    cacCents: { type: 'integer', description: '获客成本（分）' },
    variableCloudOpsBps: { type: 'integer', description: '可变云运维成本占不含税年费比例（基点）' },
    vatRateBps: { type: 'integer', description: '增值税率（基点）' },
    surchargeRateBps: { type: 'integer', description: '附加税费率（基点）' },
    billingFrequency: { type: 'string', enum: ['annual', 'quarterly', 'monthly'], description: '计费频率' },
    annualCapitalRateBps: { type: 'integer', description: '年化资金成本率（基点）' },
    maxPaybackMonthsTenths: { type: 'integer', description: '回本周期上限（十分之一月）' },
    targetPaybackMonthsTenths: { type: 'integer', description: '回本周期目标（十分之一月）' },
    floorMarginBps: { type: 'integer', description: '毛利率底线（基点）' },
    targetMarginBps: { type: 'integer', description: '毛利率目标（基点）' },
  },
  required: [
    'seats', 'listAnnualPriceCents', 'discountBps', 'contractYears', 'renewalLocked',
    'onboardingFeeCents', 'onboardingCostCents', 'cacCents', 'variableCloudOpsBps', 'vatRateBps',
    'surchargeRateBps', 'billingFrequency', 'annualCapitalRateBps', 'maxPaybackMonthsTenths',
    'targetPaybackMonthsTenths', 'floorMarginBps', 'targetMarginBps',
  ],
  additionalProperties: false,
}

const timeMaterial = {
  type: 'object',
  description: '按人月 / 驻场服务：多角色人月、规模调整、闲置损耗与结算周期现金流。',
  properties: {
    roles: {
      type: 'array',
      description: '角色列表（至少 1 项）。',
      items: {
        type: 'object',
        properties: {
          role: { type: 'string', description: '角色名称' },
          count: { type: 'integer', description: '人数' },
          months: { type: 'integer', description: '月数' },
          monthlyRateCents: { type: 'integer', description: '人月含税报价（分）' },
          monthlyCostCents: { type: 'integer', description: '人月成本（分）' },
        },
        required: ['role', 'count', 'months', 'monthlyRateCents', 'monthlyCostCents'],
        additionalProperties: false,
      },
    },
    scaleBps: { type: 'integer', description: '规模调整（基点，10000 = 原规模，1000..50000）' },
    discountBps: { type: 'integer', description: '折扣（基点）' },
    idleRateBps: { type: 'integer', description: '闲置损耗率（基点）' },
    billingCycleDays: { type: 'integer', description: '结算周期（天，0..365）' },
    vatRateBps: { type: 'integer', description: '增值税率（基点）' },
    surchargeRateBps: { type: 'integer', description: '附加税费率（基点）' },
    annualCapitalRateBps: { type: 'integer', description: '年化资金成本率（基点）' },
    overtimeCappedFree: { type: 'boolean', description: '是否存在免费加班封顶条款' },
    floorMarginBps: { type: 'integer', description: '毛利率底线（基点）' },
    targetMarginBps: { type: 'integer', description: '毛利率目标（基点）' },
  },
  required: [
    'roles', 'discountBps', 'idleRateBps', 'billingCycleDays', 'vatRateBps', 'surchargeRateBps',
    'annualCapitalRateBps', 'overtimeCappedFree', 'floorMarginBps', 'targetMarginBps',
  ],
  additionalProperties: false,
}

const milestoneMfg = {
  type: 'object',
  description: '定制生产 / OEM 里程碑：废品率、NRE 摊销、客户预付与盈亏平衡起订量。',
  properties: {
    orderQty: { type: 'integer', description: '订单数量' },
    unitPriceCents: { type: 'integer', description: '单台含税价（分）' },
    unitMaterialProcessCostCents: { type: 'integer', description: '单台材料 + 加工成本（分）' },
    scrapRateBps: { type: 'integer', description: '废品率（基点，0..9500）' },
    nreCostCents: { type: 'integer', description: 'NRE 研发 / 开模成本（分）' },
    customerNreShareBps: { type: 'integer', description: '客户承担 NRE 比例（基点）' },
    vatRateBps: { type: 'integer', description: '增值税率（基点）' },
    surchargeRateBps: { type: 'integer', description: '附加税费率（基点）' },
    customerAdvanceBps: { type: 'integer', description: '客户预付比例（基点）' },
    prepayMaterialDays: { type: 'integer', description: '备料垫资天数' },
    annualCapitalRateBps: { type: 'integer', description: '年化资金成本率（基点）' },
    moqBindingClause: { type: 'boolean', description: '最低起订量是否已写进合同' },
    floorMarginBps: { type: 'integer', description: '毛利率底线（基点）' },
    targetMarginBps: { type: 'integer', description: '毛利率目标（基点）' },
  },
  required: [
    'orderQty', 'unitPriceCents', 'unitMaterialProcessCostCents', 'scrapRateBps', 'nreCostCents',
    'customerNreShareBps', 'vatRateBps', 'surchargeRateBps', 'customerAdvanceBps',
    'prepayMaterialDays', 'annualCapitalRateBps', 'moqBindingClause', 'floorMarginBps', 'targetMarginBps',
  ],
  additionalProperties: false,
}

const knownCost = {
  type: 'object',
  properties: {
    label: { type: 'string', description: '成本名称' },
    amountCents: { type: 'integer', description: '金额（分）' },
    verified: { type: 'boolean', description: '是否有原文或单据核实' },
    exVat: { type: 'boolean', description: 'true 表示 amountCents 已是不含税口径' },
  },
  required: ['label', 'amountCents', 'verified'],
  additionalProperties: false,
}

const generalFallback = {
  type: 'object',
  description: '未知长尾单通用兜底：存在关键未知成本 / 口径时主判定锁死「待核实」。',
  properties: {
    grossRevenueCents: { type: 'integer', description: '含税收入（分）' },
    vatRateBps: { type: 'integer', description: '增值税率（基点）' },
    surchargeRateBps: { type: 'integer', description: '附加税费率（基点）' },
    knownCosts: { type: 'array', description: '已知成本清单', items: knownCost },
    knownFundingDays: { oneOf: [{ type: 'integer' }, { type: 'null' }], description: '已知垫资天数（整数 0..730 或 null）' },
    annualCapitalRateBps: { type: 'integer', description: '年化资金成本率（基点）' },
    floorMarginBps: { type: 'integer', description: '毛利率底线（基点）' },
    targetMarginBps: { type: 'integer', description: '毛利率目标（基点）' },
    hasCriticalCostUnknown: { type: 'boolean', description: '是否存在关键未知成本 / 口径' },
  },
  required: [
    'grossRevenueCents', 'vatRateBps', 'surchargeRateBps', 'knownCosts', 'knownFundingDays',
    'annualCapitalRateBps', 'floorMarginBps', 'targetMarginBps', 'hasCriticalCostUnknown',
  ],
  additionalProperties: false,
}

const compositeSubPackage = {
  type: 'object',
  description: '混合拆包大单的子包：id 唯一、lockedByContract 决定是否计入实锁保证口径。',
  properties: {
    id: { type: 'string', description: '子包 id（非空且唯一）' },
    label: { type: 'string', description: '子包名称' },
    lockedByContract: { type: 'boolean', description: '是否已被合同锁约' },
    lockNote: { type: 'string', description: '锁约说明（可选）' },
    archetypeId: {
      type: 'string',
      enum: ['fixed-delivery', 'trade-epc', 'recurring-saas', 'time-material', 'milestone-mfg', 'general-fallback'],
      description: '子包商业形态',
    },
    fixedDelivery, tradeEpc, recurringSaas, timeMaterial, milestoneMfg, generalFallback,
  },
  required: ['id', 'label', 'lockedByContract', 'archetypeId'],
  additionalProperties: false,
}

const composite = {
  type: 'object',
  description: '混合拆包大单：subPackages 2..6 个真实子包，含未锁约子包时按实锁保证口径。',
  properties: {
    floorMarginBps: { type: 'integer', description: '毛利率底线（基点）' },
    targetMarginBps: { type: 'integer', description: '毛利率目标（基点）' },
    subPackages: { type: 'array', description: '子包列表（2..6 个）', items: compositeSubPackage },
  },
  required: ['floorMarginBps', 'targetMarginBps', 'subPackages'],
  additionalProperties: false,
}

export const ANALYZE_PAYLOAD_SCHEMAS = {
  fixedDelivery,
  tradeEpc,
  recurringSaas,
  timeMaterial,
  milestoneMfg,
  composite,
  generalFallback,
} as const
