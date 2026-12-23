/**
 * Zero-dependency, browser-safe declarative archetype blueprint types,
 * closed-set BigInt `costAdjusters` / `clauseRules` evaluator, XML short-label
 * sanitizer, deterministic `moq-stress-sweep` pipeline, and override exporter.
 *
 * Strictly zero `node:*` imports, zero `eval`, zero floating money, zero `any`.
 */
import {
  evaluateDealEconomics,
  finalizeDealEvaluation,
  type BreakdownItem,
  type CashflowMilestone,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealClause,
  type DealEvaluationResult,
  type DealLeverPatch,
  type DealVerdict,
  type MilestoneMfgInput,
} from './deal-economics-core.ts'
import { marginBpsBig, mulDivRoundBig } from './deal-finance-core.ts'

export const ARCHETYPE_DIR_SLUGS: Readonly<Record<DealArchetypeId, string>> = Object.freeze({
  'fixed-delivery': '01-fixed-delivery',
  'trade-epc': '02-trade-epc',
  'recurring-saas': '03-recurring-saas',
  'time-material': '04-time-material',
  'milestone-mfg': '05-milestone-mfg',
  composite: '06a-composite',
  'general-fallback': '06b-general-fallback',
})

export const SLUG_TO_ARCHETYPE_ID: ReadonlyMap<string, DealArchetypeId> = new Map(
  (Object.entries(ARCHETYPE_DIR_SLUGS) as Array<[DealArchetypeId, string]>).map(([id, slug]) => [slug, id]),
)

export type WorkflowStageId =
  | 'intake-clarify'
  | 'pre-analyze'
  | 'analyze-review'
  | 'post-verdict'
  | 'cadence-followup'

export type WorkflowExecutorKind =
  | 'guided-sop'
  | 'host-pipeline'
  | 'dsh-workflow'
  | 'schedule-template'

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

export interface DeclarativeCostAdjuster {
  readonly id: string
  readonly label: string
  readonly kind: 'cost' | 'credit'
  readonly basis: AdjusterBasis
  readonly rateBps?: number
  readonly fixedCents?: number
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

export interface FormulaStepSpec {
  readonly order: number
  readonly title: string
  readonly expr: string
  readonly note: string
}

export interface ParameterCatalogItem {
  readonly key: string
  readonly label: string
  readonly unit: string
  readonly sourceKind: 'deal-fact' | 'company-default' | 'company-threshold' | 'engine-constant'
  readonly defaultValue?: string
  readonly thresholdField?: string
  readonly why: string
}

export interface ClarificationCardSpec {
  readonly field: string
  readonly question: string
  readonly options: readonly string[]
  readonly missingImpact: string
}

export interface WorkflowStageSpec {
  readonly id: WorkflowStageId
  readonly code: string
  readonly label: string
  readonly hookTiming: string
}

export interface WorkflowSpec {
  readonly id: string
  readonly title: string
  readonly stage: WorkflowStageId
  readonly executor: WorkflowExecutorKind
  readonly summary: string
  readonly slashTrigger?: string
  readonly needsPresetAuth: boolean
  readonly readonlyGuarantee: string
  readonly inputContract: string
  readonly outputContract: string
  readonly steps: readonly string[]
  readonly applicableArchetypes: readonly DealArchetypeId[]
  readonly scheduleRrule?: string
  readonly requiredApproval?: boolean
  readonly skillMarkdown?: string
  readonly origin: 'builtin' | 'company-config'
}

export interface ExampleDealSpec {
  readonly fileName: string
  readonly dealId: string
  readonly title: string
  readonly expectedVerdict: DealVerdict
  readonly expectedNetProfitCents: string
  readonly sampleDeal: DealAnalyzeInput
}

export interface ThresholdRange {
  readonly min: number
  readonly max: number
  readonly unit: 'bps' | 'tenths-month' | 'days' | 'cents' | 'years'
  readonly labelZh: string
  readonly labelEn: string
  readonly lowerIsBetter?: boolean
}

export const ARCHETYPE_THRESHOLD_LIMITS: Readonly<Record<DealArchetypeId, Readonly<Record<string, ThresholdRange>>>> = Object.freeze({
  'fixed-delivery': Object.freeze<Record<string, ThresholdRange>>({
    floorMarginBps: { min: 0, max: 10000, unit: 'bps', labelZh: '底线毛利率', labelEn: 'Floor margin' },
    targetMarginBps: { min: 0, max: 10000, unit: 'bps', labelZh: '目标毛利率', labelEn: 'Target margin' },
    maxStandardWarrantyYears: { min: 0, max: 100, unit: 'years', labelZh: '标准质保上限', labelEn: 'Standard warranty cap' },
    minAdvanceRatioBps: { min: 0, max: 10000, unit: 'bps', labelZh: '最低首付比例', labelEn: 'Minimum advance' },
    fundingDaysAlert: { min: 0, max: 100000, unit: 'days', labelZh: '垫资预警天数', labelEn: 'Funding days alert', lowerIsBetter: true },
  }),
  'trade-epc': Object.freeze<Record<string, ThresholdRange>>({
    floorNetMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '净利率底线', labelEn: 'Floor net margin' },
    targetNetMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '净利率目标', labelEn: 'Target net margin' },
    peakCashCapCents: { min: 0, max: 100_000_000_000_000, unit: 'cents', labelZh: '峰值垫资上限', labelEn: 'Peak cash cap', lowerIsBetter: true },
    cashTrapAlertDays: { min: 0, max: 3650, unit: 'days', labelZh: '账期差预警', labelEn: 'Cash gap alert', lowerIsBetter: true },
    logisticsVatRateBps: { min: 0, max: 5000, unit: 'bps', labelZh: '物流默认税率', labelEn: 'Default logistics VAT' },
    retentionExtraDays: { min: 0, max: 3650, unit: 'days', labelZh: '质保金额外账期', labelEn: 'Retention extra days', lowerIsBetter: true },
  }),
  'recurring-saas': Object.freeze<Record<string, ThresholdRange>>({
    maxPaybackMonthsTenths: { min: 1, max: 600, unit: 'tenths-month', labelZh: '回本周期上限', labelEn: 'Max payback months', lowerIsBetter: true },
    targetPaybackMonthsTenths: { min: 1, max: 600, unit: 'tenths-month', labelZh: '回本周期目标', labelEn: 'Target payback months', lowerIsBetter: true },
    floorMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '锁约毛利底线', labelEn: 'Locked margin floor' },
    targetMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '锁约毛利目标', labelEn: 'Locked margin target' },
    discountAlertBps: { min: 0, max: 9500, unit: 'bps', labelZh: '首年折扣警戒', labelEn: 'Discount alert', lowerIsBetter: true },
  }),
  'time-material': Object.freeze<Record<string, ThresholdRange>>({
    floorMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '毛利率底线', labelEn: 'Floor margin' },
    targetMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '毛利率目标', labelEn: 'Target margin' },
    billingAlertDays: { min: 0, max: 365, unit: 'days', labelZh: '结算周期警戒', labelEn: 'Billing cycle alert', lowerIsBetter: true },
  }),
  'milestone-mfg': Object.freeze<Record<string, ThresholdRange>>({
    floorMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '毛利率底线', labelEn: 'Floor margin' },
    targetMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '毛利率目标', labelEn: 'Target margin' },
    scrapAlertBps: { min: 0, max: 9500, unit: 'bps', labelZh: '不良率警戒', labelEn: 'Scrap alert', lowerIsBetter: true },
  }),
  composite: Object.freeze<Record<string, ThresholdRange>>({
    floorMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '实锁毛利底线', labelEn: 'Locked margin floor' },
    targetMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '实锁毛利目标', labelEn: 'Locked margin target' },
  }),
  'general-fallback': Object.freeze<Record<string, ThresholdRange>>({
    floorMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '毛利率底线', labelEn: 'Floor margin' },
    targetMarginBps: { min: -10000, max: 10000, unit: 'bps', labelZh: '毛利率目标', labelEn: 'Target margin' },
    defaultFundingDays: { min: 0, max: 730, unit: 'days', labelZh: '默认垫资参考天数', labelEn: 'Default funding days' },
  }),
})

