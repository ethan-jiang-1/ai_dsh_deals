/**
 * Dual-perspective Archetype Charter Studio for `deals-config-hub` Tab 2 (Deal Rules).
 *
 * - Default boss view: 100% business language (passes 21+17-term
 *   `WORKFLOW_BOSS_BANNED_JARGON` and EN zero-CJK gates; no file extensions,
 *   technical jargon, or auto-schedule).
 * - 3 clean sub-tabs:
 *   1. `flow`: full multi-role round graph for all 6 core archetypes (or triage
 *      checklist for `06b`), with EVERY step card clickable to open the live
 *      checkpoint detail inspector + `05` 4-tier MOQ stress sweep.
 *   2. `formula`: calculation logic, company cost adjusters, required proofs,
 *      common pitfalls, and active clause guardrails.
 *   3. `customize`: threshold sliders, clause toggles, policy check escalation
 *      toggles (hard floors locked immutable), 0ms real BigInt benchmark deal
 *      impact preview, live owner Save / Undo / Reset via same-origin Host POST.
 * - Collapsed consultant drawer: directory paths + incremental `*.override.json`
 *   export powered by `buildArchetypeOverrideFiles()` & `buildWorkflowOverrideJson()`.
 *
 * Zero top-level React import (factory receives `(React, ui)`), zero explicit `any`.
 */
import {
  formatBpsAsPercentInput,
  formatCentsBig,
  parsePercentInputToBps,
} from '../engine/quote-core.ts'
import { ARCHETYPE_THRESHOLD_LIMITS } from '../engine/policy/values.ts'
import { type ArchetypeProjection, type ArchetypeProjectionItem, type DealArchetypeBlueprintRecord, type ThresholdRange, type WorkflowProjectionItem, type WorkflowStageId } from '../engine/policy/types.ts'
import { buildArchetypeOverrideFiles, evaluateDealWithBlueprint, resolveEffectivePolicy, runMoqStressSweep } from '../engine/policy/index.ts'
import {
  buildWorkflowOverrideJson,
  type WorkflowOverrideEntry,
} from '../engine/workflow/contract.ts'
import { verdictToCode } from '../engine/i18n-codes.ts'
import type { ReactLike, TranslatorFn } from './client-types.ts'
import { formatBpsCompactPct, formatBpsRoundedPct, formatEvidenceScopeLabel, formatTenths, type UiPrimitives } from './helpers.ts'
import { copyTextWithFeedback } from './interaction-primitives.ts'

type TranslateFn = TranslatorFn
type UiKit = Pick<UiPrimitives, 'h' | 'Badge' | 'Icon'> & { readonly Tooltip?: UiPrimitives['Tooltip'] }

type StudioPersistState =
  | { readonly status: 'idle' }
  | { readonly status: 'saving' }
  | { readonly status: 'saved'; readonly message: string }
  | { readonly status: 'reset'; readonly message: string }
  | { readonly status: 'error'; readonly message: string }

const IDLE_PERSIST_STATE: StudioPersistState = Object.freeze({ status: 'idle' })

type StudioSubtab = 'flow' | 'formula' | 'customize'

const STAGE_LABEL_EN: Readonly<Record<WorkflowStageId, string>> = Object.freeze({
  'intake-clarify': 'Intake & Clarify',
  'pre-analyze': 'Pre-Check Evidence',
  'analyze-review': 'Calculate & Stress',
  'post-verdict': 'Negotiation Brief',
  'cadence-followup': 'Follow-up Cadence',
})

const EXECUTOR_LABELS: Readonly<Record<string, { readonly zh: string; readonly en: string; readonly tone: string }>> = Object.freeze({
  'guided-sop': { zh: '分步引导', en: 'Guided Steps', tone: 'brand' },
  'host-pipeline': { zh: '确定性测算', en: 'Auto Calculation', tone: 'success' },
  'dsh-workflow': { zh: '编排流程', en: 'Review Run', tone: 'neutral' },
  'schedule-template': { zh: '提醒模板（须确认）', en: 'Reminder Template (Manual)', tone: 'warn' },
})

const ARCH_CLAUSES_EN_SUMMARY: Readonly<Record<string, string>> = Object.freeze({
  'fixed.payment': 'Raise upfront payment ratio before kickoff',
  'fixed.scope': 'Document delivery boundaries in writing',
  'fixed.warranty': 'Cap free warranty to standard period',
  'fixed.terms': 'Shorten collection and funding days',
  'fixed.price': 'Raise quote to reach target margin',
  'trade.lockRebate': 'Lock vendor rebate in writing before counting it toward margin',
  'trade.backToBackTerms': 'Align supplier payment terms with customer collections or cap funding',
  'trade.arrivalAcceptance': 'Collect main payment on delivery acceptance; keep retention separate from final sign-off',
  'trade.priceFloor': 'Reprice toward the target net margin',
  'saas.lockMultiYear': 'Lock non-cancellable multi-year term',
  'saas.onboardingFee': 'Charge upfront fee covering launch cost',
  'saas.annualPrepay': 'Switch to annual prepay to remove funding gap',
  'saas.discountCap': 'Cap first-year discount and preserve renewal price',
  'tm.removeFreeCap': 'Remove free overtime or capped-hour clause',
  'tm.monthlyTimesheet': 'Confirm timesheets monthly to trigger invoicing',
  'tm.handoverBuffer': 'Charge overlap period during staff replacement',
  'mfg.bindMoq': 'Lock binding minimum order volume',
  'mfg.bindMoqUnreachable': 'Reprice tooling or unit cost above break-even',
  'mfg.nreUpfront': 'Collect upfront share of tooling and R&D cost',
  'mfg.yieldStandard': 'Agree on yield sampling and scrap sharing',
  'composite.masterSubContract': 'Bind master/sub contracts so unlocked sub-packages cannot be dropped',
  'composite.separateMilestones': 'Settle hardware and delivery milestones independently',
  'composite.slaBoundary': 'Exclude free custom work from annual support',
  'general.fundingCap': 'Cap maximum upfront cash exposure',
  'general.reconciliationBasis': 'Define one auditable settlement metric',
  'general.stopLossExit': 'Include stop-loss exit clause',
})

function formatThresholdValue(value: number, unit: ThresholdRange['unit'], isEn: boolean): string {
  if (unit === 'bps') return formatBpsCompactPct(value)
  if (unit === 'tenths-month') {
    return `${formatTenths(value, true)} ${isEn ? 'mo' : '个月'}`
  }
  if (unit === 'days') return `${value} ${isEn ? 'd' : '天'}`
  if (unit === 'years') return `${value} ${isEn ? 'yr' : '年'}`
  if (unit === 'cents') return formatCentsBig(BigInt(value))
  return String(value)
}

function formatPrimaryMetricBig(val: bigint | null, unit: 'bps' | 'tenths-month', isEn: boolean): string {
  if (val === null) return '—'
  const neg = val < 0n
  const abs = neg ? -val : val
  if (unit === 'tenths-month') {
    return `${neg ? '-' : ''}${abs / 10n}.${abs % 10n} ${isEn ? 'mo' : '个月'}`
  }
  return `${neg ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}%`
}

function verdictLabelOf(raw: string, t: TranslateFn): string {
  const code = verdictToCode(raw)
  if (code === 'accept') return t('verdict.accept')
  if (code === 'conditional') return t('verdict.conditional')
  if (code === 'reject') return t('verdict.reject')
  return t('health.unverified')
}

