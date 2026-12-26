/**
 * Zero-dependency, browser-safe declarative archetype blueprint types,
 * closed-set BigInt `costAdjusters` / `clauseRules` evaluator, XML short-label
 * sanitizer, deterministic `moq-stress-sweep` pipeline, and override exporter.
 *
 * Strictly zero `node:*` imports, zero `eval`, zero floating money, zero `any`.
 */
import {
  KERNEL_ALERT_DEFAULTS,
  evaluateDealEconomics,
  evaluatePredicate,
  finalizeDealEvaluation,
  type AdjusterBasis,
  type AdjusterDelta,
  type ClausePredicate,
  type DealAlertThresholds,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealBlueprintOverlay,
  type DealBlueprintOverlayItem,
  type DealCustomKernelFn,
  type DealEvaluationResult,
  type DealLeverPatch,
  type DealVerdict,
  type DeclarativeClauseRule,
  type DeclarativeCostAdjuster,
  type LeafArchetypeId,
  type MilestoneMfgInput,
  type PredicateOp,
  type RawDealAnalyzeInput,
} from './deal-economics-core.ts'

import type {
  MultiRoleWorkflowSpec,
  WorkflowOverrideEntry,
  WorkflowSummaryProjection,
} from './workflow-gate-core.ts'

export {
  KERNEL_ALERT_DEFAULTS,
  evaluatePredicate,
  type AdjusterBasis,
  type AdjusterDelta,
  type ClausePredicate,
  type DealAlertThresholds,
  type DealBlueprintOverlay,
  type DealBlueprintOverlayItem,
  type DeclarativeClauseRule,
  type DeclarativeCostAdjuster,
  type PredicateOp,
  type RawDealAnalyzeInput,
}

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

export const CODE_TO_ARCHETYPE_ID: ReadonlyMap<string, DealArchetypeId> = new Map(
  (Object.entries(ARCHETYPE_DIR_SLUGS) as Array<[DealArchetypeId, string]>).map(([id, slug]) => [
    slug.slice(0, slug.indexOf('-')).toLowerCase(),
    id,
  ]),
)

/**
 * Single-source human + Agent canonical archetype identifier normalizer.
 * Accepts canonical ID (`fixed-delivery`), directory slug (`01-fixed-delivery`),
 * or human numeric code (`01`..`06b`) without minting shadow IDs.
 */
export function resolveArchetypeIdAlias(raw: unknown): DealArchetypeId | undefined {
  if (typeof raw !== 'string') return undefined
  const key = raw.trim().toLowerCase()
  if (key === '') return undefined
  if (Object.hasOwn(ARCHETYPE_DIR_SLUGS, key)) return key as DealArchetypeId
  const bySlug = SLUG_TO_ARCHETYPE_ID.get(key)
  if (bySlug) return bySlug
  return CODE_TO_ARCHETYPE_ID.get(key)
}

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
  readonly schemaVersion?: '1.0.0' | '2.0.0'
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
  readonly workflowMarkdown?: string
  readonly roleMarkdownById?: Readonly<Record<string, string>>
  readonly v2?: MultiRoleWorkflowSpec
  readonly v2Summary?: WorkflowSummaryProjection
  readonly workflowOverridesApplied?: WorkflowOverrideEntry
  readonly disabledByOverride?: boolean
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
    retentionExtraDays: { min: 0, max: 730, unit: 'days', labelZh: '质保金额外账期', labelEn: 'Retention extra days', lowerIsBetter: true },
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
  readonly overlayFileCount?: number
  readonly overlayWarningCount?: number
  readonly skillMarkdown: string
  readonly examples: readonly ExampleDealSpec[]
}

export interface ArchetypeRoleSummarySpec {
  readonly duty: string
  readonly checks: readonly string[]
  readonly bans: readonly string[]
}

export interface ArchetypeExampleProjection {
  readonly dealId: string
  readonly title: string
  readonly expectedVerdict: DealVerdict
  readonly sampleDeal: DealAnalyzeInput
}

