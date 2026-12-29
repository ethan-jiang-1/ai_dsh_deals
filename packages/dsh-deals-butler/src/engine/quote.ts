import { normalizeAsOf, parseIsoDate } from './dates.ts'
import {
  structuredMessage,
  verdictToCode,
  type AssumptionMessageCode,
  type QuoteVerdictMessageCode,
  type StructuredMessage,
  type VerdictCode,
} from './i18n-codes.ts'
import { tableEvidence, type LoadedTable, type TableRowRecord } from './ledger/evidence.ts'
import { loadContext, sliceLoadedContext } from './ledger/context.ts'
import { type WorkspaceLedger } from './ledger/workspace.ts'
import { dedupeById } from './ledger/index.ts'
import {
  formatBps,
  formatCents,
  formatHundredths,
  medianInteger,
  mulDivRound,
  parseDecimalHundredths,
  parseInteger,
  parseMoneyToCents,
  parsePercentToBps,
} from './money.ts'
import {
  computeMustNegotiate,
  computeQuoteCostsWithAdjustersBig,
  solvePriceAtMarginBig,
  type QuoteCalcInput,
  type QuoteCostAdjusterSpec,
} from './quote-core.ts'
import { loadArchetypeBlueprints, type LoadedArchetypesBundle } from './policy/loader.ts'
import { FIXED_DELIVERY_THRESHOLD_KEYS, extractBlueprintOverlay, resolveEffectivePolicy } from './policy/index.ts'
import { applyOverlayClauses, type DealBlueprintOverlayItem, type DealClause } from './deal-economics-core.ts'
import { parseBoolean } from './values.ts'

const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER)
const MIN_SAFE_BIG = -MAX_SAFE_BIG

function toSafeNumber(value: bigint, label: string): number {
  if (value > MAX_SAFE_BIG || value < MIN_SAFE_BIG) {
    throw new Error(`${label}超出安全整数范围`)
  }
  return Number(value)
}

function toSafeNumberOrNull(value: bigint | null): number | null {
  if (value === null) return null
  if (value > MAX_SAFE_BIG || value < MIN_SAFE_BIG) return null
  return Number(value)
}

import type { QuoteRules } from './quote-core.ts'
import type { DealsArchetypeRegistry } from './archetype-registry.ts'

export interface FullQuoteRules extends QuoteRules {
  historyDeviationThresholdBps: number
  minHistoricalSamples: number
}

function unknown(item: string, reason: string, needed = '') {
  return { item, reason, needed }
}

type ParseValueResult = { readonly ok: boolean; readonly value?: number; readonly reason?: string }

function within(result: ParseValueResult, min: number, max: number, label: string, errors: string[]): number | null {
  if (!result.ok || result.value === undefined) {
    errors.push(`${label}：${result.reason ?? '无法解析'}`)
    return null
  }
  const num = Number(result.value)
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    errors.push(`${label} 超出范围 [${min}, ${max}]`)
    return null
  }
  return num
}

interface ParsedQuoteValues {
  quoteAmountCents: number | null
  vatRateBps: number | null
  directCostCents: number | null
  personDaysHundredths: number | null
  dayRateCents: number | null
  warrantyYears: number | null
  warrantyRateBps: number | null
  avgFundedCents: number | null
  annualCapitalRateBps: number | null
  fundingDays: number | null
  surchargeRateBps: number | null
  advanceRatioBps: number | null
  scopeDefined: boolean | null
  plannedDurationDays: number | null
  quoteDate?: string | null
}

export interface ParsedQuoteRecord {
  readonly record: {
    readonly rowNumber?: number
    readonly raw: Readonly<Record<string, string>>
    readonly fields: Readonly<Record<string, string>>
  }
  readonly quoteId: string
  readonly opportunityId?: string | null
  readonly project?: string
  readonly customer?: string
  readonly projectType?: string
  readonly values: ParsedQuoteValues
  readonly errors?: readonly string[]
}

