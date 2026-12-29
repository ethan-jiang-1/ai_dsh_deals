/**
 * V6.1 Adaptive Deal Economics Core (Pure Zero-Dep BigInt Math Only):
 * - 6 closed orthogonal commercial archetypes:
 *   1. fixed-delivery (100% delegates to quote-core.ts)
 *   2. trade-epc (BOM, net VAT reconciliation, rebate lock, chronological cashflow)
 *   3. recurring-saas (payback months, locked term contribution, real billing frequency cashflow)
 *   4. time-material (multi-role person-months, scaleBps, idle gross-up, billing financing)
 *   5. milestone-mfg (scrap-guarded unit cost, ex-VAT NRE, orderQty-invariant break-even MOQ)
 *   6. composite (recursive real #1-#5 sub-packages + discontinuity-free lock gating)
 *      & general-fallback (strict anti-self-deception: critical unknowns stay 待核实)
 * - Strictly ZERO UI prose, ZERO Chinese UI sentences, ZERO Node built-ins.
 */
import {
  SANDBOX_INPUT_BOUNDS,
  computeQuoteAdjusterDeltaBig,
  evaluatePredicate,
  evaluateQuoteSandbox,
  type HistoryBaseline,
  type QuoteCalcInput,
  type QuoteRules,
  type SandboxEvaluation,
  type SandboxPatch,
} from './quote-core.ts'
export { evaluatePredicate }
import { DEFAULT_RULES, RULE_LIMITS } from './rules-core.ts'
import { sanitizeShortLabel } from './short-label.ts'
import { redactErrorText } from './schema-boundary.ts'
import {
  assertBoolean,
  assertSafeInt,
  capitalCostBig,
  ceilDivBig,
  marginBpsBig,
  mulDivRoundBig,
  roundedDivBig,
  safeBigToNumber,
  stripVatBig,
  vatSurchargeBig,
} from './deal-finance-core.ts'

export const KERNEL_ALERT_DEFAULTS = Object.freeze({
  cashTrapAlertDays: 30,
  discountAlertBps: 2000,
  billingAlertDays: 60,
  scrapAlertBps: 300,
} as const)

/** Single browser-safe mirror of Layer 0 archetypes economics.json threshold defaults. */
export const DEFAULT_ARCHETYPE_THRESHOLDS: Readonly<Record<DealArchetypeId, Readonly<Record<string, number>>>> = Object.freeze({
  'fixed-delivery': Object.freeze({
    floorMarginBps: 1200,
    targetMarginBps: 1800,
    maxStandardWarrantyYears: 2,
    minAdvanceRatioBps: 3000,
    fundingDaysAlert: 120,
  }),
  'trade-epc': Object.freeze({
    floorNetMarginBps: 600,
    targetNetMarginBps: 1200,
    peakCashCapCents: 500_000_000,
    cashTrapAlertDays: 30,
    logisticsVatRateBps: 600,
    retentionExtraDays: 60,
  }),
  'recurring-saas': Object.freeze({
    maxPaybackMonthsTenths: 120,
    targetPaybackMonthsTenths: 80,
    floorMarginBps: 2500,
    targetMarginBps: 4500,
    discountAlertBps: 2000,
  }),
  'time-material': Object.freeze({
    floorMarginBps: 2000,
    targetMarginBps: 3000,
    billingAlertDays: 60,
  }),
  'milestone-mfg': Object.freeze({
    floorMarginBps: 1500,
    targetMarginBps: 2400,
    scrapAlertBps: 300,
  }),
  composite: Object.freeze({
    floorMarginBps: 1200,
    targetMarginBps: 1800,
  }),
  'general-fallback': Object.freeze({
    floorMarginBps: 1500,
    targetMarginBps: 2500,
  }),
})

export type AdjusterBasis =
  | 'revExVat'
  | 'quoteGross'
  | 'directCost'
  | 'bomExVat'
  | 'fixedCents'

export type PredicateOp = 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'and' | 'or'

export type ClausePredicate =
  | {
    readonly op: 'gt' | 'gte' | 'lt' | 'lte' | 'eq'
    readonly metric: string
    readonly value: number | boolean | string
  }
  | {
    readonly op: 'and' | 'or'
    readonly items: readonly ClausePredicate[]
  }

export type DeclarativeCostAdjuster =
  | {
    readonly id: string
    readonly label: string
    readonly kind: 'cost' | 'credit'
    readonly basis: 'fixedCents'
    readonly fixedCents: number
    readonly rateBps?: never
    readonly enabled: boolean
    readonly note?: string
    readonly origin: 'builtin' | 'company-config'
  }
  | {
    readonly id: string
    readonly label: string
    readonly kind: 'cost' | 'credit'
    readonly basis: Exclude<AdjusterBasis, 'fixedCents'>
    readonly rateBps: number
    readonly fixedCents?: never
    readonly enabled: boolean
    readonly note?: string
    readonly origin: 'builtin' | 'company-config'
  }

export interface DeclarativeClauseRule {
  readonly id: string
  readonly label: string
  readonly severity: 'danger' | 'warn' | 'info'
  readonly when: ClausePredicate
  readonly negotiationScript: string
  readonly enabled: boolean
  readonly origin: 'builtin' | 'company-config'
}

export interface AdjusterDelta {
  readonly id: string
  readonly label: string
  readonly kind: 'cost' | 'credit'
  readonly amountCents: bigint
}

export interface DealAlertThresholds {
  readonly cashTrapAlertDays?: number
  readonly discountAlertBps?: number
  readonly billingAlertDays?: number
  readonly scrapAlertBps?: number
}

export interface DealBlueprintOverlayItem {
  readonly alertThresholds?: DealAlertThresholds
  readonly costAdjusters?: readonly DeclarativeCostAdjuster[]
  readonly customClauses?: readonly DeclarativeClauseRule[]
  readonly disabledClauseIds?: readonly string[]
}

export interface DealBlueprintOverlay extends DealBlueprintOverlayItem {
  readonly childOverlays?: Readonly<Partial<Record<LeafArchetypeId, DealBlueprintOverlayItem>>>
}

function resolveAlertThreshold(rawValue: number | undefined, fallback: number, min: number, max: number): number {
  return typeof rawValue === 'number' && Number.isSafeInteger(rawValue) && rawValue >= min && rawValue <= max
    ? rawValue
    : fallback
}

export function computeOverlayAdjusters(
  adjusters: readonly DeclarativeCostAdjuster[] | undefined,
  bases: {
    readonly revExVatCents: bigint
    readonly quoteGrossCents: bigint
    readonly directCostCents: bigint
    readonly bomExVatCents: bigint
  },
): {
  readonly totalAdjusterCost: bigint
  readonly fixedCentsCost: bigint
  readonly rateCost: bigint
  readonly deltas: readonly AdjusterDelta[]
} {
  const res = computeQuoteAdjusterDeltaBig(adjusters, bases)
  return {
    totalAdjusterCost: res.totalAdjusterCostCents,
    fixedCentsCost: res.fixedCentsCost,
    rateCost: res.rateCost,
    deltas: res.items,
  }
}

export function applyOverlayClauses(
  baseClauses: readonly DealClause[],
  overlay: DealBlueprintOverlayItem | undefined,
  metrics: ReadonlyMap<string, number | boolean | string>,
  fixedPrefixAliases = false,
): DealClause[] {
  const disabledSet = new Set(overlay?.disabledClauseIds ?? [])
  // Only the fixed-delivery quote path carries `fixed.`-prefixed base clause keys, so bare/prefixed
  // alias matching is opt-in there (other archetypes must keep exact-id matching).
  const isBaseDisabled = (key: string): boolean => fixedPrefixAliases
    ? disabledSet.has(key) || (key.startsWith('fixed.') && disabledSet.has(key.slice(6)))
    : disabledSet.has(key)
  const isCustomDisabled = (id: string): boolean => disabledSet.has(id)
    || (fixedPrefixAliases && id.startsWith('fixed.') && disabledSet.has(id.slice(6)))
  const clauses: DealClause[] = baseClauses.filter((c) => !isBaseDisabled(c.key))
  const customClauses = overlay?.customClauses ?? []
  for (const rule of customClauses) {
    if (!rule || typeof rule !== 'object' || !rule.enabled || isCustomDisabled(rule.id)) continue
    if (!evaluatePredicate(rule.when, metrics)) continue
    const nextClause: DealClause = {
      key: rule.id,
      severity: rule.severity,
      params: { label: rule.label, demand: rule.negotiationScript, customOverride: 1 },
    }
    const existingIdx = clauses.findIndex((c) => c.key === rule.id
      || (fixedPrefixAliases && c.key === `fixed.${rule.id}`))
    if (existingIdx >= 0) {
      clauses[existingIdx] = fixedPrefixAliases ? { ...nextClause, key: clauses[existingIdx].key } : nextClause
    } else {
      clauses.push(nextClause)
    }
  }
  return clauses
}

function adjustFinalCashflowAndPeak(
  cashflow: CashflowMilestone[],
  deltaCost: bigint,
  finalProfit: bigint,
  currentPeak: bigint,
): bigint {
  if (cashflow.length > 0 && deltaCost !== 0n) {
    const lastIdx = cashflow.length - 1
    cashflow[lastIdx] = {
      ...cashflow[lastIdx],
      deltaCents: cashflow[lastIdx].deltaCents - deltaCost,
      cumulativeCents: finalProfit,
    }
  }
  let minCum = 0n
  for (const pt of cashflow) {
    if (pt.cumulativeCents < minCum) minCum = pt.cumulativeCents
  }
  const minPeak = minCum < 0n ? -minCum : 0n
  return currentPeak > minPeak ? currentPeak : minPeak
}

function adjusterBreakdownItems(deltas: readonly AdjusterDelta[], revExVat: bigint, negate = false): BreakdownItem[] {
  return deltas.map((d) => {
    const amt = negate ? -d.amountCents : d.amountCents
    return {
      key: `adj:${d.id}`,
      label: d.label,
      amountCents: amt,
      shareBps: marginBpsBig(amt, revExVat),
      tone: d.amountCents > 0n ? 'warn' : 'success',
      ...(negate ? { locked: true } : {}),
    }
  })
}

export const DEAL_ARCHETYPE_IDS = Object.freeze([
  'fixed-delivery',
  'trade-epc',
  'recurring-saas',
  'time-material',
  'milestone-mfg',
  'composite',
  'general-fallback',
] as const)

export type DealArchetypeId = (typeof DEAL_ARCHETYPE_IDS)[number]
export type LeafArchetypeId = Exclude<DealArchetypeId, 'composite'>
export type DealVerdict = '能接' | '有条件接' | '不能接' | '待核实'
export type DealConfidence = '已证实' | '推断' | '缺失'
export type MetricDirection = 'higher-better' | 'lower-better'

export interface DealUnknown {
  readonly item: string
  readonly reason: string
  readonly needed: string
  readonly impactsEconomics?: boolean
}

export interface DealEvidenceRef {
  readonly evidenceId: string
  readonly kind: 'document' | 'table' | 'snapshot'
  readonly file: string
  readonly locator: string
  readonly excerpt: string
  readonly verified: boolean
}

export interface FixedDeliveryInput {
  readonly quoteInput: QuoteCalcInput
  readonly rules?: Partial<QuoteRules>
  readonly historyBaseline?: HistoryBaseline | null
}

export interface TradeEpcInput {
  readonly quoteAmountCents: number
  readonly vatRateBps: number
  readonly bomCostCents: number
  readonly bomVatRateBps: number
  readonly logisticsAndInstallCents: number
  readonly logisticsVatRateBps?: number
  readonly surchargeRateBps: number
  readonly rebateRateBps: number
  readonly rebateLocked: boolean
  readonly customerAdvanceBps: number
  readonly retentionBps: number
  readonly upstreamPrepayBps: number
  readonly supplierPayDays: number
  readonly customerPayDays: number
  readonly retentionExtraDays?: number
  readonly annualCapitalRateBps: number
  readonly floorNetMarginBps: number
  readonly targetNetMarginBps: number
  readonly peakCashCapCents: number
}

export type SaasBillingFrequency = 'annual' | 'quarterly' | 'monthly'

export interface RecurringSaasInput {
  readonly seats: number
  readonly listAnnualPriceCents: number
  readonly discountBps: number
  readonly contractYears: number
  readonly renewalLocked: boolean
  readonly onboardingFeeCents: number
  readonly onboardingCostCents: number
  readonly cacCents: number
  readonly variableCloudOpsBps: number
  readonly vatRateBps: number
  readonly surchargeRateBps: number
  readonly billingFrequency: SaasBillingFrequency
  readonly annualCapitalRateBps: number
  readonly maxPaybackMonthsTenths: number
  readonly targetPaybackMonthsTenths: number
  readonly floorMarginBps: number
  readonly targetMarginBps: number
}

export interface TimeMaterialRoleInput {
  readonly role: string
  readonly count: number
  readonly months: number
  readonly monthlyRateCents: number
  readonly monthlyCostCents: number
}

export interface TimeMaterialInput {
  readonly roles: readonly TimeMaterialRoleInput[]
  readonly scaleBps?: number
  readonly discountBps: number
  readonly idleRateBps: number
  readonly billingCycleDays: number
  readonly vatRateBps: number
  readonly surchargeRateBps: number
  readonly annualCapitalRateBps: number
  readonly overtimeCappedFree: boolean
  readonly floorMarginBps: number
  readonly targetMarginBps: number
}

export interface MilestoneMfgInput {
  readonly orderQty: number
  readonly unitPriceCents: number
  readonly unitMaterialProcessCostCents: number
  readonly scrapRateBps: number
  readonly nreCostCents: number
  readonly customerNreShareBps: number
  readonly vatRateBps: number
  readonly surchargeRateBps: number
  readonly customerAdvanceBps: number
  readonly prepayMaterialDays: number
  readonly annualCapitalRateBps: number
  readonly moqBindingClause: boolean
  readonly floorMarginBps: number
  readonly targetMarginBps: number
}

export interface GeneralKnownCost {
  readonly label: string
  readonly amountCents: number
  readonly verified: boolean
  readonly exVat?: boolean
}

export interface GeneralFallbackInput {
  readonly grossRevenueCents: number
  readonly vatRateBps: number
  readonly surchargeRateBps: number
  readonly knownCosts: readonly GeneralKnownCost[]
  readonly knownFundingDays: number | null
  readonly annualCapitalRateBps: number
  readonly floorMarginBps: number
  readonly targetMarginBps: number
  readonly hasCriticalCostUnknown: boolean
}

export interface CompositeSubPackageInput {
  readonly id: string
  readonly label: string
  readonly lockedByContract: boolean
  readonly lockNote?: string
  readonly archetypeId: LeafArchetypeId
  readonly fixedDelivery?: FixedDeliveryInput
  readonly tradeEpc?: TradeEpcInput
  readonly recurringSaas?: RecurringSaasInput
  readonly timeMaterial?: TimeMaterialInput
  readonly milestoneMfg?: MilestoneMfgInput
  readonly generalFallback?: GeneralFallbackInput
}

export interface CompositeInput {
  readonly floorMarginBps: number
  readonly targetMarginBps: number
  readonly subPackages: readonly CompositeSubPackageInput[]
}

/** Pre-hydration deal input where company thresholds may be omitted and filled from the blueprint. */
export type PartialKeys<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>

export type RawTradeEpcInput = PartialKeys<TradeEpcInput, 'floorNetMarginBps' | 'targetNetMarginBps' | 'peakCashCapCents'>
export type RawRecurringSaasInput = PartialKeys<RecurringSaasInput, 'maxPaybackMonthsTenths' | 'targetPaybackMonthsTenths' | 'floorMarginBps' | 'targetMarginBps'>
export type RawTimeMaterialInput = PartialKeys<TimeMaterialInput, 'floorMarginBps' | 'targetMarginBps'>
export type RawMilestoneMfgInput = PartialKeys<MilestoneMfgInput, 'floorMarginBps' | 'targetMarginBps'>
export type RawGeneralFallbackInput = PartialKeys<GeneralFallbackInput, 'floorMarginBps' | 'targetMarginBps'>

export interface RawCompositeSubPackageInput {
  readonly id: string
  readonly label: string
  readonly lockedByContract: boolean
  readonly lockNote?: string
  readonly archetypeId: LeafArchetypeId
  readonly fixedDelivery?: FixedDeliveryInput
  readonly tradeEpc?: RawTradeEpcInput
  readonly recurringSaas?: RawRecurringSaasInput
  readonly timeMaterial?: RawTimeMaterialInput
  readonly milestoneMfg?: RawMilestoneMfgInput
  readonly generalFallback?: RawGeneralFallbackInput
}

export interface RawCompositeInput {
  readonly floorMarginBps?: number
  readonly targetMarginBps?: number
  readonly subPackages: readonly RawCompositeSubPackageInput[]
}

export interface RawDealAnalyzeInput {
  readonly archetypeId: DealArchetypeId
  readonly dealId: string
  readonly title: string
  readonly customer: string
  readonly asOf: string
  readonly fixedDelivery?: FixedDeliveryInput
  readonly tradeEpc?: RawTradeEpcInput
  readonly recurringSaas?: RawRecurringSaasInput
  readonly timeMaterial?: RawTimeMaterialInput
  readonly milestoneMfg?: RawMilestoneMfgInput
  readonly composite?: RawCompositeInput
  readonly generalFallback?: RawGeneralFallbackInput
  readonly unknowns: readonly DealUnknown[]
  readonly evidence: readonly DealEvidenceRef[]
}

