/**
 * 零 Node 依赖、浏览器/Node 共用的精确整数分/基点报价与沙盒引擎。
 * 算术规则严格对齐 packages/dsh-deals-butler/src/engine/{money,quote}.ts：
 * - 所有金额为整数分（bigint / safe integer），比例为整数基点（bp），人天为百分之一天（hundredths）。
 * - 舍入统一使用 half-away-from-zero，正负数对称。
 * - 底线价与目标价求解先判解析分母，<=0 时诚实判别无有限报价解或有限扫，绝不靠写死上界凑假底线。
 */

export interface QuoteCalcInput {
  quoteAmountCents: number
  vatRateBps: number
  directCostCents: number
  personDaysHundredths: number
  dayRateCents: number
  warrantyYears: number
  warrantyRateBps: number
  avgFundedCents: number
  annualCapitalRateBps: number
  fundingDays: number
  surchargeRateBps: number
  advanceRatioBps: number
  scopeDefined: boolean | null
  plannedDurationDays: number
}

export interface QuoteRules {
  floorMarginBps: number
  targetMarginBps: number
  maxStandardWarrantyYears: number
  minAdvanceRatioBps: number
  fundingDaysAlert: number
}

export interface QuoteCostsBig {
  revenueExVatCents: bigint
  vatCents: bigint
  laborCostCents: bigint
  warrantyCostCents: bigint
  financingCostCents: bigint
  taxSurchargeCents: bigint
  totalCostCents: bigint
  grossProfitCents: bigint
  grossMarginBps: bigint | null
}

export interface SolvePriceResult {
  priceCents: bigint | null
  marginBps: bigint | null
  reason?: string
}

export interface MustNegotiateItem {
  key: 'payment' | 'scope' | 'warranty' | 'terms' | 'price'
  label: string
  demand: string
}

export interface SandboxPatch {
  quoteAmountCents?: number
  personDaysHundredths?: number
  warrantyYears?: number
  fundingDays?: number
  advanceRatioBps?: number
}

export interface HistoryBaseline {
  projectType: string
  sampleSize: number
  personDaysHundredths: number
  dayRateCents: number
  durationDays: number
  thresholdBps: number
}

export interface EvaluatedQuote {
  input: QuoteCalcInput
  costs: QuoteCostsBig
  floor: SolvePriceResult
  target: SolvePriceResult
  mustNegotiate: MustNegotiateItem[]
  verdict: '能接' | '有条件接' | '不能接'
  verdictReason: string
}

export interface HistoryStressSummary {
  triggered: boolean
  deviationBps: bigint
  baselinePersonDays: number
  currentPersonDays: number
  stressCosts: QuoteCostsBig
  stressMarginBps: bigint | null
  stressProfitCents: bigint
  stressVerdict: '能接' | '有条件接' | '不能接'
}

export interface SandboxEvaluation {
  base: EvaluatedQuote
  sim: EvaluatedQuote
  isModified: boolean
  modifiedFields: (keyof SandboxPatch)[]
  marginDeltaBps: bigint | null
  profitDeltaCents: bigint
  priceDeltaCents: bigint
  historyStress: HistoryStressSummary | null
}

export const INPUT_BOUNDS = {
  // 含税报价：0.01 万 (100 元) ~ 100,000 万元 (10 亿元)
  quoteAmountYuanMin: 100,
  quoteAmountYuanMax: 1_000_000_000,
  quoteAmountWanMin: 0.01,
  quoteAmountWanMax: 100_000,
  // 实施人天：1 ~ 100,000 整数天
  personDaysMin: 1,
  personDaysMax: 100_000,
  // 质保年数：0 ~ 60 整数年（允许试探高质保触达分母 <= 0 无有限解边界；真实引擎上限 100 年）
  warrantyYearsMin: 0,
  warrantyYearsMax: 60,
  // 垫资天数：0 ~ 1,095 整数天（3 年内真实工程账期）
  fundingDaysMin: 0,
  fundingDaysMax: 1_095,
  // 首付比例：0 ~ 100（自然百分数，允许 0%..100%，最多两位小数）
  advancePercentMin: 0,
  advancePercentMax: 100,
} as const

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER)