export interface ArchetypeOverrideHistoryProjection {
  readonly hasOverrides: boolean
  readonly canUndo: boolean
  readonly historyCount: number
  readonly lastSavedAt: string | null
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
  readonly pitfalls: readonly string[]
  readonly workflowSlots: Readonly<Record<WorkflowStageId, readonly string[]>>
  readonly defaultWorkflowIds: readonly string[]
  readonly attachedWorkflowIds: readonly string[]
  readonly exampleDeals: readonly ArchetypeExampleProjection[]
  readonly overrideHistory?: ArchetypeOverrideHistoryProjection
}

export interface WorkflowProjectionItem extends Omit<WorkflowSpec, 'skillMarkdown' | 'workflowMarkdown' | 'roleMarkdownById' | 'v2'> {
  readonly roleSummaryByStepId?: Readonly<Record<string, ArchetypeRoleSummarySpec>>
}

export interface ArchetypeProjection {
  readonly schemaVersion: 1
  readonly stages: readonly WorkflowStageSpec[]
  readonly blueprints: readonly ArchetypeProjectionItem[]
  readonly workflows: readonly WorkflowProjectionItem[]
  readonly warnings: readonly string[]
  readonly overlayStatus: 'none' | 'applied' | 'warning'
  readonly overlayFileCount: number
  readonly customKernelArchetypeIds?: readonly DealArchetypeId[]
}