export interface DealAnalyzeInput {
  readonly archetypeId: DealArchetypeId
  readonly dealId: string
  readonly title: string
  readonly customer: string
  readonly asOf: string
  readonly fixedDelivery?: FixedDeliveryInput
  readonly tradeEpc?: TradeEpcInput
  readonly recurringSaas?: RecurringSaasInput
  readonly timeMaterial?: TimeMaterialInput
  readonly milestoneMfg?: MilestoneMfgInput
  readonly composite?: CompositeInput
  readonly generalFallback?: GeneralFallbackInput
  readonly unknowns: readonly DealUnknown[]
  readonly evidence: readonly DealEvidenceRef[]
}

const ARCHETYPE_ID_SET: ReadonlySet<string> = new Set(DEAL_ARCHETYPE_IDS)

export function isDealAnalyzeInput(raw: unknown): raw is DealAnalyzeInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const rec = raw as Record<string, unknown>
  return typeof rec.archetypeId === 'string'
    && ARCHETYPE_ID_SET.has(rec.archetypeId)
    && typeof rec.dealId === 'string'
    && typeof rec.title === 'string'
    && typeof rec.customer === 'string'
    && typeof rec.asOf === 'string'
    && Array.isArray(rec.unknowns)
    && Array.isArray(rec.evidence)
}

export type DealLeverPatch = Record<string, number>

export interface CashflowMilestone {
  readonly day: number
  readonly dayLabel: string
  readonly kind: string
  readonly deltaCents: bigint
  readonly cumulativeCents: bigint
}

export interface BreakdownItem {
  readonly key: string
  readonly label?: string
  readonly amountCents: bigint
  readonly shareBps: bigint | null
  readonly tone: 'brand' | 'warn' | 'danger' | 'success' | 'neutral'
  readonly locked?: boolean
  readonly note?: string
}

export interface DealClause {
  readonly key: string
  readonly severity: 'danger' | 'warn' | 'info'
  readonly params?: Readonly<Record<string, string | number>>
}

export interface PrimaryMetricSummary {
  readonly unit: 'bps' | 'tenths-month'
  readonly direction: MetricDirection
  readonly valueBps: bigint | null
  readonly valueTenthsMonth: bigint | null
  readonly floorVal: number
  readonly targetVal: number
  readonly uncertainUpperBoundOnly: boolean
}

export interface SubPackageEvalSummary {
  readonly id: string
  readonly label: string
  readonly archetypeId: LeafArchetypeId
  readonly lockedByContract: boolean
  readonly lockNote?: string
  readonly revExVatCents: bigint
  readonly profitCents: bigint
  readonly marginBps: bigint | null
  readonly peakCashOutCents: bigint
  readonly financingCents: bigint
  readonly verdict: DealVerdict
}

export interface DealEvaluationResult {
  readonly archetypeId: DealArchetypeId
  readonly verdict: DealVerdict
  readonly confidence: DealConfidence
  readonly isModified: boolean
  readonly revExVatCents: bigint
  readonly netProfitCents: bigint
  readonly peakCashOutCents: bigint
  readonly primaryMetric: PrimaryMetricSummary
  readonly breakdown: readonly BreakdownItem[]
  readonly cashflow: readonly CashflowMilestone[]
  readonly clauses: readonly DealClause[]
  readonly fixedDelivery?: {
    readonly sandbox: SandboxEvaluation
    readonly historyStress: SandboxEvaluation['historyStress']
  }
  readonly tradeEpc?: {
    readonly revExVatCents: bigint
    readonly bomExVatCents: bigint
    readonly logisticsExVatCents: bigint
    readonly netVatCents: bigint
    readonly surchargeCents: bigint
    readonly rawRebateCents: bigint
    readonly countedRebateCents: bigint
    readonly peakCashOutCents: bigint
    readonly cashTrapDays: number
    readonly financingCents: bigint
    readonly netProfitCents: bigint
    readonly netMarginBps: bigint | null
    readonly noRebateMarginBps: bigint | null
  }
  readonly recurringSaas?: {
    readonly acvExVatCents: bigint
    readonly onboardExVatCents: bigint
    readonly monthlyGrossContribCents: bigint
    readonly upfrontTotalCostCents: bigint
    readonly upfrontBurdenCents: bigint
    readonly paybackTenths: bigint | null
    readonly effectiveYears: number
    readonly lockedRevExVatCents: bigint
    readonly lockedVarCostCents: bigint
    readonly lockedSurchargeCents: bigint
    readonly lockedProfitCents: bigint
    readonly lockedMarginBps: bigint | null
    readonly year1PeakOutCents: bigint
    readonly financingCents: bigint
  }
  readonly timeMaterial?: {
    readonly totalPersonMonthsHundredths: bigint
    readonly discountedGrossCents: bigint
    readonly revExVatCents: bigint
    readonly directPayrollCents: bigint
    readonly idleLeakCents: bigint
    readonly surchargeCents: bigint
    readonly financingCents: bigint
    readonly netProfitCents: bigint
    readonly marginBps: bigint | null
    readonly blendedRateCents: bigint
  }
  readonly milestoneMfg?: {
    readonly orderQty: number
    readonly unitRevExVatCents: bigint
    readonly effUnitCostCents: bigint
    readonly unitSurchargeCents: bigint
    readonly unitFinancingCents: bigint
    readonly totalFinancingCents: bigint
    readonly unitNetContribCents: bigint
    readonly unrecoveredNreCents: bigint
    readonly fixedBurdenCents: bigint
    readonly totalRevExVatCents: bigint
    readonly totalProfitCents: bigint
    readonly marginBps: bigint | null
    readonly breakEvenQty: bigint | null
    readonly peakCashOutCents: bigint
  }
  readonly composite?: {
    readonly subPackages: readonly SubPackageEvalSummary[]
    readonly nominalRevExVatCents: bigint
    readonly nominalProfitCents: bigint
    readonly nominalMarginBps: bigint | null
    readonly lockedRevExVatCents: bigint
    readonly lockedProfitCents: bigint
    readonly lockedMarginBps: bigint | null
    readonly hasUnlockedSubPackages: boolean
    readonly hasLossLeader: boolean
    readonly crossSubsidyRisk: boolean
  }
  readonly generalFallback?: {
    readonly revExVatCents: bigint
    readonly surchargeCents: bigint
    readonly knownCostTotalCents: bigint
    readonly stressReserveCents: bigint
    readonly financingCents: bigint
    readonly upperBoundProfitCents: bigint
    readonly upperBoundMarginBps: bigint | null
    readonly uncertainUpperBoundOnly: boolean
    readonly belowFloorEvenBeforeUnknowns: boolean
  }
  /** Set when a Layer 2 custom kernel threw and the builtin kernel was used instead. */
  readonly customKernelFallbackReason?: string
}

const MAX_MONEY_CENTS = 100_000_000_000_000 // 1e12 yuan
// quote.ts CSV legal ranges for fixed-delivery inputs (quote-core itself has no guards).
const QUOTE_CSV_MAX_MONEY_CENTS = 1_000_000_000_000
const QUOTE_CSV_MAX_DAY_RATE_CENTS = 100_000_000
const BPS_0_5000 = { min: 0, max: 5000 } as const
const BPS_0_10000 = { min: 0, max: 10000 } as const
const BPS_MARGIN = { min: -10000, max: 10000 } as const

/**
 * Single source of truth for legal lever domains shared by engine validation
 * (`assertSafeInt` / `clampInt`) and interactive canvas sliders.
 */
export const DEAL_LEVER_BOUNDS = Object.freeze({
  fixedDelivery: Object.freeze({
    quoteAmountCents: Object.freeze({ min: 0, max: QUOTE_CSV_MAX_MONEY_CENTS }),
    personDaysHundredths: Object.freeze({ min: 0, max: SANDBOX_INPUT_BOUNDS.personDaysMax * 100 }),
    warrantyYears: Object.freeze({ min: SANDBOX_INPUT_BOUNDS.warrantyYearsMin, max: SANDBOX_INPUT_BOUNDS.warrantyYearsMax }),
    fundingDays: Object.freeze({ min: SANDBOX_INPUT_BOUNDS.fundingDaysMin, max: SANDBOX_INPUT_BOUNDS.fundingDaysMax }),
    advanceRatioBps: Object.freeze({ min: 0, max: 10000 }),
  }),
  tradeEpc: Object.freeze({
    quoteAmountCents: Object.freeze({ min: 1, max: MAX_MONEY_CENTS }),
    customerPayDays: Object.freeze({ min: 0, max: 730 }),
    supplierPayDays: Object.freeze({ min: 0, max: 730 }),
    rebateRateBps: Object.freeze({ min: 0, max: 5000 }),
  }),
  recurringSaas: Object.freeze({
    discountBps: Object.freeze({ min: 0, max: 9500 }),
    contractYears: Object.freeze({ min: 1, max: 10 }),
    onboardingFeeCents: Object.freeze({ min: 0, max: MAX_MONEY_CENTS }),
  }),
  timeMaterial: Object.freeze({
    scaleBps: Object.freeze({ min: 1000, max: 50000 }),
    discountBps: Object.freeze({ min: 0, max: 9500 }),
    idleRateBps: Object.freeze({ min: 0, max: 5000 }),
    billingCycleDays: Object.freeze({ min: 0, max: 365 }),
  }),
  milestoneMfg: Object.freeze({
    orderQty: Object.freeze({ min: 1, max: 100_000_000 }),
    unitPriceCents: Object.freeze({ min: 1, max: MAX_MONEY_CENTS }),
    customerNreShareBps: Object.freeze({ min: 0, max: 10000 }),
    scrapRateBps: Object.freeze({ min: 0, max: 9500 }),
  }),
  composite: Object.freeze({
    priceDeltaBps: Object.freeze({ min: -5000, max: 5000 }),
    costDeltaBps: Object.freeze({ min: -5000, max: 5000 }),
  }),
  generalFallback: Object.freeze({
    grossRevenueCents: Object.freeze({ min: 1, max: MAX_MONEY_CENTS }),
    stressReserveCents: Object.freeze({ min: 0, max: MAX_MONEY_CENTS }),
    fundingDays: Object.freeze({ min: 0, max: 730 }),
  }),
})

function clampRangeToBound(
  rawMin: number,
  rawMax: number,
  bound: { readonly min: number; readonly max: number },
): { min: number; max: number } {
  const min = Math.max(bound.min, Math.min(bound.max, rawMin))
  const max = Math.max(min, Math.min(bound.max, rawMax))
  return { min, max }
}

/**
 * Resolve `[min, max]` for a canvas slider so it covers the engine's legal domain
 * (or scaled window around base/current for unbounded money/qty levers) without
 * letting browsers silently clamp legal values or exceed `DEAL_LEVER_BOUNDS`.
 */
export function resolveCanvasLeverRange(
  archetypeId: DealArchetypeId,
  leverKey: string,
  ctx: { base: number; current: number; altMax?: number },
): { min: number; max: number } {
  const { base, current, altMax = 0 } = ctx
  if (archetypeId === 'fixed-delivery') {
    const b = DEAL_LEVER_BOUNDS.fixedDelivery
    if (leverKey === 'quoteAmountCents') {
      return clampRangeToBound(Math.min(0, base, current), Math.max(1_000_000, Math.round(base * 1.35), base, current), b.quoteAmountCents)
    }
    if (leverKey === 'personDaysHundredths') {
      return clampRangeToBound(Math.min(0, base, current), Math.max(1000, Math.round(base * 1.8), base, current), b.personDaysHundredths)
    }
    if (leverKey === 'warrantyYears') {
      return clampRangeToBound(b.warrantyYears.min, Math.max(b.warrantyYears.max, base, current), b.warrantyYears)
    }
    if (leverKey === 'fundingDays') {
      return clampRangeToBound(b.fundingDays.min, Math.max(b.fundingDays.max, base, current), b.fundingDays)
    }
    if (leverKey === 'advanceRatioBps') {
      return clampRangeToBound(b.advanceRatioBps.min, b.advanceRatioBps.max, b.advanceRatioBps)
    }
  } else if (archetypeId === 'trade-epc') {
    const b = DEAL_LEVER_BOUNDS.tradeEpc
    if (leverKey === 'quoteAmountCents') {
      const min = Math.max(b.quoteAmountCents.min, Math.min(current, base, Math.max(1, Math.round(base * 0.85))))
      return clampRangeToBound(min, Math.max(min + 1_000_000, Math.round(base * 1.2), base, current), b.quoteAmountCents)
    }
    if (leverKey === 'customerPayDays') return clampRangeToBound(b.customerPayDays.min, b.customerPayDays.max, b.customerPayDays)
    if (leverKey === 'supplierPayDays') return clampRangeToBound(b.supplierPayDays.min, b.supplierPayDays.max, b.supplierPayDays)
    if (leverKey === 'rebateRateBps') return clampRangeToBound(b.rebateRateBps.min, b.rebateRateBps.max, b.rebateRateBps)
  } else if (archetypeId === 'recurring-saas') {
    const b = DEAL_LEVER_BOUNDS.recurringSaas
    if (leverKey === 'discountBps') return clampRangeToBound(b.discountBps.min, b.discountBps.max, b.discountBps)
    if (leverKey === 'contractYears') return clampRangeToBound(b.contractYears.min, b.contractYears.max, b.contractYears)
    if (leverKey === 'onboardingFeeCents') {
      return clampRangeToBound(b.onboardingFeeCents.min, Math.max(50_000_000, altMax, base, current), b.onboardingFeeCents)
    }
  } else if (archetypeId === 'time-material') {
    const b = DEAL_LEVER_BOUNDS.timeMaterial
    if (leverKey === 'scaleBps') return clampRangeToBound(b.scaleBps.min, b.scaleBps.max, b.scaleBps)
    if (leverKey === 'discountBps') return clampRangeToBound(b.discountBps.min, b.discountBps.max, b.discountBps)
    if (leverKey === 'idleRateBps') return clampRangeToBound(b.idleRateBps.min, b.idleRateBps.max, b.idleRateBps)
    if (leverKey === 'billingCycleDays') return clampRangeToBound(b.billingCycleDays.min, b.billingCycleDays.max, b.billingCycleDays)
  } else if (archetypeId === 'milestone-mfg') {
    const b = DEAL_LEVER_BOUNDS.milestoneMfg
    if (leverKey === 'orderQty') {
      return clampRangeToBound(
        Math.min(current, base, Math.max(1, Math.round(base * 0.25))),
        Math.max(current, base, Math.max(10, Math.round(base * 2))),
        b.orderQty,
      )
    }
    if (leverKey === 'unitPriceCents') {
      const min = Math.max(b.unitPriceCents.min, Math.min(current, base, Math.max(1, Math.round(base * 0.7))))
      return clampRangeToBound(min, Math.max(min + 1000, Math.round(base * 1.4), base, current), b.unitPriceCents)
    }
    if (leverKey === 'customerNreShareBps') return clampRangeToBound(b.customerNreShareBps.min, b.customerNreShareBps.max, b.customerNreShareBps)
    if (leverKey === 'scrapRateBps') return clampRangeToBound(b.scrapRateBps.min, b.scrapRateBps.max, b.scrapRateBps)
  } else if (archetypeId === 'composite') {
    const b = DEAL_LEVER_BOUNDS.composite
    if (leverKey.startsWith('priceDeltaBps:')) {
      return clampRangeToBound(Math.min(b.priceDeltaBps.min, current), Math.max(b.priceDeltaBps.max, current), b.priceDeltaBps)
    }
    if (leverKey.startsWith('costDeltaBps:')) {
      return clampRangeToBound(Math.min(b.costDeltaBps.min, current), Math.max(b.costDeltaBps.max, current), b.costDeltaBps)
    }
  } else if (archetypeId === 'general-fallback') {
    const b = DEAL_LEVER_BOUNDS.generalFallback
    if (leverKey === 'grossRevenueCents') {
      const min = Math.max(b.grossRevenueCents.min, Math.min(current, base, Math.max(1, Math.round(base * 0.5))))
      return clampRangeToBound(min, Math.max(min + 1_000_000, Math.round(base * 1.5), base, current), b.grossRevenueCents)
    }
    if (leverKey === 'stressReserveCents') {
      return clampRangeToBound(b.stressReserveCents.min, Math.max(10_000_000, Math.round(altMax * 0.6), current), b.stressReserveCents)
    }
    if (leverKey === 'fundingDays') return clampRangeToBound(b.fundingDays.min, b.fundingDays.max, b.fundingDays)
  }
  return { min: Math.min(base, current), max: Math.max(base, current, Math.min(base, current) + 1) }
}

/**
 * Closed-form seeded exact BigInt fixed-point solver for
 * `peak = max(minPeakCents, baseLossCents + capitalCostBig(peak, annualRateBps, days))`.
 * Converges in O(1) iterations for any BigInt magnitude.
 */
function solveLinearFinancingFixedPoint(
  baseLossCents: bigint,
  minPeakCents: bigint,
  annualRateBps: bigint,
  days: bigint,
): { peakCashOut: bigint; financing: bigint } {
  const floorPeak = minPeakCents > 0n ? minPeakCents : 0n
  const loss = baseLossCents > 0n ? baseLossCents : 0n
  const denom = 365n * 10000n - annualRateBps * days
  let peak = floorPeak
  if (denom > 0n && loss > 0n) {
    const seed = roundedDivBig(loss * 365n * 10000n, denom)
    const lowerSeed = seed > 2n ? seed - 2n : 0n
    if (lowerSeed > peak) peak = lowerSeed
  }
  let financing = capitalCostBig(peak, annualRateBps, days)
  for (let i = 0; i < 256; i++) {
    const needed = loss + financing
    const nextPeak = needed > floorPeak ? needed : floorPeak
    if (nextPeak === peak) break
    peak = nextPeak
    financing = capitalCostBig(peak, annualRateBps, days)
  }
  return { peakCashOut: peak, financing }
}

