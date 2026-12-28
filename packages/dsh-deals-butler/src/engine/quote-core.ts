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

import { verdictToCode, type VerdictCode } from './i18n-codes.ts'
import { normalizeGroupedDecimalText } from './money.ts'
import { DEFAULT_RULES, RULE_LIMITS } from './rules-core.ts'
import { redactErrorText } from './schema-boundary.ts'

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
  /** Company 规则.json sample floor. Optional so existing QuoteRules literals stay valid. */
  minHistoricalSamples?: number
  /** Company 规则.json history deviation threshold. Payload thresholdBps must not override this. */
  historyDeviationThresholdBps?: number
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
  adjusterCostCents?: bigint
  adjusterItems?: readonly QuoteAdjusterDelta[]
}

export const MAX_QUOTE_ADJUSTER_RATE_BPS = 10_000
export const MAX_QUOTE_ADJUSTER_FIXED_CENTS = 100_000_000_000_000

export type QuoteCostAdjusterSpec =
  | {
    readonly id: string
    readonly label: string
    readonly kind: 'cost' | 'credit'
    readonly basis: 'fixedCents'
    readonly fixedCents: number
    readonly rateBps?: never
    readonly enabled?: boolean
  }
  | {
    readonly id: string
    readonly label: string
    readonly kind: 'cost' | 'credit'
    readonly basis: 'revExVat' | 'quoteGross' | 'directCost' | 'bomExVat'
    readonly rateBps: number
    readonly fixedCents?: never
    readonly enabled?: boolean
  }

export type QuoteClausePredicate =
  | {
    readonly op: 'gt' | 'gte' | 'lt' | 'lte' | 'eq'
    readonly metric: string
    readonly value: number | boolean | string
  }
  | {
    readonly op: 'and' | 'or'
    readonly items: readonly QuoteClausePredicate[]
  }

export interface QuoteOverlayClauseRule {
  readonly id: string
  readonly label: string
  readonly severity: 'danger' | 'warn' | 'info'
  readonly when: QuoteClausePredicate
  readonly negotiationScript: string
  readonly enabled: boolean
}

export interface QuoteOverlaySpec {
  readonly costAdjusters?: readonly QuoteCostAdjusterSpec[]
  readonly customClauses?: readonly QuoteOverlayClauseRule[]
  readonly disabledClauseIds?: readonly string[]
}

export interface QuoteAdjusterDelta {
  readonly id: string
  readonly label: string
  readonly kind: 'cost' | 'credit'
  readonly amountCents: bigint
}

export interface QuoteCostsWithAdjustersBig extends QuoteCostsBig {
  readonly adjusterCostCents: bigint
  readonly adjusterItems: readonly QuoteAdjusterDelta[]
}

export interface SolvePriceResult {
  priceCents: bigint | null
  marginBps: bigint | null
  reason?: string
}