export interface BlueprintEvalOutcome {
  readonly result: DealEvaluationResult
  readonly appliedThresholds: Readonly<Record<string, number>>
  readonly adjusterDeltas: readonly AdjusterDelta[]
  readonly activeCustomClauses: readonly DeclarativeClauseRule[]
  readonly disabledClauseIds: readonly string[]
  readonly overlay?: DealBlueprintOverlay
  readonly customKernelFallbackReason?: string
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

/**
 * Builtin Layer 0 `clauseRules` are a display/disable catalog owned by the
 * kernel, not a second trigger contract. They must not declare `when`; the
 * evaluator only receives company-config custom clauses. The synthesized
 * predicate is intentionally always-false and never used for judging.
 */
const BUILTIN_CLAUSE_CATALOG_ONLY_WHEN: ClausePredicate = Object.freeze({
  op: 'eq',
  metric: 'always',
  value: false,
})

export function validateBuiltinClauseCatalogEntry(
  raw: unknown,
  sourceLabel: string,
): { value: DeclarativeClauseRule | null; warning?: string } {
  if (!isPlainRecord(raw)) return { value: null, warning: `${sourceLabel}: 条款目录项必须是对象` }
  if (raw.when !== undefined) {
    return { value: null, warning: `${sourceLabel}: 内置 clauseRules 是展示/停用目录，不得声明 when 触发条件` }
  }
  return validateClauseRule({ ...raw, when: BUILTIN_CLAUSE_CATALOG_ONLY_WHEN }, sourceLabel, 'builtin')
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
 * `respectInputThresholds` follows the caller's top-level semantics; when it is
 * omitted, direct callers that supplied explicit keys keep them while callers
 * with no explicit keys let Layer 1 overrides win (matching the default
 * `applyBlueprintThresholdsToInput` behavior).
 */
export function hydrateCompositeSubPackageThresholds(
  input: RawDealAnalyzeInput,
  blueprintById: ReadonlyMap<DealArchetypeId, DealArchetypeBlueprintRecord>,
  explicitByIndex?: ReadonlyMap<number, ReadonlySet<string>>,
  respectInputThresholds?: boolean,
): DealAnalyzeInput {
  if (input.archetypeId !== 'composite' || !input.composite) return input as DealAnalyzeInput
  const respect = respectInputThresholds ?? explicitByIndex !== undefined
  const nextSubPackages = input.composite.subPackages.map((sp, index) => {
    const childBp = blueprintById.get(sp.archetypeId)
    if (!childBp) return sp
    const explicit = explicitByIndex?.get(index)
    const childWrapper: RawDealAnalyzeInput = {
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
      respectInputThresholds: respect,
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
  } as DealAnalyzeInput
}

function requireHydratedThreshold(resolved: number | undefined, inputVal: number | undefined, key: string): number {
  const value = resolved ?? inputVal
  if (value === undefined) throw new Error(`单型蓝图与输入均缺少必填阈值：${key}`)
  return value
}

export function applyBlueprintThresholdsToInput(
  input: RawDealAnalyzeInput,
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
      ...(input as DealAnalyzeInput),
      fixedDelivery: {
        ...input.fixedDelivery,
        rules: { ...curRules, ...nextRules },
      },
    }
  }
  if (input.archetypeId === 'trade-epc' && input.tradeEpc) {
    const t = input.tradeEpc
    return {
      ...(input as DealAnalyzeInput),
      tradeEpc: {
        ...t,
        floorNetMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'floorNetMarginBps', t.floorNetMarginBps, respect), t.floorNetMarginBps, 'floorNetMarginBps'),
        targetNetMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'targetNetMarginBps', t.targetNetMarginBps, respect), t.targetNetMarginBps, 'targetNetMarginBps'),
        peakCashCapCents: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'peakCashCapCents', t.peakCashCapCents, respect), t.peakCashCapCents, 'peakCashCapCents'),
        logisticsVatRateBps: resolveThreshold(explicitKeys, overridden, th, 'logisticsVatRateBps', t.logisticsVatRateBps, respect) ?? t.logisticsVatRateBps,
        retentionExtraDays: resolveThreshold(explicitKeys, overridden, th, 'retentionExtraDays', t.retentionExtraDays, respect) ?? t.retentionExtraDays,
      },
    }
  }
  if (input.archetypeId === 'recurring-saas' && input.recurringSaas) {
    const s = input.recurringSaas
    return {
      ...(input as DealAnalyzeInput),
      recurringSaas: {
        ...s,
        maxPaybackMonthsTenths: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'maxPaybackMonthsTenths', s.maxPaybackMonthsTenths, respect), s.maxPaybackMonthsTenths, 'maxPaybackMonthsTenths'),
        targetPaybackMonthsTenths: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'targetPaybackMonthsTenths', s.targetPaybackMonthsTenths, respect), s.targetPaybackMonthsTenths, 'targetPaybackMonthsTenths'),
        floorMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'floorMarginBps', s.floorMarginBps, respect), s.floorMarginBps, 'floorMarginBps'),
        targetMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'targetMarginBps', s.targetMarginBps, respect), s.targetMarginBps, 'targetMarginBps'),
      },
    }
  }
  if (input.archetypeId === 'time-material' && input.timeMaterial) {
    const tm = input.timeMaterial
    return {
      ...(input as DealAnalyzeInput),
      timeMaterial: {
        ...tm,
        floorMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'floorMarginBps', tm.floorMarginBps, respect), tm.floorMarginBps, 'floorMarginBps'),
        targetMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'targetMarginBps', tm.targetMarginBps, respect), tm.targetMarginBps, 'targetMarginBps'),
      },
    }
  }
  if (input.archetypeId === 'milestone-mfg' && input.milestoneMfg) {
    const m = input.milestoneMfg
    return {
      ...(input as DealAnalyzeInput),
      milestoneMfg: {
        ...m,
        floorMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'floorMarginBps', m.floorMarginBps, respect), m.floorMarginBps, 'floorMarginBps'),
        targetMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'targetMarginBps', m.targetMarginBps, respect), m.targetMarginBps, 'targetMarginBps'),
      },
    }
  }
  if (input.archetypeId === 'composite' && input.composite) {
    const c = input.composite
    return {
      ...(input as DealAnalyzeInput),
      composite: {
        ...(c as DealAnalyzeInput['composite'] & object),
        floorMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'floorMarginBps', c.floorMarginBps, respect), c.floorMarginBps, 'floorMarginBps'),
        targetMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'targetMarginBps', c.targetMarginBps, respect), c.targetMarginBps, 'targetMarginBps'),
      },
    }
  }
  if (input.archetypeId === 'general-fallback' && input.generalFallback) {
    const g = input.generalFallback
    return {
      ...(input as DealAnalyzeInput),
      generalFallback: {
        ...g,
        floorMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'floorMarginBps', g.floorMarginBps, respect), g.floorMarginBps, 'floorMarginBps'),
        targetMarginBps: requireHydratedThreshold(resolveThreshold(explicitKeys, overridden, th, 'targetMarginBps', g.targetMarginBps, respect), g.targetMarginBps, 'targetMarginBps'),
      },
    }
  }
  return input as DealAnalyzeInput
}