/** 精确 half-away-from-zero 整数舍入除法（正负数对称）。 */
export function roundedDivBig(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new Error('不能除以 0')
  const negative = (numerator < 0n) !== (denominator < 0n)
  const n = numerator < 0n ? -numerator : numerator
  const d = denominator < 0n ? -denominator : denominator
  const q = n / d
  const r = n % d
  const rounded = r * 2n >= d ? q + 1n : q
  return negative ? -rounded : rounded
}

/** 精确向上取整除法（与 engine/money.ts 的 ceilDiv 对齐）。 */
export function ceilDivBig(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new Error('不能除以 0')
  const negative = (numerator < 0n) !== (denominator < 0n)
  const n = numerator < 0n ? -numerator : numerator
  const d = denominator < 0n ? -denominator : denominator
  const q = n / d
  const r = n % d
  const rounded = r === 0n ? q : q + 1n
  return negative ? -rounded : rounded
}

export function mulDivRoundBig(a: bigint, b: bigint, denom: bigint): bigint {
  return roundedDivBig(a * b, denom)
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/**
 * 金额格式化：负数带 `-¥`，null 永远显示 `—`。
 * alwaysDecimals=true 时固定保留两位小数，用于账本精算；
 * alwaysDecimals=false 时对齐 engine/money.ts（整元省去 .00）。
 */
export function formatCents(
  cents: bigint | number | null | undefined,
  alwaysDecimals = false,
): string {
  if (cents === null || cents === undefined) return '—'
  const val = typeof cents === 'bigint' ? cents : BigInt(Math.trunc(cents))
  if (typeof cents === 'number' && !Number.isSafeInteger(cents)) return '—'
  const negative = val < 0n
  const abs = negative ? -val : val
  const yuan = abs / 100n
  const fen = abs % 100n
  const tail = alwaysDecimals || fen !== 0n ? `.${fen.toString().padStart(2, '0')}` : ''
  return `${negative ? '-' : ''}¥${groupThousands(yuan.toString())}${tail}`
}

/** 带显式 +/- 符号的金额差额格式化。 */
export function formatSignedCents(
  cents: bigint | number | null | undefined,
  alwaysDecimals = false,
): string {
  if (cents === null || cents === undefined) return '—'
  const val = typeof cents === 'bigint' ? cents : BigInt(cents)
  if (val === 0n) return formatCents(0n, alwaysDecimals)
  return val > 0n ? `+${formatCents(val, alwaysDecimals)}` : formatCents(val, alwaysDecimals)
}

/** 万元显示（用于自然语境下的按钮标签，如 `913.52 万`）。 */
export function formatWanFromCents(cents: bigint | number | null | undefined): string {
  if (cents === null || cents === undefined) return '—'
  const val = typeof cents === 'bigint' ? cents : BigInt(cents)
  const negative = val < 0n
  const abs = negative ? -val : val
  // 1 万元 = 1,000,000 分，保留 2 位小数（四舍五入 half-away-from-zero）。
  const hundredthsWan = roundedDivBig(abs * 100n, 1_000_000n)
  const whole = hundredthsWan / 100n
  const frac = hundredthsWan % 100n
  const tail = frac === 0n ? '' : `.${frac.toString().padStart(2, '0')}`.replace(/0$/, '')
  return `${negative ? '-' : ''}${groupThousands(whole.toString())}${tail} 万`
}

/** 基点格式化为百分数，如 886 → `8.86%`。null 永远返回 `—`。 */
export function formatBps(bps: bigint | number | null | undefined): string {
  if (bps === null || bps === undefined) return '—'
  const val = typeof bps === 'bigint' ? bps : BigInt(bps)
  if (typeof bps === 'number' && !Number.isSafeInteger(bps)) return '—'
  const negative = val < 0n
  const abs = negative ? -val : val
  const whole = abs / 100n
  const frac = abs % 100n
  return `${negative ? '-' : ''}${whole.toString()}.${frac.toString().padStart(2, '0')}%`
}

/** 带符号基点差值（以百分点呈现），如 +314 → `+3.14%`。 */
export function formatSignedBps(bps: bigint | number | null | undefined): string {
  if (bps === null || bps === undefined) return '—'
  const val = typeof bps === 'bigint' ? bps : BigInt(bps)
  if (val > 0n) return `+${formatBps(val)}`
  return formatBps(val)
}

/** 百分之一人天格式化，如 120000 → `1,200`。 */
export function formatPersonDays(hundredths: number | null | undefined): string {
  if (hundredths === null || hundredths === undefined || !Number.isSafeInteger(hundredths)) return '—'
  const neg = hundredths < 0
  const abs = Math.abs(hundredths)
  const whole = Math.floor(abs / 100)
  const frac = abs % 100
  return `${neg ? '-' : ''}${groupThousands(String(whole))}${frac === 0 ? '' : `.${String(frac).padStart(2, '0')}`}`
}

/** 安全解析万元文本（如 "913.516565"）为整数分；拒绝负数、非数字、过多小数或越界。 */
export function parseWanInputToCents(raw: string): { ok: true; value: number } | { ok: false; reason: string } {
  const text = raw.trim().replace(/[,，\s万元]/g, '')
  if (!/^\d+(?:\.\d{1,6})?$/.test(text)) {
    return { ok: false, reason: '请输入有效的正数金额（万元，最多 6 位小数）' }
  }
  const [whole, frac = ''] = text.split('.')
  // 1 万元 = 1,000,000 分 = 10^6 分，6 位小数精确到 1 分
  const cents = BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, '0').slice(0, 6))
  if (cents < BigInt(INPUT_BOUNDS.quoteAmountYuanMin) * 100n || cents > BigInt(INPUT_BOUNDS.quoteAmountYuanMax) * 100n) {
    return {
      ok: false,
      reason: `含税报价须在 ${INPUT_BOUNDS.quoteAmountWanMin}–${groupThousands(String(INPUT_BOUNDS.quoteAmountWanMax))} 万元之间`,
    }
  }
  return { ok: true, value: Number(cents) }
}