export interface DealArchetypeBlueprintRecord {
  readonly id: DealArchetypeId
  readonly slug: string
  readonly code: string
  readonly nameZh: string
  readonly nameEn: string
  readonly summaryZh: string
  readonly summaryEn: string
  readonly examplesZh: string
  readonly examplesEn: string
  readonly isFallback: boolean
  readonly origin: 'builtin' | 'company-config'
  readonly primaryMetricLabelZh: string
  readonly primaryMetricLabelEn: string
  readonly primaryMetricUnit: 'bps' | 'tenths-month'
  readonly primaryDirection: 'higher-better' | 'lower-better'
  readonly signatureSignals: readonly string[]
  readonly antiSignals: readonly string[]
  readonly requiredSources: readonly string[]
  readonly formulaSteps: readonly FormulaStepSpec[]
  readonly parameterCatalog: readonly ParameterCatalogItem[]
  readonly defaultThresholds: Readonly<Record<string, number>>
  readonly thresholds: Readonly<Record<string, number>>
  readonly overriddenThresholdKeys: readonly string[]
  readonly costAdjusters: readonly DeclarativeCostAdjuster[]
  readonly clauseRules: readonly DeclarativeClauseRule[]
  readonly disabledClauseIds: readonly string[]
  readonly clarificationCards: readonly ClarificationCardSpec[]
  readonly requiredEvidences: readonly string[]
  readonly pitfalls: readonly string[]
  readonly defaultWorkflowIds: readonly string[]
  readonly attachedWorkflowIds: readonly string[]
  readonly skillMarkdown: string
  readonly examples: readonly ExampleDealSpec[]
}

export interface ArchetypeProjectionItem {
  readonly id: DealArchetypeId
  readonly slug: string
  readonly code: string
  readonly nameZh: string
  readonly nameEn: string
  readonly summaryZh: string
  readonly summaryEn: string
  readonly examplesZh: string
  readonly examplesEn: string
  readonly isFallback: boolean
  readonly customized: boolean
  readonly primaryMetricLabelZh: string
  readonly primaryMetricLabelEn: string
  readonly primaryMetricUnit: 'bps' | 'tenths-month'
  readonly primaryDirection: 'higher-better' | 'lower-better'
  readonly thresholds: Readonly<Record<string, number>>
  readonly defaultThresholds: Readonly<Record<string, number>>
  readonly overriddenThresholdKeys: readonly string[]
  readonly formulaSteps: readonly FormulaStepSpec[]
  readonly costAdjusters: readonly DeclarativeCostAdjuster[]
  readonly clauseRules: readonly DeclarativeClauseRule[]
  readonly disabledClauseIds: readonly string[]
  readonly clarificationCards: readonly ClarificationCardSpec[]
  readonly requiredEvidences: readonly string[]
  readonly defaultWorkflowIds: readonly string[]
  readonly attachedWorkflowIds: readonly string[]
}

export interface ArchetypeProjection {
  readonly schemaVersion: 1
  readonly stages: readonly WorkflowStageSpec[]
  readonly blueprints: readonly ArchetypeProjectionItem[]
  readonly workflows: readonly Omit<WorkflowSpec, 'skillMarkdown'>[]
  readonly warnings: readonly string[]
  readonly overlayStatus: 'none' | 'applied' | 'warning'
  readonly overlayFileCount: number
}

export interface AdjusterDelta {
  readonly id: string
  readonly label: string
  readonly kind: 'cost' | 'credit'
  readonly amountCents: bigint
}

export interface BlueprintEvalOutcome {
  readonly result: DealEvaluationResult
  readonly appliedThresholds: Readonly<Record<string, number>>
  readonly adjusterDeltas: readonly AdjusterDelta[]
  readonly activeCustomClauses: readonly DeclarativeClauseRule[]
  readonly disabledClauseIds: readonly string[]
}

export interface ArchetypeOverrideFiles {
  readonly economics?: string
  readonly experience?: string
  readonly workflows?: string
  readonly hasChanges: boolean
}

const VALID_BASES: ReadonlySet<string> = new Set([
  'revExVat',
  'quoteGross',
  'directCost',
  'bomExVat',
  'fixedCents',
])

const VALID_SEVERITIES: ReadonlySet<string> = new Set(['danger', 'warn', 'info'])
export const MAX_OVERRIDE_BYTES = 5 * 1024 * 1024
export const ALLOWED_OVERRIDE_FILES: ReadonlySet<string> = new Set([
  'economics.override.json',
  'experience.override.json',
  'workflows.override.json',
])

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/
const MAX_RAW_LABEL_CHARS = 512

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * O(n) single-pass sanitizer for untrusted short display strings from Layer 1
 * override JSON. Strips `<...>` spans without regex backtracking (preventing
 * ReDoS on unclosed `<` runs), removes stray `<`/`>` and control chars, and
 * enforces `maxLen`.
 */
