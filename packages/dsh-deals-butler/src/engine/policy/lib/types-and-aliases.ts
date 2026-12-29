/**
 * Zero-dependency, browser-safe archetype policy types, aliases, threshold
 * limits, and closed-set validators.
 *
 * Strictly zero `node:*` imports, zero `eval`, zero floating money, zero `any`.
 */
import {
  KERNEL_ALERT_DEFAULTS,
  assertValidEvaluationResult,
  evaluatePredicate,
  isPlainRecord,
  type AdjusterBasis,
  type AdjusterDelta,
  type ClausePredicate,
  type DealAlertThresholds,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealBlueprintOverlay,
  type DealBlueprintOverlayItem,
  type DealEvaluationResult,
  type DealVerdict,
  type DeclarativeClauseRule,
  type DeclarativeCostAdjuster,
  type PredicateOp,
  type RawDealAnalyzeInput,
} from '../../deal-economics-core.ts'
import { sanitizeShortLabel } from '../../short-label.ts'
import type {
  MultiRoleWorkflowSpec,
  WorkflowOverrideEntry,
  WorkflowSummaryProjection,
} from '../../workflow/contract.ts'

export {
  KERNEL_ALERT_DEFAULTS,
  assertValidEvaluationResult,
  evaluatePredicate,
  isPlainRecord,
  sanitizeShortLabel,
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
export function normalizeCanonicalDealInput(raw: unknown, fallbackAsOf: string): unknown {
  if (!isPlainRecord(raw)) return raw
  const nextMap = new Map<string, unknown>(Object.entries(raw))
  if (typeof raw.archetypeId === 'string') {
    nextMap.set('archetypeId', resolveArchetypeIdAlias(raw.archetypeId) ?? raw.archetypeId)
  }
  if (isPlainRecord(raw.composite) && Array.isArray(raw.composite.subPackages)) {
    nextMap.set('composite', {
      ...raw.composite,
      subPackages: raw.composite.subPackages.map((sub) => {
        if (!isPlainRecord(sub) || typeof sub.archetypeId !== 'string') return sub
        const canonical = resolveArchetypeIdAlias(sub.archetypeId) ?? sub.archetypeId
        return canonical === sub.archetypeId ? sub : { ...sub, archetypeId: canonical }
      }),
    })
  }
  const curCustomer = nextMap.get('customer')
  if (curCustomer === undefined || curCustomer === null) nextMap.set('customer', '')
  const curAsOf = nextMap.get('asOf')
  if (curAsOf === undefined || curAsOf === null) nextMap.set('asOf', fallbackAsOf)
  const curUnknowns = nextMap.get('unknowns')
  if (curUnknowns === undefined || curUnknowns === null) nextMap.set('unknowns', [])
  const curEvidence = nextMap.get('evidence')
  if (curEvidence === undefined || curEvidence === null) nextMap.set('evidence', [])
  const curTitle = nextMap.get('title')
  if (typeof curTitle !== 'string' || curTitle.trim() === '') {
    const curDealId = nextMap.get('dealId')
    nextMap.set('title', typeof curDealId === 'string' && curDealId.trim() !== '' ? curDealId : '未命名单据')
  }
  return Object.fromEntries(nextMap)
}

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
export const MAX_SKILL_OVERRIDE_BYTES = 64 * 1024
/** Single history snapshot cap shared by writer (`override-store`) and reader (`blueprint-projection`). */
export const MAX_HISTORY_SNAPSHOT_BYTES = MAX_OVERRIDE_BYTES * 8
export const ALLOWED_OVERRIDE_FILES: ReadonlySet<string> = new Set([
  'economics.override.json',
  'experience.override.json',
  'workflows.override.json',
])

export const FORBIDDEN_DICT_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype'])
export const SAFE_POLICY_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/
export const VALID_STAGES: ReadonlySet<string> = new Set([
  'intake-clarify',
  'pre-analyze',
  'analyze-review',
  'post-verdict',
  'cadence-followup',
])
export const VALID_EXECUTORS: ReadonlySet<string> = new Set([
  'guided-sop',
  'host-pipeline',
  'dsh-workflow',
  'schedule-template',
])

const SAFE_ID_RE = SAFE_POLICY_ID_RE
const MAX_RAW_LABEL_CHARS = 512

export function asTrimmedStrings(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    .map((item) => item.trim())
}

export function hasForbiddenDeepKey(raw: unknown, depth = 0): boolean {
  if (raw === null || typeof raw !== 'object') return false
  if (depth > 10) return true
  if (Array.isArray(raw)) return raw.some((item) => hasForbiddenDeepKey(item, depth + 1))
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_DICT_KEYS.has(k)) return true
    if (hasForbiddenDeepKey(v, depth + 1)) return true
  }
  return false
}

export function sanitizePlainValue(raw: unknown, depth = 0): unknown {
  if (depth > 8) {
    throw new Error('嵌套深度超出安全上限，已拒绝未经净化的对象')
  }
  if (raw === null || typeof raw !== 'object') return raw
  if (Array.isArray(raw)) return raw.map((item) => sanitizePlainValue(item, depth + 1))
  const out: Record<string, unknown> = Object.create(null)
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_DICT_KEYS.has(k)) continue
    out[k] = sanitizePlainValue(v, depth + 1)
  }
  return out
}