function parseQuoteRecord(record: TableRowRecord): ParsedQuoteRecord {
  const f = record.fields
  const errors: string[] = []
  const quoteId = f.id
  if (quoteId === '') errors.push('缺少报价ID')
  const values: ParsedQuoteValues = {
    quoteAmountCents: within(parseMoneyToCents(f.quoteAmount), 0, 1_000_000_000_000, '含税报价', errors),
    vatRateBps: within(parsePercentToBps(f.vatRate), 0, 10000, '增值税率', errors),
    directCostCents: within(parseMoneyToCents(f.directCost), 0, 1_000_000_000_000, '直接成本', errors),
    personDaysHundredths: within(parseDecimalHundredths(f.personDays), 0, 10_000_000, '实施人天', errors),
    dayRateCents: within(parseMoneyToCents(f.dayRate), 0, 100_000_000, '人天单价', errors),
    warrantyYears: within(parseInteger(f.warrantyYears), 0, 100, '质保年数', errors),
    warrantyRateBps: within(parsePercentToBps(f.warrantyRate), 0, 10000, '质保费率', errors),
    avgFundedCents: within(parseMoneyToCents(f.avgFunded), 0, 1_000_000_000_000, '平均垫资额', errors),
    annualCapitalRateBps: within(parsePercentToBps(f.annualCapitalRate), 0, 10000, '年化资金成本率', errors),
    fundingDays: within(parseInteger(f.fundingDays), 0, 36_500, '垫资天数', errors),
    surchargeRateBps: within(parsePercentToBps(f.surchargeRate), 0, 10000, '附加税费率', errors),
    advanceRatioBps: within(parsePercentToBps(f.advanceRatio), 0, 10000, '首付款比例', errors),
    scopeDefined: parseBoolean(f.scopeDefined),
    plannedDurationDays: within(parseInteger(f.plannedDurationDays), 0, 100_000, '计划工期天', errors),
    quoteDate: f.quoteDate === '' ? null : f.quoteDate,
  }
  if (values.quoteDate !== null && parseIsoDate(values.quoteDate) === null) {
    errors.push('报价日期不是有效的 YYYY-MM-DD 日期')
  }
  return {
    record,
    quoteId,
    opportunityId: typeof f.oppId === 'string' && f.oppId.trim() !== '' ? f.oppId.trim() : null,
    project: f.project,
    customer: f.customer,
    projectType: f.projectType,
    values,
    errors,
  }
}

export interface ParsedHistoryRecord {
  readonly record: {
    readonly rowNumber: number
    readonly raw: Record<string, string>
    readonly fields: Record<string, string>
  }
  readonly id: string
  readonly projectType: string
  readonly personDaysHundredths: number | null
  readonly dayRateCents: number | null
  readonly durationDays: number | null
  readonly actualMarginBps: number | null
  readonly name: string
  readonly customer: string
  readonly contractAmountCents: number | null
  readonly closedDate: string | null
  readonly actualCollectionDays: number | null
}

export function parseHistoryRecord(record: {
  readonly rowNumber: number
  readonly raw: Record<string, string>
  readonly fields: Record<string, string>
}): ParsedHistoryRecord {
  const f = record.fields
  const rawActualMargin = typeof f.actualMargin === 'string' ? f.actualMargin.trim() : ''
  const rawContractAmount = typeof f.contractAmount === 'string' ? f.contractAmount.trim() : ''
  const rawClosedDate = typeof f.closedDate === 'string' ? f.closedDate.trim() : ''
  const rawCollectionDays = typeof f.actualCollectionDays === 'string' ? f.actualCollectionDays.trim() : ''
  const actualMarginBps = rawActualMargin !== ''
    ? within(parsePercentToBps(rawActualMargin), -100_000, 100_000, '实际毛利率', [])
    : null
  const contractAmountCents = rawContractAmount !== ''
    ? within(parseMoneyToCents(rawContractAmount), 0, 10_000_000_000_000, '合同金额', [])
    : null
  const closedDate = rawClosedDate !== '' && parseIsoDate(rawClosedDate) !== null ? rawClosedDate : null
  const actualCollectionDays = rawCollectionDays !== ''
    ? within(parseInteger(rawCollectionDays), 0, 36_500, '实际回款天数', [])
    : null
  return {
    record,
    id: typeof f.id === 'string' ? f.id.trim() : '',
    projectType: typeof f.projectType === 'string' ? f.projectType.trim() : '',
    personDaysHundredths: within(parseDecimalHundredths(f.personDays), 0, 100_000_000_000, '人天数', []),
    dayRateCents: within(parseMoneyToCents(f.dayRate), 0, 100_000_000_000, '人天单价', []),
    durationDays: within(parseInteger(f.durationDays), 0, 100_000, '工期天', []),
    actualMarginBps,
    name: typeof f.name === 'string' ? f.name.trim() : '',
    customer: typeof f.customer === 'string' ? f.customer.trim() : '',
    contractAmountCents,
    closedDate,
    actualCollectionDays,
  }
}

/**
 * Deterministic cost model. Delegates to zero-dependency `quote-core.ts` and
 * returns safe integer cents / basis points for backward compatibility.
 */
export function computeQuoteCosts(input: QuoteCalcInput, adjusters?: readonly QuoteCostAdjusterSpec[]) {
  const result = computeQuoteCostsWithAdjustersBig(input, adjusters)
  return {
    revenueExVatCents: toSafeNumber(result.revenueExVatCents, '不含税收入'),
    vatCents: toSafeNumber(result.vatCents, '增值税额'),
    laborCostCents: toSafeNumber(result.laborCostCents, '实施人天成本'),
    warrantyCostCents: toSafeNumber(result.warrantyCostCents, '质保成本'),
    financingCostCents: toSafeNumber(result.financingCostCents, '资金成本'),
    taxSurchargeCents: toSafeNumber(result.taxSurchargeCents, '税费附加'),
    totalCostCents: toSafeNumber(result.totalCostCents, '总成本'),
    grossProfitCents: toSafeNumber(result.grossProfitCents, '真实毛利'),
    grossMarginBps: toSafeNumberOrNull(result.grossMarginBps),
  }
}