/**
 * Fail-loud accounting & verdict invariant gate applied uniformly to all 7
 * deal archetypes:
 * 1. `能接` with any must-negotiate clause downgrades to `有条件接`.
 * 2. `cashflow[last].cumulativeCents === netProfitCents`.
 * 3. `peakCashOutCents >= max(0n, -min(cashflow.cumulativeCents))`.
 * 4. `sum(breakdown) === revExVatCents` (leaf archetypes) or
 *    `sum(breakdown) === composite.nominalProfitCents` (composite).
 */
export function finalizeDealEvaluation(
  result: DealEvaluationResult,
  unknowns?: readonly DealUnknown[],
): DealEvaluationResult {
  const pm = result.primaryMetric
  if (!Number.isSafeInteger(pm.floorVal) || !Number.isSafeInteger(pm.targetVal)) {
    throw new Error('threshold invariant failed: floorVal and targetVal must be safe integers')
  }
  if (pm.direction === 'higher-better' && BigInt(pm.floorVal) > BigInt(pm.targetVal)) {
    throw new Error('threshold invariant failed: floorVal must be <= targetVal')
  }
  if (pm.direction === 'lower-better' && BigInt(pm.targetVal) > BigInt(pm.floorVal)) {
    throw new Error('threshold invariant failed: targetVal must be <= floorVal')
  }

  let verdict: DealVerdict = result.verdict === '能接' && result.clauses.length > 0
    ? '有条件接'
    : result.verdict
  const hasBlockingUnknown = unknowns !== undefined && unknowns.some((u) => u.impactsEconomics !== false)
  let confidence: DealConfidence = result.confidence
  if (hasBlockingUnknown && verdict === '能接') {
    verdict = '待核实'
    confidence = '缺失'
  }

  if (result.cashflow.length === 0) {
    throw new Error(`accounting invariant failed (${result.archetypeId}): cashflow must not be empty`)
  }
  if (result.cashflow.length > 0) {
    const lastCum = result.cashflow[result.cashflow.length - 1].cumulativeCents
    if (lastCum !== result.netProfitCents) {
      throw new Error(`accounting invariant failed (${result.archetypeId}): cashflow end (${lastCum}) !== netProfitCents (${result.netProfitCents})`)
    }
    let minCum = 0n
    for (const point of result.cashflow) {
      if (point.cumulativeCents < minCum) minCum = point.cumulativeCents
    }
    const minRequiredPeak = minCum < 0n ? -minCum : 0n
    if (result.peakCashOutCents < minRequiredPeak) {
      throw new Error(`accounting invariant failed (${result.archetypeId}): peakCashOutCents (${result.peakCashOutCents}) < -minCum (${minRequiredPeak})`)
    }
  }

  let sumBreakdown = 0n
  for (const item of result.breakdown) sumBreakdown += item.amountCents
  if (result.archetypeId === 'composite') {
    if (!result.composite) {
      throw new Error('accounting invariant failed (composite): missing composite summary')
    }
    if (sumBreakdown !== result.composite.nominalProfitCents) {
      throw new Error(`accounting invariant failed (composite): breakdown sum (${sumBreakdown}) !== nominalProfitCents (${result.composite.nominalProfitCents})`)
    }
  } else if (sumBreakdown !== result.revExVatCents) {
    throw new Error(`accounting invariant failed (${result.archetypeId}): breakdown sum (${sumBreakdown}) !== revExVatCents (${result.revExVatCents})`)
  }

  if (verdict === result.verdict && confidence === result.confidence) return result
  return { ...result, verdict, confidence }
}

function mergeQuoteRules(override?: Partial<QuoteRules>): QuoteRules {
  const base = DEFAULT_RULES.quote
  const pick = (key: keyof QuoteRules): number => {
    const value = override?.[key]
    if (value === undefined) return base[key]
    const limits = (RULE_LIMITS as Record<string, { min: number; max: number }>)[`quote.${key}`]
    if (!limits) return base[key]
    // Same contract as 规则.json: an out-of-range / non-integer override is refused,
    // never allowed to lower the rule gate (e.g. floorMarginBps = -1000).
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < limits.min || value > limits.max) {
      return base[key]
    }
    return value
  }
  return {
    floorMarginBps: pick('floorMarginBps'),
    targetMarginBps: pick('targetMarginBps'),
    maxStandardWarrantyYears: pick('maxStandardWarrantyYears'),
    minAdvanceRatioBps: pick('minAdvanceRatioBps'),
    fundingDaysAlert: pick('fundingDaysAlert'),
    minHistoricalSamples: pick('minHistoricalSamples'),
    historyDeviationThresholdBps: pick('historyDeviationThresholdBps'),
  }
}

function clampInt(val: number, min: number, max: number): number {
  const rounded = Math.round(val)
  return Math.max(min, Math.min(max, rounded))
}

function deriveConfidence(
  unknowns: readonly DealUnknown[],
  evidence: readonly DealEvidenceRef[],
  hasCriticalUnknown = false,
): DealConfidence {
  if (hasCriticalUnknown) return '缺失'
  if (unknowns.length === 0 && evidence.some((e) => e.verified)) return '已证实'
  return '推断'
}

function evalFixedDelivery(
  fd: FixedDeliveryInput,
  patch: DealLeverPatch,
  unknowns: readonly DealUnknown[],
  evidence: readonly DealEvidenceRef[],
  overlay?: DealBlueprintOverlayItem,
): DealEvaluationResult {
  const rules = mergeQuoteRules(fd.rules)
  // The tool schema permits omission; normalize it once for all quote consumers.
  const q = { ...fd.quoteInput, scopeDefined: fd.quoteInput.scopeDefined ?? null }
  // fixed-delivery is 100% delegated to quote-core: its legal ranges are the quote.ts CSV
  // ranges (vatRate / warrantyRate / annualCapitalRate / surchargeRate are 0..10000 bps).
  assertSafeInt(q.quoteAmountCents, 'quoteAmountCents', { min: 0, max: QUOTE_CSV_MAX_MONEY_CENTS })
  assertSafeInt(q.vatRateBps, 'vatRateBps', BPS_0_10000)
  assertSafeInt(q.directCostCents, 'directCostCents', { min: 0, max: QUOTE_CSV_MAX_MONEY_CENTS })
  assertSafeInt(q.personDaysHundredths, 'personDaysHundredths', { min: 0, max: SANDBOX_INPUT_BOUNDS.personDaysMax * 100 })
  assertSafeInt(q.dayRateCents, 'dayRateCents', { min: 0, max: QUOTE_CSV_MAX_DAY_RATE_CENTS })
  assertSafeInt(q.warrantyYears, 'warrantyYears', { min: SANDBOX_INPUT_BOUNDS.warrantyYearsMin, max: SANDBOX_INPUT_BOUNDS.warrantyYearsMax })
  assertSafeInt(q.warrantyRateBps, 'warrantyRateBps', BPS_0_10000)
  assertSafeInt(q.avgFundedCents, 'avgFundedCents', { min: 0, max: QUOTE_CSV_MAX_MONEY_CENTS })
  assertSafeInt(q.annualCapitalRateBps, 'annualCapitalRateBps', BPS_0_10000)
  assertSafeInt(q.fundingDays, 'fundingDays', { min: SANDBOX_INPUT_BOUNDS.fundingDaysMin, max: SANDBOX_INPUT_BOUNDS.fundingDaysMax })
  assertSafeInt(q.surchargeRateBps, 'surchargeRateBps', BPS_0_10000)
  assertSafeInt(q.advanceRatioBps, 'advanceRatioBps', BPS_0_10000)

  const sp: SandboxPatch = {}
  if (typeof patch.quoteAmountCents === 'number' && Number.isFinite(patch.quoteAmountCents)) {
    sp.quoteAmountCents = clampInt(patch.quoteAmountCents, 0, QUOTE_CSV_MAX_MONEY_CENTS)
  }
  if (typeof patch.personDaysHundredths === 'number' && Number.isFinite(patch.personDaysHundredths)) {
    sp.personDaysHundredths = clampInt(patch.personDaysHundredths, 0, SANDBOX_INPUT_BOUNDS.personDaysMax * 100)
  }
  if (typeof patch.warrantyYears === 'number' && Number.isFinite(patch.warrantyYears)) {
    sp.warrantyYears = clampInt(patch.warrantyYears, SANDBOX_INPUT_BOUNDS.warrantyYearsMin, SANDBOX_INPUT_BOUNDS.warrantyYearsMax)
  }
  if (typeof patch.fundingDays === 'number' && Number.isFinite(patch.fundingDays)) {
    sp.fundingDays = clampInt(patch.fundingDays, SANDBOX_INPUT_BOUNDS.fundingDaysMin, SANDBOX_INPUT_BOUNDS.fundingDaysMax)
  }
  if (typeof patch.advanceRatioBps === 'number' && Number.isFinite(patch.advanceRatioBps)) {
    sp.advanceRatioBps = clampInt(patch.advanceRatioBps, 0, 10000)
  }

  const enabledAdjusters = overlay?.costAdjusters?.filter((a) => a.enabled)
  const sandbox = evaluateQuoteSandbox(q, sp, rules, fd.historyBaseline ?? null, overlay)
  const sim = sandbox.sim
  const rev = sim.costs.revenueExVatCents
  const BUILTIN_FIXED_KEYS = new Set(['payment', 'scope', 'warranty', 'terms', 'price'])
  const clauses: DealClause[] = sim.mustNegotiate.map((m) => ({
    key: BUILTIN_FIXED_KEYS.has(m.key) ? `fixed.${m.key}` : m.key,
    severity: m.severity ?? (m.key === 'price' || m.key === 'scope' ? 'danger' : 'warn'),
    params: {
      label: m.label,
      demand: m.demand,
      ...(m.customOverride === 1 ? { customOverride: 1 } : {}),
    },
  }))
  const verdict: DealVerdict = sim.verdict

  const directCostCents = BigInt(sim.input.directCostCents)
  const adjItems = enabledAdjusters && enabledAdjusters.length > 0
    ? computeQuoteAdjusterDeltaBig(enabledAdjusters, {
      revExVatCents: rev,
      quoteGrossCents: BigInt(sim.input.quoteAmountCents),
      directCostCents,
    }).items
    : []
  const breakdown: BreakdownItem[] = [
    { key: 'directCost', amountCents: directCostCents, shareBps: marginBpsBig(directCostCents, rev), tone: 'brand' },
    { key: 'laborCost', amountCents: sim.costs.laborCostCents, shareBps: marginBpsBig(sim.costs.laborCostCents, rev), tone: 'brand' },
    { key: 'warrantyCost', amountCents: sim.costs.warrantyCostCents, shareBps: marginBpsBig(sim.costs.warrantyCostCents, rev), tone: 'warn' },
    { key: 'financingCost', amountCents: sim.costs.financingCostCents, shareBps: marginBpsBig(sim.costs.financingCostCents, rev), tone: 'warn' },
    { key: 'taxSurcharge', amountCents: sim.costs.taxSurchargeCents, shareBps: marginBpsBig(sim.costs.taxSurchargeCents, rev), tone: 'neutral' },
    ...adjusterBreakdownItems(adjItems, rev),
    { key: 'grossProfit', amountCents: sim.costs.grossProfitCents, shareBps: sim.costs.grossMarginBps, tone: verdict === '能接' ? 'success' : verdict === '不能接' ? 'danger' : 'warn' },
  ]

  const advIn = mulDivRoundBig(BigInt(sim.input.quoteAmountCents), BigInt(sim.input.advanceRatioBps), 10000n)
  // Peak net funding = all-in cost paid before any receipt, net of the customer advance.
  // avgFundedCents is an input assumption for the financing-cost formula, not a peak.
  const costPeak = sim.costs.totalCostCents > advIn ? sim.costs.totalCostCents - advIn : 0n
  // A loss-making settlement can dip below the delivery peak; the reported peak must cover
  // the lowest cumulative point of its own cashflow.
  const lossPeak = sim.costs.grossProfitCents < 0n ? -sim.costs.grossProfitCents : 0n
  const peakCashOut = costPeak > lossPeak ? costPeak : lossPeak
  const peakNeg = -peakCashOut
  const halfFundingDay = Math.max(1, Number((BigInt(Math.max(0, sim.input.fundingDays)) + 1n) / 2n))
  const cashflow: CashflowMilestone[] = [
    { day: 0, dayLabel: 'T+0', kind: 'advance', deltaCents: advIn, cumulativeCents: advIn },
    { day: halfFundingDay, dayLabel: `T+${halfFundingDay}d`, kind: 'deliveryPeak', deltaCents: peakNeg - advIn, cumulativeCents: peakNeg },
    { day: Math.max(2, sim.input.fundingDays), dayLabel: `T+${Math.max(2, sim.input.fundingDays)}d`, kind: 'settlement', deltaCents: sim.costs.grossProfitCents - peakNeg, cumulativeCents: sim.costs.grossProfitCents },
  ]

  const baseConfidence = deriveConfidence(unknowns, evidence)
  // BUG-253: missing scopeDefined is a key assumption gap — never mark 已证实.
  const confidence: DealConfidence = q.scopeDefined === null && baseConfidence === '已证实'
    ? '推断'
    : baseConfidence

  return {
    archetypeId: 'fixed-delivery',
    verdict,
    confidence,
    isModified: sandbox.isModified,
    revExVatCents: rev,
    netProfitCents: sim.costs.grossProfitCents,
    peakCashOutCents: peakCashOut,
    primaryMetric: {
      unit: 'bps',
      direction: 'higher-better',
      valueBps: sim.costs.grossMarginBps,
      valueTenthsMonth: null,
      floorVal: rules.floorMarginBps,
      targetVal: rules.targetMarginBps,
      uncertainUpperBoundOnly: false,
    },
    breakdown,
    cashflow,
    clauses,
    fixedDelivery: {
      sandbox,
      historyStress: sandbox.historyStress,
    },
  }
}