export function validateThresholdOrdering(merged: Readonly<Record<string, number>>): string | null {
  if (
    typeof merged.floorMarginBps === 'number'
    && typeof merged.targetMarginBps === 'number'
    && merged.floorMarginBps > merged.targetMarginBps
  ) {
    return '底线毛利率不能高于目标毛利率'
  }
  if (
    typeof merged.floorNetMarginBps === 'number'
    && typeof merged.targetNetMarginBps === 'number'
    && merged.floorNetMarginBps > merged.targetNetMarginBps
  ) {
    return '净利率底线不能高于净利率目标'
  }
  if (
    typeof merged.targetPaybackMonthsTenths === 'number'
    && typeof merged.maxPaybackMonthsTenths === 'number'
    && merged.targetPaybackMonthsTenths > merged.maxPaybackMonthsTenths
  ) {
    return '目标回本周期不能高于上限回本周期'
  }
  return null
}

export function workflowAppliesToArchetype(
  archId: DealArchetypeId,
  wf: WorkflowSpec | undefined,
  defaultWorkflowIds: ReadonlySet<string> | undefined,
): boolean {
  if (!wf) return false
  return defaultWorkflowIds?.has(wf.id) === true
    || wf.applicableArchetypes.includes(archId)
}

export function isCoreAnalyzeWorkflow(
  wf: WorkflowSpec | undefined,
  defaultWorkflowIds: ReadonlySet<string> | undefined,
): boolean {
  return Boolean(wf?.v2 && defaultWorkflowIds?.has(wf.id) && wf.stage === 'analyze-review')
}

export function mergeWorkflowOverrideEntry(
  existing: WorkflowOverrideEntry | undefined,
  incoming: WorkflowOverrideEntry,
): WorkflowOverrideEntry {
  const cleanIncoming = sanitizePlainValue(incoming) as WorkflowOverrideEntry
  if (!existing) return cleanIncoming
  const mergedSteps: Record<string, NonNullable<WorkflowOverrideEntry['stepOverrides']>[string]> = Object.create(null)
  if (existing.stepOverrides) {
    for (const [k, v] of Object.entries(existing.stepOverrides)) {
      if (!FORBIDDEN_DICT_KEYS.has(k)) mergedSteps[k] = v
    }
  }
  if (cleanIncoming.stepOverrides) {
    for (const [k, v] of Object.entries(cleanIncoming.stepOverrides)) {
      if (FORBIDDEN_DICT_KEYS.has(k)) continue
      const prev = mergedSteps[k]
      if (!prev) {
        mergedSteps[k] = v
      } else {
        const mergedCheckOv: Record<string, NonNullable<typeof v.checkOverrides>[string]> = Object.create(null)
        if (prev.checkOverrides) {
          for (const [ck, cv] of Object.entries(prev.checkOverrides)) {
            if (!FORBIDDEN_DICT_KEYS.has(ck)) mergedCheckOv[ck] = cv
          }
        }
        if (v.checkOverrides) {
          for (const [ck, cv] of Object.entries(v.checkOverrides)) {
            if (!FORBIDDEN_DICT_KEYS.has(ck)) mergedCheckOv[ck] = cv
          }
        }
        const nextStep: Record<string, unknown> = Object.create(null)
        for (const [sk, sv] of Object.entries(prev)) {
          if (!FORBIDDEN_DICT_KEYS.has(sk)) nextStep[sk] = sv
        }
        for (const [sk, sv] of Object.entries(v)) {
          if (!FORBIDDEN_DICT_KEYS.has(sk)) nextStep[sk] = sv
        }
        if (prev.disabledCheckIds || v.disabledCheckIds) {
          nextStep.disabledCheckIds = [...new Set([...(prev.disabledCheckIds ?? []), ...(v.disabledCheckIds ?? [])])]
        }
        if (prev.extraEntryChecks || v.extraEntryChecks) {
          nextStep.extraEntryChecks = [...(prev.extraEntryChecks ?? []), ...(v.extraEntryChecks ?? [])]
        }
        if (prev.extraExitChecks || v.extraExitChecks) {
          nextStep.extraExitChecks = [...(prev.extraExitChecks ?? []), ...(v.extraExitChecks ?? [])]
        }
        if (Object.keys(mergedCheckOv).length > 0) nextStep.checkOverrides = mergedCheckOv
        mergedSteps[k] = nextStep as NonNullable<WorkflowOverrideEntry['stepOverrides']>[string]
      }
    }
  }
  const mergedTop: Record<string, unknown> = Object.create(null)
  for (const [tk, tv] of Object.entries(existing)) {
    if (!FORBIDDEN_DICT_KEYS.has(tk)) mergedTop[tk] = tv
  }
  for (const [tk, tv] of Object.entries(cleanIncoming)) {
    if (!FORBIDDEN_DICT_KEYS.has(tk)) mergedTop[tk] = tv
  }
  if (Object.keys(mergedSteps).length > 0) mergedTop.stepOverrides = mergedSteps
  return mergedTop as WorkflowOverrideEntry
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