function solvePriceAtMargin(
  input: QuoteCalcInput,
  marginBps: number,
  fixedCosts: number,
  adjusters?: readonly QuoteCostAdjusterSpec[],
): { readonly priceCents: number; readonly marginBps: number | null; readonly reason?: undefined } | { readonly priceCents: null; readonly reason: string } {
  const solved = solvePriceAtMarginBig(input, marginBps, BigInt(fixedCosts), adjusters)
  if (solved.priceCents === null) {
    return { priceCents: null, reason: solved.reason ?? '无法求出目标毛利率对应的报价。' }
  }
  const priceCents = toSafeNumberOrNull(solved.priceCents)
  if (priceCents === null) {
    return { priceCents: null, reason: '计算出的价格超出安全整数范围。' }
  }
  return { priceCents, marginBps: toSafeNumberOrNull(solved.marginBps) }
}

interface ComputedQuoteCostsSummary {
  readonly revenueExVatCents: number
  readonly vatCents: number
  readonly laborCostCents: number
  readonly warrantyCostCents: number
  readonly financingCostCents: number
  readonly taxSurchargeCents: number
  readonly totalCostCents: number
  readonly grossProfitCents: number
  readonly grossMarginBps: number | null
}

function mustNegotiateFor({ values, rules, check, targetPriceCents, floorPriceCents }: {
  readonly values: QuoteCalcInput
  readonly rules: { readonly quote: QuoteRules }
  readonly check: ComputedQuoteCostsSummary
  readonly targetPriceCents: number | null
  readonly floorPriceCents: number | null
}) {
  return computeMustNegotiate(
    values,
    rules.quote,
    {
      revenueExVatCents: BigInt(check.revenueExVatCents),
      vatCents: BigInt(check.vatCents),
      laborCostCents: BigInt(check.laborCostCents),
      warrantyCostCents: BigInt(check.warrantyCostCents),
      financingCostCents: BigInt(check.financingCostCents),
      taxSurchargeCents: BigInt(check.taxSurchargeCents),
      totalCostCents: BigInt(check.totalCostCents),
      grossProfitCents: BigInt(check.grossProfitCents),
      grossMarginBps: check.grossMarginBps === null ? null : BigInt(check.grossMarginBps),
    },
    { priceCents: floorPriceCents === null ? null : BigInt(floorPriceCents), marginBps: null },
    { priceCents: targetPriceCents === null ? null : BigInt(targetPriceCents), marginBps: null },
    false,
  )
}

export interface QuoteTableLike {
  readonly name?: string
  readonly status: string
  readonly file?: string
  readonly reason?: string
  readonly rows?: readonly TableRowRecord[]
  readonly headers?: readonly string[]
  readonly format?: string
  readonly sheet?: string
  readonly columnLetters?: readonly string[]
  readonly mappingApplied?: boolean
  readonly mappingColumns?: Readonly<Record<string, string | null>>
}

function historyDeviation({ history, historyRows, quote, rules, unknowns }: {
  readonly history: QuoteTableLike
  readonly historyRows: readonly ParsedHistoryRecord[]
  readonly quote: { readonly projectType: string; readonly values: QuoteCalcInput }
  readonly rules: { readonly quote: FullQuoteRules }
  readonly unknowns: Array<{ readonly item: string; readonly reason: string; readonly needed: string }>
}) {
  if (history.status !== 'read') {
    return { available: false as const, reason: `未读到 ${history.file}：${history.reason}` }
  }
  const sameType = historyRows.filter((row): row is ParsedHistoryRecord & {
    readonly personDaysHundredths: number
    readonly dayRateCents: number
    readonly durationDays: number
  } => row.projectType === quote.projectType && row.personDaysHundredths !== null && row.dayRateCents !== null && row.durationDays !== null)
  const minimumSamples = Math.max(1, rules.quote.minHistoricalSamples)
  if (sameType.length === 0 || sameType.length < minimumSamples) {
    return {
      available: false as const,
      reason: `历史项目表里「${quote.projectType}」的有效样本只有 ${sameType.length} 条，少于 ${minimumSamples} 条`,
    }
  }
  const baseline = {
    personDaysHundredths: medianInteger(sameType.map((row) => row.personDaysHundredths)),
    dayRateCents: medianInteger(sameType.map((row) => row.dayRateCents)),
    durationDays: medianInteger(sameType.map((row) => row.durationDays)),
  }
  const metrics = [
    {
      key: 'personDays',
      label: '实施人天',
      current: quote.values.personDaysHundredths,
      baseline: baseline.personDaysHundredths,
      currentText: `${formatHundredths(quote.values.personDaysHundredths)} 人天`,
      baselineText: baseline.personDaysHundredths === null ? '—' : `${formatHundredths(baseline.personDaysHundredths)} 人天`,
    },
    {
      key: 'dayRate',
      label: '人天单价',
      current: quote.values.dayRateCents,
      baseline: baseline.dayRateCents,
      currentText: `${formatCents(quote.values.dayRateCents)}/人天`,
      baselineText: baseline.dayRateCents === null ? '—' : `${formatCents(baseline.dayRateCents)}/人天`,
    },
    {
      key: 'durationDays',
      label: '计划工期',
      current: quote.values.plannedDurationDays,
      baseline: baseline.durationDays,
      currentText: `${quote.values.plannedDurationDays} 天`,
      baselineText: baseline.durationDays === null ? '—' : `${baseline.durationDays} 天`,
    },
  ]
  const threshold = rules.quote.historyDeviationThresholdBps
  const items = metrics.map((metric) => {
    const deviationBps = metric.baseline === null || metric.baseline === 0
      ? null
      : mulDivRound(metric.current - metric.baseline, 10000, metric.baseline)
    const flagged = deviationBps !== null && Math.abs(deviationBps) >= threshold
    if (deviationBps !== null && Math.abs(deviationBps) >= threshold) {
      unknowns.push(unknown(`历史偏差 · ${metric.label}`, `${metric.currentText} 相对同类中位数 ${metric.baselineText} 偏离 ${formatBps(deviationBps)}`, '核对人天、单价或工期估算'))
    }
    return {
      ...metric,
      deviationBps,
      direction: deviationBps === null ? null : deviationBps < 0 ? '低于' : deviationBps > 0 ? '高于' : '持平',
      flagged,
    }
  })
  return {
    available: true as const,
    projectType: quote.projectType,
    sampleSize: sameType.length,
    baseline,
    thresholdBps: threshold,
    items,
    flaggedCount: items.filter((item) => item.flagged).length,
    evidence: sameType.map((row) => tableEvidence({ ...history, file: history.file ?? '报价/历史项目.csv' }, row.record, { columns: ['项目ID', '项目类型', '人天数', '人天单价', '工期天'] })),
    confidence: '推断' as const,
  }
}