/**
 * 纯 BigInt 字符串解析人民币元文本为整数分（严禁浮点 `* 100`），
 * 对超过 2 位小数的输入执行 half-away-from-zero 舍入；空串返回 0，非法文本抛错。
 */
export function parseMoneyYuanToCents(raw: string): number {
  let input = String(raw ?? '').trim().replace(/[¥￥元]/g, '').replace(/[,，\s]/g, '')
  if (input === '') return 0
  let sign = 1n
  if (input.startsWith('-')) {
    sign = -1n
    input = input.slice(1)
  } else if (input.startsWith('+')) {
    input = input.slice(1)
  }
  if (!/^\d+(?:\.\d+)?$/.test(input)) {
    throw new Error(`无法解析金额文本：${raw}`)
  }
  const [whole, frac = ''] = input.split('.')
  const padded = `${frac}000`.slice(0, 3)
  let magnitude = BigInt(whole) * 100n + BigInt(padded.slice(0, 2))
  if (padded[2] >= '5') magnitude += 1n
  const signed = sign * magnitude
  if (signed > MAX_SAFE || signed < -MAX_SAFE) {
    throw new Error(`金额超出安全整数分范围：${raw}`)
  }
  return Number(signed)
}

/** 安全解析正整数/非负整数输入。 */
export function parseStrictInt(
  raw: string,
  min: number,
  max: number,
  label: string,
): { ok: true; value: number } | { ok: false; reason: string } {
  const text = raw.trim().replace(/[,，\s]/g, '')
  if (!/^\d+$/.test(text)) {
    return { ok: false, reason: `${label}须为非负整数（不接受小数、负号或非数字）` }
  }
  const num = Number(text)
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    return { ok: false, reason: `${label}须在 ${groupThousands(String(min))}–${groupThousands(String(max))} 之间` }
  }
  return { ok: true, value: num }
}