export function sanitizeShortLabel(raw: string, maxLen = 80): string {
  const limit = Math.min(raw.length, Math.max(256, maxLen * 16))
  let out = ''
  let i = 0
  while (i < limit) {
    const ch = raw.charCodeAt(i)
    if (ch === 60) { // '<'
      const closeIdx = raw.indexOf('>', i + 1)
      if (closeIdx >= 0 && closeIdx < limit) {
        const innerOpen = raw.indexOf('<', i + 1)
        if (innerOpen >= 0 && innerOpen < closeIdx) {
          // Skip unclosed outer '<' linearly so `<<script>>` strips cleanly.
          i = innerOpen
          continue
        }
        i = closeIdx + 1
        continue
      }
      i += 1
      continue
    }
    if (ch === 62) { // '>'
      i += 1
      continue
    }
    if (ch < 32 || ch === 127) {
      out += ' '
    } else {
      out += raw[i]
    }
    i += 1
  }
  return out.replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

export function validateCostAdjuster(
  raw: unknown,
  sourceLabel: string,
): { value: DeclarativeCostAdjuster | null; warning?: string } {
  if (!isPlainRecord(raw)) return { value: null, warning: `${sourceLabel}: 加减项必须是对象` }
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!SAFE_ID_RE.test(id)) return { value: null, warning: `${sourceLabel}: 加减项 id 非法` }
  const rawLabel = typeof raw.label === 'string' ? raw.label : ''
  if (rawLabel.length > MAX_RAW_LABEL_CHARS) {
    return { value: null, warning: `${sourceLabel}: 加减项 ${id} 的 label 超长（上限 ${MAX_RAW_LABEL_CHARS} 字符）` }
  }
  const label = sanitizeShortLabel(rawLabel, 48)
  if (!label) return { value: null, warning: `${sourceLabel}: 加减项 ${id} 缺少有效 label` }
  const kind = raw.kind === 'credit' ? 'credit' : raw.kind === 'cost' ? 'cost' : null
  if (kind === null) return { value: null, warning: `${sourceLabel}: 加减项 ${id} 的 kind 必须是 cost 或 credit` }
  const basis = typeof raw.basis === 'string' && VALID_BASES.has(raw.basis) ? (raw.basis as AdjusterBasis) : null
  if (basis === null) return { value: null, warning: `${sourceLabel}: 加减项 ${id} 的 basis 不在闭集内` }
  const enabled = raw.enabled === undefined ? true : typeof raw.enabled === 'boolean' ? raw.enabled : null
  if (enabled === null) return { value: null, warning: `${sourceLabel}: 加减项 ${id} 的 enabled 必须是布尔值` }
  if (raw.note !== undefined && (typeof raw.note !== 'string' || raw.note.length > MAX_RAW_LABEL_CHARS)) {
    return { value: null, warning: `${sourceLabel}: 加减项 ${id} 的 note 非法或超长` }
  }
  const note = typeof raw.note === 'string' ? sanitizeShortLabel(raw.note, 120) : undefined

  if (basis === 'fixedCents') {
    const fixedCents = raw.fixedCents
    if (typeof fixedCents !== 'number' || !Number.isSafeInteger(fixedCents) || fixedCents < 0 || fixedCents > 100_000_000_000_000) {
      return { value: null, warning: `${sourceLabel}: 加减项 ${id} 的 fixedCents 必须是合法非负整数分` }
    }
    return { value: { id, label, kind, basis, fixedCents, enabled, ...(note ? { note } : {}), origin: 'company-config' } }
  }
  const rateBps = raw.rateBps
  if (typeof rateBps !== 'number' || !Number.isSafeInteger(rateBps) || rateBps < 0 || rateBps > 10000) {
    return { value: null, warning: `${sourceLabel}: 加减项 ${id} 的 rateBps 必须是 0..10000 整数基点` }
  }
  return { value: { id, label, kind, basis, rateBps, enabled, ...(note ? { note } : {}), origin: 'company-config' } }
}

export function validatePredicate(raw: unknown, depth = 0): ClausePredicate | null {
  if (depth > 4 || !isPlainRecord(raw)) return null
  const op = raw.op
  if (op === 'and' || op === 'or') {
    if (!Array.isArray(raw.items) || raw.items.length === 0 || raw.items.length > 8) return null
    const items: ClausePredicate[] = []
    for (const child of raw.items) {
      const parsed = validatePredicate(child, depth + 1)
      if (!parsed) return null
      items.push(parsed)
    }
    return { op, items }
  }
  if (op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte' || op === 'eq') {
    if (typeof raw.metric !== 'string' || !/^[a-zA-Z0-9._-]{1,64}$/.test(raw.metric)) return null
    const v = raw.value
    if (typeof v !== 'number' && typeof v !== 'boolean' && typeof v !== 'string') return null
    if (typeof v === 'number' && !Number.isFinite(v)) return null
    if (typeof v === 'string' && v.length > 64) return null
    return { op, metric: raw.metric, value: typeof v === 'string' ? sanitizeShortLabel(v, 64) : v }
  }
  return null
}

export function validateClauseRule(
  raw: unknown,
  sourceLabel: string,
  origin: 'builtin' | 'company-config',
): { value: DeclarativeClauseRule | null; warning?: string } {
  if (!isPlainRecord(raw)) return { value: null, warning: `${sourceLabel}: 条款必须是对象` }
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!SAFE_ID_RE.test(id)) return { value: null, warning: `${sourceLabel}: 条款 id 非法` }
  if (typeof raw.label !== 'string' || raw.label.length > MAX_RAW_LABEL_CHARS) {
    return { value: null, warning: `${sourceLabel}: 条款 ${id} 缺少有效 label 或超长` }
  }
  const label = sanitizeShortLabel(raw.label, 80)
  if (!label) return { value: null, warning: `${sourceLabel}: 条款 ${id} 缺少有效 label` }
  const severity = typeof raw.severity === 'string' && VALID_SEVERITIES.has(raw.severity)
    ? (raw.severity as 'danger' | 'warn' | 'info')
    : null
  if (severity === null) return { value: null, warning: `${sourceLabel}: 条款 ${id} 的 severity 非法` }
  const when = validatePredicate(raw.when)
  if (!when) return { value: null, warning: `${sourceLabel}: 条款 ${id} 的 when 谓词非法` }
  if (raw.enabled !== undefined && typeof raw.enabled !== 'boolean') {
    return { value: null, warning: `${sourceLabel}: 条款 ${id} 的 enabled 必须是布尔值` }
  }
  if (raw.negotiationScript !== undefined && (typeof raw.negotiationScript !== 'string' || raw.negotiationScript.length > MAX_RAW_LABEL_CHARS)) {
    return { value: null, warning: `${sourceLabel}: 条款 ${id} 的 negotiationScript 非法或超长` }
  }
  const negotiationScript = typeof raw.negotiationScript === 'string'
    ? sanitizeShortLabel(raw.negotiationScript, 160)
    : label
  const enabled = raw.enabled === undefined ? true : raw.enabled
  return { value: { id, label, severity, when, negotiationScript, enabled, origin } }
}

