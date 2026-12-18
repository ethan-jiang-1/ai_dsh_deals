import { loadContext } from './data.ts'
import { normalizeAsOf, parseIsoDate } from './dates.ts'
import { tableEvidence } from './evidence.ts'
import { ceilDiv as bigCeilDiv } from './money.ts'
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
import { dedupeById } from './records.ts'
import { parseBoolean } from './values.ts'

function unknown(item: any, reason: any, needed = '') {
  return { item, reason, needed }
}

function take(result: any, label: any, errors: any) {
  if (!result.ok) {
    errors.push(`${label}：${result.reason}`)
    return null
  }
  return result.value
}

function within(result: any, min: any, max: any, label: any, errors: any) {
  if (!result.ok) {
    errors.push(`${label}：${result.reason}`)
    return null
  }
  if (result.value < min || result.value > max) {
    errors.push(`${label} 超出范围 [${min}, ${max}]`)
    return null
  }
  return result.value
}

function parseQuoteRecord(record: any) {
  const f = record.fields
  const errors = []
  const quoteId = f.id
  if (quoteId === '') errors.push('缺少报价ID')
  const values = {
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
    project: f.project,
    customer: f.customer,
    projectType: f.projectType,
    values,
    errors,
  }
}

function parseHistoryRecord(record: any) {
  const f = record.fields
  const values = {
    id: f.id,
    projectType: f.projectType,
    personDaysHundredths: within(parseDecimalHundredths(f.personDays), 0, 100_000_000_000, '人天数', []),
    dayRateCents: within(parseMoneyToCents(f.dayRate), 0, 100_000_000_000, '人天单价', []),
    durationDays: within(parseInteger(f.durationDays), 0, 100_000, '工期天', []),
  }
  return { record, ...values }
}

/**
 * Deterministic cost model. All inputs are integer cents / basis points /
 * hundredths of a day. No model output enters this function.
 */
export function computeQuoteCosts(input: any) {
  const revenueExVatCents = mulDivRound(input.quoteAmountCents, 10000, 10000 + input.vatRateBps)
  const vatCents = input.quoteAmountCents - revenueExVatCents
  const laborCostCents = mulDivRound(input.personDaysHundredths, input.dayRateCents, 100)
  const warrantyCostCents = mulDivRound(revenueExVatCents, input.warrantyRateBps * input.warrantyYears, 10000)
  const financingCostCents = mulDivRound(input.avgFundedCents, input.annualCapitalRateBps * input.fundingDays, 10000 * 365)
  const taxSurchargeCents = mulDivRound(vatCents, input.surchargeRateBps, 10000)
  const totalCostCents = input.directCostCents + laborCostCents + warrantyCostCents + financingCostCents + taxSurchargeCents
  const grossProfitCents = revenueExVatCents - totalCostCents
  return {
    revenueExVatCents,
    vatCents,
    laborCostCents,
    warrantyCostCents,
    financingCostCents,
    taxSurchargeCents,
    totalCostCents,
    grossProfitCents,
    grossMarginBps: revenueExVatCents === 0 ? null : mulDivRound(grossProfitCents, 10000, revenueExVatCents),
  }
}

function marginAtPrice(input: any, priceCents: any) {
  return computeQuoteCosts({ ...input, quoteAmountCents: priceCents }).grossMarginBps
}

function meetsMargin(input: any, priceCents: any, marginBps: any) {
  const margin = marginAtPrice(input, priceCents)
  return margin !== null && margin >= marginBps
}