/** 安全解析自然百分数输入（如 "20" 或 "30.5"）为整数基点。 */
export function parsePercentInputToBps(raw: string): { ok: true; value: number } | { ok: false; reason: string } {
  const text = raw.trim().replace(/[,，\s%]/g, '')
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
    return { ok: false, reason: '首付比例须为 0–100 之间的数字（最多 2 位小数）' }
  }
  const [whole, frac = ''] = text.split('.')
  const bps = BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0').slice(0, 2))
  if (bps < BigInt(INPUT_BOUNDS.advancePercentMin * 100) || bps > BigInt(INPUT_BOUNDS.advancePercentMax * 100)) {
    return { ok: false, reason: '首付比例须在 0%–100% 之间' }
  }
  return { ok: true, value: Number(bps) }
}

/**
 * 与 engine/quote.ts computeQuoteCosts 100% 同构的 BigInt 成本计算。
 */
export function computeQuoteCostsBig(input: QuoteCalcInput): QuoteCostsBig {
  const quoteAmount = BigInt(input.quoteAmountCents)
  const vatRate = BigInt(input.vatRateBps)
  const directCost = BigInt(input.directCostCents)
  const personDays = BigInt(input.personDaysHundredths)
  const dayRate = BigInt(input.dayRateCents)
  const warrantyYears = BigInt(input.warrantyYears)
  const warrantyRate = BigInt(input.warrantyRateBps)
  const avgFunded = BigInt(input.avgFundedCents)
  const annualCapitalRate = BigInt(input.annualCapitalRateBps)
  const fundingDays = BigInt(input.fundingDays)
  const surchargeRate = BigInt(input.surchargeRateBps)

  const revenueExVatCents = mulDivRoundBig(quoteAmount, 10000n, 10000n + vatRate)
  const vatCents = quoteAmount - revenueExVatCents
  const laborCostCents = mulDivRoundBig(personDays, dayRate, 100n)
  const warrantyCostCents = mulDivRoundBig(revenueExVatCents, warrantyRate * warrantyYears, 10000n)
  const financingCostCents = mulDivRoundBig(avgFunded, annualCapitalRate * fundingDays, 10000n * 365n)
  const taxSurchargeCents = mulDivRoundBig(vatCents, surchargeRate, 10000n)
  const totalCostCents = directCost + laborCostCents + warrantyCostCents + financingCostCents + taxSurchargeCents
  const grossProfitCents = revenueExVatCents - totalCostCents
  const grossMarginBps = revenueExVatCents === 0n ? null : mulDivRoundBig(grossProfitCents, 10000n, revenueExVatCents)

  return {
    revenueExVatCents,
    vatCents,
    laborCostCents,
    warrantyCostCents,
    financingCostCents,
    taxSurchargeCents,
    totalCostCents,
    grossProfitCents,
    grossMarginBps,
  }
}

function meetsMarginBig(input: QuoteCalcInput, priceCents: bigint, marginBps: bigint): boolean {
  const quoteAmount = priceCents
  const vatRate = BigInt(input.vatRateBps)
  const revenue = mulDivRoundBig(quoteAmount, 10000n, 10000n + vatRate)
  if (revenue === 0n) return false
  const vat = quoteAmount - revenue
  const labor = mulDivRoundBig(BigInt(input.personDaysHundredths), BigInt(input.dayRateCents), 100n)
  const warranty = mulDivRoundBig(revenue, BigInt(input.warrantyRateBps) * BigInt(input.warrantyYears), 10000n)
  const financing = mulDivRoundBig(BigInt(input.avgFundedCents), BigInt(input.annualCapitalRateBps) * BigInt(input.fundingDays), 10000n * 365n)
  const surcharge = mulDivRoundBig(vat, BigInt(input.surchargeRateBps), 10000n)
  const total = BigInt(input.directCostCents) + labor + warranty + financing + surcharge
  const profit = revenue - total
  const margin = mulDivRoundBig(profit, 10000n, revenue)
  return margin >= marginBps
}