export function evaluatePredicate(
  predicate: ClausePredicate,
  metrics: ReadonlyMap<string, number | boolean | string>,
): boolean {
  if ('items' in predicate) {
    return predicate.op === 'and'
      ? predicate.items.every((item) => evaluatePredicate(item, metrics))
      : predicate.items.some((item) => evaluatePredicate(item, metrics))
  }
  if (predicate.metric === 'always') return predicate.value === true
  if (!metrics.has(predicate.metric)) return false
  const actual = metrics.get(predicate.metric)
  const expected = predicate.value
  if (predicate.op === 'eq') return actual === expected
  if (typeof actual !== 'number' || typeof expected !== 'number') return false
  if (predicate.op === 'gt') return actual > expected
  if (predicate.op === 'gte') return actual >= expected
  if (predicate.op === 'lt') return actual < expected
  return actual <= expected
}

function resolveThreshold(
  explicitKeys: ReadonlySet<string> | undefined,
  overriddenKeys: ReadonlySet<string>,
  thresholds: Readonly<Record<string, number>>,
  key: string,
  inputVal: number | undefined,
  respectInputThresholds: boolean,
): number | undefined {
  if (respectInputThresholds && explicitKeys?.has(key) && inputVal !== undefined) return inputVal
  if (inputVal === undefined) return Object.hasOwn(thresholds, key) ? thresholds[key] : undefined
  if (!respectInputThresholds && overriddenKeys.has(key) && Object.hasOwn(thresholds, key)) return thresholds[key]
  return inputVal
}

/**
 * Inject merged blueprint thresholds/defaults into a `DealAnalyzeInput`.
 * When `respectInputThresholds` is true (model tool calls), explicit caller keys
 * win key-by-key and omitted fields read the merged blueprint.
 */
export function isBlueprintCustomized(
  bp: Pick<
    DealArchetypeBlueprintRecord,
    | 'origin'
    | 'overriddenThresholdKeys'
    | 'costAdjusters'
    | 'disabledClauseIds'
    | 'clauseRules'
    | 'defaultWorkflowIds'
    | 'attachedWorkflowIds'
  >,
): boolean {
  const baseSorted = [...bp.defaultWorkflowIds].sort()
  const curSorted = [...bp.attachedWorkflowIds].sort()
  const wfDiff = baseSorted.length !== curSorted.length || baseSorted.some((v, i) => v !== curSorted[i])
  return bp.origin === 'company-config'
    || bp.overriddenThresholdKeys.length > 0
    || bp.costAdjusters.length > 0
    || bp.disabledClauseIds.length > 0
    || bp.clauseRules.some((c) => c.origin === 'company-config')
    || wfDiff
}

/**
 * Hydrate omitted company thresholds on `composite.subPackages[]` from each
 * child archetype's merged blueprint while preserving explicit caller values.
 */
export function hydrateCompositeSubPackageThresholds(
  input: DealAnalyzeInput,
  blueprintById: ReadonlyMap<DealArchetypeId, DealArchetypeBlueprintRecord>,
  explicitByIndex?: ReadonlyMap<number, ReadonlySet<string>>,
): DealAnalyzeInput {
  if (input.archetypeId !== 'composite' || !input.composite) return input
  const nextSubPackages = input.composite.subPackages.map((sp, index) => {
    const childBp = blueprintById.get(sp.archetypeId)
    if (!childBp) return sp
    const explicit = explicitByIndex?.get(index)
    const childWrapper: DealAnalyzeInput = {
      archetypeId: sp.archetypeId,
      dealId: sp.id,
      title: sp.label,
      customer: input.customer,
      asOf: input.asOf,
      ...(sp.fixedDelivery ? { fixedDelivery: sp.fixedDelivery } : {}),
      ...(sp.tradeEpc ? { tradeEpc: sp.tradeEpc } : {}),
      ...(sp.recurringSaas ? { recurringSaas: sp.recurringSaas } : {}),
      ...(sp.timeMaterial ? { timeMaterial: sp.timeMaterial } : {}),
      ...(sp.milestoneMfg ? { milestoneMfg: sp.milestoneMfg } : {}),
      ...(sp.generalFallback ? { generalFallback: sp.generalFallback } : {}),
      unknowns: [],
      evidence: [],
    }
    const hydrated = applyBlueprintThresholdsToInput(childWrapper, childBp, {
      respectInputThresholds: true,
      explicitThresholdKeys: explicit,
    })
    return {
      ...sp,
      ...(hydrated.fixedDelivery ? { fixedDelivery: hydrated.fixedDelivery } : {}),
      ...(hydrated.tradeEpc ? { tradeEpc: hydrated.tradeEpc } : {}),
      ...(hydrated.recurringSaas ? { recurringSaas: hydrated.recurringSaas } : {}),
      ...(hydrated.timeMaterial ? { timeMaterial: hydrated.timeMaterial } : {}),
      ...(hydrated.milestoneMfg ? { milestoneMfg: hydrated.milestoneMfg } : {}),
      ...(hydrated.generalFallback ? { generalFallback: hydrated.generalFallback } : {}),
    }
  })
  return {
    ...input,
    composite: {
      ...input.composite,
      subPackages: nextSubPackages,
    },
  }
}