function assumptionLines(rules: { readonly quote: FullQuoteRules }, asOf: string): string[] {
  const quoteRules = rules.quote
  return [
    `口径日期：${asOf}；报价按含税口径输入。`,
    '不含税收入 = 含税报价 / (1 + 增值税率)；增值税本身不作为成本，只把按增值税额计的附加税费计入成本。',
    '直接成本与人天成本按不含税口径；质保成本 = 不含税收入 × 质保费率 × 质保年数；资金成本 = 平均垫资额 × 年化资金成本率 × 垫资天数 / 365。',
    '真实毛利率 = (不含税收入 - 四类成本) / 不含税收入；所有金额与比例用整数分和基点计算，四舍五入。',
    `底线毛利率 ${formatBps(quoteRules.floorMarginBps)}，目标毛利率 ${formatBps(quoteRules.targetMarginBps)}；标准质保 ${quoteRules.maxStandardWarrantyYears} 年，首付款下限 ${formatBps(quoteRules.minAdvanceRatioBps)}，垫资提醒 ${quoteRules.fundingDaysAlert} 天，历史偏差阈值 ${formatBps(quoteRules.historyDeviationThresholdBps)}。`,
  ]
}

function assumptionMessagesForQuote(
  rules: { readonly quote: FullQuoteRules },
  asOf: string,
): readonly StructuredMessage<AssumptionMessageCode>[] {
  const quoteRules = rules.quote
  return [
    structuredMessage('assumption.quote.basisDate', { asOf }),
    structuredMessage('assumption.quote.vatExcl'),
    structuredMessage('assumption.quote.costFormula'),
    structuredMessage('assumption.quote.marginFormula'),
    structuredMessage('assumption.quote.thresholds', {
      floor: formatBps(quoteRules.floorMarginBps),
      target: formatBps(quoteRules.targetMarginBps),
      warrantyYears: quoteRules.maxStandardWarrantyYears,
      minAdvance: formatBps(quoteRules.minAdvanceRatioBps),
      fundingDays: quoteRules.fundingDaysAlert,
      historyDeviation: formatBps(quoteRules.historyDeviationThresholdBps),
    }),
  ]
}

export interface ComputeQuoteContext {
  readonly rules: { readonly quote: FullQuoteRules }
  readonly history: QuoteTableLike
  readonly historyRows: readonly ParsedHistoryRecord[]
  readonly asOf: string
  readonly quotesTable: QuoteTableLike
  readonly fixedOverlay?: DealBlueprintOverlayItem
  readonly hasFixedLayer1?: boolean
}