function extractSingleOverlayItem(
  bp: DealArchetypeBlueprintRecord,
): DealBlueprintOverlayItem | undefined {
  const th = bp.thresholds
  const alertThresholds: {
    cashTrapAlertDays?: number
    discountAlertBps?: number
    billingAlertDays?: number
    scrapAlertBps?: number
  } = {}
  if (bp.id === 'trade-epc' && Object.hasOwn(th, 'cashTrapAlertDays') && th.cashTrapAlertDays !== KERNEL_ALERT_DEFAULTS.cashTrapAlertDays) {
    alertThresholds.cashTrapAlertDays = th.cashTrapAlertDays
  }
  if (bp.id === 'recurring-saas' && Object.hasOwn(th, 'discountAlertBps') && th.discountAlertBps !== KERNEL_ALERT_DEFAULTS.discountAlertBps) {
    alertThresholds.discountAlertBps = th.discountAlertBps
  }
  if (bp.id === 'time-material' && Object.hasOwn(th, 'billingAlertDays') && th.billingAlertDays !== KERNEL_ALERT_DEFAULTS.billingAlertDays) {
    alertThresholds.billingAlertDays = th.billingAlertDays
  }
  if (bp.id === 'milestone-mfg' && Object.hasOwn(th, 'scrapAlertBps') && th.scrapAlertBps !== KERNEL_ALERT_DEFAULTS.scrapAlertBps) {
    alertThresholds.scrapAlertBps = th.scrapAlertBps
  }
  const hasAlerts = Object.keys(alertThresholds).length > 0
  const enabledAdjusters = bp.costAdjusters.filter((a) => a.enabled)
  const disabledIds = bp.disabledClauseIds
  const disabledSet = new Set(disabledIds)
  // Builtin clauseRules are a display/disable catalog; the kernel owns their
  // triggers. Only company-config rules can add or override judged clauses.
  const customClauses = bp.clauseRules.filter((c) => c.origin === 'company-config' && c.enabled && !disabledSet.has(c.id))
  if (!hasAlerts && enabledAdjusters.length === 0 && disabledIds.length === 0 && customClauses.length === 0) {
    return undefined
  }
  return {
    ...(hasAlerts ? { alertThresholds } : {}),
    ...(enabledAdjusters.length > 0 ? { costAdjusters: enabledAdjusters } : {}),
    ...(customClauses.length > 0 ? { customClauses } : {}),
    ...(disabledIds.length > 0 ? { disabledClauseIds: [...disabledIds] } : {}),
  }
}

/**
 * Extract the minimal pure-data overlay for `evaluateDealEconomics(input, patch, overlay)`.
 * Returns `undefined` when the blueprint has zero active alert overrides,
 * cost adjusters, custom clauses, disabled clauses, or composite child overlays.
 */
export function extractBlueprintOverlay(
  blueprint: DealArchetypeBlueprintRecord,
  blueprintById?: ReadonlyMap<DealArchetypeId, DealArchetypeBlueprintRecord>,
  input?: DealAnalyzeInput,
): DealBlueprintOverlay | undefined {
  const base = extractSingleOverlayItem(blueprint)
  let childOverlays: Partial<Record<LeafArchetypeId, DealBlueprintOverlayItem>> | undefined
  if (blueprint.id === 'composite' && blueprintById) {
    const allowedIds = input?.composite?.subPackages
      ? new Set<LeafArchetypeId>(input.composite.subPackages.map((sp) => sp.archetypeId))
      : undefined
    for (const [id, childBp] of blueprintById.entries()) {
      if (id === 'composite') continue
      if (allowedIds && !allowedIds.has(id)) continue
      const item = extractSingleOverlayItem(childBp)
      if (!item) continue
      if (!childOverlays) childOverlays = {}
      childOverlays[id] = item
    }
  }
  if (!base && !childOverlays) return undefined
  return {
    ...(base ?? {}),
    ...(childOverlays ? { childOverlays } : {}),
  }
}

const VALID_VERDICTS: ReadonlySet<string> = new Set(['能接', '有条件接', '不能接', '待核实'])
const VALID_CONFIDENCES: ReadonlySet<string> = new Set(['已证实', '推断', '缺失'])
const VALID_METRIC_UNITS: ReadonlySet<string> = new Set(['bps', 'tenths-month'])
const VALID_METRIC_DIRECTIONS: ReadonlySet<string> = new Set(['higher-better', 'lower-better'])