export function applyBlueprintThresholdsToInput(
  input: DealAnalyzeInput,
  blueprint: DealArchetypeBlueprintRecord,
  options: {
    readonly respectInputThresholds?: boolean
    readonly explicitThresholdKeys?: ReadonlySet<string>
  } = {},
): DealAnalyzeInput {
  const respect = options.respectInputThresholds === true
  const explicitKeys = options.explicitThresholdKeys
  const overridden = new Set(blueprint.overriddenThresholdKeys)
  const th = blueprint.thresholds

  if (input.archetypeId === 'fixed-delivery' && input.fixedDelivery) {
    const curRules = input.fixedDelivery.rules ?? {}
    const nextRules: Record<string, number> = {}
    for (const key of ['floorMarginBps', 'targetMarginBps', 'maxStandardWarrantyYears', 'minAdvanceRatioBps', 'fundingDaysAlert'] as const) {
      const val = resolveThreshold(explicitKeys, overridden, th, key, curRules[key], respect)
      if (val !== undefined) nextRules[key] = val
    }
    return {
      ...input,
      fixedDelivery: {
        ...input.fixedDelivery,
        rules: { ...curRules, ...nextRules },
      },
    }
  }
  if (input.archetypeId === 'trade-epc' && input.tradeEpc) {
    const t = input.tradeEpc
    return {
      ...input,
      tradeEpc: {
        ...t,
        floorNetMarginBps: resolveThreshold(explicitKeys, overridden, th, 'floorNetMarginBps', t.floorNetMarginBps, respect) ?? t.floorNetMarginBps,
        targetNetMarginBps: resolveThreshold(explicitKeys, overridden, th, 'targetNetMarginBps', t.targetNetMarginBps, respect) ?? t.targetNetMarginBps,
        peakCashCapCents: resolveThreshold(explicitKeys, overridden, th, 'peakCashCapCents', t.peakCashCapCents, respect) ?? t.peakCashCapCents,
        logisticsVatRateBps: resolveThreshold(explicitKeys, overridden, th, 'logisticsVatRateBps', t.logisticsVatRateBps, respect) ?? t.logisticsVatRateBps,
        retentionExtraDays: resolveThreshold(explicitKeys, overridden, th, 'retentionExtraDays', t.retentionExtraDays, respect) ?? t.retentionExtraDays,
      },
    }
  }
  if (input.archetypeId === 'recurring-saas' && input.recurringSaas) {
    const s = input.recurringSaas
    return {
      ...input,
      recurringSaas: {
        ...s,
        maxPaybackMonthsTenths: resolveThreshold(explicitKeys, overridden, th, 'maxPaybackMonthsTenths', s.maxPaybackMonthsTenths, respect) ?? s.maxPaybackMonthsTenths,
        targetPaybackMonthsTenths: resolveThreshold(explicitKeys, overridden, th, 'targetPaybackMonthsTenths', s.targetPaybackMonthsTenths, respect) ?? s.targetPaybackMonthsTenths,
        floorMarginBps: resolveThreshold(explicitKeys, overridden, th, 'floorMarginBps', s.floorMarginBps, respect) ?? s.floorMarginBps,
        targetMarginBps: resolveThreshold(explicitKeys, overridden, th, 'targetMarginBps', s.targetMarginBps, respect) ?? s.targetMarginBps,
      },
    }
  }
  if (input.archetypeId === 'time-material' && input.timeMaterial) {
    const tm = input.timeMaterial
    return {
      ...input,
      timeMaterial: {
        ...tm,
        floorMarginBps: resolveThreshold(explicitKeys, overridden, th, 'floorMarginBps', tm.floorMarginBps, respect) ?? tm.floorMarginBps,
        targetMarginBps: resolveThreshold(explicitKeys, overridden, th, 'targetMarginBps', tm.targetMarginBps, respect) ?? tm.targetMarginBps,
      },
    }
  }
  if (input.archetypeId === 'milestone-mfg' && input.milestoneMfg) {
    const m = input.milestoneMfg
    return {
      ...input,
      milestoneMfg: {
        ...m,
        floorMarginBps: resolveThreshold(explicitKeys, overridden, th, 'floorMarginBps', m.floorMarginBps, respect) ?? m.floorMarginBps,
        targetMarginBps: resolveThreshold(explicitKeys, overridden, th, 'targetMarginBps', m.targetMarginBps, respect) ?? m.targetMarginBps,
      },
    }
  }
  if (input.archetypeId === 'composite' && input.composite) {
    const c = input.composite
    return {
      ...input,
      composite: {
        ...c,
        floorMarginBps: resolveThreshold(explicitKeys, overridden, th, 'floorMarginBps', c.floorMarginBps, respect) ?? c.floorMarginBps,
        targetMarginBps: resolveThreshold(explicitKeys, overridden, th, 'targetMarginBps', c.targetMarginBps, respect) ?? c.targetMarginBps,
      },
    }
  }
  if (input.archetypeId === 'general-fallback' && input.generalFallback) {
    const g = input.generalFallback
    return {
      ...input,
      generalFallback: {
        ...g,
        floorMarginBps: resolveThreshold(explicitKeys, overridden, th, 'floorMarginBps', g.floorMarginBps, respect) ?? g.floorMarginBps,
        targetMarginBps: resolveThreshold(explicitKeys, overridden, th, 'targetMarginBps', g.targetMarginBps, respect) ?? g.targetMarginBps,
      },
    }
  }
  return input
}

function grossRevenueOf(input: DealAnalyzeInput): bigint {
  if (input.fixedDelivery) return BigInt(input.fixedDelivery.quoteInput.quoteAmountCents)
  if (input.tradeEpc) return BigInt(input.tradeEpc.quoteAmountCents)
  if (input.timeMaterial) {
    return input.timeMaterial.roles.reduce(
      (sum, r) => sum + BigInt(r.count) * BigInt(r.months) * BigInt(r.monthlyRateCents),
      0n,
    )
  }
  if (input.milestoneMfg) return BigInt(input.milestoneMfg.orderQty) * BigInt(input.milestoneMfg.unitPriceCents)
  if (input.generalFallback) return BigInt(input.generalFallback.grossRevenueCents)
  if (input.recurringSaas) {
    return mulDivRoundBig(
      BigInt(input.recurringSaas.seats) * BigInt(input.recurringSaas.listAnnualPriceCents),
      BigInt(10000 - input.recurringSaas.discountBps),
      10000n,
    )
  }
  return 0n
}

function directCostBasisOf(input: DealAnalyzeInput, evaluated: DealEvaluationResult): bigint | null {
  if (input.fixedDelivery) return BigInt(input.fixedDelivery.quoteInput.directCostCents)
  if (input.tradeEpc) {
    return evaluated.tradeEpc ? evaluated.tradeEpc.bomExVatCents : BigInt(input.tradeEpc.bomCostCents)
  }
  if (input.timeMaterial) {
    return evaluated.timeMaterial ? evaluated.timeMaterial.directPayrollCents : null
  }
  if (input.milestoneMfg) {
    return evaluated.milestoneMfg
      ? evaluated.milestoneMfg.effUnitCostCents * BigInt(input.milestoneMfg.orderQty)
      : null
  }
  return evaluated.revExVatCents - evaluated.netProfitCents
}