function solvePriceAtMargin(input: any, marginBps: any, fixedCosts: any) {
  const W = input.warrantyRateBps * input.warrantyYears
  const denominator = 10000 * (10000 - W - marginBps) - input.vatRateBps * input.surchargeRateBps
  if (denominator < 0) {
    return {
      priceCents: null,
      reason: `在当前质保与附加税费假设下，要达到 ${formatBps(marginBps)} 毛利没有有限报价解。`,
    }
  }
  if (denominator === 0) {
    // The margin asymptote meets the target exactly; rounding can still make
    // some finite integer-cent prices reach it. Find the lowest such price.
    const limit = Math.min(1_000_000, Number.MAX_SAFE_INTEGER)
    for (let price = 0; price <= limit; price += 1) {
      if (meetsMargin(input, price, marginBps)) {
        return { priceCents: price, marginBps: marginAtPrice(input, price) }
      }
    }
    return {
      priceCents: null,
      reason: `在当前质保与附加税费假设下，要达到 ${formatBps(marginBps)} 毛利没有有限报价解。`,
    }
  }
  const numerator = BigInt(fixedCosts) * BigInt(10000 + input.vatRateBps) * 10000n
  const priceBig = bigCeilDiv(numerator, BigInt(denominator))
  if (priceBig > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { priceCents: null, reason: '计算出的价格超出安全整数范围。' }
  }
  let high = Math.max(1, Number(priceBig))
  if (meetsMargin(input, 0, marginBps)) {
    return { priceCents: 0, marginBps: marginAtPrice(input, 0) }
  }
  let step = 1
  while (!meetsMargin(input, high, marginBps)) {
    if (high > Number.MAX_SAFE_INTEGER - step) {
      return { priceCents: null, reason: '计算出的价格超出安全整数范围。' }
    }
    high += step
    step *= 2
  }
  let low = 0
  while (low + 1 < high) {
    const middle = Math.floor((low + high) / 2)
    if (meetsMargin(input, middle, marginBps)) high = middle
    else low = middle
  }
  return { priceCents: high, marginBps: marginAtPrice(input, high) }
}

function mustNegotiateFor({ values, rules, check, targetPriceCents, floorPriceCents }: any) {
  const terms = []
  const quoteRules = rules.quote
  if (values.advanceRatioBps < quoteRules.minAdvanceRatioBps) {
    terms.push({
      key: 'payment',
      label: '付款节点',
      demand: `首付款比例从 ${formatBps(values.advanceRatioBps)} 提到不低于 ${formatBps(quoteRules.minAdvanceRatioBps)}`,
    })
  }
  if (values.scopeDefined !== true) {
    terms.push({
      key: 'scope',
      label: '范围边界',
      demand: values.scopeDefined === false
        ? '把范围上限与排除项写进合同附件'
        : '材料没有说明范围边界，先补齐范围上限与排除项',
    })
  }
  if (values.warrantyYears > quoteRules.maxStandardWarrantyYears) {
    terms.push({
      key: 'warranty',
      label: '质保范围',
      demand: `质保年限从 ${values.warrantyYears} 年压到不超过 ${quoteRules.maxStandardWarrantyYears} 年，或单独计价`,
    })
  }
  if (values.fundingDays > quoteRules.fundingDaysAlert) {
    terms.push({
      key: 'terms',
      label: '账期',
      demand: `垫资天数从 ${values.fundingDays} 天压到 ${quoteRules.fundingDaysAlert} 天以内，或调整付款节点`,
    })
  }
  if (check.grossMarginBps === null) {
    terms.push({
      key: 'price',
      label: '报价水平',
      demand: `含税报价 ${formatCents(values.quoteAmountCents)} 的真实毛利率无法计算；先补齐报价金额与成本`,
    })
  } else if (check.grossMarginBps < quoteRules.targetMarginBps) {
    terms.push({
      key: 'price',
      label: '报价水平',
      demand: targetPriceCents === null
        ? `在当前质保与附加税费假设下，${formatBps(quoteRules.targetMarginBps)} 的目标毛利没有有限报价解；先复核质保与税费假设${floorPriceCents === null ? '' : `（底线价 ${formatCents(floorPriceCents)}）`}`
        : `含税报价至少提到 ${formatCents(targetPriceCents)}，才能达到目标毛利 ${formatBps(quoteRules.targetMarginBps)}${floorPriceCents === null ? '' : `（底线 ${formatCents(floorPriceCents)}）`}`,
    })
  }
  return terms
}