/**
 * Shared fail-closed validation applied to custom Layer 2 kernels both at
 * registration time (`validateCustomKernel`) and at runtime inside
 * `evaluateDealWithBlueprint()`.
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
    if (typeof item.severity !== 'string' || !VALID_SEVERITIES.has(item.severity)) {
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

/**
 * Single-owner blueprint evaluator: hydrates thresholds into `input`, extracts
 * the minimal `DealBlueprintOverlay`, and delegates strictly to
 * `evaluateDealEconomics(effectiveInput, patch, overlay)`.
 */
export function evaluateDealWithBlueprint(
  input: DealAnalyzeInput,
  blueprint: DealArchetypeBlueprintRecord,
  patch: DealLeverPatch = {},
  options: {
    readonly respectInputThresholds?: boolean
    readonly explicitThresholdKeys?: ReadonlySet<string>
    readonly blueprintById?: ReadonlyMap<DealArchetypeId, DealArchetypeBlueprintRecord>
    readonly explicitSubKeys?: ReadonlyMap<number, ReadonlySet<string>>
    readonly customKernel?: (input: DealAnalyzeInput, patch: DealLeverPatch, overlay?: DealBlueprintOverlay) => DealEvaluationResult
    readonly customKernels?: ReadonlyMap<DealArchetypeId, DealCustomKernelFn>
  } = {},
): BlueprintEvalOutcome {
  const topHydrated = applyBlueprintThresholdsToInput(input, blueprint, options)
  const effectiveInput = topHydrated.archetypeId === 'composite' && options.blueprintById
    ? hydrateCompositeSubPackageThresholds(topHydrated, options.blueprintById, options.explicitSubKeys, options.respectInputThresholds === true)
    : topHydrated
  const overlay = extractBlueprintOverlay(blueprint, options.blueprintById, effectiveInput)
  let result: DealEvaluationResult
  let customKernelFallbackReason: string | undefined
  const resolvedCustomKernel = typeof options.customKernel === 'function'
    ? options.customKernel
    : options.customKernels?.get(effectiveInput.archetypeId)
  if (typeof resolvedCustomKernel === 'function') {
    try {
      const candidate = resolvedCustomKernel(effectiveInput, patch, overlay)
      result = assertValidEvaluationResult(effectiveInput.archetypeId, candidate, 'customKernel')
    } catch (error) {
      customKernelFallbackReason = sanitizeShortLabel(error instanceof Error ? error.message : String(error), 160)
      result = evaluateDealEconomics(effectiveInput, patch, overlay)
    }
  } else {
    result = evaluateDealEconomics(effectiveInput, patch, overlay, options.customKernels)
  }

  const enabledAdjusterMap = new Map((overlay?.costAdjusters ?? []).map((a) => [a.id, a]))
  const adjusterDeltas: AdjusterDelta[] = []
  for (const item of result.breakdown) {
    if (!item.key.startsWith('adj:')) continue
    const adjId = item.key.slice(4)
    const spec = enabledAdjusterMap.get(adjId)
    if (!spec) continue
    const amountCents = input.archetypeId === 'composite' ? -item.amountCents : item.amountCents
    adjusterDeltas.push({
      id: spec.id,
      label: spec.label,
      kind: spec.kind,
      amountCents,
    })
  }
  const activeCustomClauses = (overlay?.customClauses ?? []).filter(
    (rule) => result.clauses.some((c) => c.key === rule.id),
  )

  return {
    result,
    appliedThresholds: blueprint.thresholds,
    adjusterDeltas,
    activeCustomClauses,
    disabledClauseIds: [...(overlay?.disabledClauseIds ?? [])],
    ...(overlay ? { overlay } : {}),
    ...(customKernelFallbackReason !== undefined ? { customKernelFallbackReason } : {}),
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
  customKernel?: DealCustomKernelFn,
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
        ...(customKernel ? { customKernel } : {}),
      }).result
      : evaluateDealEconomics(
        scenarioInput,
        {},
        undefined,
        customKernel ? new Map<DealArchetypeId, DealCustomKernelFn>([['milestone-mfg', customKernel]]) : undefined,
      )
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
        enabled: c.enabled,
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