function buildMetricsMap(input: DealAnalyzeInput, evaluated: DealEvaluationResult): Map<string, number | boolean | string> {
  const m = new Map<string, number | boolean | string>()
  m.set('always', true)
  if (evaluated.primaryMetric.valueBps !== null) {
    m.set('marginBps', Number(evaluated.primaryMetric.valueBps))
  }
  if (input.fixedDelivery) {
    const q = input.fixedDelivery.quoteInput
    m.set('advanceRatioBps', q.advanceRatioBps)
    m.set('warrantyYears', q.warrantyYears)
    m.set('fundingDays', q.fundingDays)
    if (q.scopeDefined !== null && q.scopeDefined !== undefined) m.set('scopeDefined', q.scopeDefined)
    if (q.plannedDurationDays !== undefined) m.set('plannedDurationDays', q.plannedDurationDays)
  }
  if (evaluated.tradeEpc) {
    m.set('cashTrapDays', evaluated.tradeEpc.cashTrapDays)
    m.set('rebateLocked', input.tradeEpc?.rebateLocked ?? false)
  }
  if (evaluated.recurringSaas && input.recurringSaas) {
    m.set('discountBps', input.recurringSaas.discountBps)
    m.set('renewalLocked', input.recurringSaas.renewalLocked)
    m.set('contractYears', input.recurringSaas.contractYears)
  }
  if (evaluated.timeMaterial && input.timeMaterial) {
    m.set('billingCycleDays', input.timeMaterial.billingCycleDays)
    m.set('overtimeCappedFree', input.timeMaterial.overtimeCappedFree)
    m.set('idleRateBps', input.timeMaterial.idleRateBps)
  }
  if (evaluated.milestoneMfg && input.milestoneMfg) {
    m.set('scrapRateBps', input.milestoneMfg.scrapRateBps)
    m.set('moqBindingClause', input.milestoneMfg.moqBindingClause)
  }
  if (evaluated.composite) {
    m.set('hasUnlockedSubPackages', evaluated.composite.hasUnlockedSubPackages)
    m.set('hasLossLeader', evaluated.composite.hasLossLeader)
  }
  return m
}

/**
 * Evaluate a deal through a merged blueprint. When no custom adjusters, custom
 * clauses, disabled clauses, or Layer 1 threshold overrides are active, the
 * exact `evaluateDealEconomics()` result is returned untouched (0-cent parity).
 */