function marginAtBig(input: QuoteCalcInput, priceCents: bigint): bigint | null {
  const revenue = mulDivRoundBig(priceCents, 10000n, 10000n + BigInt(input.vatRateBps))
  if (revenue === 0n) return null
  const vat = priceCents - revenue
  const labor = mulDivRoundBig(BigInt(input.personDaysHundredths), BigInt(input.dayRateCents), 100n)
  const warranty = mulDivRoundBig(revenue, BigInt(input.warrantyRateBps) * BigInt(input.warrantyYears), 10000n)
  const financing = mulDivRoundBig(BigInt(input.avgFundedCents), BigInt(input.annualCapitalRateBps) * BigInt(input.fundingDays), 10000n * 365n)
  const surcharge = mulDivRoundBig(vat, BigInt(input.surchargeRateBps), 10000n)
  const total = BigInt(input.directCostCents) + labor + warranty + financing + surcharge
  const profit = revenue - total
  return mulDivRoundBig(profit, 10000n, revenue)
}

/**
 * 严格复刻 engine/quote.ts solvePriceAtMargin：
 * 1. 先算解析分母；<0 直接返回无有限报价解；
 * 2. =0 扫描 [0, 1_000_000] 判舍入渐近解；
 * 3. >0 解析下界 + 指数倍增找真上界（受 MAX_SAFE_INTEGER 保护）+ 整数二分找最小达标含税价。
 */
export function solvePriceAtMarginBig(
  input: QuoteCalcInput,
  marginBpsNum: number,
  fixedCosts: bigint,
): SolvePriceResult {
  const marginBps = BigInt(marginBpsNum)
  const vatRate = BigInt(input.vatRateBps)
  const surchargeRate = BigInt(input.surchargeRateBps)
  const W = BigInt(input.warrantyRateBps) * BigInt(input.warrantyYears)
  const denominator = 10000n * (10000n - W - marginBps) - vatRate * surchargeRate

  if (denominator < 0n) {
    return {
      priceCents: null,
      marginBps: null,
      reason: `在当前质保与附加税费假设下，要达到 ${formatBps(marginBps)} 毛利没有有限报价解。`,
    }
  }
  if (denominator === 0n) {
    for (let p = 0n; p <= 1_000_000n; p += 1n) {
      if (meetsMarginBig(input, p, marginBps)) {
        return { priceCents: p, marginBps: marginAtBig(input, p) }
      }
    }
    return {
      priceCents: null,
      marginBps: null,
      reason: `在当前质保与附加税费假设下，要达到 ${formatBps(marginBps)} 毛利没有有限报价解。`,
    }
  }

  const numerator = fixedCosts * (10000n + vatRate) * 10000n
  const priceBig = ceilDivBig(numerator, denominator)
  if (priceBig > MAX_SAFE) {
    return { priceCents: null, marginBps: null, reason: '计算出的价格超出安全整数范围。' }
  }
  if (meetsMarginBig(input, 0n, marginBps)) {
    return { priceCents: 0n, marginBps: marginAtBig(input, 0n) }
  }

  let high = priceBig > 1n ? priceBig : 1n
  let step = 1n
  while (!meetsMarginBig(input, high, marginBps)) {
    if (high > MAX_SAFE - step) {
      return { priceCents: null, marginBps: null, reason: '计算出的价格超出安全整数范围。' }
    }
    high += step
    step *= 2n
  }

  let low = 0n
  while (low + 1n < high) {
    const mid = (low + high) / 2n
    if (meetsMarginBig(input, mid, marginBps)) high = mid
    else low = mid
  }
  return { priceCents: high, marginBps: marginAtBig(input, high) }
}