function evalTradeEpc(
  base: TradeEpcInput,
  patch: DealLeverPatch,
  unknowns: readonly DealUnknown[],
  evidence: readonly DealEvidenceRef[],
  overlay?: DealBlueprintOverlayItem,
): DealEvaluationResult {
  assertSafeInt(base.quoteAmountCents, 'quoteAmountCents', { min: 1, max: MAX_MONEY_CENTS })
  assertSafeInt(base.vatRateBps, 'vatRateBps', BPS_0_5000)
  assertSafeInt(base.bomCostCents, 'bomCostCents', { min: 0, max: MAX_MONEY_CENTS })
  assertSafeInt(base.bomVatRateBps, 'bomVatRateBps', BPS_0_5000)
  assertSafeInt(base.logisticsAndInstallCents, 'logisticsAndInstallCents', { min: 0, max: MAX_MONEY_CENTS })
  const logisticsVatRateBps = assertSafeInt(base.logisticsVatRateBps ?? 600, 'logisticsVatRateBps', BPS_0_5000)
  assertSafeInt(base.surchargeRateBps, 'surchargeRateBps', { min: 0, max: 3000 })
  assertSafeInt(base.rebateRateBps, 'rebateRateBps', BPS_0_5000)
  assertBoolean(base.rebateLocked, 'rebateLocked')
  assertSafeInt(base.customerAdvanceBps, 'customerAdvanceBps', BPS_0_10000)
  assertSafeInt(base.retentionBps, 'retentionBps', BPS_0_5000)
  if (base.customerAdvanceBps + base.retentionBps > 10000) {
    throw new Error('customerAdvanceBps + retentionBps 不能超过 100% (10000 bps)')
  }
  assertSafeInt(base.upstreamPrepayBps, 'upstreamPrepayBps', BPS_0_10000)
  assertSafeInt(base.supplierPayDays, 'supplierPayDays', { min: 0, max: 730 })
  assertSafeInt(base.customerPayDays, 'customerPayDays', { min: 0, max: 730 })
  const retentionExtraDays = assertSafeInt(base.retentionExtraDays ?? 60, 'retentionExtraDays', { min: 0, max: 730 })
  assertSafeInt(base.annualCapitalRateBps, 'annualCapitalRateBps', BPS_0_5000)
  assertSafeInt(base.floorNetMarginBps, 'floorNetMarginBps', BPS_MARGIN)
  assertSafeInt(base.targetNetMarginBps, 'targetNetMarginBps', BPS_MARGIN)
  assertSafeInt(base.peakCashCapCents, 'peakCashCapCents', { min: 0, max: MAX_MONEY_CENTS })

  const quoteAmountCents = typeof patch.quoteAmountCents === 'number' && Number.isFinite(patch.quoteAmountCents)
    ? clampInt(patch.quoteAmountCents, 1, MAX_MONEY_CENTS)
    : base.quoteAmountCents
  const customerPayDays = typeof patch.customerPayDays === 'number' && Number.isFinite(patch.customerPayDays)
    ? clampInt(patch.customerPayDays, 0, 730)
    : base.customerPayDays
  const supplierPayDays = typeof patch.supplierPayDays === 'number' && Number.isFinite(patch.supplierPayDays)
    ? clampInt(patch.supplierPayDays, 0, 730)
    : base.supplierPayDays
  const rebateRateBps = typeof patch.rebateRateBps === 'number' && Number.isFinite(patch.rebateRateBps)
    ? clampInt(patch.rebateRateBps, 0, 5000)
    : base.rebateRateBps
  const rebateLocked = typeof patch.rebateLocked === 'number'
    ? patch.rebateLocked === 1
    : base.rebateLocked

  const isModified = quoteAmountCents !== base.quoteAmountCents
    || customerPayDays !== base.customerPayDays
    || supplierPayDays !== base.supplierPayDays
    || rebateRateBps !== base.rebateRateBps
    || rebateLocked !== base.rebateLocked

  const quote = BigInt(quoteAmountCents)
  const bom = BigInt(base.bomCostCents)
  const logistics = BigInt(base.logisticsAndInstallCents)

  const { exVatCents: revExVat, vatCents: outVat } = stripVatBig(quote, BigInt(base.vatRateBps))
  const { exVatCents: bomExVat, vatCents: bomInVat } = stripVatBig(bom, BigInt(base.bomVatRateBps))
  const { exVatCents: logisticsExVat, vatCents: logisticsInVat } = stripVatBig(logistics, BigInt(logisticsVatRateBps))

  const totalInVat = bomInVat + logisticsInVat
  const netVat = outVat > totalInVat ? outVat - totalInVat : 0n
  const uncreditedInVat = totalInVat > outVat ? totalInVat - outVat : 0n
  const surcharge = vatSurchargeBig(netVat, BigInt(base.surchargeRateBps))

  const rawRebate = mulDivRoundBig(bomExVat, BigInt(rebateRateBps), 10000n)
  const countedRebate = rebateLocked ? rawRebate : 0n

  const customerAdv = mulDivRoundBig(quote, BigInt(base.customerAdvanceBps), 10000n)
  const retention = mulDivRoundBig(quote, BigInt(base.retentionBps), 10000n)
  const midReceipt = quote - customerAdv - retention
  const upstreamPrepay = mulDivRoundBig(bom, BigInt(base.upstreamPrepayBps), 10000n)
  const upstreamBalance = bom - upstreamPrepay

  // Chronological cashflow events (before financing) — guarantees exact cent-for-cent P&L reconciliation
  const events: Array<{ day: number; kind: string; delta: bigint }> = [
    { day: 0, kind: 'advance', delta: customerAdv - (supplierPayDays === 0 ? bom + logistics : upstreamPrepay) },
  ]
  if (supplierPayDays > 0) {
    events.push({ day: supplierPayDays, kind: 'supplierPay', delta: -upstreamBalance - logistics })
  }
  events.push({ day: customerPayDays, kind: 'customerReceipt', delta: midReceipt - netVat - surcharge })
  const finalDay = customerPayDays + retentionExtraDays
  events.push({ day: finalDay, kind: 'retentionAndRebate', delta: retention + countedRebate + uncreditedInVat })

  // Merge same-day events in chronological order
  events.sort((a, b) => a.day - b.day)
  const merged: Array<{ day: number; kind: string; delta: bigint }> = []
  for (const ev of events) {
    const prev = merged[merged.length - 1]
    if (prev && prev.day === ev.day) {
      prev.delta += ev.delta
    } else {
      merged.push({ ...ev })
    }
  }

  let cum = 0n
  let minCum = 0n
  let financing = 0n
  const cashflow: CashflowMilestone[] = []
  for (let i = 0; i < merged.length; i++) {
    const m = merged[i]
    if (i > 0 && cum < 0n) {
      const spanDays = BigInt(m.day - merged[i - 1].day)
      financing += capitalCostBig(-cum, BigInt(base.annualCapitalRateBps), spanDays)
    }
    cum += m.delta
    if (cum < minCum) minCum = cum
    cashflow.push({
      day: m.day,
      dayLabel: `T+${m.day}d`,
      kind: m.kind,
      deltaCents: m.delta,
      cumulativeCents: cum,
    })
  }

  // BUG-247: deduct accrued financing at the final milestone so cashflow[last].cumulativeCents === netProfitCents
  // and peakCashOutCents covers both the cashflow trough and -netProfitCents.
  if (cashflow.length > 0 && financing !== 0n) {
    const lastIdx = cashflow.length - 1
    const last = cashflow[lastIdx]
    const finalCum = last.cumulativeCents - financing
    cashflow[lastIdx] = {
      ...last,
      deltaCents: last.deltaCents - financing,
      cumulativeCents: finalCum,
    }
    if (finalCum < minCum) minCum = finalCum
  }

  const cashTrapAlertDays = resolveAlertThreshold(
    overlay?.alertThresholds?.cashTrapAlertDays,
    KERNEL_ALERT_DEFAULTS.cashTrapAlertDays,
    0,
    3650,
  )
  const adj = computeOverlayAdjusters(overlay?.costAdjusters, {
    revExVatCents: revExVat,
    quoteGrossCents: quote,
    directCostCents: bomExVat,
    bomExVatCents: bomExVat,
  })
  const cashTrapDays = Math.max(0, customerPayDays - supplierPayDays)
  const netProfit = revExVat - bomExVat - logisticsExVat + countedRebate - surcharge - financing - adj.totalAdjusterCost
  const peakCashOut = adjustFinalCashflowAndPeak(cashflow, adj.totalAdjusterCost, netProfit, -minCum)
  const netMarginBps = marginBpsBig(netProfit, revExVat)
  const noRebateMarginBps = marginBpsBig(netProfit - countedRebate, revExVat)

  let verdict: DealVerdict = '能接'
  if (netMarginBps === null || netMarginBps < BigInt(base.floorNetMarginBps)) {
    verdict = '不能接'
  } else if (
    netMarginBps < BigInt(base.targetNetMarginBps)
    || peakCashOut > BigInt(base.peakCashCapCents)
    || (!rebateLocked && rawRebate > 0n)
  ) {
    verdict = '有条件接'
  }

  const baseClauses: DealClause[] = []
  if (!rebateLocked && rawRebate > 0n) {
    baseClauses.push({ key: 'trade.lockRebate', severity: 'danger', params: { rebateRateBps } })
  }
  // BUG-255: backToBackTerms danger only fires when actual cash exposure exists (peak > 0 and advance < 100%)
  // or when peak cash exceeds the configured cap.
  if ((peakCashOut > 0n && base.customerAdvanceBps < 10000 && cashTrapDays > cashTrapAlertDays) || peakCashOut > BigInt(base.peakCashCapCents)) {
    baseClauses.push({ key: 'trade.backToBackTerms', severity: 'danger', params: { customerPayDays, supplierPayDays } })
  }
  if (base.retentionBps > 0) {
    baseClauses.push({ key: 'trade.arrivalAcceptance', severity: 'warn', params: { retentionBps: base.retentionBps } })
  }
  if (netMarginBps !== null && netMarginBps < BigInt(base.targetNetMarginBps)) {
    baseClauses.push({ key: 'trade.priceFloor', severity: 'warn', params: { targetNetMarginBps: base.targetNetMarginBps } })
  }
  const metrics = new Map<string, number | boolean | string>()
  metrics.set('always', true)
  if (netMarginBps !== null) metrics.set('marginBps', Number(netMarginBps))
  metrics.set('cashTrapDays', cashTrapDays)
  metrics.set('rebateLocked', rebateLocked)
  metrics.set('retentionBps', base.retentionBps)
  const clauses = applyOverlayClauses(baseClauses, overlay, metrics)
  // DATA-CONTRACT: 能接 requires 没有必须谈的条款. Any generated must-negotiate clause
  // (including the warn-level retention clause) downgrades an otherwise green verdict.
  if (verdict === '能接' && clauses.length > 0) verdict = '有条件接'

  // BUG-249: emit vendorRebate as a negative credit offset so sum(breakdown) === revExVatCents.
  const rebateOffset = countedRebate === 0n ? 0n : -countedRebate
  const breakdown: BreakdownItem[] = [
    { key: 'bomCost', amountCents: bomExVat, shareBps: marginBpsBig(bomExVat, revExVat), tone: 'brand' },
    { key: 'logisticsCost', amountCents: logisticsExVat, shareBps: marginBpsBig(logisticsExVat, revExVat), tone: 'neutral' },
    { key: 'financingCost', amountCents: financing, shareBps: marginBpsBig(financing, revExVat), tone: 'warn' },
    { key: 'taxSurcharge', amountCents: surcharge, shareBps: marginBpsBig(surcharge, revExVat), tone: 'neutral' },
    ...(rawRebate > 0n ? [{
      key: 'vendorRebate',
      amountCents: rebateOffset,
      shareBps: marginBpsBig(rebateOffset, revExVat),
      tone: (rebateLocked ? 'success' : 'warn') as 'success' | 'warn',
      locked: rebateLocked,
    }] : []),
    ...adjusterBreakdownItems(adj.deltas, revExVat),
    { key: 'netProfit', amountCents: netProfit, shareBps: netMarginBps, tone: verdict === '能接' ? 'success' : verdict === '不能接' ? 'danger' : 'warn' },
  ]

  return {
    archetypeId: 'trade-epc',
    verdict,
    confidence: deriveConfidence(unknowns, evidence),
    isModified,
    revExVatCents: revExVat,
    netProfitCents: netProfit,
    peakCashOutCents: peakCashOut,
    primaryMetric: {
      unit: 'bps',
      direction: 'higher-better',
      valueBps: netMarginBps,
      valueTenthsMonth: null,
      floorVal: base.floorNetMarginBps,
      targetVal: base.targetNetMarginBps,
      uncertainUpperBoundOnly: false,
    },
    breakdown,
    cashflow,
    clauses,
    tradeEpc: {
      revExVatCents: revExVat,
      bomExVatCents: bomExVat,
      logisticsExVatCents: logisticsExVat,
      netVatCents: netVat,
      surchargeCents: surcharge,
      rawRebateCents: rawRebate,
      countedRebateCents: countedRebate,
      peakCashOutCents: peakCashOut,
      cashTrapDays,
      financingCents: financing,
      netProfitCents: netProfit,
      netMarginBps,
      noRebateMarginBps,
    },
  }
}

function billingFreqToCode(freq: SaasBillingFrequency): number {
  if (freq === 'annual') return 0
  if (freq === 'quarterly') return 1
  return 2
}

function codeToBillingFreq(code: number): SaasBillingFrequency {
  if (code === 0) return 'annual'
  if (code === 1) return 'quarterly'
  return 'monthly'
}

function evalRecurringSaas(
  base: RecurringSaasInput,
  patch: DealLeverPatch,
  unknowns: readonly DealUnknown[],
  evidence: readonly DealEvidenceRef[],
  overlay?: DealBlueprintOverlayItem,
): DealEvaluationResult {
  assertSafeInt(base.seats, 'seats', { min: 1, max: 10_000_000 })
  assertSafeInt(base.listAnnualPriceCents, 'listAnnualPriceCents', { min: 1, max: MAX_MONEY_CENTS })
  assertSafeInt(base.discountBps, 'discountBps', { min: 0, max: 9500 })
  assertSafeInt(base.contractYears, 'contractYears', { min: 1, max: 10 })
  assertBoolean(base.renewalLocked, 'renewalLocked')
  assertSafeInt(base.onboardingFeeCents, 'onboardingFeeCents', { min: 0, max: MAX_MONEY_CENTS })
  assertSafeInt(base.onboardingCostCents, 'onboardingCostCents', { min: 0, max: MAX_MONEY_CENTS })
  assertSafeInt(base.cacCents, 'cacCents', { min: 0, max: MAX_MONEY_CENTS })
  assertSafeInt(base.variableCloudOpsBps, 'variableCloudOpsBps', { min: 0, max: 9500 })
  assertSafeInt(base.vatRateBps, 'vatRateBps', BPS_0_5000)
  assertSafeInt(base.surchargeRateBps, 'surchargeRateBps', { min: 0, max: 3000 })
  assertSafeInt(base.annualCapitalRateBps, 'annualCapitalRateBps', BPS_0_5000)
  assertSafeInt(base.maxPaybackMonthsTenths, 'maxPaybackMonthsTenths', { min: 1, max: 600 })
  assertSafeInt(base.targetPaybackMonthsTenths, 'targetPaybackMonthsTenths', { min: 1, max: 600 })
  assertSafeInt(base.floorMarginBps, 'floorMarginBps', BPS_MARGIN)
  assertSafeInt(base.targetMarginBps, 'targetMarginBps', BPS_MARGIN)
  if (base.floorMarginBps > base.targetMarginBps) {
    throw new Error('threshold invariant failed (recurring-saas): floorMarginBps must be <= targetMarginBps')
  }
  if (base.targetPaybackMonthsTenths > base.maxPaybackMonthsTenths) {
    throw new Error('threshold invariant failed (recurring-saas): targetPaybackMonthsTenths must be <= maxPaybackMonthsTenths')
  }
  if (base.billingFrequency !== 'annual' && base.billingFrequency !== 'quarterly' && base.billingFrequency !== 'monthly') {
    throw new Error('billingFrequency 必须是 annual | quarterly | monthly')
  }

  const discountBps = typeof patch.discountBps === 'number' && Number.isFinite(patch.discountBps)
    ? clampInt(patch.discountBps, 0, 9500)
    : base.discountBps
  const contractYears = typeof patch.contractYears === 'number' && Number.isFinite(patch.contractYears)
    ? clampInt(patch.contractYears, 1, 10)
    : base.contractYears
  const onboardingFeeCents = typeof patch.onboardingFeeCents === 'number' && Number.isFinite(patch.onboardingFeeCents)
    ? clampInt(patch.onboardingFeeCents, 0, MAX_MONEY_CENTS)
    : base.onboardingFeeCents
  const renewalLocked = typeof patch.renewalLocked === 'number'
    ? patch.renewalLocked === 1
    : base.renewalLocked
  const billingFrequency = typeof patch.billingFrequency === 'number'
    ? codeToBillingFreq(clampInt(patch.billingFrequency, 0, 2))
    : base.billingFrequency

  const isModified = discountBps !== base.discountBps
    || contractYears !== base.contractYears
    || onboardingFeeCents !== base.onboardingFeeCents
    || renewalLocked !== base.renewalLocked
    || billingFrequency !== base.billingFrequency

  const annualListGross = BigInt(base.seats) * BigInt(base.listAnnualPriceCents)
  const annualNetGross = mulDivRoundBig(annualListGross, BigInt(10000 - discountBps), 10000n)
  const { exVatCents: acvExVat, vatCents: acvVat } = stripVatBig(annualNetGross, BigInt(base.vatRateBps))
  const { exVatCents: onboardExVat, vatCents: onboardVat } = stripVatBig(BigInt(onboardingFeeCents), BigInt(base.vatRateBps))

  const acvVarCost = mulDivRoundBig(acvExVat, BigInt(base.variableCloudOpsBps), 10000n)
  const acvSurcharge = vatSurchargeBig(acvVat, BigInt(base.surchargeRateBps))
  const onboardSurcharge = vatSurchargeBig(onboardVat, BigInt(base.surchargeRateBps))
  const annualNetContrib = acvExVat - acvVarCost - acvSurcharge
  const monthlyGrossContrib = roundedDivBig(annualNetContrib, 12n)

  const upfrontTotalCost = BigInt(base.onboardingCostCents) + BigInt(base.cacCents)
  const upfrontBurdenRaw = upfrontTotalCost + onboardSurcharge - onboardExVat
  const effectiveYears = renewalLocked ? contractYears : 1
  const effYBig = BigInt(effectiveYears)
  const lockedRev = acvExVat * effYBig + onboardExVat
  const lockedVarCost = acvVarCost * effYBig
  const lockedSurcharge = acvSurcharge * effYBig + onboardSurcharge
  const discountAlertBps = resolveAlertThreshold(
    overlay?.alertThresholds?.discountAlertBps,
    KERNEL_ALERT_DEFAULTS.discountAlertBps,
    0,
    9500,
  )
  const adj = computeOverlayAdjusters(overlay?.costAdjusters, {
    revExVatCents: lockedRev,
    quoteGrossCents: annualNetGross * effYBig + BigInt(onboardingFeeCents),
    directCostCents: upfrontTotalCost + lockedVarCost,
    bomExVatCents: upfrontTotalCost + lockedVarCost,
  })
  const effUpfrontBurdenRaw = upfrontBurdenRaw + adj.fixedCentsCost
  const upfrontBurden = effUpfrontBurdenRaw > 0n ? effUpfrontBurdenRaw : 0n
  const effAnnualNetContrib = adj.rateCost === 0n ? annualNetContrib : annualNetContrib - roundedDivBig(adj.rateCost, effYBig)
  const effMonthlyGrossContrib = adj.rateCost === 0n ? monthlyGrossContrib : roundedDivBig(effAnnualNetContrib, 12n)
  // BUG-252: zero upfront burden with non-negative annual net contribution recovers at T+0 (0n).
  const paybackTenths = upfrontBurden === 0n
    ? (effAnnualNetContrib >= 0n ? 0n : null)
    : (effMonthlyGrossContrib > 0n ? ceilDivBig(upfrontBurden * 10n, effMonthlyGrossContrib) : null)

  // Real cashflow milestones by billingFrequency (strictly unique labels, zero duplicate M12!)
  const periodsPerYear = billingFrequency === 'annual' ? 1n : billingFrequency === 'quarterly' ? 4n : 12n
  const initialBillIn = roundedDivBig(annualNetGross, periodsPerYear)
  const m0Net = initialBillIn + BigInt(onboardingFeeCents) - upfrontTotalCost
  const y1EndBeforeFinancing = (acvExVat - acvVarCost - acvSurcharge) + onboardExVat - onboardSurcharge - upfrontTotalCost
  // Include later renewal years when annual net contribution is negative so the reported
  // peak covers the entire locked contract cashflow trough (not only year 1).
  const multiYearEndBeforeFinancing = effectiveYears >= 2 && annualNetContrib < 0n
    ? y1EndBeforeFinancing + BigInt(effectiveYears - 1) * annualNetContrib
    : y1EndBeforeFinancing
  // The real contract cash trough is the lower of M0 and end-of-horizon, not M0 alone:
  // annual prepay can cover the upfront cost and still dip by M12+ (variable ops + VAT surcharge).
  const financingDays = billingFrequency === 'annual' ? 90n : 180n
  // Financing is itself paid inside the locked term, so solve peak = max(-m0Net, -multiYearEndBeforeFinancing + financing(peak)) analytically.
  const preFinMultiYearEnd = multiYearEndBeforeFinancing - adj.totalAdjusterCost
  const { peakCashOut: baseYear1PeakOut, financing } = solveLinearFinancingFixedPoint(
    preFinMultiYearEnd < 0n ? -preFinMultiYearEnd : 0n,
    m0Net < 0n ? -m0Net : 0n,
    BigInt(base.annualCapitalRateBps),
    financingDays,
  )

  const lockedProfit = lockedRev - lockedVarCost - lockedSurcharge - upfrontTotalCost - financing - adj.totalAdjusterCost
  const lockedMarginBps = marginBpsBig(lockedProfit, lockedRev)

  const y1EndCum = y1EndBeforeFinancing - adj.totalAdjusterCost - financing
  const m6Delta = roundedDivBig(y1EndCum - m0Net, 2n)
  const m6Cum = m0Net + m6Delta
  const cashflow: CashflowMilestone[] = [
    { day: 0, dayLabel: 'M0', kind: 'upfront', deltaCents: m0Net, cumulativeCents: m0Net },
    { day: 180, dayLabel: 'M6', kind: 'midYear1', deltaCents: m6Delta, cumulativeCents: m6Cum },
    { day: 365, dayLabel: 'M12', kind: 'endYear1', deltaCents: y1EndCum - m6Cum, cumulativeCents: y1EndCum },
  ]
  if (effectiveYears >= 2) {
    const yrStep = acvExVat - acvVarCost - acvSurcharge
    let prevCum = y1EndCum
    for (let y = 2; y <= effectiveYears; y++) {
      const nextCum = y === effectiveYears ? lockedProfit : prevCum + yrStep
      cashflow.push({
        day: y * 365,
        dayLabel: `M${y * 12}`,
        kind: 'renewalYear',
        deltaCents: nextCum - prevCum,
        cumulativeCents: nextCum,
      })
      prevCum = nextCum
    }
  }
  const year1PeakOut = adjustFinalCashflowAndPeak(
    cashflow,
    0n,
    lockedProfit,
    baseYear1PeakOut,
  )

  let verdict: DealVerdict = '能接'
  if (
    paybackTenths === null
    || paybackTenths > BigInt(base.maxPaybackMonthsTenths)
    || lockedMarginBps === null
    || lockedMarginBps < BigInt(base.floorMarginBps)
  ) {
    verdict = '不能接'
  } else if (
    paybackTenths > BigInt(base.targetPaybackMonthsTenths)
    || lockedMarginBps < BigInt(base.targetMarginBps)
    || billingFrequency !== 'annual'
    || (!renewalLocked && contractYears > 1)
  ) {
    verdict = '有条件接'
  }

  const baseClauses: DealClause[] = []
  if (!renewalLocked && contractYears > 1) {
    baseClauses.push({ key: 'saas.lockMultiYear', severity: 'danger', params: { contractYears } })
  }
  if (upfrontBurden > 0n) {
    baseClauses.push({ key: 'saas.onboardingFee', severity: 'danger', params: { minFeeCents: Number(upfrontBurden) } })
  }
  if (billingFrequency !== 'annual') {
    baseClauses.push({ key: 'saas.annualPrepay', severity: 'warn', params: { billingFrequency: billingFreqToCode(billingFrequency) } })
  }
  if (discountBps > discountAlertBps) {
    baseClauses.push({ key: 'saas.discountCap', severity: 'warn', params: { discountBps } })
  }
  const metrics = new Map<string, number | boolean | string>()
  metrics.set('always', true)
  if (lockedMarginBps !== null) metrics.set('marginBps', Number(lockedMarginBps))
  metrics.set('discountBps', discountBps)
  metrics.set('renewalLocked', renewalLocked)
  metrics.set('contractYears', contractYears)
  const burdenNum = safeBigToNumber(upfrontBurden)
  if (burdenNum !== null) metrics.set('upfrontBurdenCents', burdenNum)
  metrics.set('isAnnualBilling', billingFrequency === 'annual')
  const clauses = applyOverlayClauses(baseClauses, overlay, metrics)
  if (verdict === '能接' && clauses.length > 0) verdict = '有条件接'

  const breakdown: BreakdownItem[] = [
    { key: 'upfrontCost', amountCents: upfrontTotalCost, shareBps: marginBpsBig(upfrontTotalCost, lockedRev), tone: 'warn' },
    { key: 'cloudOpsCost', amountCents: lockedVarCost, shareBps: marginBpsBig(lockedVarCost, lockedRev), tone: 'brand' },
    { key: 'taxAndFinancing', amountCents: lockedSurcharge + financing, shareBps: marginBpsBig(lockedSurcharge + financing, lockedRev), tone: 'neutral' },
    ...adjusterBreakdownItems(adj.deltas, lockedRev),
    { key: 'lockedProfit', amountCents: lockedProfit, shareBps: lockedMarginBps, tone: verdict === '能接' ? 'success' : verdict === '不能接' ? 'danger' : 'warn' },
  ]

  return {
    archetypeId: 'recurring-saas',
    verdict,
    confidence: deriveConfidence(unknowns, evidence),
    isModified,
    revExVatCents: lockedRev,
    netProfitCents: lockedProfit,
    peakCashOutCents: year1PeakOut,
    primaryMetric: {
      unit: 'tenths-month',
      direction: 'lower-better',
      valueBps: lockedMarginBps,
      valueTenthsMonth: paybackTenths,
      floorVal: base.maxPaybackMonthsTenths,
      targetVal: base.targetPaybackMonthsTenths,
      uncertainUpperBoundOnly: false,
    },
    breakdown,
    cashflow,
    clauses,
    recurringSaas: {
      acvExVatCents: acvExVat,
      onboardExVatCents: onboardExVat,
      monthlyGrossContribCents: effMonthlyGrossContrib,
      upfrontTotalCostCents: upfrontTotalCost,
      upfrontBurdenCents: upfrontBurden,
      paybackTenths,
      effectiveYears,
      lockedRevExVatCents: lockedRev,
      lockedVarCostCents: lockedVarCost,
      lockedSurchargeCents: lockedSurcharge,
      lockedProfitCents: lockedProfit,
      lockedMarginBps,
      year1PeakOutCents: year1PeakOut,
      financingCents: financing,
    },
  }
}

