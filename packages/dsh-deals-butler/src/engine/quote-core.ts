/**
 * Zero-dependency quote calculation, solving, formatting, and interactive
 * sandbox engine shared by the Host engine (`quote.ts`) and the browser
 * client bundle (`lib/client/index.js`).
 *
 * Rules:
 * - All amounts are integer cents (`bigint` or safe integer); rates are basis
 *   points (`bps`); person-days are hundredths of a day.
 * - Rounding is symmetric half-away-from-zero.
 * - Threshold price solving checks the analytic denominator first and uses
 *   exponential bracketing + integer binary search (never a hard-coded cap).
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

/**
 * Interactive sandbox input bounds mirror the CSV quote bounds in `quote.ts`
 * so every legal quote can be opened in the sandbox without becoming dirty.
 */
export const SANDBOX_INPUT_BOUNDS = Object.freeze({
  quoteAmountYuanMin: 0,
  quoteAmountYuanMax: 10_000_000_000,
  quoteAmountWanMin: 0,
  quoteAmountWanMax: 1_000_000,
  personDaysMin: 0,
  personDaysMax: 100_000,
  warrantyYearsMin: 0,
  warrantyYearsMax: 100,
  fundingDaysMin: 0,
  fundingDaysMax: 36_500,
  advancePercentMin: 0,
  advancePercentMax: 100,
})

export const INPUT_BOUNDS = SANDBOX_INPUT_BOUNDS

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER)

/** Symmetric half-away-from-zero integer division. */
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

/** Exact ceiling integer division (sign-symmetric away from zero). */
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

/** Format cents as CNY; keeps `-¥` on negative sub-yuan values and `—` for null. */
export function formatCentsBig(
  cents: bigint | number | null | undefined,
  alwaysDecimals = false,
): string {
  if (cents === null || cents === undefined) return '—'
  if (typeof cents === 'number' && !Number.isSafeInteger(cents)) return '—'
  const val = typeof cents === 'bigint' ? cents : BigInt(cents)
  const negative = val < 0n
  const abs = negative ? -val : val
  const yuan = abs / 100n
  const fen = abs % 100n
  const tail = alwaysDecimals || fen !== 0n ? `.${fen.toString().padStart(2, '0')}` : ''
  return `${negative ? '-' : ''}¥${groupThousands(yuan.toString())}${tail}`
}

export function formatSignedCentsBig(
  cents: bigint | number | null | undefined,
  alwaysDecimals = false,
): string {
  if (cents === null || cents === undefined) return '—'
  if (typeof cents === 'number' && !Number.isSafeInteger(cents)) return '—'
  const val = typeof cents === 'bigint' ? cents : BigInt(cents)
  if (val === 0n) return formatCentsBig(0n, alwaysDecimals)
  return val > 0n ? `+${formatCentsBig(val, alwaysDecimals)}` : formatCentsBig(val, alwaysDecimals)
}

export function formatWanFromCents(cents: bigint | number | null | undefined): string {
  if (cents === null || cents === undefined) return '—'
  if (typeof cents === 'number' && !Number.isSafeInteger(cents)) return '—'
  const val = typeof cents === 'bigint' ? cents : BigInt(cents)
  const negative = val < 0n
  const abs = negative ? -val : val
  const hundredthsWan = roundedDivBig(abs * 100n, 1_000_000n)
  const whole = hundredthsWan / 100n
  const frac = hundredthsWan % 100n
  const tail = frac === 0n ? '' : `.${frac.toString().padStart(2, '0')}`.replace(/0$/, '')
  return `${negative ? '-' : ''}${groupThousands(whole.toString())}${tail} 万`
}

export function formatBpsBig(bps: bigint | number | null | undefined): string {
  if (bps === null || bps === undefined) return '—'
  if (typeof bps === 'number' && !Number.isSafeInteger(bps)) return '—'
  const val = typeof bps === 'bigint' ? bps : BigInt(bps)
  const negative = val < 0n
  const abs = negative ? -val : val
  const whole = abs / 100n
  const frac = abs % 100n
  return `${negative ? '-' : ''}${whole.toString()}.${frac.toString().padStart(2, '0')}%`
}

export function formatSignedBpsBig(bps: bigint | number | null | undefined): string {
  if (bps === null || bps === undefined) return '—'
  if (typeof bps === 'number' && !Number.isSafeInteger(bps)) return '—'
  const val = typeof bps === 'bigint' ? bps : BigInt(bps)
  return val > 0n ? `+${formatBpsBig(val)}` : formatBpsBig(val)
}