export function evaluateDealWithBlueprint(
  input: DealAnalyzeInput,
  blueprint: DealArchetypeBlueprintRecord,
  patch: DealLeverPatch = {},
  options: {
    readonly respectInputThresholds?: boolean
    readonly explicitThresholdKeys?: ReadonlySet<string>
  } = {},
): BlueprintEvalOutcome {
  const effectiveInput = applyBlueprintThresholdsToInput(input, blueprint, options)
  const raw = evaluateDealEconomics(effectiveInput, patch)
  const enabledAdjusters = blueprint.costAdjusters.filter((a) => a.enabled)
  const disabledSet = new Set(blueprint.disabledClauseIds)
  const customClauses = blueprint.clauseRules.filter((c) => c.origin === 'company-config' && c.enabled && !disabledSet.has(c.id))

  if (enabledAdjusters.length === 0 && disabledSet.size === 0 && customClauses.length === 0) {
    return {
      result: raw,
      appliedThresholds: blueprint.thresholds,
      adjusterDeltas: [],
      activeCustomClauses: [],
      disabledClauseIds: [],
    }
  }

  const grossRev = grossRevenueOf(effectiveInput)
  const directBasis = directCostBasisOf(effectiveInput, raw)
  const bomExVat = raw.tradeEpc ? raw.tradeEpc.bomExVatCents : directBasis
  const adjusterDeltas: AdjusterDelta[] = []
  let totalAdjusterCost = 0n

  for (const adj of enabledAdjusters) {
    let magnitude = 0n
    if (adj.basis === 'fixedCents') {
      if (adj.fixedCents === undefined) continue
      magnitude = BigInt(adj.fixedCents)
    } else {
      if (adj.rateBps === undefined) continue
      const basisCents = adj.basis === 'revExVat'
        ? raw.revExVatCents
        : adj.basis === 'quoteGross'
          ? grossRev
          : adj.basis === 'bomExVat'
            ? bomExVat
            : directBasis
      if (basisCents === null) continue
      magnitude = mulDivRoundBig(basisCents, BigInt(adj.rateBps), 10000n)
    }
    const signedCost = adj.kind === 'credit' ? -magnitude : magnitude
    totalAdjusterCost += signedCost
    adjusterDeltas.push({ id: adj.id, label: adj.label, kind: adj.kind, amountCents: signedCost })
  }

  const nextProfit = raw.netProfitCents - totalAdjusterCost
  const nextMarginBps = marginBpsBig(nextProfit, raw.revExVatCents)
  const nextBreakdown: BreakdownItem[] = raw.breakdown.map((b) => ({ ...b }))
  let nextComposite = raw.composite ? { ...raw.composite } : undefined

  if (input.archetypeId === 'composite' && nextComposite && adjusterDeltas.length > 0) {
    for (const d of adjusterDeltas) {
      nextBreakdown.push({
        key: `adj:${d.id}`,
        label: d.label,
        amountCents: -d.amountCents,
        shareBps: marginBpsBig(-d.amountCents, nextComposite.nominalRevExVatCents),
        tone: d.amountCents > 0n ? 'warn' : 'success',
        locked: true,
      })
    }
    const nextNomProfit = nextComposite.nominalProfitCents - totalAdjusterCost
    const nextLockedProfit = nextComposite.lockedProfitCents - totalAdjusterCost
    nextComposite = {
      ...nextComposite,
      nominalProfitCents: nextNomProfit,
      lockedProfitCents: nextLockedProfit,
      nominalMarginBps: marginBpsBig(nextNomProfit, nextComposite.nominalRevExVatCents),
      lockedMarginBps: marginBpsBig(nextLockedProfit, nextComposite.lockedRevExVatCents),
    }
  } else if (nextBreakdown.length > 0 && adjusterDeltas.length > 0) {
    const lastIdx = nextBreakdown.length - 1
    const profitItem = nextBreakdown[lastIdx]
    const updatedProfitItem: BreakdownItem = {
      ...profitItem,
      amountCents: profitItem.amountCents - totalAdjusterCost,
      shareBps: marginBpsBig(profitItem.amountCents - totalAdjusterCost, raw.revExVatCents),
    }
    const injected: BreakdownItem[] = adjusterDeltas.map((d) => ({
      key: `adj:${d.id}`,
      label: d.label,
      amountCents: d.amountCents,
      shareBps: marginBpsBig(d.amountCents, raw.revExVatCents),
      tone: d.amountCents > 0n ? 'warn' : 'success',
    }))
    nextBreakdown.splice(lastIdx, 1, ...injected, updatedProfitItem)
  }

  const nextCashflow: CashflowMilestone[] = raw.cashflow.map((c) => ({ ...c }))
  if (nextCashflow.length > 0 && totalAdjusterCost !== 0n) {
    const li = nextCashflow.length - 1
    nextCashflow[li] = {
      ...nextCashflow[li],
      deltaCents: nextCashflow[li].deltaCents - totalAdjusterCost,
      cumulativeCents: nextProfit,
    }
  }
  let minCum = 0n
  for (const pt of nextCashflow) {
    if (pt.cumulativeCents < minCum) minCum = pt.cumulativeCents
  }
  const minPeak = minCum < 0n ? -minCum : 0n
  const nextPeak = raw.peakCashOutCents > minPeak ? raw.peakCashOutCents : minPeak

  const clauses: DealClause[] = raw.clauses.filter((c) => !disabledSet.has(c.key))
  const metrics = buildMetricsMap(effectiveInput, raw)
  const activeCustomClauses: DeclarativeClauseRule[] = []
  for (const rule of customClauses) {
    if (!evaluatePredicate(rule.when, metrics)) continue
    activeCustomClauses.push(rule)
    if (!clauses.some((c) => c.key === rule.id)) {
      clauses.push({
        key: rule.id,
        severity: rule.severity,
        params: { label: rule.label, demand: rule.negotiationScript },
      })
    }
  }

  const floorVal = raw.primaryMetric.floorVal
  const targetVal = raw.primaryMetric.targetVal
  const uncertain = raw.primaryMetric.uncertainUpperBoundOnly
  let nextVerdict: DealVerdict = raw.verdict

  if (input.archetypeId === 'general-fallback') {
    if (nextMarginBps === null || nextMarginBps < BigInt(floorVal)) nextVerdict = '不能接'
    else if (uncertain) nextVerdict = '待核实'
    else if (nextMarginBps < BigInt(targetVal) || clauses.length > 0) nextVerdict = '有条件接'
    else nextVerdict = '能接'
  } else if (input.archetypeId === 'composite') {
    if (nextMarginBps === null || nextMarginBps < BigInt(floorVal)) nextVerdict = '不能接'
    else if (uncertain) nextVerdict = '待核实'
    else if (raw.verdict === '不能接' && totalAdjusterCost >= 0n) nextVerdict = '不能接'
    else if (
      nextMarginBps < BigInt(targetVal)
      || clauses.length > 0
      || raw.composite?.hasUnlockedSubPackages === true
      || raw.composite?.hasLossLeader === true
    ) nextVerdict = '有条件接'
    else nextVerdict = '能接'
  } else if (input.archetypeId === 'recurring-saas') {
    const pb = raw.primaryMetric.valueTenthsMonth
    const lockedFloor = effectiveInput.recurringSaas?.floorMarginBps ?? blueprint.thresholds.floorMarginBps ?? 2500
    const lockedTarget = effectiveInput.recurringSaas?.targetMarginBps ?? blueprint.thresholds.targetMarginBps ?? 4500
    const unlockedMultiYear = Boolean(
      effectiveInput.recurringSaas
      && !effectiveInput.recurringSaas.renewalLocked
      && effectiveInput.recurringSaas.contractYears > 1,
    )
    if (pb === null || pb > BigInt(floorVal) || nextMarginBps === null || nextMarginBps < BigInt(lockedFloor)) {
      nextVerdict = '不能接'
    } else if (pb > BigInt(targetVal) || nextMarginBps < BigInt(lockedTarget) || clauses.length > 0 || unlockedMultiYear) {
      nextVerdict = '有条件接'
    } else {
      nextVerdict = '能接'
    }
  } else if (input.archetypeId === 'trade-epc') {
    const capBreached = effectiveInput.tradeEpc ? nextPeak > BigInt(effectiveInput.tradeEpc.peakCashCapCents) : false
    const rebateUnlocked = effectiveInput.tradeEpc
      ? (!effectiveInput.tradeEpc.rebateLocked && effectiveInput.tradeEpc.rebateRateBps > 0)
      : false
    if (nextMarginBps === null || nextMarginBps < BigInt(floorVal)) nextVerdict = '不能接'
    else if (nextMarginBps < BigInt(targetVal) || clauses.length > 0 || capBreached || rebateUnlocked) nextVerdict = '有条件接'
    else nextVerdict = '能接'
  } else {
    if (nextMarginBps === null || nextMarginBps < BigInt(floorVal)) nextVerdict = '不能接'
    else if (nextMarginBps < BigInt(targetVal) || clauses.length > 0) nextVerdict = '有条件接'
    else nextVerdict = '能接'
  }

  const nextTradeEpc = raw.tradeEpc && totalAdjusterCost !== 0n
    ? {
      ...raw.tradeEpc,
      netProfitCents: nextProfit,
      netMarginBps: nextMarginBps,
      peakCashOutCents: nextPeak,
    }
    : raw.tradeEpc
  const nextSaas = raw.recurringSaas && totalAdjusterCost !== 0n
    ? {
      ...raw.recurringSaas,
      lockedProfitCents: nextProfit,
      lockedMarginBps: nextMarginBps,
    }
    : raw.recurringSaas
  const nextTm = raw.timeMaterial && totalAdjusterCost !== 0n
    ? {
      ...raw.timeMaterial,
      netProfitCents: nextProfit,
      marginBps: nextMarginBps,
    }
    : raw.timeMaterial
  const nextMfg = raw.milestoneMfg && totalAdjusterCost !== 0n
    ? {
      ...raw.milestoneMfg,
      totalProfitCents: nextProfit,
      marginBps: nextMarginBps,
      peakCashOutCents: nextPeak,
    }
    : raw.milestoneMfg
  const nextGeneral = raw.generalFallback && totalAdjusterCost !== 0n
    ? {
      ...raw.generalFallback,
      upperBoundProfitCents: nextProfit,
      upperBoundMarginBps: nextMarginBps,
    }
    : raw.generalFallback

  const candidate: DealEvaluationResult = {
    ...raw,
    verdict: nextVerdict,
    netProfitCents: nextProfit,
    peakCashOutCents: nextPeak,
    primaryMetric: {
      ...raw.primaryMetric,
      valueBps: nextMarginBps,
    },
    breakdown: nextBreakdown,
    cashflow: nextCashflow,
    clauses,
    ...(nextComposite ? { composite: nextComposite } : {}),
    ...(nextTradeEpc ? { tradeEpc: nextTradeEpc } : {}),
    ...(nextSaas ? { recurringSaas: nextSaas } : {}),
    ...(nextTm ? { timeMaterial: nextTm } : {}),
    ...(nextMfg ? { milestoneMfg: nextMfg } : {}),
    ...(nextGeneral ? { generalFallback: nextGeneral } : {}),
  }

  return {
    result: finalizeDealEvaluation(candidate),
    appliedThresholds: blueprint.thresholds,
    adjusterDeltas,
    activeCustomClauses,
    disabledClauseIds: [...disabledSet],
  }
}