function historyDeviation({ history, historyRows, quote, rules, unknowns }: any) {
  if (history.status !== 'read') {
    return { available: false, reason: `未读到 ${history.file}：${history.reason}` }
  }
  const sameType = historyRows.filter((row: any) => row.projectType === quote.projectType && row.personDaysHundredths !== null && row.dayRateCents !== null && row.durationDays !== null)
  const minimumSamples = Math.max(1, rules.quote.minHistoricalSamples)
  if (sameType.length === 0 || sameType.length < minimumSamples) {
    return {
      available: false,
      reason: `历史项目表里「${quote.projectType}」的有效样本只有 ${sameType.length} 条，少于 ${minimumSamples} 条`,
    }
  }
  const baseline = {
    personDaysHundredths: medianInteger(sameType.map((row: any) => row.personDaysHundredths)),
    dayRateCents: medianInteger(sameType.map((row: any) => row.dayRateCents)),
    durationDays: medianInteger(sameType.map((row: any) => row.durationDays)),
  }
  const metrics = [
    {
      key: 'personDays',
      label: '实施人天',
      current: quote.values.personDaysHundredths,
      baseline: baseline.personDaysHundredths,
      currentText: `${formatHundredths(quote.values.personDaysHundredths)} 人天`,
      baselineText: `${formatHundredths((baseline.personDaysHundredths as any))} 人天`,
    },
    {
      key: 'dayRate',
      label: '人天单价',
      current: quote.values.dayRateCents,
      baseline: baseline.dayRateCents,
      currentText: `${formatCents(quote.values.dayRateCents)}/人天`,
      baselineText: `${formatCents((baseline.dayRateCents as any))}/人天`,
    },
    {
      key: 'durationDays',
      label: '计划工期',
      current: quote.values.plannedDurationDays,
      baseline: baseline.durationDays,
      currentText: `${quote.values.plannedDurationDays} 天`,
      baselineText: `${baseline.durationDays} 天`,
    },
  ]
  const threshold = rules.quote.historyDeviationThresholdBps
  const items = metrics.map((metric) => {
    const deviationBps = metric.baseline === 0
      ? null
      : mulDivRound(metric.current - metric.baseline!, 10000, (metric.baseline as any))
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
    available: true,
    projectType: quote.projectType,
    sampleSize: sameType.length,
    baseline,
    thresholdBps: threshold,
    items,
    flaggedCount: items.filter((item) => item.flagged).length,
    evidence: sameType.map((row: any) => tableEvidence(history, row.record, { columns: ['项目ID', '项目类型', '人天数', '人天单价', '工期天'] })),
    confidence: '推断',
  }
}

function assumptionLines(rules: any, asOf: any) {
  const quoteRules = rules.quote
  return [
    `口径日期：${asOf}；报价按含税口径输入。`,
    '不含税收入 = 含税报价 / (1 + 增值税率)；增值税本身不作为成本，只把按增值税额计的附加税费计入成本。',
    '直接成本与人天成本按不含税口径；质保成本 = 不含税收入 × 质保费率 × 质保年数；资金成本 = 平均垫资额 × 年化资金成本率 × 垫资天数 / 365。',
    '真实毛利率 = (不含税收入 - 四类成本) / 不含税收入；所有金额与比例用整数分和基点计算，四舍五入。',
    `底线毛利率 ${formatBps(quoteRules.floorMarginBps)}，目标毛利率 ${formatBps(quoteRules.targetMarginBps)}；标准质保 ${quoteRules.maxStandardWarrantyYears} 年，首付款下限 ${formatBps(quoteRules.minAdvanceRatioBps)}，垫资提醒 ${quoteRules.fundingDaysAlert} 天，历史偏差阈值 ${formatBps(quoteRules.historyDeviationThresholdBps)}。`,
  ]
}

/**
 * Evaluate one parsed quote.
 * @param {ReturnType<typeof parseQuoteRecord>} quote
 * @param {{ history: any, historyRows: ReturnType<typeof parseHistoryRecord>[], rules: any, asOf: string, quotesTable: any }} context
 */
export function computeQuote(quote: any, context: any) {
  const { rules, history, historyRows, asOf, quotesTable } = context
  const quoteRules = rules.quote
  const values = quote.values
  const base = computeQuoteCosts(values)
  const fixedCosts = values.directCostCents + base.laborCostCents + base.financingCostCents
  const floor = solvePriceAtMargin(values, quoteRules.floorMarginBps, fixedCosts)
  const target = solvePriceAtMargin(values, quoteRules.targetMarginBps, fixedCosts)
  const unknowns = []
  if (values.scopeDefined === null) {
    unknowns.push(unknown('范围边界', '报价单没有写明范围边界是否明确', '确认范围上限与排除项'))
  }
  if (floor.priceCents === null) unknowns.push(unknown('报价底线', floor.reason))
  if (target.priceCents === null) unknowns.push(unknown('目标毛利报价', target.reason))
  if (base.grossMarginBps === null) unknowns.push(unknown('真实毛利率', '不含税收入为 0，无法计算毛利率'))

  const check = {
    ...base,
    floorPriceCents: floor.priceCents,
    targetPriceCents: target.priceCents,
    grossMarginBps: base.grossMarginBps,
  }
  const mustNegotiate = mustNegotiateFor({
    values,
    rules,
    check,
    targetPriceCents: target.priceCents,
    floorPriceCents: floor.priceCents,
  })
  const mustNegotiateText = mustNegotiate.length === 0
    ? (base.grossMarginBps === null
        ? '必须谈的条款：真实毛利率无法计算，先补齐报价金额与成本'
        : '必须谈的条款：无（按当前条款和假设，已达到目标毛利）')
    : `必须谈的条款：${mustNegotiate.map((item) => `${item.label}（${item.demand}）`).join('；')}`

  let verdict
  let verdictReason
  if (base.grossMarginBps === null) {
    verdict = '不能接'
    verdictReason = '真实毛利率无法计算，不能下结论。'
  } else if (base.grossMarginBps < quoteRules.floorMarginBps) {
    verdict = '不能接'
    verdictReason = `真实毛利率 ${formatBps(base.grossMarginBps)}，低于底线 ${formatBps(quoteRules.floorMarginBps)}。`
  } else if (base.grossMarginBps < quoteRules.targetMarginBps || mustNegotiate.length > 0) {
    verdict = '有条件接'
    verdictReason = base.grossMarginBps < quoteRules.targetMarginBps
      ? `真实毛利率 ${formatBps(base.grossMarginBps)}，高于底线 ${formatBps(quoteRules.floorMarginBps)} 但低于目标 ${formatBps(quoteRules.targetMarginBps)}。`
      : `真实毛利率达到目标，但仍有必须谈的条款。`
  } else {
    verdict = '能接'
    verdictReason = `真实毛利率 ${formatBps(base.grossMarginBps)} 达到目标 ${formatBps(quoteRules.targetMarginBps)}，且没有必须谈的条款。`
  }

  const sensitivity = [
    {
      key: 'labor10',
      label: '人天加一成',
      ...(() => {
        const adjusted = { ...values, personDaysHundredths: mulDivRound(values.personDaysHundredths, 11000, 10000) }
        const next = computeQuoteCosts(adjusted)
        return { marginBps: next.grossMarginBps, deltaBps: next.grossMarginBps === null || base.grossMarginBps === null ? null : next.grossMarginBps - base.grossMarginBps }
      })(),
    },
    {
      key: 'terms30',
      label: '账期拖三十天',
      ...(() => {
        const next = computeQuoteCosts({ ...values, fundingDays: values.fundingDays + 30 })
        return { marginBps: next.grossMarginBps, deltaBps: next.grossMarginBps === null || base.grossMarginBps === null ? null : next.grossMarginBps - base.grossMarginBps }
      })(),
    },
    {
      key: 'warranty1',
      label: '质保多一年',
      ...(() => {
        const next = computeQuoteCosts({ ...values, warrantyYears: values.warrantyYears + 1 })
        return { marginBps: next.grossMarginBps, deltaBps: next.grossMarginBps === null || base.grossMarginBps === null ? null : next.grossMarginBps - base.grossMarginBps }
      })(),
    },
  ]

  const historyResult = historyDeviation({ history, historyRows, quote, rules, unknowns })
  if (!historyResult.available) {
    unknowns.push(unknown('历史同类项目偏差', historyResult.reason, '补充同类历史项目或确认项目类型'))
  }

  const categories = [
    { key: 'direct', label: '直接成本', cents: values.directCostCents },
    { key: 'labor', label: '实施人天', cents: base.laborCostCents },
    { key: 'warranty', label: '质保', cents: base.warrantyCostCents },
    { key: 'fundingAndTax', label: '资金与税费', cents: base.financingCostCents + base.taxSurchargeCents },
  ]
  return {
    quoteId: quote.quoteId,
    project: quote.project,
    customer: quote.customer,
    projectType: quote.projectType,
    quoteDate: values.quoteDate,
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
    verdictReason,
    confidence: '推断',
    trueMarginBps: base.grossMarginBps,
    targetMarginBps: quoteRules.targetMarginBps,
    floorMarginBps: quoteRules.floorMarginBps,
    floorPriceCents: floor.priceCents,
    targetPriceCents: target.priceCents,
    priceVsFloorCents: floor.priceCents === null ? null : values.quoteAmountCents - floor.priceCents,
    priceVsTargetCents: target.priceCents === null ? null : values.quoteAmountCents - target.priceCents,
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
    evidence: [tableEvidence(quotesTable, quote.record, { columns: ['报价ID', '项目', '项目类型', '含税报价', '直接成本', '实施人天', '人天单价', '质保年数', '质保费率', '平均垫资额', '垫资天数', '首付款比例', '范围边界是否明确', '计划工期天'] })],
  }
}

/**
 * @param {string} rootDir
 * @param {{ asOf?: string, quoteId?: string }} [options]
 */
export async function runQuotes(rootDir: any, options: any = {}) {
  const asOf = normalizeAsOf(options.asOf)
  const context = await loadContext(rootDir, ['quotes', 'history'])
  const { quotes, history } = context.tables
  const unknowns = []
  if (quotes.status !== 'read') {
    unknowns.push(unknown('报价单', `未读到 ${quotes.file}：${quotes.reason}`, '补充报价单'))
  }
  if (history.status !== 'read') {
    unknowns.push(unknown('历史项目表', `未读到 ${history.file}：${history.reason}`, '补充历史项目'))
  }

  const historyRows = history.status === 'read' ? history.rows.map(parseHistoryRecord) : []
  const badHistory = historyRows.filter((row: any) => row.personDaysHundredths === null || row.dayRateCents === null || row.durationDays === null)
  if (badHistory.length > 0) {
    unknowns.push(unknown('历史项目表', `历史项目表有 ${badHistory.length} 行无法解析`, '核对历史项目相关行'))
  }

  const invalidQuotes = []
  const computed = []
  if (quotes.status === 'read') {
    const parsedAll = quotes.rows.map((record: any) => parseQuoteRecord(record))
    const deduped = dedupeById(parsedAll, (item: any) => item.quoteId)
    if (deduped.duplicates.length > 0) {
      unknowns.push(unknown('报价单', `报价单有重复报价ID：${deduped.duplicates.slice(0, 3).map((item) => `${item.id}（第 ${item.duplicate.record.rowNumber} 行与第 ${item.first.record.rowNumber} 行重复，保留第 ${item.first.record.rowNumber} 行）`).join('；')}`, '核对重复报价ID'))
    }
    for (const parsed of deduped.unique) {
      const record = parsed.record
      if (parsed.errors.length > 0) {
        invalidQuotes.push({
          row: record.rowNumber,
          quoteId: parsed.quoteId,
          reason: parsed.errors.join('；'),
        })
        continue
      }
      if (options.quoteId !== undefined && parsed.quoteId !== options.quoteId) continue
      try {
        computed.push(computeQuote(parsed, { rules: context.rules, history, historyRows, asOf, quotesTable: quotes }))
      } catch (error) {
        invalidQuotes.push({
          row: record.rowNumber,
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
    assumptions: assumptionLines(context.rules, asOf),
    rulesSource: context.rulesInfo.source,
    rulesWarnings: context.rulesInfo.warnings,
    sources: context.sources,
  }
}