export function formatPersonDays(hundredths: number | null | undefined): string {
  if (hundredths === null || hundredths === undefined || !Number.isSafeInteger(hundredths)) return '—'
  const neg = hundredths < 0
  const abs = Math.abs(hundredths)
  const whole = Math.floor(abs / 100)
  const frac = abs % 100
  return `${neg ? '-' : ''}${groupThousands(String(whole))}${frac === 0 ? '' : `.${String(frac).padStart(2, '0')}`}`
}

/** Exact integer bps → editable percent input string (e.g. 6250 -> '62.5', 6000 -> '60'). */
export function formatBpsAsPercentInput(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isSafeInteger(bps)) return '0'
  const neg = bps < 0
  const abs = Math.abs(bps)
  const whole = Math.floor(abs / 100)
  const frac = abs % 100
  if (frac === 0) return `${neg ? '-' : ''}${whole}`
  return `${neg ? '-' : ''}${whole}.${String(frac).padStart(2, '0').replace(/0$/, '')}`
}

/** Parse person-days text (up to 2 decimals = exact integer hundredths, 0..100,000 days). */
export function parsePersonDaysInputToHundredths(
  raw: string,
): { ok: true; value: number } | { ok: false; reason: string } {
  const text = String(raw ?? '').trim().replace(/[,，\s]+/g, '')
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
    return { ok: false, reason: '实施人天须为正数（最多 2 位小数）' }
  }
  const [whole, frac = ''] = text.split('.')
  if (whole.length > 9) {
    return { ok: false, reason: '实施人天超出允许范围' }
  }
  const hundredths = BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0').slice(0, 2))
  const minHundredths = BigInt(SANDBOX_INPUT_BOUNDS.personDaysMin) * 100n
  const maxHundredths = BigInt(SANDBOX_INPUT_BOUNDS.personDaysMax) * 100n
  if (hundredths < minHundredths || hundredths > maxHundredths) {
    return {
      ok: false,
      reason: `实施人天须在 ${SANDBOX_INPUT_BOUNDS.personDaysMin}–${groupThousands(String(SANDBOX_INPUT_BOUNDS.personDaysMax))} 天之间`,
    }
  }
  return { ok: true, value: Number(hundredths) }
}

/** Parse wan text (up to 6 decimals = 1 fen exact) into integer cents. */
export function parseWanInputToCents(raw: string): { ok: true; value: number } | { ok: false; reason: string } {
  const cleaned = String(raw ?? '').trim().replace(/[,，\s]+/g, '')
  const text = cleaned.endsWith('万元')
    ? cleaned.slice(0, -2)
    : cleaned.endsWith('万')
      ? cleaned.slice(0, -1)
      : cleaned
  if (!/^\d+(?:\.\d{1,6})?$/.test(text)) {
    return { ok: false, reason: '请输入有效的正数金额（万元，最多 6 位小数）' }
  }
  const [whole, frac = ''] = text.split('.')
  if (whole.length > 15) {
    return { ok: false, reason: '金额数值过大' }
  }
  const cents = BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, '0').slice(0, 6))
  if (
    cents < BigInt(SANDBOX_INPUT_BOUNDS.quoteAmountYuanMin) * 100n
    || cents > BigInt(SANDBOX_INPUT_BOUNDS.quoteAmountYuanMax) * 100n
  ) {
    return {
      ok: false,
      reason: `含税报价须在 ${SANDBOX_INPUT_BOUNDS.quoteAmountWanMin}–${groupThousands(String(SANDBOX_INPUT_BOUNDS.quoteAmountWanMax))} 万元之间`,
    }
  }
  return { ok: true, value: Number(cents) }
}

/** Pure BigInt CNY yuan text parser (no floating `* 100`). */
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
  if (whole.length > 20) {
    throw new Error(`金额超出安全整数分范围：${raw}`)
  }
  const padded = `${frac}000`.slice(0, 3)
  let magnitude = BigInt(whole) * 100n + BigInt(padded.slice(0, 2))
  if (padded[2] >= '5') magnitude += 1n
  const signed = sign * magnitude
  if (signed > MAX_SAFE || signed < -MAX_SAFE) {
    throw new Error(`金额超出安全整数分范围：${raw}`)
  }
  return Number(signed)
}