/** 必须谈的条款计算（与 engine/quote.ts mustNegotiateFor 口径一致）。 */
export function computeMustNegotiate(
  input: QuoteCalcInput,
  rules: QuoteRules,
  costs: QuoteCostsBig,
  floor: SolvePriceResult,
  target: SolvePriceResult,
): MustNegotiateItem[] {
  const terms: MustNegotiateItem[] = []
  if (input.advanceRatioBps < rules.minAdvanceRatioBps) {
    terms.push({
      key: 'payment',
      label: '付款节点',
      demand: `首付款比例从 ${formatBps(input.advanceRatioBps)} 提到不低于 ${formatBps(rules.minAdvanceRatioBps)}`,
    })
  }
  if (input.scopeDefined !== true) {
    terms.push({
      key: 'scope',
      label: '范围边界',
      demand: input.scopeDefined === false
        ? '把范围上限与排除项写进合同附件'
        : '材料没有说明范围边界，先补齐范围上限与排除项',
    })
  }
  if (input.warrantyYears > rules.maxStandardWarrantyYears) {
    terms.push({
      key: 'warranty',
      label: '质保范围',
      demand: `质保年限从 ${input.warrantyYears} 年压到不超过 ${rules.maxStandardWarrantyYears} 年，或单独计价`,
    })
  }
  if (input.fundingDays > rules.fundingDaysAlert) {
    terms.push({
      key: 'terms',
      label: '账期',
      demand: `垫资天数从 ${input.fundingDays} 天压到 ${rules.fundingDaysAlert} 天以内，或调整付款节点`,
    })
  }
  if (costs.grossMarginBps === null) {
    terms.push({
      key: 'price',
      label: '报价水平',
      demand: `含税报价 ${formatCents(input.quoteAmountCents)} 的真实毛利率无法计算；先补齐报价金额与成本`,
    })
  } else if (costs.grossMarginBps < BigInt(rules.targetMarginBps)) {
    terms.push({
      key: 'price',
      label: '报价水平',
      demand: target.priceCents === null
        ? `在当前质保与附加税费假设下，${formatBps(rules.targetMarginBps)} 的目标毛利没有有限报价解；先复核质保与税费假设${floor.priceCents === null ? '' : `（底线价 ${formatCents(floor.priceCents, true)}）`}`
        : `含税报价至少提到 ${formatCents(target.priceCents, true)}，才能达到目标毛利 ${formatBps(rules.targetMarginBps)}${floor.priceCents === null ? '' : `（底线 ${formatCents(floor.priceCents, true)}）`}`,
    })
  }
  return terms
}

export function evaluateSingleQuote(input: QuoteCalcInput, rules: QuoteRules): EvaluatedQuote {
  const costs = computeQuoteCostsBig(input)
  const fixedCosts = BigInt(input.directCostCents) + costs.laborCostCents + costs.financingCostCents
  const floor = solvePriceAtMarginBig(input, rules.floorMarginBps, fixedCosts)
  const target = solvePriceAtMarginBig(input, rules.targetMarginBps, fixedCosts)
  const mustNegotiate = computeMustNegotiate(input, rules, costs, floor, target)

  let verdict: '能接' | '有条件接' | '不能接'
  let verdictReason: string
  if (costs.grossMarginBps === null) {
    verdict = '不能接'
    verdictReason = '真实毛利率无法计算，不能下结论。'
  } else if (costs.grossMarginBps < BigInt(rules.floorMarginBps)) {
    verdict = '不能接'
    verdictReason = `真实毛利率 ${formatBps(costs.grossMarginBps)}，低于底线 ${formatBps(rules.floorMarginBps)}。`
  } else if (costs.grossMarginBps < BigInt(rules.targetMarginBps) || mustNegotiate.length > 0) {
    verdict = '有条件接'
    verdictReason = costs.grossMarginBps < BigInt(rules.targetMarginBps)
      ? `真实毛利率 ${formatBps(costs.grossMarginBps)}，高于底线 ${formatBps(rules.floorMarginBps)} 但低于目标 ${formatBps(rules.targetMarginBps)}。`
      : '真实毛利率达到目标，但仍有必须谈的条款。'
  } else {
    verdict = '能接'
    verdictReason = `真实毛利率 ${formatBps(costs.grossMarginBps)} 达到目标 ${formatBps(rules.targetMarginBps)}，且没有必须谈的条款。`
  }

  return { input, costs, floor, target, mustNegotiate, verdict, verdictReason }
}