function evalTimeMaterial(
  base: TimeMaterialInput,
  patch: DealLeverPatch,
  unknowns: readonly DealUnknown[],
  evidence: readonly DealEvidenceRef[],
  overlay?: DealBlueprintOverlayItem,
): DealEvaluationResult {
  if (!Array.isArray(base.roles) || base.roles.length === 0) {
    throw new Error('roles 至少包含 1 类角色')
  }
  const baseScaleBps = assertSafeInt(base.scaleBps ?? 10000, 'scaleBps', { min: 1000, max: 50000 })
  assertSafeInt(base.discountBps, 'discountBps', { min: 0, max: 9500 })
  assertSafeInt(base.idleRateBps, 'idleRateBps', { min: 0, max: 5000 })
  assertSafeInt(base.billingCycleDays, 'billingCycleDays', { min: 0, max: 365 })
  assertSafeInt(base.vatRateBps, 'vatRateBps', BPS_0_5000)
  assertSafeInt(base.surchargeRateBps, 'surchargeRateBps', { min: 0, max: 3000 })
  assertSafeInt(base.annualCapitalRateBps, 'annualCapitalRateBps', BPS_0_5000)
  assertBoolean(base.overtimeCappedFree, 'overtimeCappedFree')
  assertSafeInt(base.floorMarginBps, 'floorMarginBps', BPS_MARGIN)
  assertSafeInt(base.targetMarginBps, 'targetMarginBps', BPS_MARGIN)

  let rawPersonMonths = 0n
  let rawGrossBillable = 0n
  let rawDirectPayroll = 0n
  let maxMonths = 0
  const rawMonthlyPayroll = new Map<number, bigint>()
  for (let i = 0; i < base.roles.length; i++) {
    const r = base.roles[i]
    const count = assertSafeInt(r.count, `roles[${i}].count`, { min: 1, max: 10_000 })
    const months = assertSafeInt(r.months, `roles[${i}].months`, { min: 1, max: 120 })
    const rate = assertSafeInt(r.monthlyRateCents, `roles[${i}].monthlyRateCents`, { min: 1, max: MAX_MONEY_CENTS })
    const cost = assertSafeInt(r.monthlyCostCents, `roles[${i}].monthlyCostCents`, { min: 0, max: MAX_MONEY_CENTS })
    const pm = BigInt(count) * BigInt(months)
    rawPersonMonths += pm
    rawGrossBillable += pm * BigInt(rate)
    rawDirectPayroll += pm * BigInt(cost)
    if (months > maxMonths) maxMonths = months
    const monthlyPayroll = BigInt(count) * BigInt(cost)
    for (let m = 1; m <= months; m++) {
      rawMonthlyPayroll.set(m, (rawMonthlyPayroll.get(m) ?? 0n) + monthlyPayroll)
    }
  }

  const scaleBps = typeof patch.scaleBps === 'number' && Number.isFinite(patch.scaleBps)
    ? clampInt(patch.scaleBps, 1000, 50000)
    : baseScaleBps
  const discountBps = typeof patch.discountBps === 'number' && Number.isFinite(patch.discountBps)
    ? clampInt(patch.discountBps, 0, 9500)
    : base.discountBps
  const idleRateBps = typeof patch.idleRateBps === 'number' && Number.isFinite(patch.idleRateBps)
    ? clampInt(patch.idleRateBps, 0, 5000)
    : base.idleRateBps
  const billingCycleDays = typeof patch.billingCycleDays === 'number' && Number.isFinite(patch.billingCycleDays)
    ? clampInt(patch.billingCycleDays, 0, 365)
    : base.billingCycleDays
  const overtimeCappedFree = typeof patch.overtimeCappedFree === 'number'
    ? patch.overtimeCappedFree === 1
    : base.overtimeCappedFree

  const isModified = scaleBps !== baseScaleBps
    || discountBps !== base.discountBps
    || idleRateBps !== base.idleRateBps
    || billingCycleDays !== base.billingCycleDays
    || overtimeCappedFree !== base.overtimeCappedFree

  const totalPersonMonthsHundredths = mulDivRoundBig(rawPersonMonths * 100n, BigInt(scaleBps), 10000n)
  const scaledGross = mulDivRoundBig(rawGrossBillable, BigInt(scaleBps), 10000n)
  const directPayroll = mulDivRoundBig(rawDirectPayroll, BigInt(scaleBps), 10000n)

  const discountedGross = mulDivRoundBig(scaledGross, BigInt(10000 - discountBps), 10000n)
  const { exVatCents: revExVat, vatCents: vat } = stripVatBig(discountedGross, BigInt(base.vatRateBps))
  const surcharge = vatSurchargeBig(vat, BigInt(base.surchargeRateBps))
  // Consistent bench/idle gross-up: idle/(1-idle), matching OEM scrap gross-up
  const idleLeak = idleRateBps > 0
    ? roundedDivBig(directPayroll * BigInt(idleRateBps), BigInt(10000 - idleRateBps))
    : 0n
  const totalPayrollCash = directPayroll + idleLeak
  // Peak working capital = payroll actually due inside the first billing cycle. Roles may
  // have different durations, so neither totalPayroll/maxMonths nor one month's payroll is valid.
  // Equal-duration contracts keep the established average-month formula (identical values).
  const uniformMonths = base.roles.every((r) => r.months === maxMonths)
  let peakCashOut: bigint
  if (uniformMonths) {
    const monthlyCashOut = roundedDivBig(totalPayrollCash, BigInt(Math.max(1, maxMonths)))
    const rawPeak = mulDivRoundBig(monthlyCashOut, BigInt(billingCycleDays), 30n)
    peakCashOut = rawPeak > totalPayrollCash ? totalPayrollCash : rawPeak
  } else {
    const fullCycleMonths = Math.floor(billingCycleDays / 30)
    const leftoverDays = billingCycleDays % 30
    let firstCycleRaw = 0n
    for (let m = 1; m <= fullCycleMonths && m <= maxMonths; m++) {
      firstCycleRaw += rawMonthlyPayroll.get(m) ?? 0n
    }
    if (leftoverDays > 0 && fullCycleMonths < maxMonths) {
      firstCycleRaw += mulDivRoundBig(rawMonthlyPayroll.get(fullCycleMonths + 1) ?? 0n, BigInt(leftoverDays), 30n)
    }
    const firstCycleDirect = mulDivRoundBig(firstCycleRaw, BigInt(scaleBps), 10000n)
    const firstCycleIdle = idleRateBps > 0
      ? roundedDivBig(firstCycleDirect * BigInt(idleRateBps), BigInt(10000 - idleRateBps))
      : 0n
    peakCashOut = firstCycleDirect + firstCycleIdle
  }
  const billingAlertDays = resolveAlertThreshold(
    overlay?.alertThresholds?.billingAlertDays,
    KERNEL_ALERT_DEFAULTS.billingAlertDays,
    0,
    365,
  )
  const adj = computeOverlayAdjusters(overlay?.costAdjusters, {
    revExVatCents: revExVat,
    quoteGrossCents: discountedGross,
    directCostCents: directPayroll,
    bomExVatCents: directPayroll,
  })
  // A loss-making contract's final settlement can be its lowest point: solve the fixed point on the
  // post-adjuster profit so peakCashOut and financing stay self-consistent (same as milestone-mfg).
  const preFinTmProfit = revExVat - totalPayrollCash - surcharge - adj.totalAdjusterCost
  const solvedTm = solveLinearFinancingFixedPoint(
    preFinTmProfit < 0n ? -preFinTmProfit : 0n,
    peakCashOut,
    BigInt(base.annualCapitalRateBps),
    BigInt(billingCycleDays),
  )
  const basePeakCashOut = solvedTm.peakCashOut
  const financing = solvedTm.financing
  const netProfit = preFinTmProfit - financing
  const marginBps = marginBpsBig(netProfit, revExVat)
  const blendedRateCents = totalPersonMonthsHundredths > 0n
    ? roundedDivBig(discountedGross * 100n, totalPersonMonthsHundredths)
    : 0n

  const cashflow: CashflowMilestone[] = maxMonths <= 1
    ? [
        { day: billingCycleDays, dayLabel: `T+${billingCycleDays}d`, kind: 'firstSettlementPeak', deltaCents: -basePeakCashOut, cumulativeCents: -basePeakCashOut },
        { day: 30 + billingCycleDays, dayLabel: `M1+${billingCycleDays}d`, kind: 'finalSettlement', deltaCents: netProfit + basePeakCashOut, cumulativeCents: netProfit },
      ]
    : [
        { day: billingCycleDays, dayLabel: `T+${billingCycleDays}d`, kind: 'firstSettlementPeak', deltaCents: -basePeakCashOut, cumulativeCents: -basePeakCashOut },
        { day: Math.max(billingCycleDays + 15, Math.round(maxMonths * 15)), dayLabel: `M${Math.max(1, Math.floor(maxMonths / 2))}`, kind: 'steadyRun', deltaCents: basePeakCashOut + roundedDivBig(netProfit, 2n), cumulativeCents: roundedDivBig(netProfit, 2n) },
        { day: maxMonths * 30 + billingCycleDays, dayLabel: `M${maxMonths}+${billingCycleDays}d`, kind: 'finalSettlement', deltaCents: netProfit - roundedDivBig(netProfit, 2n), cumulativeCents: netProfit },
      ]
  peakCashOut = adjustFinalCashflowAndPeak(cashflow, 0n, netProfit, basePeakCashOut)

  let verdict: DealVerdict = '能接'
  if (marginBps === null || marginBps < BigInt(base.floorMarginBps)) {
    verdict = '不能接'
  } else if (marginBps < BigInt(base.targetMarginBps) || overtimeCappedFree) {
    verdict = '有条件接'
  }

  const baseClauses: DealClause[] = []
  if (overtimeCappedFree) {
    baseClauses.push({ key: 'tm.removeFreeCap', severity: 'danger' })
  }
  if (billingCycleDays > billingAlertDays) {
    baseClauses.push({ key: 'tm.monthlyTimesheet', severity: 'danger', params: { billingCycleDays } })
  } else {
    baseClauses.push({ key: 'tm.monthlyTimesheet', severity: 'warn', params: { billingCycleDays } })
  }
  baseClauses.push({ key: 'tm.handoverBuffer', severity: 'warn', params: { idleRateBps } })
  const metrics = new Map<string, number | boolean | string>()
  metrics.set('always', true)
  if (marginBps !== null) metrics.set('marginBps', Number(marginBps))
  metrics.set('billingCycleDays', billingCycleDays)
  metrics.set('overtimeCappedFree', overtimeCappedFree)
  metrics.set('idleRateBps', idleRateBps)
  const clauses = applyOverlayClauses(baseClauses, overlay, metrics)
  if (verdict === '能接' && clauses.length > 0) verdict = '有条件接'

  const breakdown: BreakdownItem[] = [
    { key: 'directPayroll', amountCents: directPayroll, shareBps: marginBpsBig(directPayroll, revExVat), tone: 'brand' },
    { key: 'idleLeak', amountCents: idleLeak, shareBps: marginBpsBig(idleLeak, revExVat), tone: 'warn' },
    { key: 'taxAndFinancing', amountCents: surcharge + financing, shareBps: marginBpsBig(surcharge + financing, revExVat), tone: 'neutral' },
    ...adjusterBreakdownItems(adj.deltas, revExVat),
    { key: 'netProfit', amountCents: netProfit, shareBps: marginBps, tone: verdict === '能接' ? 'success' : verdict === '不能接' ? 'danger' : 'warn' },
  ]

  return {
    archetypeId: 'time-material',
    verdict,
    confidence: deriveConfidence(unknowns, evidence),
    isModified,
    revExVatCents: revExVat,
    netProfitCents: netProfit,
    peakCashOutCents: peakCashOut,
    primaryMetric: {
      unit: 'bps',
      direction: 'higher-better',
      valueBps: marginBps,
      valueTenthsMonth: null,
      floorVal: base.floorMarginBps,
      targetVal: base.targetMarginBps,
      uncertainUpperBoundOnly: false,
    },
    breakdown,
    cashflow,
    clauses,
    timeMaterial: {
      totalPersonMonthsHundredths,
      discountedGrossCents: discountedGross,
      revExVatCents: revExVat,
      directPayrollCents: directPayroll,
      idleLeakCents: idleLeak,
      surchargeCents: surcharge,
      financingCents: financing,
      netProfitCents: netProfit,
      marginBps,
      blendedRateCents,
    },
  }
}