export function parseStrictInt(
  raw: string,
  min: number,
  max: number,
  label: string,
): { ok: true; value: number } | { ok: false; reason: string } {
  const text = String(raw ?? '').trim().replace(/[,，\s]/g, '')
  if (!/^\d+$/.test(text)) {
    return { ok: false, reason: `${label}须为非负整数（不接受小数、负号或非数字）` }
  }
  if (text.length > 16) {
    return { ok: false, reason: `${label}超出允许范围` }
  }
  const num = Number(text)
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    return { ok: false, reason: `${label}须在 ${groupThousands(String(min))}–${groupThousands(String(max))} 之间` }
  }
  return { ok: true, value: num }
}

export function parsePercentInputToBps(raw: string): { ok: true; value: number } | { ok: false; reason: string } {
  const text = String(raw ?? '').trim().replace(/[,，\s%]/g, '')
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
    return { ok: false, reason: '首付比例须为 0–100 之间的数字（最多 2 位小数）' }
  }
  const [whole, frac = ''] = text.split('.')
  if (whole.length > 6) {
    return { ok: false, reason: '首付比例须在 0%–100% 之间' }
  }
  const bps = BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0').slice(0, 2))
  if (bps < BigInt(SANDBOX_INPUT_BOUNDS.advancePercentMin * 100) || bps > BigInt(SANDBOX_INPUT_BOUNDS.advancePercentMax * 100)) {
    return { ok: false, reason: '首付比例须在 0%–100% 之间' }
  }
  return { ok: true, value: Number(bps) }
}

/** Deterministic four-category cost breakdown using pure BigInt arithmetic. */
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

/**
 * Analytic denominator check + exponential bracketing + integer binary search
 * for the lowest integer-cent tax-included price reaching `marginBpsNum`.
 */
export function solvePriceAtMarginBig(
  input: QuoteCalcInput,
  marginBpsNum: number,
  fixedCosts: bigint,
): SolvePriceResult {
  const marginBps = BigInt(marginBpsNum)
  const vatRate = BigInt(input.vatRateBps)
  const denomVat = 10000n + vatRate
  const surchargeRate = BigInt(input.surchargeRateBps)
  const W = BigInt(input.warrantyRateBps) * BigInt(input.warrantyYears)
  const denominator = 10000n * (10000n - W - marginBps) - vatRate * surchargeRate

  const marginAt = (priceCents: bigint): bigint | null => {
    const revenue = mulDivRoundBig(priceCents, 10000n, denomVat)
    if (revenue === 0n) return null
    const vat = priceCents - revenue
    const warranty = mulDivRoundBig(revenue, W, 10000n)
    const surcharge = mulDivRoundBig(vat, surchargeRate, 10000n)
    const profit = revenue - fixedCosts - warranty - surcharge
    return mulDivRoundBig(profit, 10000n, revenue)
  }
  const meetsAt = (priceCents: bigint): boolean => {
    const m = marginAt(priceCents)
    return m !== null && m >= marginBps
  }

  if (meetsAt(0n)) {
    return { priceCents: 0n, marginBps: marginAt(0n) }
  }

  let high: bigint
  if (denominator > 0n) {
    const numerator = fixedCosts * denomVat * 10000n
    const priceBig = ceilDivBig(numerator, denominator)
    if (priceBig > MAX_SAFE) {
      return { priceCents: null, marginBps: null, reason: '计算出的价格超出安全整数范围。' }
    }
    high = priceBig > 1n ? priceBig : 1n
  } else {
    // denominator <= 0 analytically has no finite solution, but the rounded
    // integer bps can still reach the threshold at a finite price. Search the
    // same predicate rather than trusting the analytic shortcut.
    high = 1n
  }
  let step = 1n
  while (!meetsAt(high)) {
    if (high > MAX_SAFE - step) {
      return { priceCents: null, marginBps: null, reason: '计算出的价格超出安全整数范围。' }
    }
    high += step
    step *= 2n
  }

  let low = 0n
  while (low + 1n < high) {
    const mid = (low + high) / 2n
    if (meetsAt(mid)) high = mid
    else low = mid
  }

  // Rounding of revenue / cost components makes the integer-bps predicate
  // non-monotonic in small bands: a lower price can satisfy the threshold
  // again after a single failing price. Refine below the binary result so the
  // returned price is the lowest qualifying integer-cent price.
  const proportionalWindow = high / 10000n + 1000n
  const window = proportionalWindow > 20000n ? 20000n : proportionalWindow
  const floor = high > window ? high - window : 0n
  let best = high
  for (let p = high - 1n; p >= floor; p -= 1n) {
    if (meetsAt(p)) best = p
  }
  if (best !== high) return { priceCents: best, marginBps: marginAt(best) }
  return { priceCents: high, marginBps: marginAt(high) }
}