export interface MoqStressScenario {
  readonly ratioBps: number
  readonly orderQty: number
  readonly verdict: DealVerdict
  readonly netProfitCents: bigint
  readonly marginBps: bigint | null
  readonly breakEvenQty: bigint | null
}

/**
 * Deterministic zero-LLM `host-pipeline` for `wf-oem-moq-stress`.
 * Evaluates 40% / 70% / 100% / 130% order quantities using pure BigInt math.
 */
export function runMoqStressSweep(
  input: MilestoneMfgInput,
  blueprint?: DealArchetypeBlueprintRecord,
): {
  readonly baseOrderQty: number
  readonly breakEvenQty: bigint | null
  readonly scenarios: readonly MoqStressScenario[]
} {
  if (!Number.isSafeInteger(input.orderQty) || input.orderQty < 1 || input.orderQty > 100_000_000) {
    throw new Error('orderQty 必须是 1..100000000 之间的安全整数')
  }
  const baseQty = input.orderQty
  const ratios = [4000, 7000, 10000, 13000] as const
  const scenarios: MoqStressScenario[] = []
  let breakEvenQty: bigint | null = null

  for (const ratioBps of ratios) {
    const qty = Math.min(100_000_000, Math.max(1, Math.round((baseQty * ratioBps) / 10000)))
    const scenarioInput: DealAnalyzeInput = {
      archetypeId: 'milestone-mfg',
      dealId: 'MOQ-SWEEP',
      title: 'MOQ 压力测算',
      customer: '',
      asOf: '2026-12-23',
      milestoneMfg: { ...input, orderQty: qty },
      unknowns: [],
      evidence: [],
    }
    const evaluated = blueprint
      ? evaluateDealWithBlueprint(scenarioInput, blueprint, {}, {
        respectInputThresholds: true,
        explicitThresholdKeys: new Set(['floorMarginBps', 'targetMarginBps']),
      }).result
      : evaluateDealEconomics(scenarioInput)
    const bQty = evaluated.milestoneMfg?.breakEvenQty ?? null
    if (breakEvenQty === null) breakEvenQty = bQty
    scenarios.push({
      ratioBps,
      orderQty: qty,
      verdict: evaluated.verdict,
      netProfitCents: evaluated.netProfitCents,
      marginBps: evaluated.primaryMetric.valueBps,
      breakEvenQty: bQty,
    })
  }
  return { baseOrderQty: baseQty, breakEvenQty, scenarios }
}

/**
 * Serialize the minimal isomorphic Layer 1 override files for one archetype.
 */
export function buildArchetypeOverrideFiles(
  blueprint: Pick<
    DealArchetypeBlueprintRecord,
    | 'id'
    | 'defaultThresholds'
    | 'thresholds'
    | 'costAdjusters'
    | 'disabledClauseIds'
    | 'clauseRules'
    | 'defaultWorkflowIds'
    | 'attachedWorkflowIds'
  >,
): ArchetypeOverrideFiles {
  const diffThresholds: Record<string, number> = {}
  for (const [key, val] of Object.entries(blueprint.thresholds)) {
    if (blueprint.defaultThresholds[key] !== val) {
      diffThresholds[key] = val
    }
  }
  const companyAdjusters = blueprint.costAdjusters.filter((a) => a.origin === 'company-config')
  const hasEcon = Object.keys(diffThresholds).length > 0 || companyAdjusters.length > 0
  const companyClauses = blueprint.clauseRules.filter((c) => c.origin === 'company-config')
  const hasExp = blueprint.disabledClauseIds.length > 0 || companyClauses.length > 0

  const baseSorted = [...blueprint.defaultWorkflowIds].sort()
  const curSorted = [...blueprint.attachedWorkflowIds].sort()
  const sameWfs = baseSorted.length === curSorted.length && baseSorted.every((v, i) => v === curSorted[i])

  const economics = hasEcon ? JSON.stringify({
    archetypeId: blueprint.id,
    ...(Object.keys(diffThresholds).length > 0 ? { thresholds: diffThresholds } : {}),
    ...(companyAdjusters.length > 0 ? {
      costAdjusters: companyAdjusters.map((a) => ({
        id: a.id,
        label: a.label,
        kind: a.kind,
        basis: a.basis,
        ...(a.rateBps !== undefined ? { rateBps: a.rateBps } : {}),
        ...(a.fixedCents !== undefined ? { fixedCents: a.fixedCents } : {}),
        enabled: a.enabled,
      })),
    } : {}),
  }, null, 2) : undefined

  const experience = hasExp ? JSON.stringify({
    archetypeId: blueprint.id,
    ...(blueprint.disabledClauseIds.length > 0 ? { disabledClauses: blueprint.disabledClauseIds } : {}),
    ...(companyClauses.length > 0 ? {
      customClauses: companyClauses.map((c) => ({
        id: c.id,
        label: c.label,
        severity: c.severity,
        when: c.when,
        negotiationScript: c.negotiationScript,
      })),
    } : {}),
  }, null, 2) : undefined

  const attach = blueprint.attachedWorkflowIds.filter((id) => !blueprint.defaultWorkflowIds.includes(id))
  const detach = blueprint.defaultWorkflowIds.filter((id) => !blueprint.attachedWorkflowIds.includes(id))
  const workflows = !sameWfs ? JSON.stringify({
    archetypeId: blueprint.id,
    attach,
    detach,
  }, null, 2) : undefined

  return { economics, experience, workflows, hasChanges: hasEcon || hasExp || !sameWfs }
}