function downloadTextFile(fileName: string, content: string): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function toEvalBlueprintRecord(
  item: ArchetypeProjectionItem,
  thresholds: Readonly<Record<string, number>>,
  disabledClauseIds: readonly string[],
): DealArchetypeBlueprintRecord {
  return {
    id: item.id,
    slug: item.slug,
    code: item.code,
    nameZh: item.nameZh,
    nameEn: item.nameEn,
    summaryZh: item.summaryZh,
    summaryEn: item.summaryEn,
    examplesZh: item.examplesZh,
    examplesEn: item.examplesEn,
    isFallback: item.isFallback,
    origin: item.customized ? 'company-config' : 'builtin',
    primaryMetricLabelZh: item.primaryMetricLabelZh,
    primaryMetricLabelEn: item.primaryMetricLabelEn,
    primaryMetricUnit: item.primaryMetricUnit,
    primaryDirection: item.primaryDirection,
    signatureSignals: [],
    antiSignals: [],
    requiredSources: [],
    formulaSteps: item.formulaSteps,
    parameterCatalog: [],
    defaultThresholds: item.defaultThresholds,
    thresholds,
    overriddenThresholdKeys: Object.keys(thresholds).filter((k) => thresholds[k] !== item.defaultThresholds[k]),
    costAdjusters: item.costAdjusters,
    clauseRules: item.clauseRules,
    disabledClauseIds,
    clarificationCards: item.clarificationCards,
    requiredEvidences: item.requiredEvidences,
    pitfalls: item.pitfalls,
    defaultWorkflowIds: item.defaultWorkflowIds,
    attachedWorkflowIds: item.attachedWorkflowIds,
    skillMarkdown: '',
    examples: [],
  }
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

function appendOptionalAsOf(path: string, asOf: string | undefined): string {
  const trimmed = typeof asOf === 'string' ? asOf.trim() : ''
  if (!isValidIsoDate(trimmed)) return path
  return `${path}?asOf=${encodeURIComponent(trimmed)}`
}

export function sliderBoundsForThreshold(
  _key: string,
  range: ThresholdRange,
  curVal: number,
): { readonly min: number; readonly max: number; readonly step: number } {
  const safeCur = Number.isFinite(curVal) ? curVal : range.min
  if (range.unit === 'cents' && range.max > 5_000_000_000) {
    const sliderMax = Math.min(range.max, Math.max(5_000_000_000, safeCur))
    return { min: range.min, max: sliderMax, step: 10_000_000 }
  }
  if (range.unit === 'days' && range.max > 730) {
    const sliderMax = Math.min(range.max, Math.max(365, safeCur))
    return { min: range.min, max: sliderMax, step: 1 }
  }
  if (range.unit === 'years' && range.max > 10) {
    const sliderMax = Math.min(range.max, Math.max(10, safeCur))
    return { min: range.min, max: sliderMax, step: 1 }
  }
  const step = range.unit === 'cents' ? 100_000 : range.unit === 'bps' ? 50 : 1
  return { min: range.min, max: range.max, step }
}

function formatThresholdInputDisplay(value: number, unit: ThresholdRange['unit']): string {
  if (unit === 'bps') return formatBpsAsPercentInput(value)
  return String(value)
}

export function parseThresholdInputDisplay(raw: string, range: ThresholdRange): number | null {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  if (range.unit === 'bps') {
    const neg = trimmed.startsWith('-')
    if (neg && range.min >= 0) return null
    const res = parsePercentInputToBps(neg ? trimmed.slice(1) : trimmed)
    if (!res.ok) return null
    const bps = neg && res.value !== 0 ? -res.value : res.value
    if (!Number.isSafeInteger(bps) || bps < range.min || bps > range.max) return null
    return bps
  }
  if (!/^-?\d+$/.test(trimmed)) return null
  const n = Number(trimmed)
  if (!Number.isSafeInteger(n) || n < range.min || n > range.max) return null
  return n
}

export function createArchetypeHubView(React: ReactLike, ui: UiKit) {
  const { h, Badge, Icon } = ui
  const { useState } = React
  const useEffect = React.useEffect ?? (() => {})
  const useMemo = React.useMemo ?? (<T,>(fn: () => T) => fn())
  const useRef = React.useRef ?? (<T,>(init: T) => ({ current: init }))

  return function ArchetypeHubView(props: {
    readonly t: TranslateFn
    readonly projection: ArchetypeProjection
    readonly dealBoard?: { readonly deals?: readonly { readonly archetypeId?: string; readonly stage?: string }[] } | null
    readonly asOf?: string
    readonly selectedArchetypeId?: string | null
    readonly onSelectArchetype?: (id: string) => void
    readonly onReturnToFrontDesk?: () => void
    readonly onArchetypesUpdated?: (nextArchetypes: unknown, nextSignature?: string) => void
    readonly canPersistOverrides?: boolean
  }) {
    const {
      t,
      projection,
      dealBoard = null,
      asOf,
      selectedArchetypeId,
      onSelectArchetype,
      onArchetypesUpdated,
      canPersistOverrides = true,
    } = props
    const isEn = t('archLocale') === 'en'
  const overridePathRoot = isEn ? 'custom-overrides/archetypes' : '定制叠加/archetypes'
    const blueprints = Array.isArray(projection?.blueprints) ? projection.blueprints : []
    const customKernelArchetypeIds = Array.isArray(projection?.customKernelArchetypeIds) ? projection.customKernelArchetypeIds : []
    const stages = Array.isArray(projection?.stages) ? projection.stages : []
    const workflows = Array.isArray(projection?.workflows) ? projection.workflows : []
    const initialId = (selectedArchetypeId && blueprints.some((b) => b.id === selectedArchetypeId))
      ? selectedArchetypeId
      : (blueprints[0]?.id ?? 'fixed-delivery')
    const [selectedId, setSelectedId] = useState<string>(initialId)
    const [subtab, setSubtab] = useState<StudioSubtab>('flow')
    const [selectedStepKey, setSelectedStepKey] = useState<string | null>(null)
    const [draftTexts, setDraftTexts] = useState<Record<string, Record<string, string>>>({})
    const [draftDisabledClauses, setDraftDisabledClauses] = useState<Record<string, readonly string[]>>({})
    const [draftPolicyActions, setDraftPolicyActions] = useState<Record<string, Record<string, 'downgrade-unverified' | 'escalate-boss'>>>({})
    const [copyState, setCopyState] = useState<string | null>(null)
    const [persistState, setPersistState] = useState<StudioPersistState>(IDLE_PERSIST_STATE)
    const isBusy = persistState.status === 'saving'

    const requestSeqRef = useRef(0)
    const selectedIdRef = useRef(selectedId)

    useEffect(() => {
      if (selectedArchetypeId && blueprints.some((b) => b.id === selectedArchetypeId) && selectedArchetypeId !== selectedId) {
        setSelectedId(selectedArchetypeId)
        setSelectedStepKey(null)
        setPersistState(IDLE_PERSIST_STATE)
      }
    }, [selectedArchetypeId, blueprints.length])

    const selected: ArchetypeProjectionItem | undefined = useMemo(
      () => blueprints.find((b) => b.id === selectedId) ?? blueprints[0],
      [blueprints, selectedId],
    )
    selectedIdRef.current = selected?.id ?? selectedId
    const customKernelActive = selected
      ? customKernelArchetypeIds.includes(selected.id)
        || (selected.id === 'composite' && customKernelArchetypeIds.length > 0)
      : false

    const activeCountByArch = useMemo(() => {
      const counts = new Map<string, number>()
      for (const d of dealBoard?.deals ?? []) {
        if (!d || d.stage === 'past' || typeof d.archetypeId !== 'string') continue
        counts.set(d.archetypeId, (counts.get(d.archetypeId) ?? 0) + 1)
      }
      return counts
    }, [dealBoard])

    const limits = useMemo(
      () => (selected ? (ARCHETYPE_THRESHOLD_LIMITS[selected.id] ?? {}) : {}),
      [selected],
    )
    const draftTextForSelected: Readonly<Record<string, string>> = useMemo(
      () => (selected ? (draftTexts[selected.id] ?? {}) : {}),
      [selected, draftTexts],
    )
    const { parsedDraftThresholds, invalidThresholdKeys } = useMemo(() => {
      const parsed: Record<string, number> = {}
      const invalid: string[] = []
      for (const [k, raw] of Object.entries(draftTextForSelected)) {
        const range = limits[k]
        if (!range) continue
        const parsedVal = parseThresholdInputDisplay(raw, range)
        if (parsedVal !== null) {
          parsed[k] = parsedVal
          continue
        }
        invalid.push(k)
      }
      return { parsedDraftThresholds: parsed, invalidThresholdKeys: invalid }
    }, [draftTextForSelected, limits])

    const effectiveThresholds: Readonly<Record<string, number>> = useMemo(
      () => (selected ? { ...selected.thresholds, ...parsedDraftThresholds } : {}),
      [selected, parsedDraftThresholds],
    )
    const thresholdOrderingInvalid = useMemo(() => {
      if (
        typeof effectiveThresholds.floorMarginBps === 'number'
        && typeof effectiveThresholds.targetMarginBps === 'number'
        && effectiveThresholds.floorMarginBps > effectiveThresholds.targetMarginBps
      ) return true
      if (
        typeof effectiveThresholds.floorNetMarginBps === 'number'
        && typeof effectiveThresholds.targetNetMarginBps === 'number'
        && effectiveThresholds.floorNetMarginBps > effectiveThresholds.targetNetMarginBps
      ) return true
      if (
        typeof effectiveThresholds.targetPaybackMonthsTenths === 'number'
        && typeof effectiveThresholds.maxPaybackMonthsTenths === 'number'
        && effectiveThresholds.targetPaybackMonthsTenths > effectiveThresholds.maxPaybackMonthsTenths
      ) return true
      return false
    }, [effectiveThresholds])
    const validationError = invalidThresholdKeys.length > 0 || thresholdOrderingInvalid

    const effectiveDisabledClauses: readonly string[] = useMemo(
      () => (selected ? (draftDisabledClauses[selected.id] ?? selected.disabledClauseIds) : []),
      [selected, draftDisabledClauses],
    )
    const policyEditsForSelected: Readonly<Record<string, 'downgrade-unverified' | 'escalate-boss'>> = useMemo(
      () => (selected ? (draftPolicyActions[selected.id] ?? {}) : {}),
      [selected, draftPolicyActions],
    )

    const wfById = useMemo(
      () => new Map<string, WorkflowProjectionItem>(workflows.map((wf) => [wf.id, wf])),
      [workflows],
    )
    const attachedSet = useMemo(
      () => new Set(selected?.attachedWorkflowIds ?? []),
      [selected],
    )
    const v2WorkflowsAll = useMemo(
      () => workflows.filter((wf) => wf.v2Summary !== undefined),
      [workflows],
    )
    const attachedV2Workflows = useMemo(
      () => v2WorkflowsAll.filter((wf) => attachedSet.has(wf.id)),
      [v2WorkflowsAll, attachedSet],
    )
    const primaryV2Wf = attachedV2Workflows[0] ?? null
    const v2WorkflowsForDrawer = attachedV2Workflows.length > 0 ? attachedV2Workflows : v2WorkflowsAll

    const wfOverrideEntry: WorkflowOverrideEntry | null = useMemo(() => {
      if (!primaryV2Wf?.v2Summary) return null
      const stepOverrides: Record<string, { checkOverrides: Record<string, { onFail: 'downgrade-unverified' | 'escalate-boss' }> }> = {}
      for (const step of primaryV2Wf.v2Summary.steps) {
        for (const chk of step.exitChecks) {
          if (chk.lockLevel !== 'policy') continue
          const chosen = policyEditsForSelected[chk.id]
          if (chosen && chosen !== chk.onFail) {
            if (!stepOverrides[step.stepId]) stepOverrides[step.stepId] = { checkOverrides: {} }
            stepOverrides[step.stepId].checkOverrides[chk.id] = { onFail: chosen }
          }
        }
      }
      if (Object.keys(stepOverrides).length === 0) return null
      return { stepOverrides }
    }, [primaryV2Wf, policyEditsForSelected])

    const wfOverrideSaveEntry: WorkflowOverrideEntry | null = useMemo(() => {
      if (!primaryV2Wf?.v2Summary || Object.keys(policyEditsForSelected).length === 0) return null
      const stepOverrides: Record<string, { checkOverrides: Record<string, { onFail: 'downgrade-unverified' | 'escalate-boss' }> }> = {}
      for (const step of primaryV2Wf.v2Summary.steps) {
        for (const chk of step.exitChecks) {
          if (chk.lockLevel !== 'policy') continue
          const chosen = policyEditsForSelected[chk.id]
          if (chosen) {
            if (!stepOverrides[step.stepId]) stepOverrides[step.stepId] = { checkOverrides: {} }
            stepOverrides[step.stepId].checkOverrides[chk.id] = { onFail: chosen }
          }
        }
      }
      if (Object.keys(stepOverrides).length === 0) return null
      return { stepOverrides }
    }, [primaryV2Wf, policyEditsForSelected])

    const wfOverridePreview = useMemo(() => {
      if (!selected || attachedV2Workflows.length === 0) return ''
      return buildWorkflowOverrideJson(selected.id, {
        attach: attachedV2Workflows.map((wf) => wf.id),
        ...(primaryV2Wf && wfOverrideEntry ? { workflowOverrides: { [primaryV2Wf.id]: wfOverrideEntry } } : {}),
      })
    }, [selected, attachedV2Workflows, primaryV2Wf, wfOverrideEntry])

    const overrideFiles = useMemo(() => {
      if (!selected) return { hasChanges: false, economics: null as string | null, experience: null as string | null, workflows: null as string | null }
      return buildArchetypeOverrideFiles({
        id: selected.id,
        defaultThresholds: selected.defaultThresholds,
        thresholds: effectiveThresholds,
        costAdjusters: selected.costAdjusters,
        disabledClauseIds: effectiveDisabledClauses,
        clauseRules: selected.clauseRules,
        defaultWorkflowIds: selected.defaultWorkflowIds,
        attachedWorkflowIds: selected.attachedWorkflowIds,
      })
    }, [selected, effectiveThresholds, effectiveDisabledClauses])

    const hasDraftEdits = useMemo(() => {
      if (!selected) return false
      const thresholdChanged = Object.entries(draftTextForSelected).some(([k]) => {
        const baseline = selected.thresholds[k] ?? selected.defaultThresholds[k]
        return effectiveThresholds[k] !== baseline
      })
      const draftClauses = draftDisabledClauses[selected.id]
      const baseSet = new Set(selected.disabledClauseIds)
      const clausesChanged = Array.isArray(draftClauses)
        && (draftClauses.length !== selected.disabledClauseIds.length || draftClauses.some((c) => !baseSet.has(c)))
      const policiesChanged = Object.entries(policyEditsForSelected).some(([chkId, chosen]) => {
        const orig = primaryV2Wf?.v2Summary?.steps
          .flatMap((s: { readonly exitChecks?: readonly { readonly id?: string; readonly onFail?: string }[] }) => s.exitChecks ?? [])
          .find((chk: { readonly id?: string; readonly onFail?: string }) => chk.id === chkId)?.onFail
        return orig !== undefined && chosen !== orig
      })
      return thresholdChanged || clausesChanged || policiesChanged
    }, [selected, draftTextForSelected, effectiveThresholds, draftDisabledClauses, policyEditsForSelected, primaryV2Wf])

    // Live 0ms BigInt benchmark trial preview
    const trialDeal = selected?.exampleDeals?.[0]?.sampleDeal ?? null
    // BUG-322: composite preview must see every child archetype's Layer-1 blueprint (same as the real tool).
    const previewBlueprintById = useMemo(() => {
      const byId = new Map<ArchetypeProjectionItem['id'], DealArchetypeBlueprintRecord>()
      for (const item of blueprints) {
        byId.set(item.id, toEvalBlueprintRecord(item, item.thresholds, item.disabledClauseIds))
      }
      return byId
    }, [blueprints])
    const baseEval = useMemo(() => {
      if (!selected || !trialDeal || customKernelActive) return null
      try {
        const bpRec = toEvalBlueprintRecord(selected, selected.thresholds, selected.disabledClauseIds)
        return evaluateDealWithBlueprint(trialDeal, bpRec, {}, { blueprintById: previewBlueprintById }).result
      } catch {
        return null
      }
    }, [selected, trialDeal, previewBlueprintById, customKernelActive])
    const customEval = useMemo(() => {
      if (!selected || !trialDeal || customKernelActive) return null
      try {
        const bpRec = toEvalBlueprintRecord(selected, effectiveThresholds, effectiveDisabledClauses)
        return evaluateDealWithBlueprint(trialDeal, bpRec, {}, { blueprintById: previewBlueprintById }).result
      } catch {
        return null
      }
    }, [selected, trialDeal, effectiveThresholds, effectiveDisabledClauses, previewBlueprintById, customKernelActive])

    // Live 4-tier MOQ sweep for 05-milestone-mfg
    const mfgSweep = useMemo(() => {
      if (!selected || selected.id !== 'milestone-mfg' || !trialDeal?.milestoneMfg || customKernelActive) return null
      try {
        const bpRec = toEvalBlueprintRecord(selected, effectiveThresholds, effectiveDisabledClauses)
        return runMoqStressSweep(trialDeal.milestoneMfg, resolveEffectivePolicy(bpRec, { explicitKeys: new Set() }))
      } catch {
        return null
      }
    }, [selected, trialDeal, effectiveThresholds, effectiveDisabledClauses, customKernelActive])

    // All React hooks MUST execute before any conditional return (Rules of Hooks)
    if (!selected) return null

    const pickArchetype = (id: string) => {
      if (isBusy) return
      setSelectedId(id)
      selectedIdRef.current = id
      setSelectedStepKey(null)
      setCopyState(null)
      setPersistState(IDLE_PERSIST_STATE)
      onSelectArchetype?.(id)
    }

    const handleThresholdChange = (key: string, raw: string) => {
      if (isBusy) return
      setCopyState(null)
      setPersistState(IDLE_PERSIST_STATE)
      setDraftTexts((prev) => ({
        ...prev,
        [selected.id]: {
          ...(prev[selected.id] ?? {}),
          [key]: raw,
        },
      }))
    }

    const handleToggleClause = (clauseId: string) => {
      if (isBusy) return
      setCopyState(null)
      setPersistState(IDLE_PERSIST_STATE)
      const currentSet = new Set(effectiveDisabledClauses)
      if (currentSet.has(clauseId)) currentSet.delete(clauseId)
      else currentSet.add(clauseId)
      setDraftDisabledClauses((prev) => ({
        ...prev,
        [selected.id]: [...currentSet],
      }))
    }

    const handlePolicyActionChange = (checkId: string, action: 'downgrade-unverified' | 'escalate-boss') => {
      if (isBusy) return
      setCopyState(null)
      setPersistState(IDLE_PERSIST_STATE)
      setDraftPolicyActions((prev) => ({
        ...prev,
        [selected.id]: {
          ...(prev[selected.id] ?? {}),
          [checkId]: action,
        },
      }))
    }

    const clearDraftFor = (archId: string) => {
      setDraftTexts((prev) => {
        const next = { ...prev }
        delete next[archId]
        return next
      })
      setDraftDisabledClauses((prev) => {
        const next = { ...prev }
        delete next[archId]
        return next
      })
      setDraftPolicyActions((prev) => {
        const next = { ...prev }
        delete next[archId]
        return next
      })
    }

    const handleResetDraft = () => {
      if (isBusy) return
      setCopyState(null)
      setPersistState(IDLE_PERSIST_STATE)
      clearDraftFor(selected.id)
    }

    const handleSaveLive = async () => {
      if (!canPersistOverrides || typeof fetch !== 'function' || isBusy || validationError || !hasDraftEdits) return
      const targetArchId = selected.id
      const reqSeq = ++requestSeqRef.current
      setPersistState({ status: 'saving' })

      // Surgical payload: NEVER copy Layer-2 costAdjusters or wipe untouched Layer-1 customClauses / workflow fields
      const payload: Record<string, unknown> = { archetypeId: targetArchId }
      if (Object.keys(parsedDraftThresholds).length > 0) {
        payload.economics = { thresholds: parsedDraftThresholds }
      }
      if (draftDisabledClauses[targetArchId] !== undefined) {
        payload.experience = { disabledClauses: [...effectiveDisabledClauses] }
      }
      if (primaryV2Wf && wfOverrideSaveEntry) {
        payload.workflows = { workflowOverrides: { [primaryV2Wf.id]: wfOverrideSaveEntry } }
      }
      try {
        const res = await fetch(appendOptionalAsOf('/deals-butler/archetype-override', asOf), {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'content-type': 'application/json',
            'x-deals-butler-intent': 'save-archetype-override',
          },
          body: JSON.stringify(payload),
        })
        const json = (await res.json().catch(() => null)) as { readonly ok?: boolean; readonly message?: string; readonly archetypes?: unknown; readonly ledgerSignature?: string } | null
        const isCurrent = requestSeqRef.current === reqSeq && selectedIdRef.current === targetArchId
        if (!res.ok || !json?.ok) {
          // Server messages are Chinese-only; EN mode must never leak CJK.
          if (isCurrent) setPersistState({ status: 'error', message: isEn ? t('studioSaveErr') : (json?.message ?? t('studioSaveErr')) })
          return
        }
        if (isCurrent) clearDraftFor(targetArchId)
        if (json.archetypes && typeof onArchetypesUpdated === 'function') {
          onArchetypesUpdated(json.archetypes, json.ledgerSignature)
        }
        if (isCurrent) setPersistState({ status: 'saved', message: t('studioSavedOk') })
      } catch {
        if (requestSeqRef.current === reqSeq && selectedIdRef.current === targetArchId) {
          setPersistState({ status: 'error', message: t('studioSaveErr') })
        }
      }
    }

    const handleUndoOrReset = async (mode: 'undo' | 'reset') => {
      if (!canPersistOverrides || typeof fetch !== 'function' || isBusy) return
      const targetArchId = selected.id
      const reqSeq = ++requestSeqRef.current
      setPersistState({ status: 'saving' })
      try {
        const res = await fetch(appendOptionalAsOf('/deals-butler/archetype-override/reset', asOf), {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'content-type': 'application/json',
            'x-deals-butler-intent': 'reset-archetype-override',
          },
          body: JSON.stringify({ archetypeId: targetArchId, mode }),
        })
        const json = (await res.json().catch(() => null)) as { readonly ok?: boolean; readonly message?: string; readonly archetypes?: unknown; readonly ledgerSignature?: string } | null
        const isCurrent = requestSeqRef.current === reqSeq && selectedIdRef.current === targetArchId
        if (!res.ok || !json?.ok) {
          if (isCurrent) setPersistState({ status: 'error', message: isEn ? t('studioSaveErr') : (json?.message ?? t('studioSaveErr')) })
          return
        }
        clearDraftFor(targetArchId)
        if (json.archetypes && typeof onArchetypesUpdated === 'function') {
          onArchetypesUpdated(json.archetypes, json.ledgerSignature)
        }
        if (isCurrent) setPersistState({
          status: 'reset',
          message: mode === 'reset' ? t('studioResetOk') : (isEn ? t('studioSavedOk') : (json.message ?? t('studioSavedOk'))),
        })
      } catch {
        if (requestSeqRef.current === reqSeq && selectedIdRef.current === targetArchId) {
          setPersistState({ status: 'error', message: t('studioSaveErr') })
        }
      }
    }

    const handleCopy = async (label: string, content: string) => {
      const res = await copyTextWithFeedback(content)
      setCopyState(res.ok ? label : `err:${label}`)
    }

    // Group primary v2 steps by round for the Flow sub-tab
    const v2Steps = primaryV2Wf?.v2Summary?.steps ?? []
    const v2Waves = new Map<number, typeof v2Steps[number][]>()
    for (const s of v2Steps) {
      const list = v2Waves.get(s.wave) ?? []
      list.push(s)
      v2Waves.set(s.wave, list)
    }
    const sortedV2Waves = [...v2Waves.entries()].sort((a, b) => a[0] - b[0])
    const activeV2Step = selectedStepKey
      ? v2Steps.find((s: (typeof v2Steps)[number]) => s.stepId === selectedStepKey) ?? v2Steps[0] ?? null
      : v2Steps[0] ?? null
    const activeRoleSummary = activeV2Step && primaryV2Wf?.roleSummaryByStepId
      ? primaryV2Wf.roleSummaryByStepId[activeV2Step.stepId] ?? null
      : null

    const hist = selected.overrideHistory

    return h('section', { className: 'dbt-arch-hub', 'data-testid': 'archetype-hub-view' },
      h('div', { className: 'dbt-arch-hub-head' },
        h('div', null,
          h('h3', { className: 'dbt-arch-hub-title' }, t('archHubTitle')),
          h('p', { className: 'dbt-detail-note' }, t('archHubSubtitle')),
        ),
        h('div', { className: 'dbt-arch-hub-stats' },
          h(Badge, { tone: 'neutral' }, `${blueprints.length} ${t('archModelCountUnit')}`),
          h(Badge, { tone: 'neutral' }, `${stages.length} ${t('archStageCountUnit')}`),
          v2WorkflowsAll.length > 0 ? h('span', {
            className: 'dbt-tag',
            'data-tone': 'brand',
            'data-testid': 'archetype-v2-wf-summary',
          }, `${v2WorkflowsAll.length} ${t('archMultiRoleCount')}`) : null,
          projection.overlayStatus === 'warning'
            ? h(Badge, { tone: 'warn' }, `${t('archOverlayWarn')} (${projection.warnings.length})`)
            : projection.overlayStatus === 'applied'
              ? h(Badge, { tone: 'success' }, t('archOverlayApplied'))
              : h(Badge, { tone: 'muted' }, t('archOverlayDefault')),
        ),
      ),

      h('div', { className: 'dbt-arch-grid', role: 'tablist', 'aria-label': t('archHubTitle') },
        blueprints.map((item) => {
          const isSelected = item.id === selected.id
          const activeCount = activeCountByArch.get(item.id) ?? 0
          return h('button', {
            key: item.id,
            type: 'button',
            role: 'tab',
            'aria-selected': isSelected,
            disabled: isBusy,
            className: `dbt-arch-card${isSelected ? ' is-active' : ''}${item.isFallback ? ' is-fallback' : ''}`,
            'data-testid': `archetype-card-${item.id}`,
            onClick: () => pickArchetype(item.id),
          },
            h('div', { className: 'dbt-arch-card-top' },
              h('div', { className: 'dbt-arch-id-pair' },
                h('span', { className: 'dbt-arch-code dbt-tabular' }, item.code),
                h('code', { className: 'dbt-arch-id-key' }, item.id),
              ),
              h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } },
                h(Badge, { tone: activeCount > 0 ? 'brand' : 'muted' },
                  activeCount > 0
                    ? `${t('archActiveDealsPrefix')} ${activeCount} ${t('archActiveDealsSuffix')}`
                    : t('archNoActiveDeals')),
                item.customized ? h(Badge, { tone: 'success' }, t('archBadgeCustom')) : null,
              ),
            ),
            h('strong', { className: 'dbt-arch-card-name' }, isEn ? item.nameEn : item.nameZh),
            h('span', { className: 'dbt-arch-card-metric' }, isEn ? item.primaryMetricLabelEn : item.primaryMetricLabelZh),
          )
        }),
      ),

      h('div', { className: 'dbt-arch-detail', 'data-testid': 'archetype-detail-panel', 'data-archetype-id': selected.id },
        h('div', { className: 'dbt-arch-detail-head' },
          h('div', null,
            h('div', { className: 'dbt-arch-detail-title-row' },
              h('span', { className: 'dbt-arch-code dbt-tabular' }, selected.code),
              h('h3', { className: 'dbt-q-label', style: { margin: 0 } }, isEn ? selected.nameEn : selected.nameZh),
              h(Badge, { tone: 'neutral' },
                `${isEn ? selected.primaryMetricLabelEn : selected.primaryMetricLabelZh} · ${selected.primaryDirection === 'lower-better' ? t('archDirLower') : t('archDirHigher')}`,
              ),
            ),
            h('p', { className: 'dbt-detail-note', style: { margin: '6px 0 0' } }, isEn ? selected.summaryEn : selected.summaryZh),
          ),
          h('button', {
            type: 'button',
            className: 'dbt-arch-id-chip',
            'data-testid': 'arch-copy-slug-btn',
            onClick: () => { void handleCopy(`slug:${selected.slug}`, selected.slug) },
          },
            h('span', null, `${t('archCanonicalIdLabel')}${isEn ? ': ' : '：'}`),
            h('code', null, selected.slug),
            h('span', { className: 'dbt-arch-id-copy' }, copyState === `slug:${selected.slug}` ? t('studioCopied') : t('archCopyIdBtn')),
          ),
        ),

        h('nav', { className: 'dbt-studio-subtabs', role: 'tablist' },
          h('button', {
            type: 'button',
            role: 'tab',
            'aria-selected': subtab === 'flow',
            className: `dbt-studio-subtab${subtab === 'flow' ? ' is-active' : ''}`,
            'data-testid': 'studio-subtab-flow',
            onClick: () => setSubtab('flow'),
          }, t('studioSubtabFlow')),
          h('button', {
            type: 'button',
            role: 'tab',
            'aria-selected': subtab === 'formula',
            className: `dbt-studio-subtab${subtab === 'formula' ? ' is-active' : ''}`,
            'data-testid': 'studio-subtab-formula',
            onClick: () => setSubtab('formula'),
          }, t('studioSubtabFormula')),
          h('button', {
            type: 'button',
            role: 'tab',
            'aria-selected': subtab === 'customize',
            className: `dbt-studio-subtab${subtab === 'customize' ? ' is-active' : ''}`,
            'data-testid': 'studio-subtab-customize',
            onClick: () => setSubtab('customize'),
          }, t('studioSubtabCustomize')),
        ),

        subtab === 'flow' ? h('div', { className: 'dbt-studio-flow-panel', 'data-testid': 'archetype-workflow-stages' },
          sortedV2Waves.length > 0 && primaryV2Wf ? h('div', { className: 'dbt-studio-flow-split' },
            h('div', { className: 'dbt-wf-wave-rail' },
              sortedV2Waves.map(([waveIdx, waveSteps]) => {
                const isParallel = waveSteps.length > 1
                return h('div', {
                  key: String(waveIdx),
                  className: `dbt-wf-wave-col${isParallel ? ' dbt-wf-parallel-lane' : ''}`,
                },
                  h('div', { className: 'dbt-wf-wave-head' },
                    isEn ? `${t('wfAuditRoundLabel')} ${waveIdx + 1}` : `${t('wfAuditRoundLabel')} ${waveIdx + 1} 轮`,
                    isParallel ? h(Badge, { tone: 'brand' }, t('wfAuditParallelLabel')) : null,
                  ),
                  waveSteps.map((step) => {
                    const isPicked = activeV2Step?.stepId === step.stepId
                    return h('button', {
                      key: step.stepId,
                      type: 'button',
                      'aria-pressed': isPicked,
                      className: `dbt-wf-step-btn${isPicked ? ' is-selected' : ''}`,
                      'data-testid': `studio-step-card-${step.stepId}`,
                      onClick: () => {
                        setSelectedStepKey(step.stepId)
                        if (typeof document !== 'undefined' && typeof window !== 'undefined' && window.innerWidth <= 820) {
                          const inspector = document.querySelector<HTMLElement>('[data-testid="studio-step-inspector"]')
                          if (inspector && typeof inspector.scrollIntoView === 'function') {
                            inspector.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
                          }
                        }
                      },
                    },
                      h('span', { className: 'dbt-wf-step-title' }, isEn ? step.titleEn : step.titleZh),
                      h('span', { className: 'dbt-tv-meta dbt-icon-label' },
                        h(Icon, { name: 'lock', size: 11 }),
                        `${t('archInvariantCountLabel')} ${step.invariantCheckCount}`,
                        step.policyCheckCount > 0 ? h('span', { className: 'dbt-icon-label', style: { marginLeft: 4 } },
                          '· ',
                          h(Icon, { name: 'scale', size: 11 }),
                          `${t('archPolicyCountLabel')} ${step.policyCheckCount}`,
                        ) : null,
                      ),
                    )
                  }),
                )
              }),
            ),

            h('aside', { className: 'dbt-studio-inspector', 'data-testid': 'studio-step-inspector' },
              h('div', { className: 'dbt-tv-head' },
                h('strong', null, t('studioInspectorHeading')),
                activeV2Step ? h(Badge, { tone: activeV2Step.kind === 'host-deterministic' ? 'success' : 'brand' },
                  isEn ? activeV2Step.titleEn : activeV2Step.titleZh,
                ) : null,
              ),
              activeV2Step ? h('div', { className: 'dbt-studio-inspector-body' },
                activeV2Step.allowedEvidenceScopes.length > 0 ? h('div', { className: 'dbt-detail-note' },
                  `${t('wfAuditScopeLabel')}: ${activeV2Step.allowedEvidenceScopes.map((sc: string) => formatEvidenceScopeLabel(sc, isEn)).join(' · ')}`,
                ) : null,
                activeRoleSummary?.duty ? h('div', { className: 'dbt-studio-kv' },
                  h('strong', null, t('studioInspectorDuty')),
                  h('p', { className: 'dbt-detail-note', style: { margin: '2px 0 0' } }, isEn ? activeV2Step.titleEn : activeRoleSummary.duty),
                ) : null,
                !isEn && activeRoleSummary?.checks && activeRoleSummary.checks.length > 0 ? h('div', { className: 'dbt-studio-kv' },
                  h('strong', null, t('studioInspectorMustCheck')),
                  h('ul', { className: 'dbt-compact-list' },
                    activeRoleSummary.checks.map((c: string, idx: number) => h('li', { key: String(idx) }, c)),
                  ),
                ) : null,
                !isEn && activeRoleSummary?.bans && activeRoleSummary.bans.length > 0 ? h('div', { className: 'dbt-studio-kv' },
                  h('strong', null, t('studioInspectorBans')),
                  h('ul', { className: 'dbt-compact-list' },
                    activeRoleSummary.bans.map((b: string, idx: number) => h('li', { key: String(idx) }, b)),
                  ),
                ) : null,
                activeV2Step.entryChecks.length > 0 ? h('div', { className: 'dbt-studio-kv' },
                  h('strong', null, t('wfAuditEntryChecks')),
                  activeV2Step.entryChecks.map((chk: (typeof activeV2Step.entryChecks)[number]) => {
                    const badge = h(Badge, { tone: chk.lockLevel === 'invariant' ? 'muted' : 'brand' },
                      chk.lockLevel === 'invariant' ? t('wfAuditHardFloor') : t('wfAuditCompanyRule'),
                    )
                    const tip = t(chk.lockLevel === 'invariant' ? 'archCheckInvariantTip' : 'archCheckPolicyTip')
                    return h('div', { key: chk.id, className: 'dbt-wf-check-row' },
                      h('span', { className: 'dbt-icon-label' },
                        h(Icon, { name: chk.lockLevel === 'invariant' ? 'lock' : 'scale', size: 12 }),
                        isEn ? chk.labelEn : chk.labelZh,
                      ),
                      ui.Tooltip ? h(ui.Tooltip, { content: tip, placement: 'above' }, badge) : badge,
                    )
                  }),
                ) : null,
                activeV2Step.exitChecks.length > 0 ? h('div', { className: 'dbt-studio-kv' },
                  h('strong', null, t('wfAuditExitChecks')),
                  activeV2Step.exitChecks.map((chk: (typeof activeV2Step.exitChecks)[number]) => {
                    const badge = h(Badge, { tone: chk.lockLevel === 'invariant' ? 'muted' : 'brand' },
                      chk.lockLevel === 'invariant' ? t('wfAuditHardFloor') : t('wfAuditCompanyRule'),
                    )
                    const tip = t(chk.lockLevel === 'invariant' ? 'archCheckInvariantTip' : 'archCheckPolicyTip')
                    return h('div', { key: chk.id, className: 'dbt-wf-check-row' },
                      h('span', { className: 'dbt-icon-label' },
                        h(Icon, { name: chk.lockLevel === 'invariant' ? 'lock' : 'scale', size: 12 }),
                        isEn ? chk.labelEn : chk.labelZh,
                      ),
                      ui.Tooltip ? h(ui.Tooltip, { content: tip, placement: 'above' }, badge) : badge,
                    )
                  }),
                ) : null,
              ) : h('p', { className: 'dbt-detail-note' }, t('studioInspectorEmpty')),
            ),
          ) : h('div', { className: 'dbt-arch-stages' },
            stages.map((st: (typeof stages)[number]) => {
              const stageId = st.id as WorkflowStageId
              const stageWfs = workflows.filter((wf: WorkflowProjectionItem) => wf.stage === stageId && attachedSet.has(wf.id))
              return h('div', { key: stageId, className: `dbt-arch-stage${stageWfs.length > 0 ? ' has-wf' : ''}` },
                h('div', { className: 'dbt-arch-stage-head' },
                  h('span', { className: 'dbt-arch-stage-code dbt-tabular' }, st.code),
                  h('strong', null, isEn ? STAGE_LABEL_EN[stageId] : st.label),
                ),
                stageWfs.length > 0
                  ? stageWfs.map((wf: WorkflowProjectionItem) => {
                    const exec = EXECUTOR_LABELS[wf.executor] ?? { zh: wf.executor, en: wf.executor, tone: 'neutral' }
                    return h('div', { key: wf.id, className: 'dbt-arch-wf-item' },
                      h('div', { className: 'dbt-arch-wf-name' }, isEn ? STAGE_LABEL_EN[stageId] : wf.title),
                      h(Badge, { tone: exec.tone }, isEn ? exec.en : exec.zh),
                    )
                  })
                  : h('span', { className: 'dbt-detail-note' }, '—'),
              )
            }),
          ),

          selected.attachedWorkflowIds.length > 0 ? h('div', { className: 'dbt-arch-wf-ids' },
            h('span', { className: 'dbt-detail-note' }, `${t('archBoundWorkflowsHeading')}${isEn ? ': ' : '：'}`),
            selected.attachedWorkflowIds.map((wfId: string) => h('button', {
              key: wfId,
              type: 'button',
              className: 'dbt-arch-clause-id',
              'data-testid': `arch-workflow-id-${wfId}`,
              onClick: () => { void handleCopy(`wf:${wfId}`, wfId) },
            }, copyState === `wf:${wfId}` ? t('studioCopied') : wfId)),
          ) : null,

          mfgSweep ? h('div', { className: 'dbt-studio-moq-card', 'data-testid': 'studio-moq-sweep' },
            h('div', { className: 'dbt-tv-head' },
              h('strong', null, t('studioMoqSweepTitle')),
              h('span', { className: 'dbt-tv-meta dbt-tabular' },
                `${t('studioMoqBreakEven')}: ${mfgSweep.breakEvenQty === null ? t('studioMoqUnreachable') : mfgSweep.breakEvenQty.toString()}`,
              ),
            ),
            h('div', { className: 'dbt-studio-moq-grid dbt-tabular' },
              mfgSweep.scenarios.map((sc) => h('div', { key: String(sc.ratioBps), className: 'dbt-studio-moq-cell' },
                h('div', { className: 'dbt-tv-meta' }, `${formatBpsRoundedPct(sc.ratioBps)} · ${sc.orderQty}`),
                h('strong', null, formatCentsBig(sc.netProfitCents)),
                h('div', { className: 'dbt-tv-meta' }, `${formatPrimaryMetricBig(sc.marginBps, 'bps', isEn)} · ${verdictLabelOf(sc.verdict, t)}`),
              )),
            ),
          ) : null,
        ) : null,

        subtab === 'formula' ? h('div', { className: 'dbt-arch-detail-grid' },
          h('div', { className: 'dbt-arch-block' },
            h('h4', { className: 'dbt-arch-subhead' }, t('archCalcLogicHeading')),
            isEn
              ? h('p', { className: 'dbt-detail-note' }, t('archCalcLogicEnSummary'))
              : h('ol', { className: 'dbt-arch-formula-list' },
                selected.formulaSteps.map((step) => h('li', { key: String(step.order) },
                  h('strong', null, step.title),
                  h('div', { className: 'dbt-arch-expr' }, step.expr),
                  step.note ? h('div', { className: 'dbt-detail-note' }, step.note) : null,
                )),
              ),
          ),
          h('div', { className: 'dbt-arch-block' },
            h('h4', { className: 'dbt-arch-subhead' }, t('archClausesHeading')),
            h('ul', { className: 'dbt-arch-clause-list' },
              selected.clauseRules.map((c) => h('li', { key: c.id, className: 'dbt-arch-clause-item' },
                h('span', null,
                  h(Badge, { tone: c.severity === 'danger' ? 'danger' : c.severity === 'warn' ? 'warn' : 'muted' },
                    c.severity === 'danger' ? t('archSevDanger') : c.severity === 'warn' ? t('archSevWarn') : t('archSevInfo'),
                  ),
                  ' ',
                  isEn ? (ARCH_CLAUSES_EN_SUMMARY[c.id] ?? c.id) : c.label,
                ),
                h('button', {
                  type: 'button',
                  className: 'dbt-arch-clause-id',
                  'data-testid': `arch-clause-id-${c.id}`,
                  onClick: () => { void handleCopy(`clause:${c.id}`, c.id) },
                }, copyState === `clause:${c.id}` ? t('studioCopied') : c.id),
              )),
            ),
            !isEn && selected.pitfalls.length > 0 ? h('div', { className: 'dbt-studio-kv' },
              h('h4', { className: 'dbt-arch-subhead' }, t('studioPitfallsHeading')),
              h('ul', { className: 'dbt-compact-list' },
                selected.pitfalls.map((p, idx) => h('li', { key: String(idx) }, p)),
              ),
            ) : null,
          ),
        ) : null,

        subtab === 'customize' ? h('div', { className: 'dbt-studio-customize-panel', 'data-testid': 'studio-customize-panel' },
          customKernelActive ? h('div', { className: 'dbt-sandbox-banner stress', 'data-testid': 'studio-kernel-preview-note' }, t('studioKernelPreviewNote')) : null,
          baseEval && customEval ? h('div', { className: 'dbt-studio-trial-strip', 'data-testid': 'studio-trial-preview' },
            h('strong', null,
              `${t('studioTrialTitle')}${!isEn && trialDeal?.title ? ` · ${trialDeal.title}` : (isEn && trialDeal?.dealId ? ` · ${trialDeal.dealId}` : '')}`,
            ),
            !hasDraftEdits && baseEval.verdict === customEval.verdict && baseEval.netProfitCents === customEval.netProfitCents
              ? h('p', { className: 'dbt-trial-neutral', 'data-testid': 'studio-trial-neutral' },
                `${verdictLabelOf(baseEval.verdict, t)} · ${formatCentsBig(baseEval.netProfitCents)} — ${t('studioTrialNoChanges')}`,
              )
              : h('div', { className: 'dbt-audit-delta-grid dbt-tabular' },
                h('div', { className: 'dbt-audit-delta-col' },
                  h('span', { className: 'dbt-audit-delta-lbl' }, t('studioTrialBaseline')),
                  h('strong', null, `${verdictLabelOf(baseEval.verdict, t)} · ${formatCentsBig(baseEval.netProfitCents)}`),
                ),
                h('div', { className: 'dbt-audit-delta-arrow', 'aria-hidden': true }, '→'),
                h('div', { className: 'dbt-audit-delta-col is-locked' },
                  h('span', { className: 'dbt-audit-delta-lbl' }, t('studioTrialCustom')),
                  h('strong', null, `${verdictLabelOf(customEval.verdict, t)} · ${formatCentsBig(customEval.netProfitCents)}`),
                ),
              ),
          ) : null,

          h('div', { className: 'dbt-arch-thresholds' },
            Object.entries(limits).map(([key, range]) => {
              const curVal = effectiveThresholds[key] ?? selected.defaultThresholds[key] ?? range.min
              const isChanged = curVal !== (selected.thresholds[key] ?? selected.defaultThresholds[key])
              const sliderBounds = sliderBoundsForThreshold(key, range, curVal)
              const inputId = `arch-input-${selected.id}-${key}`
              const labelText = isEn ? range.labelEn : range.labelZh
              const isBps = range.unit === 'bps'
              const displayValue = draftTextForSelected[key] ?? formatThresholdInputDisplay(curVal, range.unit)
              return h('div', { key, className: `dbt-arch-field${isChanged ? ' is-changed' : ''}` },
                h('label', { htmlFor: inputId, className: 'dbt-arch-field-label' },
                  h('span', { className: 'dbt-arch-field-title-wrap' },
                    h('span', null, labelText),
                    ui.Tooltip
                      ? h(ui.Tooltip, { content: `${t('archParamKeyTip')}: ${key}`, placement: 'above' },
                        h('code', { className: 'dbt-arch-param-key', 'data-testid': `arch-param-key-${key}` }, key),
                      )
                      : h('code', { className: 'dbt-arch-param-key', 'data-testid': `arch-param-key-${key}` }, key),
                  ),
                  h('span', { className: 'dbt-arch-field-cur dbt-tabular' }, formatThresholdValue(curVal, range.unit, isEn)),
                ),
                h('input', {
                  type: 'range',
                  className: 'dbt-range',
                  'aria-label': labelText,
                  'data-testid': `studio-slider-${selected.id}-${key}`,
                  min: String(sliderBounds.min),
                  max: String(sliderBounds.max),
                  step: String(sliderBounds.step),
                  value: String(curVal),
                  disabled: isBusy,
                  onChange: (ev: { readonly target: { readonly value: string } }) => {
                    const numVal = Number(ev.target.value)
                    handleThresholdChange(key, Number.isFinite(numVal) ? formatThresholdInputDisplay(numVal, range.unit) : ev.target.value)
                  },
                }),
                h('div', { className: 'dbt-arch-input-wrap' },
                  h('input', {
                    id: inputId,
                    type: isBps ? 'text' : 'number',
                    inputMode: isBps ? 'decimal' : 'numeric',
                    className: 'dbt-input dbt-tabular',
                    'aria-label': labelText,
                    'aria-invalid': invalidThresholdKeys.includes(key) ? 'true' : undefined,
                    'data-testid': `arch-input-${selected.id}-${key}`,
                    ...(isBps ? {} : { min: String(range.min), max: String(range.max) }),
                    value: displayValue,
                    disabled: isBusy,
                    onChange: (ev: { readonly target: { readonly value: string } }) => handleThresholdChange(key, ev.target.value),
                  }),
                  isBps ? h('span', { className: 'dbt-arch-input-unit', 'aria-hidden': true }, '%') : null,
                ),
                invalidThresholdKeys.includes(key)
                  ? h('span', { className: 'dbt-inline-error', role: 'alert' }, t('studioThresholdInvalid'))
                  : null,
              )
            }),
          ),

          h('div', { className: 'dbt-studio-kv' },
            h('h4', { className: 'dbt-arch-subhead' }, t('archClausesHeading')),
            h('div', { className: 'dbt-studio-toggle-list' },
              selected.clauseRules.map((c) => {
                const enabled = !effectiveDisabledClauses.includes(c.id)
                return h('div', { key: c.id, className: 'dbt-studio-toggle-row' },
                  h('label', { className: 'dbt-studio-toggle-label' },
                    h('input', {
                      type: 'checkbox',
                      checked: enabled,
                      disabled: isBusy,
                      onChange: () => handleToggleClause(c.id),
                    }),
                    h('span', null, isEn ? (ARCH_CLAUSES_EN_SUMMARY[c.id] ?? c.id) : c.label),
                  ),
                  h('button', {
                    type: 'button',
                    className: 'dbt-arch-clause-id',
                    'data-testid': `arch-clause-id-${c.id}`,
                    onClick: () => { void handleCopy(`clause:${c.id}`, c.id) },
                  }, copyState === `clause:${c.id}` ? t('studioCopied') : c.id),
                )
              }),
            ),
          ),

          primaryV2Wf?.v2Summary ? h('div', { className: 'dbt-studio-kv' },
            h('h4', { className: 'dbt-arch-subhead' }, t('wfAuditCompanyRule')),
            primaryV2Wf.v2Summary.steps.flatMap((step: (typeof v2Steps)[number]) => step.exitChecks.map((chk: (typeof v2Steps)[number]['exitChecks'][number]) => {
              if (chk.lockLevel === 'invariant') {
                return h('div', { key: `${step.stepId}-${chk.id}`, className: 'dbt-wf-check-row is-locked' },
                  h('span', { className: 'dbt-icon-label' },
                    h(Icon, { name: 'lock', size: 12 }),
                    isEn ? chk.labelEn : chk.labelZh,
                  ),
                  h(Badge, { tone: 'muted' }, t('studioLockedFloorNote')),
                )
              }
              const curAction = policyEditsForSelected[chk.id]
                ?? (chk.onFail === 'escalate-boss' ? 'escalate-boss' : 'downgrade-unverified')
              return h('div', { key: `${step.stepId}-${chk.id}`, className: 'dbt-wf-check-row' },
                h('span', { className: 'dbt-icon-label' },
                  h(Icon, { name: 'scale', size: 12 }),
                  isEn ? chk.labelEn : chk.labelZh,
                ),
                h('select', {
                  className: 'dbt-select',
                  'aria-label': isEn ? chk.labelEn : chk.labelZh,
                  value: curAction,
                  disabled: isBusy,
                  onChange: (ev: { readonly target: { readonly value: string } }) => handlePolicyActionChange(
                    chk.id,
                    ev.target.value === 'escalate-boss' ? 'escalate-boss' : 'downgrade-unverified',
                  ),
                },
                  h('option', { value: 'downgrade-unverified' }, t('studioPolicyDowngrade')),
                  h('option', { value: 'escalate-boss' }, t('studioPolicyEscalate')),
                ),
              )
            })),
          ) : null,

          validationError ? h('div', {
            className: 'dbt-sandbox-banner invalid',
            'data-testid': 'studio-validation-banner',
          }, t('archPercentInputErr')) : null,
          !canPersistOverrides ? h('div', { className: 'dbt-sandbox-banner stress' }, t('studioReadonlySharedNote')) : null,
          persistState.status === 'saved' || persistState.status === 'reset' || persistState.status === 'error' ? h('div', {
            className: `dbt-sandbox-banner ${persistState.status === 'error' ? 'invalid' : 'ok'}`,
            'data-testid': 'studio-persist-banner',
          }, persistState.message) : null,

          h('div', { className: 'dbt-studio-save-bar' },
            canPersistOverrides ? h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-primary',
              'data-testid': 'studio-save-btn',
              disabled: isBusy || validationError || !hasDraftEdits,
              title: isBusy ? t('studioSaveDisabledBusy') : (!hasDraftEdits ? t('studioSaveDisabledDirty') : undefined),
              onClick: () => { void handleSaveLive() },
            }, isBusy ? t('studioSavingBtn') : t('studioSaveBtn')) : null,
            canPersistOverrides && !isBusy && !validationError && !hasDraftEdits
              ? h('span', { className: 'dbt-detail-note', style: { marginTop: 0 } }, t('studioSaveDisabledDirty'))
              : null,
            canPersistOverrides && hist?.canUndo ? h('button', {
              type: 'button',
              className: 'dbt-btn',
              'data-testid': 'studio-undo-btn',
              disabled: isBusy,
              onClick: () => { void handleUndoOrReset('undo') },
            }, t('studioUndoBtn')) : null,
            canPersistOverrides && (hist?.hasOverrides || selected.customized) ? h('button', {
              type: 'button',
              className: 'dbt-btn',
              'data-testid': 'studio-reset-btn',
              disabled: isBusy,
              onClick: () => { void handleUndoOrReset('reset') },
            }, t('studioResetBtn')) : null,
            hasDraftEdits ? h('button', {
              type: 'button',
              className: 'dbt-btn dbt-btn-ghost',
              'data-testid': 'studio-reset-draft-btn',
              disabled: isBusy,
              onClick: handleResetDraft,
            }, t('archResetDraft')) : null,
          ),
        ) : null,

        h('details', { className: 'dbt-arch-consultant', 'data-testid': 'archetype-consultant-drawer' },
          h('summary', null,
            h('span', null, t('archConsultantTitle')),
            h(Badge, { tone: overrideFiles.hasChanges ? 'brand' : 'muted' },
              overrideFiles.hasChanges ? t('archConsultantChanged') : t('archConsultantClean'),
            ),
          ),
          h('div', { className: 'dbt-arch-consultant-body' },
            h('div', { className: 'dbt-arch-path-row' },
              h('span', { className: 'dbt-detail-note' }, t('archConsultantPaths')),
              h('code', null, `${overridePathRoot}/${selected.slug}/economics.override.json`),
            ),
            v2WorkflowsForDrawer.length > 0 ? h('div', { className: 'dbt-consultant-wf', 'data-testid': 'consultant-v2-wf-table' },
              h('strong', null, t('archConsultantWfHeading')),
              v2WorkflowsForDrawer.map((wf) => {
                const sum = wf.v2Summary!
                return h('div', { key: wf.id, className: 'dbt-consultant-wf-card' },
                  h('div', { className: 'dbt-consultant-wf-meta' },
                    h('code', null, wf.id),
                    h('span', { className: 'dbt-tv-meta' },
                      `${sum.waveCount} wave · ${sum.roleCount} role · ${sum.gateCheckCount} gate`,
                    ),
                    h(Badge, { tone: 'neutral' }, `${t('archConsultantWfLockInv')} ${sum.invariantCheckCount}`),
                    h(Badge, { tone: 'brand' }, `${t('archConsultantWfLockPol')} ${sum.policyCheckCount}`),
                  ),
                )
              }),
              wfOverridePreview ? h('div', { className: 'dbt-arch-export-block' },
                h('div', { className: 'dbt-sandbox-head' },
                  h('code', null, `${overridePathRoot}/${selected.slug}/workflows.override.json`),
                  h('div', { style: { display: 'flex', gap: 6 } },
                    h('button', {
                      type: 'button',
                      className: 'dbt-btn',
                      onClick: () => { void handleCopy('workflows.override.json', wfOverridePreview) },
                    }, copyState === 'workflows.override.json' ? t('studioCopied') : (copyState === 'err:workflows.override.json' ? t('copyFailed') : t('studioCopyJson'))),
                    h('button', {
                      type: 'button',
                      className: 'dbt-btn',
                      onClick: () => downloadTextFile('workflows.override.json', wfOverridePreview),
                    }, t('studioDownloadJson')),
                  ),
                ),
                h('pre', { className: 'dbt-code-pre' }, wfOverridePreview),
              ) : null,
            ) : null,
            overrideFiles.economics ? h('div', { className: 'dbt-arch-export-block' },
              h('div', { className: 'dbt-sandbox-head' },
                h('code', null, `${overridePathRoot}/${selected.slug}/economics.override.json`),
                h('div', { style: { display: 'flex', gap: 6 } },
                  h('button', {
                    type: 'button',
                    className: 'dbt-btn',
                    onClick: () => { void handleCopy('economics.override.json', overrideFiles.economics!) },
                  }, copyState === 'economics.override.json' ? t('studioCopied') : (copyState === 'err:economics.override.json' ? t('copyFailed') : t('studioCopyJson'))),
                  h('button', {
                    type: 'button',
                    className: 'dbt-btn',
                    onClick: () => downloadTextFile('economics.override.json', overrideFiles.economics!),
                  }, t('studioDownloadJson')),
                ),
              ),
              h('pre', { className: 'dbt-code-pre' }, overrideFiles.economics),
            ) : h('p', { className: 'dbt-detail-note' }, t('archConsultantNoDiff')),
            overrideFiles.experience ? h('div', { className: 'dbt-arch-export-block' },
              h('div', { className: 'dbt-sandbox-head' },
                h('code', null, `${overridePathRoot}/${selected.slug}/experience.override.json`),
                h('div', { style: { display: 'flex', gap: 6 } },
                  h('button', {
                    type: 'button',
                    className: 'dbt-btn',
                    onClick: () => { void handleCopy('experience.override.json', overrideFiles.experience!) },
                  }, copyState === 'experience.override.json' ? t('studioCopied') : (copyState === 'err:experience.override.json' ? t('copyFailed') : t('studioCopyJson'))),
                  h('button', {
                    type: 'button',
                    className: 'dbt-btn',
                    onClick: () => downloadTextFile('experience.override.json', overrideFiles.experience!),
                  }, t('studioDownloadJson')),
                ),
              ),
              h('pre', { className: 'dbt-code-pre' }, overrideFiles.experience),
            ) : null,
          ),
        ),
      ),
      h('span', { 'data-testid': 'archetype-hub-end', hidden: true }),
    )
  }
}