function evalMilestoneMfg(
  base: MilestoneMfgInput,
  patch: DealLeverPatch,
  unknowns: readonly DealUnknown[],
  evidence: readonly DealEvidenceRef[],
  overlay?: DealBlueprintOverlayItem,
): DealEvaluationResult {
  assertSafeInt(base.orderQty, 'orderQty', { min: 1, max: 100_000_000 })
  assertSafeInt(base.unitPriceCents, 'unitPriceCents', { min: 1, max: MAX_MONEY_CENTS })
  assertSafeInt(base.unitMaterialProcessCostCents, 'unitMaterialProcessCostCents', { min: 0, max: MAX_MONEY_CENTS })
  assertSafeInt(base.scrapRateBps, 'scrapRateBps', { min: 0, max: 9500 })
  assertSafeInt(base.nreCostCents, 'nreCostCents', { min: 0, max: MAX_MONEY_CENTS })
  assertSafeInt(base.customerNreShareBps, 'customerNreShareBps', BPS_0_10000)
  assertSafeInt(base.vatRateBps, 'vatRateBps', BPS_0_5000)
  assertSafeInt(base.surchargeRateBps, 'surchargeRateBps', { min: 0, max: 3000 })
  assertSafeInt(base.customerAdvanceBps, 'customerAdvanceBps', BPS_0_10000)
  assertSafeInt(base.prepayMaterialDays, 'prepayMaterialDays', { min: 0, max: 365 })
  assertSafeInt(base.annualCapitalRateBps, 'annualCapitalRateBps', BPS_0_5000)
  assertBoolean(base.moqBindingClause, 'moqBindingClause')
  assertSafeInt(base.floorMarginBps, 'floorMarginBps', BPS_MARGIN)
  assertSafeInt(base.targetMarginBps, 'targetMarginBps', BPS_MARGIN)

  const orderQty = typeof patch.orderQty === 'number' && Number.isFinite(patch.orderQty)
    ? clampInt(patch.orderQty, 1, 100_000_000)
    : base.orderQty
  const unitPriceCents = typeof patch.unitPriceCents === 'number' && Number.isFinite(patch.unitPriceCents)
    ? clampInt(patch.unitPriceCents, 1, MAX_MONEY_CENTS)
    : base.unitPriceCents
  const customerNreShareBps = typeof patch.customerNreShareBps === 'number' && Number.isFinite(patch.customerNreShareBps)
    ? clampInt(patch.customerNreShareBps, 0, 10000)
    : base.customerNreShareBps
  const scrapRateBps = typeof patch.scrapRateBps === 'number' && Number.isFinite(patch.scrapRateBps)
    ? clampInt(patch.scrapRateBps, 0, 9500)
    : base.scrapRateBps
  const moqBindingClause = typeof patch.moqBindingClause === 'number'
    ? patch.moqBindingClause === 1
    : base.moqBindingClause

  const isModified = orderQty !== base.orderQty
    || unitPriceCents !== base.unitPriceCents
    || customerNreShareBps !== base.customerNreShareBps
    || scrapRateBps !== base.scrapRateBps
    || moqBindingClause !== base.moqBindingClause

  const unitPrice = BigInt(unitPriceCents)
  const effUnitCost = roundedDivBig(BigInt(base.unitMaterialProcessCostCents) * 10000n, BigInt(10000 - scrapRateBps))

  // Consistent ex-VAT NRE basis: 100% customer share = 0 unrecovered NRE
  const nreCost = BigInt(base.nreCostCents)
  const customerNreExVat = mulDivRoundBig(nreCost, BigInt(customerNreShareBps), 10000n)
  const customerNreGross = mulDivRoundBig(customerNreExVat, BigInt(10000 + base.vatRateBps), 10000n)
  const nreSurcharge = vatSurchargeBig(customerNreGross - customerNreExVat, BigInt(base.surchargeRateBps))
  const unrecoveredNre = nreCost - customerNreExVat

  // Financing is charged on the order-level cash trough, not on per-bucket shortfalls:
  // the customer advance is one percentage of the whole order, so a unit-bucket
  // surplus must offset an NRE-bucket gap (and vice versa).
  const qtyBig = BigInt(orderQty)
  const grossOrder = unitPrice * qtyBig + customerNreGross
  const totalAdv = mulDivRoundBig(grossOrder, BigInt(base.customerAdvanceBps), 10000n)
  const totalBatchCost = effUnitCost * qtyBig
  const totalOutflow = nreCost + totalBatchCost
  // Round VAT and surcharge once on the whole-order invoice, not per unit then × qty.
  const { exVatCents: orderRevExVat, vatCents: orderVat } = stripVatBig(unitPrice * qtyBig, BigInt(base.vatRateBps))
  const orderSurcharge = vatSurchargeBig(orderVat, BigInt(base.surchargeRateBps))
  const minMfgPeak = totalOutflow > totalAdv ? totalOutflow - totalAdv : 0n
  const totalRevExVat = orderRevExVat + customerNreExVat
  const baseMfgProfit = totalRevExVat - totalBatchCost - orderSurcharge - nreCost - nreSurcharge
  const scrapAlertBps = resolveAlertThreshold(
    overlay?.alertThresholds?.scrapAlertBps,
    KERNEL_ALERT_DEFAULTS.scrapAlertBps,
    0,
    9500,
  )
  const adj = computeOverlayAdjusters(overlay?.costAdjusters, {
    revExVatCents: totalRevExVat,
    quoteGrossCents: grossOrder,
    directCostCents: totalBatchCost,
    bomExVatCents: totalBatchCost,
  })
  // A loss-making settlement (including active cost/credit adjusters) can be the cashflow trough;
  // solve exact fixed point analytically on post-adjuster pre-financing profit so main-path and profitAtQty match.
  const preFinProfit = baseMfgProfit - adj.totalAdjusterCost
  const solvedMfg = solveLinearFinancingFixedPoint(
    preFinProfit < 0n ? -preFinProfit : 0n,
    minMfgPeak,
    BigInt(base.annualCapitalRateBps),
    BigInt(base.prepayMaterialDays),
  )
  const basePeakCashOut = solvedMfg.peakCashOut
  const totalFinancing = solvedMfg.financing
  const totalProfit = preFinProfit - totalFinancing
  const marginBps = marginBpsBig(totalProfit, totalRevExVat)

  // Per-unit fields are presentation allocations of the whole-order amounts (never the rounding basis).
  const unitRevExVat = qtyBig > 0n ? roundedDivBig(orderRevExVat, qtyBig) : 0n
  const unitSurcharge = qtyBig > 0n ? roundedDivBig(orderSurcharge, qtyBig) : 0n
  // Report a per-unit allocation of the order-level financing for the existing breakdown fields.
  const unitFinancing = qtyBig > 0n ? totalFinancing / qtyBig : 0n
  const fixedFinancing = totalFinancing - unitFinancing * qtyBig
  const fixedBurden = unrecoveredNre + nreSurcharge + fixedFinancing
  const unitNetContrib = unitRevExVat - effUnitCost - unitSurcharge - unitFinancing

  // Break-even quantity is a property of the unit economics (independent of the order's own
  // qty): the smallest q whose order-level profit (including fixed-point financing & adjusters) is >= 0.
  const profitAtQty = (q: bigint): bigint => {
    const gross = unitPrice * q + customerNreGross
    const adv = mulDivRoundBig(gross, BigInt(base.customerAdvanceBps), 10000n)
    const batch = effUnitCost * q
    const minPeak = nreCost + batch > adv ? nreCost + batch - adv : 0n
    const { exVatCents: revAtQty, vatCents: vatAtQty } = stripVatBig(unitPrice * q, BigInt(base.vatRateBps))
    const surchargeAtQty = vatSurchargeBig(vatAtQty, BigInt(base.surchargeRateBps))
    const revTotalAtQty = revAtQty + customerNreExVat
    const adjAtQty = adj.deltas.length > 0
      ? computeOverlayAdjusters(overlay?.costAdjusters, {
        revExVatCents: revTotalAtQty,
        quoteGrossCents: gross,
        directCostCents: batch,
        bomExVatCents: batch,
      }).totalAdjusterCost
      : 0n
    const preFinAtQty = revTotalAtQty - batch - surchargeAtQty - nreCost - nreSurcharge - adjAtQty
    const solvedAtQty = solveLinearFinancingFixedPoint(
      preFinAtQty < 0n ? -preFinAtQty : 0n,
      minPeak,
      BigInt(base.annualCapitalRateBps),
      BigInt(base.prepayMaterialDays),
    )
    return preFinAtQty - solvedAtQty.financing
  }
  const MAX_QTY = 100_000_000n
  let breakEvenQty: bigint | null
  // Unit-losing deals can turn profitable at q=0 only because of a fixed credit; check MAX_QTY first
  // so a shrinking-with-qty deal never falsely reports breakEvenQty=0n.
  if (profitAtQty(MAX_QTY) < 0n) {
    breakEvenQty = null
  } else if (profitAtQty(0n) >= 0n) {
    breakEvenQty = 0n
  } else if (profitAtQty(1n) >= 0n) {
    breakEvenQty = 1n
  } else {
    let lo = 1n
    let hi = MAX_QTY
    while (lo < hi) {
      const mid = (lo + hi) / 2n
      if (profitAtQty(mid) >= 0n) hi = mid
      else lo = mid + 1n
    }
    breakEvenQty = lo
  }

  const cashflow: CashflowMilestone[] = [
    { day: 0, dayLabel: 'T+0', kind: 'advance', deltaCents: totalAdv, cumulativeCents: totalAdv },
    { day: base.prepayMaterialDays, dayLabel: `T+${base.prepayMaterialDays}d`, kind: 'toolingAndMaterial', deltaCents: -(nreCost + totalBatchCost), cumulativeCents: totalAdv - nreCost - totalBatchCost },
    { day: base.prepayMaterialDays + 45, dayLabel: `T+${base.prepayMaterialDays + 45}d`, kind: 'batchDelivery', deltaCents: totalProfit - (totalAdv - nreCost - totalBatchCost), cumulativeCents: totalProfit },
  ]
  const peakCashOut = adjustFinalCashflowAndPeak(cashflow, 0n, totalProfit, basePeakCashOut)

  let verdict: DealVerdict = '能接'
  if (
    marginBps === null
    || marginBps < BigInt(base.floorMarginBps)
    || (breakEvenQty !== null && qtyBig < breakEvenQty)
    || breakEvenQty === null
  ) {
    verdict = '不能接'
  } else if (marginBps < BigInt(base.targetMarginBps) || !moqBindingClause) {
    verdict = '有条件接'
  }

  const baseClauses: DealClause[] = []
  if (!moqBindingClause) {
    baseClauses.push(breakEvenQty === null
      ? { key: 'mfg.bindMoqUnreachable', severity: 'danger', params: { orderQty } }
      : { key: 'mfg.bindMoq', severity: 'danger', params: { orderQty, breakEvenQty: Number(breakEvenQty) } })
  }
  if (unrecoveredNre > 0n) {
    baseClauses.push({ key: 'mfg.nreUpfront', severity: 'warn', params: { customerNreShareBps } })
  }
  if (scrapRateBps > scrapAlertBps) {
    baseClauses.push({ key: 'mfg.yieldStandard', severity: 'warn', params: { scrapRateBps } })
  }
  const metrics = new Map<string, number | boolean | string>()
  metrics.set('always', true)
  if (marginBps !== null) metrics.set('marginBps', Number(marginBps))
  metrics.set('scrapRateBps', scrapRateBps)
  metrics.set('moqBindingClause', moqBindingClause)
  const unrecoveredNum = safeBigToNumber(unrecoveredNre)
  if (unrecoveredNum !== null) metrics.set('unrecoveredNreCents', unrecoveredNum)
  const clauses = applyOverlayClauses(baseClauses, overlay, metrics)
  if (verdict === '能接' && clauses.length > 0) verdict = '有条件接'

  const breakdown: BreakdownItem[] = [
    { key: 'batchMaterial', amountCents: totalBatchCost, shareBps: marginBpsBig(totalBatchCost, totalRevExVat), tone: 'brand' },
    { key: 'nreCost', amountCents: nreCost, shareBps: marginBpsBig(nreCost, totalRevExVat), tone: 'warn' },
    { key: 'taxAndFinancing', amountCents: orderSurcharge + nreSurcharge + totalFinancing, shareBps: marginBpsBig(orderSurcharge + nreSurcharge + totalFinancing, totalRevExVat), tone: 'neutral' },
    ...adjusterBreakdownItems(adj.deltas, totalRevExVat),
    { key: 'netProfit', amountCents: totalProfit, shareBps: marginBps, tone: verdict === '能接' ? 'success' : verdict === '不能接' ? 'danger' : 'warn' },
  ]

  return {
    archetypeId: 'milestone-mfg',
    verdict,
    confidence: deriveConfidence(unknowns, evidence),
    isModified,
    revExVatCents: totalRevExVat,
    netProfitCents: totalProfit,
    peakCashOutCents: peakCashOut,
    primaryMetric: {
      unit: 'bps',
      direction: 'higher-better',
      valueBps: marginBps,
      valueTenthsMonth: null,
      floorVal: base.floorMarginBps,
      targetVal: base.targetMarginBps,
      uncertainUpperBoundOnly: false,
    },
    breakdown,
    cashflow,
    clauses,
    milestoneMfg: {
      orderQty,
      unitRevExVatCents: unitRevExVat,
      effUnitCostCents: effUnitCost,
      unitSurchargeCents: unitSurcharge,
      unitFinancingCents: unitFinancing,
      totalFinancingCents: totalFinancing,
      unitNetContribCents: unitNetContrib,
      unrecoveredNreCents: unrecoveredNre,
      fixedBurdenCents: fixedBurden,
      totalRevExVatCents: totalRevExVat,
      totalProfitCents: totalProfit,
      marginBps,
      breakEvenQty,
      peakCashOutCents: peakCashOut,
    },
  }
}