/** Single-owner derivation of mandatory negotiation clauses. */
export function computeMustNegotiate(
  input: QuoteCalcInput,
  rules: QuoteRules,
  costs: QuoteCostsBig,
  floor: SolvePriceResult,
  target: SolvePriceResult,
  priceDecimals = false,
): MustNegotiateItem[] {
  const terms: MustNegotiateItem[] = []
  if (input.advanceRatioBps < rules.minAdvanceRatioBps) {
    terms.push({
      key: 'payment',
      label: '付款节点',
      demand: `首付款比例从 ${formatBpsBig(input.advanceRatioBps)} 提到不低于 ${formatBpsBig(rules.minAdvanceRatioBps)}`,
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
      demand: `含税报价 ${formatCentsBig(input.quoteAmountCents, priceDecimals)} 的真实毛利率无法计算；先补齐报价金额与成本`,
    })
  } else if (costs.grossMarginBps < BigInt(rules.targetMarginBps)) {
    terms.push({
      key: 'price',
      label: '报价水平',
      demand: target.priceCents === null
        ? `在当前质保与附加税费假设下，${formatBpsBig(rules.targetMarginBps)} 的目标毛利没有有限报价解；先复核质保与税费假设${floor.priceCents === null ? '' : `（底线价 ${formatCentsBig(floor.priceCents, priceDecimals)}）`}`
        : `含税报价至少提到 ${formatCentsBig(target.priceCents, priceDecimals)}，才能达到目标毛利 ${formatBpsBig(rules.targetMarginBps)}${floor.priceCents === null ? '' : `（底线 ${formatCentsBig(floor.priceCents, priceDecimals)}）`}`,
    })
  }
  return terms
}

function hasNonPriceMustNegotiate(input: QuoteCalcInput, rules: QuoteRules): boolean {
  return (
    input.advanceRatioBps < rules.minAdvanceRatioBps
    || input.scopeDefined !== true
    || input.warrantyYears > rules.maxStandardWarrantyYears
    || input.fundingDays > rules.fundingDaysAlert
  )
}

/** O(1) single-owner cost + verdict evaluator (avoids re-solving floor/target prices when callers only need margin & verdict). */
export function evaluateQuoteVerdictOnly(
  input: QuoteCalcInput,
  rules: QuoteRules,
): { costs: QuoteCostsBig; verdict: '能接' | '有条件接' | '不能接' } {
  const costs = computeQuoteCostsBig(input)
  let verdict: '能接' | '有条件接' | '不能接'
  if (costs.grossMarginBps === null || costs.grossMarginBps < BigInt(rules.floorMarginBps)) {
    verdict = '不能接'
  } else if (costs.grossMarginBps < BigInt(rules.targetMarginBps) || hasNonPriceMustNegotiate(input, rules)) {
    verdict = '有条件接'
  } else {
    verdict = '能接'
  }
  return { costs, verdict }
}

export function evaluateSingleQuote(input: QuoteCalcInput, rules: QuoteRules): EvaluatedQuote {
  const costs = computeQuoteCostsBig(input)
  const fixedCosts = BigInt(input.directCostCents) + costs.laborCostCents + costs.financingCostCents
  const floor = solvePriceAtMarginBig(input, rules.floorMarginBps, fixedCosts)
  const target = solvePriceAtMarginBig(input, rules.targetMarginBps, fixedCosts)
  const mustNegotiate = computeMustNegotiate(input, rules, costs, floor, target, true)

  let verdict: '能接' | '有条件接' | '不能接'
  let verdictReason: string
  if (costs.grossMarginBps === null) {
    verdict = '不能接'
    verdictReason = '真实毛利率无法计算，不能下结论。'
  } else if (costs.grossMarginBps < BigInt(rules.floorMarginBps)) {
    verdict = '不能接'
    verdictReason = `真实毛利率 ${formatBpsBig(costs.grossMarginBps)}，低于底线 ${formatBpsBig(rules.floorMarginBps)}。`
  } else if (costs.grossMarginBps < BigInt(rules.targetMarginBps) || mustNegotiate.length > 0) {
    verdict = '有条件接'
    verdictReason = costs.grossMarginBps < BigInt(rules.targetMarginBps)
      ? `真实毛利率 ${formatBpsBig(costs.grossMarginBps)}，高于底线 ${formatBpsBig(rules.floorMarginBps)} 但低于目标 ${formatBpsBig(rules.targetMarginBps)}。`
      : '真实毛利率达到目标，但仍有必须谈的条款。'
  } else {
    verdict = '能接'
    verdictReason = `真实毛利率 ${formatBpsBig(costs.grossMarginBps)} 达到目标 ${formatBpsBig(rules.targetMarginBps)}，且没有必须谈的条款。`
  }

  return { input, costs, floor, target, mustNegotiate, verdict, verdictReason }
}