/**
 * 评估原报价基准 vs 谈判沙盒推演，并附带防自欺历史偏差护栏。
 */
export function evaluateQuoteSandbox(
  baseInput: QuoteCalcInput,
  patch: SandboxPatch,
  rules: QuoteRules,
  historyBaseline: HistoryBaseline | null,
): SandboxEvaluation {
  const simInput: QuoteCalcInput = {
    ...baseInput,
    ...(patch.quoteAmountCents === undefined ? {} : { quoteAmountCents: patch.quoteAmountCents }),
    ...(patch.personDaysHundredths === undefined ? {} : { personDaysHundredths: patch.personDaysHundredths }),
    ...(patch.warrantyYears === undefined ? {} : { warrantyYears: patch.warrantyYears }),
    ...(patch.fundingDays === undefined ? {} : { fundingDays: patch.fundingDays }),
    ...(patch.advanceRatioBps === undefined ? {} : { advanceRatioBps: patch.advanceRatioBps }),
  }

  const base = evaluateSingleQuote(baseInput, rules)
  const sim = evaluateSingleQuote(simInput, rules)

  const fields: (keyof SandboxPatch)[] = [
    'quoteAmountCents',
    'personDaysHundredths',
    'warrantyYears',
    'fundingDays',
    'advanceRatioBps',
  ]
  const modifiedFields = fields.filter((key) => simInput[key] !== baseInput[key])

  const marginDeltaBps =
    sim.costs.grossMarginBps !== null && base.costs.grossMarginBps !== null
      ? sim.costs.grossMarginBps - base.costs.grossMarginBps
      : null
  const profitDeltaCents = sim.costs.grossProfitCents - base.costs.grossProfitCents
  const priceDeltaCents = BigInt(simInput.quoteAmountCents) - BigInt(baseInput.quoteAmountCents)

  let historyStress: HistoryStressSummary | null = null
  if (historyBaseline && historyBaseline.personDaysHundredths > 0) {
    const devBps = mulDivRoundBig(
      BigInt(simInput.personDaysHundredths - historyBaseline.personDaysHundredths),
      10000n,
      BigInt(historyBaseline.personDaysHundredths),
    )
    if (devBps <= -BigInt(historyBaseline.thresholdBps)) {
      const stressed = evaluateSingleQuote(
        { ...simInput, personDaysHundredths: historyBaseline.personDaysHundredths },
        rules,
      )
      historyStress = {
        triggered: true,
        deviationBps: devBps,
        baselinePersonDays: historyBaseline.personDaysHundredths,
        currentPersonDays: simInput.personDaysHundredths,
        stressCosts: stressed.costs,
        stressMarginBps: stressed.costs.grossMarginBps,
        stressProfitCents: stressed.costs.grossProfitCents,
        stressVerdict: stressed.verdict,
      }
    }
  }

  return {
    base,
    sim,
    isModified: modifiedFields.length > 0,
    modifiedFields,
    marginDeltaBps,
    profitDeltaCents,
    priceDeltaCents,
    historyStress,
  }
}