function evalGeneralFallback(
  base: GeneralFallbackInput,
  patch: DealLeverPatch,
  unknowns: readonly DealUnknown[],
  evidence: readonly DealEvidenceRef[],
  overlay?: DealBlueprintOverlayItem,
): DealEvaluationResult {
  assertSafeInt(base.grossRevenueCents, 'grossRevenueCents', { min: 1, max: MAX_MONEY_CENTS })
  assertSafeInt(base.vatRateBps, 'vatRateBps', BPS_0_5000)
  assertSafeInt(base.surchargeRateBps, 'surchargeRateBps', { min: 0, max: 3000 })
  assertSafeInt(base.annualCapitalRateBps, 'annualCapitalRateBps', BPS_0_5000)
  assertSafeInt(base.floorMarginBps, 'floorMarginBps', BPS_MARGIN)
  assertSafeInt(base.targetMarginBps, 'targetMarginBps', BPS_MARGIN)
  assertBoolean(base.hasCriticalCostUnknown, 'hasCriticalCostUnknown')
  if (base.knownFundingDays !== null) {
    assertSafeInt(base.knownFundingDays, 'knownFundingDays', { min: 0, max: 730 })
  }
  if (!Array.isArray(base.knownCosts)) {
    throw new Error('knownCosts 必须是数组')
  }

  const grossRevenueCents = typeof patch.grossRevenueCents === 'number' && Number.isFinite(patch.grossRevenueCents)
    ? clampInt(patch.grossRevenueCents, 1, MAX_MONEY_CENTS)
    : base.grossRevenueCents
  const stressReserveCents = typeof patch.stressReserveCents === 'number' && Number.isFinite(patch.stressReserveCents)
    ? BigInt(clampInt(patch.stressReserveCents, 0, MAX_MONEY_CENTS))
    : 0n
  const fundingDays = typeof patch.fundingDays === 'number' && Number.isFinite(patch.fundingDays)
    ? clampInt(patch.fundingDays, 0, 730)
    : base.knownFundingDays

  const isModified = grossRevenueCents !== base.grossRevenueCents
    || stressReserveCents !== 0n
    || fundingDays !== base.knownFundingDays

  const { exVatCents: revExVat, vatCents: outVat } = stripVatBig(BigInt(grossRevenueCents), BigInt(base.vatRateBps))
  const surcharge = vatSurchargeBig(outVat, BigInt(base.surchargeRateBps))

  let knownCostTotal = 0n
  const breakdown: BreakdownItem[] = []
  for (let i = 0; i < base.knownCosts.length; i++) {
    const c = base.knownCosts[i]
    const rawAmt = BigInt(assertSafeInt(c.amountCents, `knownCosts[${i}].amountCents`, { min: 0, max: MAX_MONEY_CENTS }))
    const amt = c.exVat === false ? stripVatBig(rawAmt, BigInt(base.vatRateBps)).exVatCents : rawAmt
    knownCostTotal += amt
    breakdown.push({
      key: `knownCost:${i}`,
      label: c.label,
      amountCents: amt,
      shareBps: marginBpsBig(amt, revExVat),
      tone: c.verified ? 'brand' : 'warn',
    })
  }

  const financing = fundingDays !== null && fundingDays > 0
    ? capitalCostBig(knownCostTotal, BigInt(base.annualCapitalRateBps), BigInt(fundingDays))
    : 0n

  // Anti-self-deception: critical cost unknowns include either explicit flag, an unknown
  // base funding horizon (a sandbox slider trial is NOT verified evidence), or any economic unknown.
  const hasEconomicUnknown = base.hasCriticalCostUnknown
    || base.knownFundingDays === null
    || fundingDays === null
    || unknowns.some((u) => u.impactsEconomics !== false)

  const adj = computeOverlayAdjusters(overlay?.costAdjusters, {
    revExVatCents: revExVat,
    quoteGrossCents: BigInt(grossRevenueCents),
    directCostCents: knownCostTotal,
    bomExVatCents: knownCostTotal,
  })
  // BUG-251: belowFloorEvenBeforeUnknowns must be derived BEFORE subtracting hypothetical stressReserveCents.
  const preStressProfit = revExVat - knownCostTotal - surcharge - financing - adj.totalAdjusterCost
  const preStressMarginBps = marginBpsBig(preStressProfit, revExVat)
  const belowFloorEvenBeforeUnknowns = preStressMarginBps === null
    || preStressMarginBps < BigInt(base.floorMarginBps)

  const upperBoundProfit = preStressProfit - stressReserveCents
  const upperBoundMarginBps = marginBpsBig(upperBoundProfit, revExVat)

  let verdict: DealVerdict
  if (belowFloorEvenBeforeUnknowns) {
    // Even if all unknown costs were zero, known costs already breach the floor -> honestly 不能接
    verdict = '不能接'
  } else if (hasEconomicUnknown) {
    // CRITICAL ANTI-SELF-DECEPTION LAW: stress reserve slider NEVER upgrades 待核实 to 有条件接/能接,
    // and never flips 待核实 into belowFloorEvenBeforeUnknowns / 不能接!
    verdict = '待核实'
  } else if (upperBoundMarginBps === null || upperBoundMarginBps < BigInt(base.floorMarginBps)) {
    verdict = '不能接'
  } else if (upperBoundMarginBps < BigInt(base.targetMarginBps)) {
    verdict = '有条件接'
  } else {
    verdict = '能接'
  }

  if (stressReserveCents > 0n) {
    breakdown.push({
      key: 'stressReserve',
      amountCents: stressReserveCents,
      shareBps: marginBpsBig(stressReserveCents, revExVat),
      tone: 'warn',
    })
  }
  breakdown.push(
    { key: 'taxAndFinancing', amountCents: surcharge + financing, shareBps: marginBpsBig(surcharge + financing, revExVat), tone: 'neutral' },
    ...adjusterBreakdownItems(adj.deltas, revExVat),
    {
      key: hasEconomicUnknown ? 'upperBoundProfit' : 'netProfit',
      amountCents: upperBoundProfit,
      shareBps: upperBoundMarginBps,
      tone: verdict === '不能接' ? 'danger' : hasEconomicUnknown ? 'warn' : verdict === '能接' ? 'success' : 'warn',
    },
  )

  const cashflow: CashflowMilestone[] = [
    { day: 0, dayLabel: 'T+0', kind: 'knownOutflow', deltaCents: -knownCostTotal, cumulativeCents: -knownCostTotal },
    { day: fundingDays ?? 60, dayLabel: fundingDays !== null ? `T+${fundingDays}d` : 'T+?', kind: 'settlement', deltaCents: upperBoundProfit + knownCostTotal, cumulativeCents: upperBoundProfit },
  ]

  // Universal clauses (zero vertical-specific livestream/ecommerce hardcoding)
  const baseClauses: DealClause[] = [
    { key: 'general.fundingCap', severity: 'danger' },
    { key: 'general.reconciliationBasis', severity: 'danger' },
    { key: 'general.stopLossExit', severity: 'warn' },
  ]
  const metrics = new Map<string, number | boolean | string>()
  metrics.set('always', true)
  if (upperBoundMarginBps !== null) metrics.set('marginBps', Number(upperBoundMarginBps))
  if (fundingDays !== null) metrics.set('fundingDays', fundingDays)
  const clauses = applyOverlayClauses(baseClauses, overlay, metrics)
  if (verdict === '能接' && clauses.length > 0) verdict = '有条件接'

  return {
    archetypeId: 'general-fallback',
    verdict,
    confidence: deriveConfidence(unknowns, evidence, hasEconomicUnknown),
    isModified,
    revExVatCents: revExVat,
    netProfitCents: upperBoundProfit,
    peakCashOutCents: upperBoundProfit < 0n && -upperBoundProfit > knownCostTotal ? -upperBoundProfit : knownCostTotal,
    primaryMetric: {
      unit: 'bps',
      direction: 'higher-better',
      valueBps: upperBoundMarginBps,
      valueTenthsMonth: null,
      floorVal: base.floorMarginBps,
      targetVal: base.targetMarginBps,
      uncertainUpperBoundOnly: hasEconomicUnknown,
    },
    breakdown,
    cashflow,
    clauses,
    generalFallback: {
      revExVatCents: revExVat,
      surchargeCents: surcharge,
      knownCostTotalCents: knownCostTotal,
      stressReserveCents,
      financingCents: financing,
      upperBoundProfitCents: upperBoundProfit,
      upperBoundMarginBps,
      uncertainUpperBoundOnly: hasEconomicUnknown,
      belowFloorEvenBeforeUnknowns,
    },
  }
}

function applyPriceDeltaToSubPackage(sub: CompositeSubPackageInput, priceDeltaBps: number, costDeltaBps: number): CompositeSubPackageInput {
  if (priceDeltaBps === 0 && costDeltaBps === 0) return sub
  const scalePrice = (v: number) => {
    const scaled = mulDivRoundBig(BigInt(v), BigInt(10000 + priceDeltaBps), 10000n)
    if (scaled < 1n) return 1
    if (scaled > BigInt(MAX_MONEY_CENTS)) return MAX_MONEY_CENTS
    return Number(scaled)
  }
  const scaleCost = (v: number) => {
    const scaled = mulDivRoundBig(BigInt(v), BigInt(10000 + costDeltaBps), 10000n)
    if (scaled < 0n) return 0
    if (scaled > BigInt(MAX_MONEY_CENTS)) return MAX_MONEY_CENTS
    return Number(scaled)
  }

  if (sub.archetypeId === 'fixed-delivery' && sub.fixedDelivery) {
    const q = sub.fixedDelivery.quoteInput
    return {
      ...sub,
      fixedDelivery: {
        ...sub.fixedDelivery,
        quoteInput: {
          ...q,
          quoteAmountCents: scalePrice(q.quoteAmountCents),
          directCostCents: scaleCost(q.directCostCents),
          personDaysHundredths: clampInt(Number(mulDivRoundBig(BigInt(q.personDaysHundredths), BigInt(10000 + costDeltaBps), 10000n)), 0, SANDBOX_INPUT_BOUNDS.personDaysMax * 100),
        },
      },
    }
  }
  if (sub.archetypeId === 'trade-epc' && sub.tradeEpc) {
    return {
      ...sub,
      tradeEpc: {
        ...sub.tradeEpc,
        quoteAmountCents: scalePrice(sub.tradeEpc.quoteAmountCents),
        bomCostCents: scaleCost(sub.tradeEpc.bomCostCents),
      },
    }
  }
  if (sub.archetypeId === 'recurring-saas' && sub.recurringSaas) {
    return {
      ...sub,
      recurringSaas: {
        ...sub.recurringSaas,
        listAnnualPriceCents: scalePrice(sub.recurringSaas.listAnnualPriceCents),
        onboardingCostCents: scaleCost(sub.recurringSaas.onboardingCostCents),
      },
    }
  }
  if (sub.archetypeId === 'time-material' && sub.timeMaterial) {
    return {
      ...sub,
      timeMaterial: {
        ...sub.timeMaterial,
        roles: sub.timeMaterial.roles.map((r) => ({
          ...r,
          monthlyRateCents: scalePrice(r.monthlyRateCents),
          monthlyCostCents: scaleCost(r.monthlyCostCents),
        })),
      },
    }
  }
  if (sub.archetypeId === 'milestone-mfg' && sub.milestoneMfg) {
    return {
      ...sub,
      milestoneMfg: {
        ...sub.milestoneMfg,
        unitPriceCents: scalePrice(sub.milestoneMfg.unitPriceCents),
        unitMaterialProcessCostCents: scaleCost(sub.milestoneMfg.unitMaterialProcessCostCents),
      },
    }
  }
  if (sub.archetypeId === 'general-fallback' && sub.generalFallback) {
    return {
      ...sub,
      generalFallback: {
        ...sub.generalFallback,
        grossRevenueCents: scalePrice(sub.generalFallback.grossRevenueCents),
        knownCosts: sub.generalFallback.knownCosts.map((c) => ({ ...c, amountCents: scaleCost(c.amountCents) })),
      },
    }
  }
  return sub
}

function lookupChildOverlay(
  childOverlays: Readonly<Partial<Record<LeafArchetypeId, DealBlueprintOverlayItem>>> | undefined,
  archetypeId: LeafArchetypeId,
): DealBlueprintOverlayItem | undefined {
  if (!childOverlays) return undefined
  switch (archetypeId) {
    case 'fixed-delivery': return childOverlays['fixed-delivery']
    case 'trade-epc': return childOverlays['trade-epc']
    case 'recurring-saas': return childOverlays['recurring-saas']
    case 'time-material': return childOverlays['time-material']
    case 'milestone-mfg': return childOverlays['milestone-mfg']
    case 'general-fallback': return childOverlays['general-fallback']
    default: return undefined
  }
}

export type DealCustomKernelFn = (input: DealAnalyzeInput, patch: DealLeverPatch, overlay?: DealBlueprintOverlay) => DealEvaluationResult

function evalLeafSubPackage(
  sub: CompositeSubPackageInput,
  childOverlay?: DealBlueprintOverlayItem,
  customKernel?: DealCustomKernelFn,
  onFallback?: (reason: string) => void,
): DealEvaluationResult {
  const leafInput: DealAnalyzeInput = {
    archetypeId: sub.archetypeId,
    dealId: sub.id,
    title: sub.label,
    customer: '',
    asOf: '',
    fixedDelivery: sub.fixedDelivery,
    tradeEpc: sub.tradeEpc,
    recurringSaas: sub.recurringSaas,
    timeMaterial: sub.timeMaterial,
    milestoneMfg: sub.milestoneMfg,
    generalFallback: sub.generalFallback,
    unknowns: [],
    evidence: [],
  }
  if (customKernel) {
    try {
      return assertValidEvaluationResult(sub.archetypeId, customKernel(leafInput, {}, childOverlay), 'customKernel')
    } catch (error) {
      // fall back to the builtin kernel, but keep a visible redacted reason for the caller.
      const reason = sanitizeShortLabel(redactErrorText(error instanceof Error ? error.message : String(error)), 160)
      onFallback?.(`${sub.id}: ${reason}`)
    }
  }
  return evaluateDealEconomics(leafInput, {}, childOverlay)
}

function evalComposite(
  base: CompositeInput,
  patch: DealLeverPatch,
  unknowns: readonly DealUnknown[],
  evidence: readonly DealEvidenceRef[],
  overlay?: DealBlueprintOverlay,
  customKernels?: ReadonlyMap<DealArchetypeId, DealCustomKernelFn>,
): DealEvaluationResult {
  assertSafeInt(base.floorMarginBps, 'floorMarginBps', BPS_MARGIN)
  assertSafeInt(base.targetMarginBps, 'targetMarginBps', BPS_MARGIN)
  if (!Array.isArray(base.subPackages) || base.subPackages.length < 2 || base.subPackages.length > 6) {
    throw new Error('composite.subPackages 必须包含 2 到 6 个子包')
  }

  let isModified = false
  const childKernelFallbackReasons: string[] = []
  const evaluatedSubs: SubPackageEvalSummary[] = []
  let nominalRev = 0n
  let nominalProfit = 0n
  let lockedRev = 0n
  let lockedProfit = 0n
  let lockedPeakCash = 0n
  let totalPeakCash = 0n
  const seenIds = new Set<string>()

  // Aggregate cashflow buckets derived strictly from real child evaluations
  let stage0Delta = 0n
  let stagePeakCum = 0n
  let lockedStage0Delta = 0n
  let lockedStagePeakCum = 0n
  let hasUncertainChild = false
  const childClauses: DealClause[] = []
  const seenChildClauses = new Set<string>()

  for (let i = 0; i < base.subPackages.length; i++) {
    const rawSub = base.subPackages[i]
    if (!rawSub.id || seenIds.has(rawSub.id)) {
      throw new Error(`composite.subPackages[${i}].id 必须非空且唯一`)
    }
    seenIds.add(rawSub.id)
    assertBoolean(rawSub.lockedByContract, `subPackages[${i}].lockedByContract`)

    const lockKey = `lock:${rawSub.id}`
    const priceKey = `priceDeltaBps:${rawSub.id}`
    const costKey = `costDeltaBps:${rawSub.id}`
    const locked = typeof patch[lockKey] === 'number' ? patch[lockKey] === 1 : rawSub.lockedByContract
    const priceDeltaBps = typeof patch[priceKey] === 'number' && Number.isFinite(patch[priceKey])
      ? clampInt(patch[priceKey], -5000, 5000)
      : 0
    const costDeltaBps = typeof patch[costKey] === 'number' && Number.isFinite(patch[costKey])
      ? clampInt(patch[costKey], -5000, 5000)
      : 0
    if (locked !== rawSub.lockedByContract || priceDeltaBps !== 0 || costDeltaBps !== 0) {
      isModified = true
    }

    const adjustedSub = applyPriceDeltaToSubPackage(rawSub, priceDeltaBps, costDeltaBps)
    const childOverlay = lookupChildOverlay(overlay?.childOverlays, rawSub.archetypeId)
    const childEval = evalLeafSubPackage(adjustedSub, childOverlay, customKernels?.get(adjustedSub.archetypeId), (reason) => {
      childKernelFallbackReasons.push(reason)
    })
    const childMargin = marginBpsBig(childEval.netProfitCents, childEval.revExVatCents)
    if (childEval.verdict === '待核实' || childEval.primaryMetric.uncertainUpperBoundOnly) {
      hasUncertainChild = true
    }
    for (const clause of childEval.clauses) {
      const signature = `${clause.key}:${JSON.stringify(clause.params ?? {})}`
      if (seenChildClauses.has(signature)) continue
      seenChildClauses.add(signature)
      childClauses.push(clause)
    }

    nominalRev += childEval.revExVatCents
    nominalProfit += childEval.netProfitCents
    totalPeakCash += childEval.peakCashOutCents
    if (locked) {
      lockedRev += childEval.revExVatCents
      lockedProfit += childEval.netProfitCents
      lockedPeakCash += childEval.peakCashOutCents
    }
    if (childEval.cashflow.length > 0) {
      stage0Delta += childEval.cashflow[0].deltaCents
      const childMin = childEval.cashflow.reduce((acc, m) => (m.cumulativeCents < acc ? m.cumulativeCents : acc), 0n)
      if (childMin < 0n) stagePeakCum += childMin
      if (locked) {
        lockedStage0Delta += childEval.cashflow[0].deltaCents
        if (childMin < 0n) lockedStagePeakCum += childMin
      }
    }

    evaluatedSubs.push({
      id: rawSub.id,
      label: rawSub.label,
      archetypeId: rawSub.archetypeId,
      lockedByContract: locked,
      lockNote: rawSub.lockNote,
      revExVatCents: childEval.revExVatCents,
      profitCents: childEval.netProfitCents,
      marginBps: childMargin,
      peakCashOutCents: childEval.peakCashOutCents,
      financingCents: extractChildFinancingCents(rawSub.archetypeId, childEval),
      verdict: childEval.verdict,
    })
  }

  const hasUnlockedSubPackages = evaluatedSubs.some((s) => !s.lockedByContract)
  const hasLossLeader = evaluatedSubs.some((s) => s.profitCents < 0n)
  const lockedHasLossLeader = evaluatedSubs.some((s) => s.lockedByContract && s.profitCents < 0n)
  const lockedCannotAccept = evaluatedSubs.some((s) => s.lockedByContract && s.verdict === '不能接')
  const lockedConditional = evaluatedSubs.some((s) => s.lockedByContract && s.verdict === '有条件接')

  // DISCONTINUITY-FREE ANTI-SELF-DECEPTION LAW:
  // Whenever ANY sub-package is unlocked, verdict gating ALWAYS evaluates guaranteed (locked) economics,
  // never allowing a +1 yuan shift in a loss-leader to suddenly count unlocked future profit as guaranteed!
  const effectiveRev = hasUnlockedSubPackages ? lockedRev : nominalRev
  const baseEffectiveProfit = hasUnlockedSubPackages ? lockedProfit : nominalProfit
  const directCostBasis = effectiveRev > baseEffectiveProfit ? effectiveRev - baseEffectiveProfit : 0n
  const adj = computeOverlayAdjusters(overlay?.costAdjusters, {
    revExVatCents: effectiveRev,
    quoteGrossCents: effectiveRev,
    directCostCents: directCostBasis,
    bomExVatCents: directCostBasis,
  })
  const adjNominalProfit = nominalProfit - adj.totalAdjusterCost
  const adjLockedProfit = lockedProfit - adj.totalAdjusterCost
  const effectiveProfit = baseEffectiveProfit - adj.totalAdjusterCost
  const adjNominalMarginBps = marginBpsBig(adjNominalProfit, nominalRev)
  const adjLockedMarginBps = marginBpsBig(adjLockedProfit, lockedRev)
  const effectiveMarginBps = hasUnlockedSubPackages ? adjLockedMarginBps : adjNominalMarginBps
  const crossSubsidyRisk = hasUnlockedSubPackages && (
    hasLossLeader
    || (adjLockedMarginBps !== null && adjNominalMarginBps !== null && adjLockedMarginBps < adjNominalMarginBps)
  )

  const hasEconomicUnknown = hasUncertainChild || unknowns.some((u) => u.impactsEconomics !== false)

  let verdict: DealVerdict = '能接'
  if (effectiveMarginBps === null || effectiveMarginBps < BigInt(base.floorMarginBps)) {
    verdict = '不能接'
  } else if (hasEconomicUnknown) {
    // Anti-self-deception: child general-fallback 待核实 or critical unknowns NEVER launder into 能接/有条件接
    verdict = '待核实'
  } else if (
    effectiveMarginBps < BigInt(base.targetMarginBps)
    || lockedHasLossLeader
    || lockedConditional
    || lockedCannotAccept
    || hasUnlockedSubPackages
  ) {
    // Any unlocked sub-package means composite.masterSubContract must be negotiated, so the
    // best possible verdict is 有条件接; its own profit (0 vs -1 cent) must never move the gate.
    // A locked child that is itself 不能接 can never launder into a green composite either.
    verdict = '有条件接'
  }

  const breakdown: BreakdownItem[] = [
    ...evaluatedSubs.map((s) => ({
      key: `sub:${s.id}`,
      label: s.label,
      amountCents: s.profitCents,
      shareBps: s.marginBps,
      tone: (!s.lockedByContract ? 'warn' : s.profitCents < 0n ? 'danger' : 'success') as 'warn' | 'danger' | 'success',
      locked: s.lockedByContract,
      note: s.lockNote,
    })),
    ...adjusterBreakdownItems(adj.deltas, nominalRev, true),
  ]

  // BUG-248: peakCashOut must cover the effective (locked/all per BUG-194) cashflow trough and -effectiveProfit.
  const basePeakCash = hasUnlockedSubPackages ? lockedPeakCash : totalPeakCash
  const stagePeakCash = hasUnlockedSubPackages
    ? (lockedStagePeakCum < 0n ? -lockedStagePeakCum : 0n)
    : (stagePeakCum < 0n ? -stagePeakCum : 0n)
  const effectiveStage0Delta = hasUnlockedSubPackages ? lockedStage0Delta : stage0Delta
  const stage0Neg = effectiveStage0Delta < 0n ? -effectiveStage0Delta : 0n
  const lossPeak = effectiveProfit < 0n ? -effectiveProfit : 0n
  let peakCashOut = basePeakCash > stagePeakCash ? basePeakCash : stagePeakCash
  if (stage0Neg > peakCashOut) peakCashOut = stage0Neg
  if (lossPeak > peakCashOut) peakCashOut = lossPeak
  const midCum = -peakCashOut
  const endCum = effectiveProfit
  const cashflow: CashflowMilestone[] = [
    { day: 0, dayLabel: 'T+0', kind: 'initial', deltaCents: effectiveStage0Delta, cumulativeCents: effectiveStage0Delta },
    { day: 90, dayLabel: 'T+90d', kind: 'combinedPeak', deltaCents: midCum - effectiveStage0Delta, cumulativeCents: midCum },
    { day: 365, dayLabel: hasUnlockedSubPackages ? 'T+1y' : 'T+End', kind: hasUnlockedSubPackages ? 'lockedClose' : 'fullClose', deltaCents: endCum - midCum, cumulativeCents: endCum },
  ]

  const baseClauses: DealClause[] = [...childClauses]
  if (hasUnlockedSubPackages) {
    baseClauses.push({ key: 'composite.masterSubContract', severity: 'danger' })
  }
  if (hasLossLeader) {
    baseClauses.push({ key: 'composite.separateMilestones', severity: 'danger' })
  }
  baseClauses.push({ key: 'composite.slaBoundary', severity: 'warn' })
  const metrics = new Map<string, number | boolean | string>()
  metrics.set('always', true)
  if (effectiveMarginBps !== null) metrics.set('marginBps', Number(effectiveMarginBps))
  metrics.set('hasUnlockedSubPackages', hasUnlockedSubPackages)
  metrics.set('hasLossLeader', hasLossLeader)
  const clauses = applyOverlayClauses(baseClauses, overlay, metrics)
  if (verdict === '能接' && clauses.length > 0) verdict = '有条件接'

  return {
    archetypeId: 'composite',
    verdict,
    confidence: deriveConfidence(unknowns, evidence, hasEconomicUnknown),
    isModified,
    revExVatCents: effectiveRev,
    netProfitCents: effectiveProfit,
    peakCashOutCents: peakCashOut,
    primaryMetric: {
      unit: 'bps',
      direction: 'higher-better',
      valueBps: effectiveMarginBps,
      valueTenthsMonth: null,
      floorVal: base.floorMarginBps,
      targetVal: base.targetMarginBps,
      uncertainUpperBoundOnly: hasEconomicUnknown,
    },
    breakdown,
    cashflow,
    clauses,
    composite: {
      subPackages: evaluatedSubs,
      nominalRevExVatCents: nominalRev,
      nominalProfitCents: adjNominalProfit,
      nominalMarginBps: adjNominalMarginBps,
      lockedRevExVatCents: lockedRev,
      lockedProfitCents: adjLockedProfit,
      lockedMarginBps: adjLockedMarginBps,
      hasUnlockedSubPackages,
      hasLossLeader,
      crossSubsidyRisk,
    },
    ...(childKernelFallbackReasons.length > 0
      ? { customKernelFallbackReason: sanitizeShortLabel(childKernelFallbackReasons.join('；'), 320) }
      : {}),
  }
}