export interface MustNegotiateItem {
  key: string
  label: string
  demand: string
  severity?: 'danger' | 'warn' | 'info'
  customOverride?: 1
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

export interface HistoryPolicyUnknown {
  readonly item: string
  readonly reason: string
  readonly needed: string
}

export interface ResolvedHistoryPolicy {
  readonly minHistoricalSamples: number
  readonly historyDeviationThresholdBps: number
}

export interface HistoryBaselineInspection {
  readonly usable: boolean
  readonly rejected: boolean
  readonly unknown: HistoryPolicyUnknown | null
  readonly minHistoricalSamples: number
  readonly historyDeviationThresholdBps: number
}

function resolvePolicyInt(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
    ? value
    : fallback
}

/**
 * Resolve the company history policy from already-merged quote rules.
 * Caller payload fields never supply these gates.
 */
export function resolveHistoryPolicy(
  rules?: Pick<QuoteRules, 'minHistoricalSamples' | 'historyDeviationThresholdBps'> | null,
): ResolvedHistoryPolicy {
  return {
    minHistoricalSamples: resolvePolicyInt(
      rules?.minHistoricalSamples,
      DEFAULT_RULES.quote.minHistoricalSamples,
      RULE_LIMITS['quote.minHistoricalSamples'].min,
      RULE_LIMITS['quote.minHistoricalSamples'].max,
    ),
    historyDeviationThresholdBps: resolvePolicyInt(
      rules?.historyDeviationThresholdBps,
      DEFAULT_RULES.quote.historyDeviationThresholdBps,
      RULE_LIMITS['quote.historyDeviationThresholdBps'].min,
      RULE_LIMITS['quote.historyDeviationThresholdBps'].max,
    ),
  }
}

/**
 * Decide whether a caller-supplied historyBaseline may drive stress.
 * sampleSize is a claimed count, not verified history-table evidence.
 */
export function inspectHistoryBaseline(
  baseline: HistoryBaseline | null | undefined,
  rules?: Pick<QuoteRules, 'minHistoricalSamples' | 'historyDeviationThresholdBps'> | null,
): HistoryBaselineInspection {
  const policy = resolveHistoryPolicy(rules)
  if (baseline === null || baseline === undefined) {
    return { usable: false, rejected: false, unknown: null, ...policy }
  }
  const claimed = Number.isSafeInteger(baseline.sampleSize) ? baseline.sampleSize : 0
  if (claimed < policy.minHistoricalSamples) {
    return {
      usable: false,
      rejected: true,
      unknown: {
        item: '历史同类样本',
        reason: `来访历史基线声称样本 ${claimed} 条，少于规则要求的 ${policy.minHistoricalSamples} 条；来访 sampleSize 不能当作已核实历史`,
        needed: '按工作区历史项目表补齐同类样本后再做历史人天对照',
      },
      ...policy,
    }
  }
  const complete =
    Number.isSafeInteger(baseline.personDaysHundredths)
    && baseline.personDaysHundredths > 0
    && Number.isSafeInteger(baseline.dayRateCents)
    && Number.isSafeInteger(baseline.durationDays)
  return {
    usable: complete,
    rejected: false,
    unknown: null,
    ...policy,
  }
}

export interface EvaluatedQuote {
  input: QuoteCalcInput
  costs: QuoteCostsBig
  floor: SolvePriceResult
  target: SolvePriceResult
  mustNegotiate: MustNegotiateItem[]
  verdict: '能接' | '有条件接' | '不能接'
  verdictCode: VerdictCode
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
  const trimmed = String(raw ?? '').trim()
  if (trimmed === '' || /\s/.test(trimmed)) return { ok: false, reason: '实施人天须为正数（最多 2 位小数）' }
  const text = normalizeGroupedDecimalText(trimmed)
  if (text === null || !/^\d+(?:\.\d{1,2})?$/.test(text)) {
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
  let text = String(raw ?? '').trim()
  if (text.endsWith('万元')) text = text.slice(0, -2).trimEnd()
  else if (text.endsWith('万')) text = text.slice(0, -1).trimEnd()
  const grouped = normalizeGroupedDecimalText(text)
  if (grouped === null || !/^\d+(?:\.\d{1,6})?$/.test(grouped)) {
    return { ok: false, reason: '请输入有效的正数金额（万元，最多 6 位小数）' }
  }
  text = grouped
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
  let input = String(raw ?? '').trim().replace(/[¥￥元]/g, '').trim()
  if (input === '') return 0
  const grouped = normalizeGroupedDecimalText(input)
  if (grouped === null) throw new Error('无法解析金额文本')
  input = grouped
  let sign = 1n
  if (input.startsWith('-')) {
    sign = -1n
    input = input.slice(1)
  } else if (input.startsWith('+')) {
    input = input.slice(1)
  }
  if (!/^\d+(?:\.\d+)?$/.test(input)) {
    throw new Error('无法解析金额文本')
  }
  const [whole, frac = ''] = input.split('.')
  if (whole.length > 20) {
    throw new Error(`金额超出安全整数分范围：${redactErrorText(raw)}`)
  }
  const padded = `${frac}000`.slice(0, 3)
  let magnitude = BigInt(whole) * 100n + BigInt(padded.slice(0, 2))
  if (padded[2] >= '5') magnitude += 1n
  const signed = sign * magnitude
  if (signed > MAX_SAFE || signed < -MAX_SAFE) {
    throw new Error(`金额超出安全整数分范围：${redactErrorText(raw)}`)
  }
  return Number(signed)
}

export function parseStrictInt(
  raw: string,
  min: number,
  max: number,
  label: string,
): { ok: true; value: number } | { ok: false; reason: string } {
  const trimmed = String(raw ?? '').trim()
  const text = trimmed === '' || /\s/.test(trimmed) ? null : normalizeGroupedDecimalText(trimmed)
  if (text === null || !/^\d+$/.test(text)) {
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
  let text = String(raw ?? '').trim()
  if (text.endsWith('%')) text = text.slice(0, -1).trimEnd()
  if (text.includes('%') || /[\s,，]/.test(text) || !/^\d+(?:\.\d{1,2})?$/.test(text)) {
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

function isQuoteOverlaySpec(
  raw: readonly QuoteCostAdjusterSpec[] | QuoteOverlaySpec | undefined,
): raw is QuoteOverlaySpec {
  return raw !== undefined && raw !== null && !Array.isArray(raw) && typeof raw === 'object'
}

function resolveQuoteAdjusters(
  adjustersOrOverlay?: readonly QuoteCostAdjusterSpec[] | QuoteOverlaySpec,
): readonly QuoteCostAdjusterSpec[] | undefined {
  if (!adjustersOrOverlay) return undefined
  return isQuoteOverlaySpec(adjustersOrOverlay) ? adjustersOrOverlay.costAdjusters : adjustersOrOverlay
}

function resolveQuoteOverlay(
  adjustersOrOverlay?: readonly QuoteCostAdjusterSpec[] | QuoteOverlaySpec,
): QuoteOverlaySpec | undefined {
  return isQuoteOverlaySpec(adjustersOrOverlay) ? adjustersOrOverlay : undefined
}

function evalQuotePredicate(
  predicate: QuoteClausePredicate | null | undefined,
  metrics: ReadonlyMap<string, number | boolean | string>,
  depth = 0,
): boolean {
  if (!predicate || typeof predicate !== 'object' || depth > 8) return false
  if ('items' in predicate) {
    if (!Array.isArray(predicate.items)) return false
    return predicate.op === 'and'
      ? predicate.items.every((item) => evalQuotePredicate(item, metrics, depth + 1))
      : predicate.items.some((item) => evalQuotePredicate(item, metrics, depth + 1))
  }
  if (typeof predicate.metric !== 'string') return false
  if (predicate.metric === 'always') return predicate.value === true
  if (!metrics.has(predicate.metric)) return false
  const actual = metrics.get(predicate.metric)
  const expected = predicate.value
  if (predicate.op === 'eq') return actual === expected
  if (typeof actual !== 'number' || typeof expected !== 'number') return false
  if (predicate.op === 'gt') return actual > expected
  if (predicate.op === 'gte') return actual >= expected
  if (predicate.op === 'lt') return actual < expected
  if (predicate.op === 'lte') return actual <= expected
  return false
}

/** Single-owner overlay clause evaluation shared by quote-core, quote.ts, and evalFixedDelivery. */
export function applyQuoteOverlayClauses(
  baseTerms: readonly MustNegotiateItem[],
  input: QuoteCalcInput,
  costs: QuoteCostsBig,
  overlay: QuoteOverlaySpec | undefined,
): MustNegotiateItem[] {
  if (!overlay || (!overlay.disabledClauseIds?.length && !overlay.customClauses?.length)) {
    return [...baseTerms]
  }
  const disabledSet = new Set(overlay.disabledClauseIds ?? [])
  const terms: MustNegotiateItem[] = baseTerms.filter(
    (item) => !disabledSet.has(item.key) && !disabledSet.has(`fixed.${item.key}`),
  )
  const metrics = new Map<string, number | boolean | string>()
  metrics.set('always', true)
  if (costs.grossMarginBps !== null) metrics.set('marginBps', Number(costs.grossMarginBps))
  metrics.set('advanceRatioBps', input.advanceRatioBps)
  metrics.set('warrantyYears', input.warrantyYears)
  metrics.set('fundingDays', input.fundingDays)
  if (input.scopeDefined !== null && input.scopeDefined !== undefined) metrics.set('scopeDefined', input.scopeDefined)
  if (input.plannedDurationDays !== undefined) metrics.set('plannedDurationDays', input.plannedDurationDays)
  for (const rule of overlay.customClauses ?? []) {
    if (!rule || typeof rule !== 'object' || rule.enabled !== true) continue
    if (typeof rule.id !== 'string' || rule.id.trim() === '') continue
    if (disabledSet.has(rule.id) || (rule.id.startsWith('fixed.') && disabledSet.has(rule.id.slice(6)))) continue
    if (!evalQuotePredicate(rule.when, metrics)) continue
    const nextItem: MustNegotiateItem = {
      key: rule.id,
      label: typeof rule.label === 'string' ? rule.label : rule.id,
      demand: typeof rule.negotiationScript === 'string' ? rule.negotiationScript : '',
      severity: rule.severity === 'danger' || rule.severity === 'info' ? rule.severity : 'warn',
      customOverride: 1,
    }
    const existingIdx = terms.findIndex((t) => t.key === rule.id || `fixed.${t.key}` === rule.id)
    if (existingIdx >= 0) terms[existingIdx] = nextItem
    else terms.push(nextItem)
  }
  return terms
}

function isValidQuoteAdjuster(adj: unknown): adj is QuoteCostAdjusterSpec {
  if (!adj || typeof adj !== 'object' || Array.isArray(adj)) return false
  const rec = adj as Record<string, unknown>
  if (rec.enabled === false) return false
  if (typeof rec.id !== 'string' || rec.id.trim() === '') return false
  if (typeof rec.label !== 'string' || rec.label.trim() === '') return false
  if (rec.kind !== 'cost' && rec.kind !== 'credit') return false
  if (rec.basis === 'fixedCents') {
    return typeof rec.fixedCents === 'number'
      && Number.isSafeInteger(rec.fixedCents)
      && rec.fixedCents >= 0
      && rec.fixedCents <= MAX_QUOTE_ADJUSTER_FIXED_CENTS
  }
  if (rec.basis === 'revExVat' || rec.basis === 'quoteGross' || rec.basis === 'directCost' || rec.basis === 'bomExVat') {
    return typeof rec.rateBps === 'number'
      && Number.isSafeInteger(rec.rateBps)
      && rec.rateBps >= 0
      && rec.rateBps <= MAX_QUOTE_ADJUSTER_RATE_BPS
  }
  return false
}

/** Deterministic closed-set cost/credit adjuster math in pure BigInt. */
export function computeQuoteAdjusterDeltaBig(
  adjusters: readonly QuoteCostAdjusterSpec[] | undefined,
  bases: {
    readonly revExVatCents: bigint
    readonly quoteGrossCents: bigint
    readonly directCostCents: bigint
  },
): { readonly totalAdjusterCostCents: bigint; readonly items: readonly QuoteAdjusterDelta[] } {
  if (!Array.isArray(adjusters) || adjusters.length === 0) {
    return { totalAdjusterCostCents: 0n, items: [] }
  }
  let totalAdjusterCostCents = 0n
  const items: QuoteAdjusterDelta[] = []
  for (const adj of adjusters) {
    if (!isValidQuoteAdjuster(adj)) continue
    let magnitude = 0n
    if (adj.basis === 'fixedCents') {
      magnitude = BigInt(adj.fixedCents)
    } else {
      const basisCents = adj.basis === 'revExVat'
        ? bases.revExVatCents
        : adj.basis === 'quoteGross'
          ? bases.quoteGrossCents
          : bases.directCostCents
      magnitude = mulDivRoundBig(basisCents, BigInt(adj.rateBps), 10000n)
    }
    const signedCost = adj.kind === 'credit' ? -magnitude : magnitude
    totalAdjusterCostCents += signedCost
    items.push({ id: adj.id, label: adj.label, kind: adj.kind, amountCents: signedCost })
  }
  return { totalAdjusterCostCents, items }
}

/** Quote costs folded with optional closed-set blueprint cost/credit adjusters. */
export function computeQuoteCostsWithAdjustersBig(
  input: QuoteCalcInput,
  adjusters?: readonly QuoteCostAdjusterSpec[],
): QuoteCostsWithAdjustersBig {
  const base = computeQuoteCostsBig(input)
  const adj = computeQuoteAdjusterDeltaBig(adjusters, {
    revExVatCents: base.revenueExVatCents,
    quoteGrossCents: BigInt(input.quoteAmountCents),
    directCostCents: BigInt(input.directCostCents),
  })
  if (adj.items.length === 0) {
    return { ...base, adjusterCostCents: 0n, adjusterItems: [] }
  }
  const totalCostCents = base.totalCostCents + adj.totalAdjusterCostCents
  const grossProfitCents = base.revenueExVatCents - totalCostCents
  const grossMarginBps = base.revenueExVatCents === 0n
    ? null
    : mulDivRoundBig(grossProfitCents, 10000n, base.revenueExVatCents)
  return {
    ...base,
    totalCostCents,
    grossProfitCents,
    grossMarginBps,
    adjusterCostCents: adj.totalAdjusterCostCents,
    adjusterItems: adj.items,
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
  adjusters?: readonly QuoteCostAdjusterSpec[],
): SolvePriceResult {
  const validAdjusters = Array.isArray(adjusters) ? adjusters.filter(isValidQuoteAdjuster) : []
  const marginBps = BigInt(marginBpsNum)
  const vatRate = BigInt(input.vatRateBps)
  const denomVat = 10000n + vatRate
  const surchargeRate = BigInt(input.surchargeRateBps)
  const W = BigInt(input.warrantyRateBps) * BigInt(input.warrantyYears)
  const directCostBig = BigInt(input.directCostCents)
  let revAdjRateBps = 0n
  let grossAdjRateBps = 0n
  let fixedAdjSeed = 0n
  const revAdjRates: { readonly sign: bigint; readonly rateBps: bigint }[] = []
  const grossAdjRates: { readonly sign: bigint; readonly rateBps: bigint }[] = []
  for (const adj of validAdjusters) {
    const sign = adj.kind === 'credit' ? -1n : 1n
    if (adj.basis === 'fixedCents') {
      fixedAdjSeed += sign * BigInt(adj.fixedCents)
    } else if (adj.basis === 'directCost' || adj.basis === 'bomExVat') {
      fixedAdjSeed += sign * mulDivRoundBig(directCostBig, BigInt(adj.rateBps), 10000n)
    } else if (adj.basis === 'revExVat') {
      const rateBps = BigInt(adj.rateBps)
      revAdjRateBps += sign * rateBps
      revAdjRates.push({ sign, rateBps })
    } else if (adj.basis === 'quoteGross') {
      const rateBps = BigInt(adj.rateBps)
      grossAdjRateBps += sign * rateBps
      grossAdjRates.push({ sign, rateBps })
    }
  }
  const hasDynamicAdj = revAdjRates.length > 0 || grossAdjRates.length > 0
  const denominator = 10000n * (10000n - W - marginBps - revAdjRateBps) - vatRate * surchargeRate - grossAdjRateBps * denomVat
  const effectiveFixed = fixedCosts + fixedAdjSeed

  const marginAt = (priceCents: bigint): bigint | null => {
    const revenue = mulDivRoundBig(priceCents, 10000n, denomVat)
    if (revenue === 0n) return null
    const vat = priceCents - revenue
    const warranty = mulDivRoundBig(revenue, W, 10000n)
    const surcharge = mulDivRoundBig(vat, surchargeRate, 10000n)
    let dynamicAdj = 0n
    if (hasDynamicAdj) {
      for (let i = 0; i < revAdjRates.length; i += 1) {
        const entry = revAdjRates[i]
        dynamicAdj += entry.sign * mulDivRoundBig(revenue, entry.rateBps, 10000n)
      }
      for (let i = 0; i < grossAdjRates.length; i += 1) {
        const entry = grossAdjRates[i]
        dynamicAdj += entry.sign * mulDivRoundBig(priceCents, entry.rateBps, 10000n)
      }
    }
    const profit = revenue - effectiveFixed - warranty - surcharge - dynamicAdj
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
  if (denominator > 0n && effectiveFixed >= 0n) {
    const numerator = effectiveFixed * denomVat * 10000n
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
  adjustersOrOverlay?: readonly QuoteCostAdjusterSpec[] | QuoteOverlaySpec,
): { costs: QuoteCostsBig; verdict: '能接' | '有条件接' | '不能接' } {
  const adjusters = resolveQuoteAdjusters(adjustersOrOverlay)
  const overlay = resolveQuoteOverlay(adjustersOrOverlay)
  const costs = computeQuoteCostsWithAdjustersBig(input, adjusters)
  let verdict: '能接' | '有条件接' | '不能接'
  if (costs.grossMarginBps === null || costs.grossMarginBps < BigInt(rules.floorMarginBps)) {
    verdict = '不能接'
  } else if (costs.grossMarginBps < BigInt(rules.targetMarginBps)) {
    verdict = '有条件接'
  } else if (overlay && (overlay.customClauses?.length || overlay.disabledClauseIds?.length)) {
    const emptySolve: SolvePriceResult = { priceCents: null, marginBps: null }
    const terms = applyQuoteOverlayClauses(computeMustNegotiate(input, rules, costs, emptySolve, emptySolve, true), input, costs, overlay)
    verdict = terms.length > 0 ? '有条件接' : '能接'
  } else if (hasNonPriceMustNegotiate(input, rules)) {
    verdict = '有条件接'
  } else {
    verdict = '能接'
  }
  return { costs, verdict }
}

export function evaluateSingleQuote(
  input: QuoteCalcInput,
  rules: QuoteRules,
  adjustersOrOverlay?: readonly QuoteCostAdjusterSpec[] | QuoteOverlaySpec,
): EvaluatedQuote {
  const adjusters = resolveQuoteAdjusters(adjustersOrOverlay)
  const overlay = resolveQuoteOverlay(adjustersOrOverlay)
  const costs = computeQuoteCostsWithAdjustersBig(input, adjusters)
  const fixedCosts = BigInt(input.directCostCents) + costs.laborCostCents + costs.financingCostCents
  const floor = solvePriceAtMarginBig(input, rules.floorMarginBps, fixedCosts, adjusters)
  const target = solvePriceAtMarginBig(input, rules.targetMarginBps, fixedCosts, adjusters)
  const baseMustNegotiate = computeMustNegotiate(input, rules, costs, floor, target, true)
  const mustNegotiate = applyQuoteOverlayClauses(baseMustNegotiate, input, costs, overlay)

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

  return { input, costs, floor, target, mustNegotiate, verdict, verdictCode: verdictToCode(verdict), verdictReason }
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
  adjustersOrOverlay?: readonly QuoteCostAdjusterSpec[] | QuoteOverlaySpec,
): SandboxEvaluation {
  const simInput: QuoteCalcInput = {
    ...baseInput,
    ...(patch.quoteAmountCents === undefined ? {} : { quoteAmountCents: patch.quoteAmountCents }),
    ...(patch.personDaysHundredths === undefined ? {} : { personDaysHundredths: patch.personDaysHundredths }),
    ...(patch.warrantyYears === undefined ? {} : { warrantyYears: patch.warrantyYears }),
    ...(patch.fundingDays === undefined ? {} : { fundingDays: patch.fundingDays }),
    ...(patch.advanceRatioBps === undefined ? {} : { advanceRatioBps: patch.advanceRatioBps }),
  }

  const base = evaluateSingleQuote(baseInput, rules, adjustersOrOverlay)
  const sim = evaluateSingleQuote(simInput, rules, adjustersOrOverlay)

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
  const historyInspection = inspectHistoryBaseline(historyBaseline, rules)
  const devCheck = historyInspection.usable && historyBaseline
    ? evaluateHistoryDeviationBps(
      simInput.personDaysHundredths,
      historyBaseline.personDaysHundredths,
      historyInspection.historyDeviationThresholdBps,
    )
    : null
  if (devCheck?.triggered && historyBaseline) {
    const stressed = evaluateSingleQuote(
      { ...simInput, personDaysHundredths: historyBaseline.personDaysHundredths },
      rules,
      adjustersOrOverlay,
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