export function computeQuote(quote: ParsedQuoteRecord, context: ComputeQuoteContext) {
  const { rules, history, historyRows, asOf, quotesTable, fixedOverlay, hasFixedLayer1 } = context
  const quoteRules = rules.quote
  const values = quote.values as QuoteCalcInput
  const quoteDate = quote.values.quoteDate ?? null
  const enabledAdjusters = fixedOverlay?.costAdjusters?.filter((a) => a.enabled)
  const baseBig = computeQuoteCostsWithAdjustersBig(values, enabledAdjusters)
  const base = {
    revenueExVatCents: toSafeNumber(baseBig.revenueExVatCents, '不含税收入'),
    vatCents: toSafeNumber(baseBig.vatCents, '增值税额'),
    laborCostCents: toSafeNumber(baseBig.laborCostCents, '实施人天成本'),
    warrantyCostCents: toSafeNumber(baseBig.warrantyCostCents, '质保成本'),
    financingCostCents: toSafeNumber(baseBig.financingCostCents, '资金成本'),
    taxSurchargeCents: toSafeNumber(baseBig.taxSurchargeCents, '税费附加'),
    totalCostCents: toSafeNumber(baseBig.totalCostCents, '总成本'),
    grossProfitCents: toSafeNumber(baseBig.grossProfitCents, '真实毛利'),
    grossMarginBps: toSafeNumberOrNull(baseBig.grossMarginBps),
  }
  const fixedCosts = values.directCostCents + base.laborCostCents + base.financingCostCents
  const floor = solvePriceAtMargin(values, quoteRules.floorMarginBps, fixedCosts, enabledAdjusters)
  const target = solvePriceAtMargin(values, quoteRules.targetMarginBps, fixedCosts, enabledAdjusters)
  const unknowns = []
  if (values.scopeDefined === null) {
    unknowns.push(unknown('范围边界', '报价单没有写明范围边界是否明确', '确认范围上限与排除项'))
  }
  if (floor.priceCents === null) unknowns.push(unknown('报价底线', floor.reason))
  if (target.priceCents === null) unknowns.push(unknown('目标毛利报价', target.reason))
  if (base.grossMarginBps === null) unknowns.push(unknown('真实毛利率',
    base.revenueExVatCents === 0 ? '不含税收入为 0，无法计算毛利率' : '真实毛利率超出安全整数范围，无法给出数值'))

  const check = {
    ...base,
    floorPriceCents: floor.priceCents,
    targetPriceCents: target.priceCents,
    grossMarginBps: base.grossMarginBps,
  }
  const rawMustNegotiate = mustNegotiateFor({
    values,
    rules,
    check,
    targetPriceCents: target.priceCents,
    floorPriceCents: floor.priceCents,
  })
  const baseClauses: DealClause[] = rawMustNegotiate.map((item) => ({
    key: `fixed.${item.key}`,
    severity: item.key === 'price' || item.key === 'scope' ? 'danger' : 'warn',
    params: { label: item.label, demand: item.demand },
  }))
  const metrics = new Map<string, number | boolean | string>()
  metrics.set('always', true)
  if (base.grossMarginBps !== null) metrics.set('marginBps', base.grossMarginBps)
  metrics.set('advanceRatioBps', values.advanceRatioBps)
  metrics.set('warrantyYears', values.warrantyYears)
  metrics.set('fundingDays', values.fundingDays)
  if (values.scopeDefined !== null && values.scopeDefined !== undefined) metrics.set('scopeDefined', values.scopeDefined)
  if (values.plannedDurationDays !== undefined) metrics.set('plannedDurationDays', values.plannedDurationDays)
  const effectiveClauses = fixedOverlay
    ? applyOverlayClauses(baseClauses, fixedOverlay, metrics, true)
    : baseClauses
  const mustNegotiate = fixedOverlay
    ? effectiveClauses.map((clause) => ({
      key: clause.key.startsWith('fixed.') ? clause.key.slice(6) : clause.key,
      label: typeof clause.params?.label === 'string' ? clause.params.label : clause.key,
      demand: typeof clause.params?.demand === 'string' ? clause.params.demand : '',
    }))
    : rawMustNegotiate
  const mustNegotiateText = mustNegotiate.length === 0
    ? (base.grossMarginBps === null
        ? '必须谈的条款：真实毛利率无法计算，先补齐报价金额与成本'
        : '必须谈的条款：无（按当前条款和假设，已达到目标毛利）')
    : `必须谈的条款：${mustNegotiate.map((item) => `${item.label}（${item.demand}）`).join('；')}`

  let verdict: string
  let verdictReason: string
  let verdictMessage: StructuredMessage<QuoteVerdictMessageCode>
  if (base.grossMarginBps === null) {
    verdict = '不能接'
    verdictReason = base.revenueExVatCents === 0
      ? '真实毛利率无法计算，不能下结论。'
      : '真实毛利率超出安全整数范围，无法给出数值，按不能接处理。'
    verdictMessage = base.revenueExVatCents === 0
      ? structuredMessage('quote.verdictReason.marginUnavailable')
      : structuredMessage('quote.verdictReason.marginOutOfRange')
  } else if (base.grossMarginBps < quoteRules.floorMarginBps) {
    verdict = '不能接'
    verdictReason = `真实毛利率 ${formatBps(base.grossMarginBps)}，低于底线 ${formatBps(quoteRules.floorMarginBps)}。`
    verdictMessage = structuredMessage('quote.verdictReason.belowFloor', {
      margin: formatBps(base.grossMarginBps),
      floor: formatBps(quoteRules.floorMarginBps),
    })
  } else if (base.grossMarginBps < quoteRules.targetMarginBps || mustNegotiate.length > 0) {
    verdict = '有条件接'
    verdictReason = base.grossMarginBps < quoteRules.targetMarginBps
      ? `真实毛利率 ${formatBps(base.grossMarginBps)}，高于底线 ${formatBps(quoteRules.floorMarginBps)} 但低于目标 ${formatBps(quoteRules.targetMarginBps)}。`
      : `真实毛利率达到目标，但仍有必须谈的条款。`
    verdictMessage = base.grossMarginBps < quoteRules.targetMarginBps
      ? structuredMessage('quote.verdictReason.aboveFloorBelowTarget', {
          margin: formatBps(base.grossMarginBps),
          floor: formatBps(quoteRules.floorMarginBps),
          target: formatBps(quoteRules.targetMarginBps),
        })
      : structuredMessage('quote.verdictReason.targetButTerms')
  } else {
    verdict = '能接'
    verdictReason = `真实毛利率 ${formatBps(base.grossMarginBps)} 达到目标 ${formatBps(quoteRules.targetMarginBps)}，且没有必须谈的条款。`
    verdictMessage = structuredMessage('quote.verdictReason.atTarget', {
      margin: formatBps(base.grossMarginBps),
      target: formatBps(quoteRules.targetMarginBps),
    })
  }
  const verdictCode: VerdictCode = verdictToCode(verdict)

  const sensitivity = [
    {
      key: 'labor10',
      label: '人天加一成',
      ...(() => {
        const adjusted = { ...values, personDaysHundredths: mulDivRound(values.personDaysHundredths, 11000, 10000) }
        const next = computeQuoteCosts(adjusted, enabledAdjusters)
        return { marginBps: next.grossMarginBps, deltaBps: next.grossMarginBps === null || base.grossMarginBps === null ? null : next.grossMarginBps - base.grossMarginBps }
      })(),
    },
    {
      key: 'terms30',
      label: '账期拖三十天',
      ...(() => {
        const next = computeQuoteCosts({ ...values, fundingDays: values.fundingDays + 30 }, enabledAdjusters)
        return { marginBps: next.grossMarginBps, deltaBps: next.grossMarginBps === null || base.grossMarginBps === null ? null : next.grossMarginBps - base.grossMarginBps }
      })(),
    },
    {
      key: 'warranty1',
      label: '质保多一年',
      ...(() => {
        const next = computeQuoteCosts({ ...values, warrantyYears: values.warrantyYears + 1 }, enabledAdjusters)
        return { marginBps: next.grossMarginBps, deltaBps: next.grossMarginBps === null || base.grossMarginBps === null ? null : next.grossMarginBps - base.grossMarginBps }
      })(),
    },
  ]

  const historyResult = historyDeviation({ history, historyRows, quote: { projectType: quote.projectType ?? '', values }, rules, unknowns })
  if (!historyResult.available) {
    unknowns.push(unknown('历史同类项目偏差', historyResult.reason, '补充同类历史项目或确认项目类型'))
  }

  const categories = [
    { key: 'direct', label: '直接成本', cents: values.directCostCents },
    { key: 'labor', label: '实施人天', cents: base.laborCostCents },
    { key: 'warranty', label: '质保', cents: base.warrantyCostCents },
    { key: 'fundingAndTax', label: '资金与税费', cents: base.financingCostCents + base.taxSurchargeCents },
    ...baseBig.adjusterItems.map((adj) => ({
      key: `adj:${adj.id}`,
      label: adj.label,
      cents: toSafeNumber(adj.amountCents, adj.label),
    })),
  ]
  return {
    quoteId: quote.quoteId,
    opportunityId: quote.opportunityId ?? null,
    project: quote.project ?? '',
    customer: quote.customer ?? '',
    projectType: quote.projectType ?? '',
    quoteDate,
    inputs: {
      quoteAmountCents: values.quoteAmountCents,
      vatRateBps: values.vatRateBps,
      directCostCents: values.directCostCents,
      personDaysHundredths: values.personDaysHundredths,
      dayRateCents: values.dayRateCents,
      warrantyYears: values.warrantyYears,
      warrantyRateBps: values.warrantyRateBps,
      avgFundedCents: values.avgFundedCents,
      annualCapitalRateBps: values.annualCapitalRateBps,
      fundingDays: values.fundingDays,
      surchargeRateBps: values.surchargeRateBps,
      advanceRatioBps: values.advanceRatioBps,
      scopeDefined: values.scopeDefined,
      plannedDurationDays: values.plannedDurationDays,
    },
    verdict,
    verdictCode,
    verdictReason,
    verdictMessage,
    confidence: '推断',
    confidenceCode: 'inferred' as const,
    trueMarginBps: base.grossMarginBps,
    targetMarginBps: quoteRules.targetMarginBps,
    floorMarginBps: quoteRules.floorMarginBps,
    floorPriceCents: floor.priceCents,
    targetPriceCents: target.priceCents,
    priceVsFloorCents: floor.priceCents === null ? null : values.quoteAmountCents - floor.priceCents,
    priceVsTargetCents: target.priceCents === null ? null : values.quoteAmountCents - target.priceCents,
    ...(hasFixedLayer1 ? {
      quoteRules: {
        floorMarginBps: quoteRules.floorMarginBps,
        targetMarginBps: quoteRules.targetMarginBps,
        maxStandardWarrantyYears: quoteRules.maxStandardWarrantyYears,
        minAdvanceRatioBps: quoteRules.minAdvanceRatioBps,
        fundingDaysAlert: quoteRules.fundingDaysAlert,
      },
    } : {}),
    ...(fixedOverlay ? { blueprintOverlay: fixedOverlay } : {}),
    costs: {
      categories,
      funding: {
        key: 'fundingAndTax',
        label: '资金与税费',
        cents: base.financingCostCents + base.taxSurchargeCents,
        financingCents: base.financingCostCents,
        taxSurchargeCents: base.taxSurchargeCents,
        vatCents: base.vatCents,
      },
      totalCents: base.totalCostCents,
      revenueExVatCents: base.revenueExVatCents,
      grossProfitCents: base.grossProfitCents,
    },
    sensitivity,
    historyDeviation: historyResult,
    mustNegotiate,
    mustNegotiateText,
    unknowns,
    evidence: [tableEvidence({ ...quotesTable, file: quotesTable.file ?? '报价/报价单.csv' }, { ...quote.record, rowNumber: quote.record.rowNumber ?? 0 }, { columns: ['报价ID', '项目', '项目类型', '含税报价', '直接成本', '实施人天', '人天单价', '质保年数', '质保费率', '平均垫资额', '垫资天数', '首付款比例', '范围边界是否明确', '计划工期天'] })],
  }
}