export function extractChildFinancingCents(archetypeId: DealArchetypeId, childEval: DealEvaluationResult): bigint {
  let value: unknown
  switch (archetypeId) {
    case 'fixed-delivery': {
      if (!childEval.fixedDelivery) throw new Error('composite child fixed-delivery missing payload')
      value = childEval.fixedDelivery.sandbox.sim.costs.financingCostCents
      break
    }
    case 'trade-epc': {
      if (!childEval.tradeEpc) throw new Error('composite child trade-epc missing payload')
      value = childEval.tradeEpc.financingCents
      break
    }
    case 'recurring-saas': {
      if (!childEval.recurringSaas) throw new Error('composite child recurring-saas missing payload')
      value = childEval.recurringSaas.financingCents
      break
    }
    case 'time-material': {
      if (!childEval.timeMaterial) throw new Error('composite child time-material missing payload')
      value = childEval.timeMaterial.financingCents
      break
    }
    case 'milestone-mfg': {
      if (!childEval.milestoneMfg) throw new Error('composite child milestone-mfg missing payload')
      value = childEval.milestoneMfg.totalFinancingCents
      break
    }
    case 'general-fallback': {
      if (!childEval.generalFallback) throw new Error('composite child general-fallback missing payload')
      value = childEval.generalFallback.financingCents
      break
    }
    case 'composite':
      throw new Error('composite cannot nest another composite sub-package')
    default:
      throw new Error(`composite child has unknown archetypeId: ${String(archetypeId)}`)
  }
  if (typeof value !== 'bigint') {
    throw new Error(`composite child ${archetypeId} financing cents must be bigint`)
  }
  return value
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const VALID_VERDICTS: ReadonlySet<string> = new Set(['能接', '有条件接', '不能接', '待核实'])
const VALID_CONFIDENCES: ReadonlySet<string> = new Set(['已证实', '推断', '缺失'])
const VALID_METRIC_UNITS: ReadonlySet<string> = new Set(['bps', 'tenths-month'])
const VALID_METRIC_DIRECTIONS: ReadonlySet<string> = new Set(['higher-better', 'lower-better'])
const VALID_CLAUSE_SEVERITIES: ReadonlySet<string> = new Set(['danger', 'warn', 'info'])

/**
 * Shared fail-closed validation applied to custom Layer 2 kernels both at
 * registration time (`validateCustomKernel`) and at runtime inside
 * `evaluateDealEconomics()` / `evaluateDealWithBlueprint()`.
 */
export function assertValidEvaluationResult(
  expectedArchetypeId: DealArchetypeId,
  raw: unknown,
  label = 'kernel',
): DealEvaluationResult {
  if (!isPlainRecord(raw)) {
    throw new Error(`${label} returned non-object`)
  }
  if (raw.archetypeId !== expectedArchetypeId) {
    throw new Error(`${label} returned mismatched archetypeId`)
  }
  if (typeof raw.verdict !== 'string' || !VALID_VERDICTS.has(raw.verdict)) {
    throw new Error(`${label} returned invalid verdict`)
  }
  if (typeof raw.confidence !== 'string' || !VALID_CONFIDENCES.has(raw.confidence)) {
    throw new Error(`${label} returned invalid confidence`)
  }
  if (
    typeof raw.revExVatCents !== 'bigint'
    || typeof raw.netProfitCents !== 'bigint'
    || typeof raw.peakCashOutCents !== 'bigint'
  ) {
    throw new Error(`${label} must emit bigint money fields`)
  }
  if (raw.peakCashOutCents < 0n) {
    throw new Error(`${label} emitted negative peakCashOutCents`)
  }
  if (!isPlainRecord(raw.primaryMetric)) {
    throw new Error(`${label} missing primaryMetric object`)
  }
  const pm = raw.primaryMetric
  if (typeof pm.unit !== 'string' || !VALID_METRIC_UNITS.has(pm.unit)) {
    throw new Error(`${label} invalid primaryMetric.unit`)
  }
  if (typeof pm.direction !== 'string' || !VALID_METRIC_DIRECTIONS.has(pm.direction)) {
    throw new Error(`${label} invalid primaryMetric.direction`)
  }
  if (pm.valueBps !== null && typeof pm.valueBps !== 'bigint') {
    throw new Error(`${label} primaryMetric.valueBps must be bigint or null`)
  }
  if (pm.valueTenthsMonth !== null && typeof pm.valueTenthsMonth !== 'bigint') {
    throw new Error(`${label} primaryMetric.valueTenthsMonth must be bigint or null`)
  }
  if (typeof pm.floorVal !== 'number' || !Number.isFinite(pm.floorVal) || typeof pm.targetVal !== 'number' || !Number.isFinite(pm.targetVal)) {
    throw new Error(`${label} primaryMetric floorVal/targetVal must be finite numbers`)
  }
  if (!Array.isArray(raw.breakdown) || !Array.isArray(raw.cashflow) || !Array.isArray(raw.clauses)) {
    throw new Error(`${label} missing breakdown/cashflow/clauses arrays`)
  }
  if ((expectedArchetypeId === 'composite' || raw.revExVatCents !== 0n) && raw.breakdown.length === 0) {
    throw new Error(`${label} breakdown must not be empty`)
  }
  for (const item of raw.breakdown) {
    if (!isPlainRecord(item) || typeof item.key !== 'string' || (item.label !== undefined && typeof item.label !== 'string')) {
      throw new Error(`${label} breakdown item shape invalid`)
    }
    if (typeof item.amountCents !== 'bigint') {
      throw new Error(`${label} breakdown amountCents must be bigint`)
    }
    if (item.shareBps !== null && typeof item.shareBps !== 'bigint') {
      throw new Error(`${label} breakdown shareBps must be bigint or null`)
    }
  }
  for (const item of raw.cashflow) {
    if (!isPlainRecord(item) || typeof item.day !== 'number' || !Number.isFinite(item.day)) {
      throw new Error(`${label} cashflow item day must be finite`)
    }
    if (typeof item.deltaCents !== 'bigint' || typeof item.cumulativeCents !== 'bigint') {
      throw new Error(`${label} cashflow amounts must be bigint`)
    }
  }
  for (const item of raw.clauses) {
    if (!isPlainRecord(item) || typeof item.key !== 'string' || item.key.trim() === '') {
      throw new Error(`${label} clause item key invalid`)
    }
    if (typeof item.severity !== 'string' || !VALID_CLAUSE_SEVERITIES.has(item.severity)) {
      throw new Error(`${label} clause item severity invalid`)
    }
  }
  if (expectedArchetypeId === 'composite') {
    if (!isPlainRecord(raw.composite) || typeof raw.composite.nominalProfitCents !== 'bigint') {
      throw new Error(`${label} composite summary missing nominalProfitCents bigint`)
    }
  }
  if (raw.verdict === '能接' && raw.clauses.length > 0) {
    throw new Error(`${label} violated 能接 => 无必谈条款 invariant`)
  }
  const primaryMetric: DealEvaluationResult['primaryMetric'] = {
    unit: pm.unit as DealEvaluationResult['primaryMetric']['unit'],
    direction: pm.direction as DealEvaluationResult['primaryMetric']['direction'],
    valueBps: typeof pm.valueBps === 'bigint' ? pm.valueBps : null,
    valueTenthsMonth: typeof pm.valueTenthsMonth === 'bigint' ? pm.valueTenthsMonth : null,
    floorVal: typeof pm.floorVal === 'number' ? pm.floorVal : 0,
    targetVal: typeof pm.targetVal === 'number' ? pm.targetVal : 0,
    uncertainUpperBoundOnly: Boolean(pm.uncertainUpperBoundOnly),
  }
  const typedRaw: DealEvaluationResult = {
    ...(raw as Partial<DealEvaluationResult>),
    archetypeId: expectedArchetypeId,
    verdict: raw.verdict as DealVerdict,
    confidence: raw.confidence as DealEvaluationResult['confidence'],
    isModified: Boolean(raw.isModified),
    revExVatCents: raw.revExVatCents,
    netProfitCents: raw.netProfitCents,
    peakCashOutCents: raw.peakCashOutCents,
    primaryMetric,
    breakdown: raw.breakdown as DealEvaluationResult['breakdown'],
    cashflow: raw.cashflow as DealEvaluationResult['cashflow'],
    clauses: raw.clauses as DealEvaluationResult['clauses'],
  }
  return finalizeDealEvaluation(typedRaw)
}

export function evaluateDealEconomics(
  input: DealAnalyzeInput,
  patch: DealLeverPatch = {},
  overlay?: DealBlueprintOverlay,
  customKernels?: ReadonlyMap<DealArchetypeId, DealCustomKernelFn>,
): DealEvaluationResult {
  if (!input || typeof input !== 'object') {
    throw new Error('缺少单据输入')
  }
  const unks = input.unknowns ?? []
  const evs = input.evidence ?? []
  let result: DealEvaluationResult
  switch (input.archetypeId) {
    case 'fixed-delivery':
      if (!input.fixedDelivery) throw new Error('fixed-delivery 缺少 fixedDelivery 载荷')
      result = evalFixedDelivery(input.fixedDelivery, patch, unks, evs, overlay)
      break
    case 'trade-epc':
      if (!input.tradeEpc) throw new Error('trade-epc 缺少 tradeEpc 载荷')
      result = evalTradeEpc(input.tradeEpc, patch, unks, evs, overlay)
      break
    case 'recurring-saas':
      if (!input.recurringSaas) throw new Error('recurring-saas 缺少 recurringSaas 载荷')
      result = evalRecurringSaas(input.recurringSaas, patch, unks, evs, overlay)
      break
    case 'time-material':
      if (!input.timeMaterial) throw new Error('time-material 缺少 timeMaterial 载荷')
      result = evalTimeMaterial(input.timeMaterial, patch, unks, evs, overlay)
      break
    case 'milestone-mfg':
      if (!input.milestoneMfg) throw new Error('milestone-mfg 缺少 milestoneMfg 载荷')
      result = evalMilestoneMfg(input.milestoneMfg, patch, unks, evs, overlay)
      break
    case 'composite':
      if (!input.composite) throw new Error('composite 缺少 composite 载荷')
      result = evalComposite(input.composite, patch, unks, evs, overlay, customKernels)
      break
    case 'general-fallback':
      if (!input.generalFallback) throw new Error('general-fallback 缺少 generalFallback 载荷')
      result = evalGeneralFallback(input.generalFallback, patch, unks, evs, overlay)
      break
    default: {
      const unreachable: never = input.archetypeId
      throw new Error(`不支持的单型: ${String(unreachable)}`)
    }
  }
  const topKernel = customKernels?.get(input.archetypeId)
  if (topKernel) {
    try {
      const candidate = assertValidEvaluationResult(input.archetypeId, topKernel(input, patch, overlay), 'customKernel')
      const checked = finalizeDealEvaluation(candidate, unks)
      if (result.customKernelFallbackReason !== undefined && checked.customKernelFallbackReason === undefined) {
        return { ...checked, customKernelFallbackReason: result.customKernelFallbackReason }
      }
      if (result.customKernelFallbackReason !== undefined && checked.customKernelFallbackReason !== undefined) {
        return {
          ...checked,
          customKernelFallbackReason: sanitizeShortLabel(`${result.customKernelFallbackReason}；${checked.customKernelFallbackReason}`, 320),
        }
      }
      return checked
    } catch (error) {
      const reason = sanitizeShortLabel(redactErrorText(error instanceof Error ? error.message : String(error)), 160)
      const fallback = finalizeDealEvaluation(result, unks)
      const mergedReason = fallback.customKernelFallbackReason !== undefined
        ? sanitizeShortLabel(`${fallback.customKernelFallbackReason}；${reason}`, 320)
        : reason
      return { ...fallback, customKernelFallbackReason: mergedReason }
    }
  }
  return finalizeDealEvaluation(result, unks)
}