/**
 * Evaluate base quote vs interactive sandbox adjustments with the anti-self-deception
 * historical median stress guard.
 */
/**
 * Single source of truth for history person-days deviation and stress threshold check.
 * Rounds half away from zero to basis points using exact BigInt arithmetic (BUG-257).
 */
export function evaluateHistoryDeviationBps(
  currentPersonDaysHundredths: number,
  baselinePersonDaysHundredths: number,
  thresholdBps: number,
): { deviationBps: bigint; triggered: boolean } | null {
  if (
    !Number.isSafeInteger(currentPersonDaysHundredths)
    || !Number.isSafeInteger(baselinePersonDaysHundredths)
    || baselinePersonDaysHundredths <= 0
    || !Number.isSafeInteger(thresholdBps)
    || thresholdBps < 0
  ) {
    return null
  }
  const deviationBps = mulDivRoundBig(
    BigInt(currentPersonDaysHundredths - baselinePersonDaysHundredths),
    10000n,
    BigInt(baselinePersonDaysHundredths),
  )
  return {
    deviationBps,
    triggered: deviationBps <= -BigInt(thresholdBps),
  }
}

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
  // A partial historyBaseline (e.g. only personDaysHundredths) must never reach BigInt(undefined):
  // only run the stress guard when the fields it reads are complete, safe integers.
  const devCheck = historyBaseline
    ? evaluateHistoryDeviationBps(
      simInput.personDaysHundredths,
      historyBaseline.personDaysHundredths,
      historyBaseline.thresholdBps,
    )
    : null
  if (devCheck?.triggered && historyBaseline) {
    const stressed = evaluateSingleQuote(
      { ...simInput, personDaysHundredths: historyBaseline.personDaysHundredths },
      rules,
    )
    historyStress = {
      triggered: true,
      deviationBps: devCheck.deviationBps,
      baselinePersonDays: historyBaseline.personDaysHundredths,
      currentPersonDays: simInput.personDaysHundredths,
      stressCosts: stressed.costs,
      stressMarginBps: stressed.costs.grossMarginBps,
      stressProfitCents: stressed.costs.grossProfitCents,
      stressVerdict: stressed.verdict,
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

/**
 * Pure integer computation of M1 overview high-confidence & gap figures using
 * the same rules as `overview.ts`. Returns null on overflow or missing inputs.
 */
export function computeOverviewFiguresForThreshold(
  targetCents: number | null,
  signedCents: number | null,
  opportunities: readonly { expectedCloseDate: string; stage: string; amountCents: number }[],
  quarterLabel: string,
  stageProbabilitiesBps: Readonly<Record<string, number>>,
  highConfidenceMinBps: number,
): { highConfidenceCents: number; gapCents: number; includedCount: number } | null {
  if (targetCents === null || signedCents === null) return null
  const match = /^(\d{4})Q([1-4])$/.exec(quarterLabel)
  if (match === null) return null
  const year = Number(match[1])
  const qNum = Number(match[2])
  const startMonth = (qNum - 1) * 3 + 1
  const endMonth = startMonth + 2
  const endDay = endMonth === 3 || endMonth === 12 ? 31 : 30
  const startDate = `${String(year).padStart(4, '0')}-${String(startMonth).padStart(2, '0')}-01`
  const endDate = `${String(year).padStart(4, '0')}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`
  let highBig = 0n
  let includedCount = 0
  for (const opp of opportunities) {
    if (opp.expectedCloseDate < startDate || opp.expectedCloseDate > endDate) continue
    const probBps = Object.hasOwn(stageProbabilitiesBps, opp.stage) ? stageProbabilitiesBps[opp.stage] : 0
    if (probBps > 0 && probBps < 10000 && probBps >= highConfidenceMinBps) {
      highBig += BigInt(opp.amountCents)
      includedCount += 1
    }
  }
  const gapBig = BigInt(targetCents) - BigInt(signedCents) - highBig
  if (highBig > MAX_SAFE || highBig < -MAX_SAFE || gapBig > MAX_SAFE || gapBig < -MAX_SAFE) return null
  return {
    highConfidenceCents: Number(highBig),
    gapCents: Number(gapBig),
    includedCount,
  }
}