export interface RunQuotesOptions {
  readonly asOf?: string
  readonly quoteId?: string
  readonly archetypeRegistry?: DealsArchetypeRegistry
  /** Reuse one `loadWorkspaceLedger()` read for this quote view. */
  readonly ledger?: WorkspaceLedger
  /** Reuse already loaded archetypes (one read for the whole home snapshot). */
  readonly loadedBlueprints?: LoadedArchetypesBundle
}

export async function runQuotes(rootDir: string, options: RunQuotesOptions = {}) {
  const asOf = normalizeAsOf(options.asOf)
  if (options.ledger !== undefined && options.ledger.asOf !== asOf) {
    throw new Error('runQuotes: preloaded ledger asOf 与 options.asOf 不一致')
  }
  const context = options.ledger !== undefined
    ? sliceLoadedContext(options.ledger.context, ['quotes', 'history'])
    : await loadContext(rootDir, ['quotes', 'history'])
  const loadedBlueprints = options.loadedBlueprints
    ?? await loadArchetypeBlueprints(rootDir, options.archetypeRegistry ? { registry: options.archetypeRegistry } : {})
  const fixedBp = loadedBlueprints.blueprints.find((b) => b.id === 'fixed-delivery')
  const fixedPolicy = fixedBp ? resolveEffectivePolicy(fixedBp) : undefined
  const fixedOverlay = fixedBp ? extractBlueprintOverlay(fixedBp) : undefined
  const quoteRuleOverrides = new Map<(typeof FIXED_DELIVERY_THRESHOLD_KEYS)[number], number>()
  if (fixedPolicy) {
    for (const key of FIXED_DELIVERY_THRESHOLD_KEYS) {
      if (Object.hasOwn(fixedPolicy.thresholds, key)) {
        quoteRuleOverrides.set(key, fixedPolicy.thresholds[key])
      }
    }
  }
  const effectiveRules = {
    ...structuredClone(context.rules),
    quote: {
      ...context.rules.quote,
      ...Object.fromEntries(quoteRuleOverrides),
    },
  }
  const effectiveQuoteMap = effectiveRules.quote as Record<string, number>
  const baseQuoteMap = context.rules.quote as Record<string, number>
  const fixedOverlayFileCount = fixedBp?.overlayFileCount ?? 0
  const fixedOverlayWarningCount = fixedBp?.overlayWarningCount ?? 0
  const hasFixedLayer1 = Boolean(
    fixedBp
    && (fixedOverlayFileCount > 0 || fixedBp.origin === 'company-config')
    && (
      fixedOverlay !== undefined
      || fixedBp.overriddenThresholdKeys.some((k) => effectiveQuoteMap[k] !== baseQuoteMap[k])
      || fixedBp.costAdjusters.length > 0
      || fixedBp.disabledClauseIds.length > 0
      || fixedBp.clauseRules.some((c) => c.origin === 'company-config')
    ),
  )
  // Quote is fixed-delivery-only: only its own Layer 1 warnings may elevate the
  // rulesSource status (same active-archetype isolation as deals_analyze_deal).
  const hasLayer1Warnings = fixedOverlayWarningCount > 0
  const bpSource = {
    file: 'archetypes/01-fixed-delivery',
    status: hasLayer1Warnings ? 'warning' : 'read',
    reason: fixedOverlayFileCount > 0
      ? `已合并 ${fixedOverlayFileCount} 个公司定制叠加文件`
      : hasLayer1Warnings
        ? '检测到 01-fixed-delivery 定制叠加告警'
        : '已合并 Layer 2 伴生定制口径',
  }
  const rawRulesSource = context.rulesInfo.source
  const mergedRulesSource = hasFixedLayer1
    ? (rawRulesSource.status === 'read'
      ? {
        ...rawRulesSource,
        ...(hasLayer1Warnings ? { status: 'warning' } : {}),
        file: `${String(rawRulesSource.file ?? '规则.json')} + ${bpSource.file}`,
        reason: bpSource.reason,
        overlayApplied: true,
      }
      : rawRulesSource.status === 'error'
        ? {
          ...rawRulesSource,
          status: 'warning',
          file: `${String(rawRulesSource.file ?? '规则.json')} + ${bpSource.file}`,
          reason: `${rawRulesSource.reason ? `${rawRulesSource.reason}；` : ''}${bpSource.reason}`,
          overlayApplied: true,
        }
        : { ...bpSource, overlayApplied: true })
    : (hasLayer1Warnings && rawRulesSource.status === 'read'
      ? { ...rawRulesSource, status: 'warning', reason: '定制叠加存在告警', overlayApplied: false }
      : { ...rawRulesSource, overlayApplied: false })
  const mergedRulesWarnings = [
    ...context.rulesInfo.warnings,
    ...(loadedBlueprints.warnings ?? []),
  ]
  const { quotes, history } = context.tables
  const unknowns = []
  if (quotes.status !== 'read') {
    unknowns.push(unknown('报价单', `未读到 ${quotes.file}：${quotes.reason}`, '补充报价单'))
  }
  if (history.status !== 'read') {
    unknowns.push(unknown('历史项目表', `未读到 ${history.file}：${history.reason}`, '补充历史项目'))
  }

  const historyRows = history.status === 'read' ? history.rows.map(parseHistoryRecord) : []
  const badHistory = historyRows.filter((row) => row.personDaysHundredths === null || row.dayRateCents === null || row.durationDays === null)
  if (badHistory.length > 0) {
    unknowns.push(unknown('历史项目表', `历史项目表有 ${badHistory.length} 行无法解析`, '核对历史项目相关行'))
  }

  const invalidQuotes: Array<{ row: number; quoteId: string; reason: string }> = []
  const computed: ReturnType<typeof computeQuote>[] = []
  if (quotes.status === 'read') {
    const parsedAll = quotes.rows.map((record) => parseQuoteRecord(record))
    const deduped = dedupeById(parsedAll, (item) => item.quoteId)
    if (deduped.duplicates.length > 0) {
      unknowns.push(unknown('报价单', `报价单有重复报价ID：${deduped.duplicates.slice(0, 3).map((item) => `${item.id}（第 ${item.duplicate.record.rowNumber} 行与第 ${item.first.record.rowNumber} 行重复，保留第 ${item.first.record.rowNumber} 行）`).join('；')}`, '核对重复报价ID'))
    }
    for (const parsed of deduped.unique) {
      const record = parsed.record
      if (options.quoteId !== undefined && parsed.quoteId !== options.quoteId) continue
      if ((parsed.errors?.length ?? 0) > 0) {
        invalidQuotes.push({
          row: record.rowNumber ?? 0,
          quoteId: parsed.quoteId,
          reason: (parsed.errors ?? []).join('；'),
        })
        continue
      }
      try {
        computed.push(computeQuote(parsed, {
          rules: effectiveRules,
          history,
          historyRows,
          asOf,
          quotesTable: quotes,
          fixedOverlay,
          hasFixedLayer1,
        }))
      } catch (error) {
        invalidQuotes.push({
          row: record.rowNumber ?? 0,
          quoteId: parsed.quoteId,
          reason: `计算失败：${error instanceof Error ? error.message : String(error)}`,
        })
      }
    }
    if (quotes.rows.length === 0) {
      unknowns.push(unknown('报价单', '报价单里没有报价行', '补充至少一笔报价'))
    }
  }
  if (options.quoteId !== undefined && computed.length === 0 && invalidQuotes.length === 0 && quotes.status === 'read') {
    unknowns.push(unknown('报价', `没有找到报价 ${options.quoteId}`, '确认报价ID'))
  }
  const requestedQuoteFound = options.quoteId === undefined
    ? null
    : computed.some((item) => item.quoteId === options.quoteId)
      || invalidQuotes.some((item) => item.quoteId === options.quoteId)

  const valid = computed.length
  const headline = quotes.status !== 'read'
    ? `未读到 ${quotes.file}：${quotes.reason}`
    : valid === 0
      ? (options.quoteId === undefined ? '报价单里没有可计算的报价。' : `没有找到可计算的报价 ${options.quoteId}。`)
      : valid === 1
        ? `${computed[0].project}：${computed[0].verdict}。${computed[0].verdictReason}`
        : `${valid} 笔报价：${computed.map((item) => `${item.project}（${item.verdict}）`).join('、')}。`

  return {
    question: '这笔报价能不能接',
    asOf,
    headline,
    confidence: valid > 0 ? '推断' : '缺失',
    quotesTableRead: quotes.status === 'read',
    requestedQuoteId: options.quoteId ?? null,
    requestedQuoteFound,
    quotes: computed,
    invalidQuotes,
    unknowns,
    assumptions: assumptionLines(effectiveRules, asOf),
    assumptionMessages: assumptionMessagesForQuote(effectiveRules, asOf),
    rulesSource: mergedRulesSource,
    rulesWarnings: mergedRulesWarnings,
    sources: context.sources,
  }
}
