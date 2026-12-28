/**
 * Single-owner 5-tier `EffectivePolicy` resolution kernel (browser-safe).
 * Eliminates the manual `respectInputThresholds` + `explicitThresholdKeys`
 * double-flag protocol across top-level deals, composite sub-packages, and
 * `runMoqStressSweep`.
 */
import {
  KERNEL_ALERT_DEFAULTS,
  isPlainRecord,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealBlueprintOverlay,
  type DealBlueprintOverlayItem,
  type LeafArchetypeId,
  type RawDealAnalyzeInput,
} from '../../deal-economics-core.ts'
import { createNullProtoDict, redactErrorText } from '../../schema-boundary.ts'
import {
  ARCHETYPE_THRESHOLD_LIMITS,
  type ArchetypeOverrideFiles,
  type DealArchetypeBlueprintRecord,
} from './types-and-aliases.ts'

export type ThresholdResolutionMode =
  | { readonly kind: 'company-policy-wins' }
  | {
    readonly kind: 'explicit-caller-keys-win'
    readonly explicitKeys: ReadonlySet<string>
    readonly explicitSubKeys?: ReadonlyMap<number, ReadonlySet<string>>
  }

export interface EffectivePolicy {
  readonly archetypeId: DealArchetypeId
  readonly thresholds: Readonly<Record<string, number>>
  readonly defaultThresholds: Readonly<Record<string, number>>
  readonly overriddenThresholdKeys: readonly string[]
  readonly blueprint: DealArchetypeBlueprintRecord
  readonly blueprintById?: ReadonlyMap<DealArchetypeId, DealArchetypeBlueprintRecord>
  readonly resolutionMode: ThresholdResolutionMode
}

export interface ResolveEffectivePolicyOptions {
  readonly blueprintById?: ReadonlyMap<DealArchetypeId, DealArchetypeBlueprintRecord>
  readonly explicitKeys?: ReadonlySet<string>
  readonly explicitSubKeys?: ReadonlyMap<number, ReadonlySet<string>>
}

export const FIXED_DELIVERY_THRESHOLD_KEYS = ['floorMarginBps', 'targetMarginBps', 'maxStandardWarrantyYears', 'minAdvanceRatioBps', 'fundingDaysAlert'] as const
export const TRADE_EPC_THRESHOLD_KEYS = ['floorNetMarginBps', 'targetNetMarginBps', 'peakCashCapCents', 'logisticsVatRateBps', 'retentionExtraDays'] as const
export const SAAS_THRESHOLD_KEYS = ['maxPaybackMonthsTenths', 'targetPaybackMonthsTenths', 'floorMarginBps', 'targetMarginBps'] as const
export const MARGIN_THRESHOLD_KEYS = ['floorMarginBps', 'targetMarginBps'] as const

const LAYER0_THRESHOLD_DEFAULTS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  'fixed-delivery': {
    floorMarginBps: 1200,
    targetMarginBps: 1800,
    maxStandardWarrantyYears: 2,
    minAdvanceRatioBps: 3000,
    fundingDaysAlert: 120,
  },
  'trade-epc': {
    floorNetMarginBps: 600,
    targetNetMarginBps: 1200,
    peakCashCapCents: 500_000_000,
    logisticsVatRateBps: 600,
    retentionExtraDays: 60,
  },
  'recurring-saas': {
    maxPaybackMonthsTenths: 120,
    targetPaybackMonthsTenths: 80,
    floorMarginBps: 2500,
    targetMarginBps: 4500,
  },
  'time-material': {
    floorMarginBps: 2000,
    targetMarginBps: 3000,
  },
  'milestone-mfg': {
    floorMarginBps: 1500,
    targetMarginBps: 2400,
  },
  composite: {
    floorMarginBps: 1200,
    targetMarginBps: 1800,
  },
  'general-fallback': {
    floorMarginBps: 1500,
    targetMarginBps: 2500,
  },
}

function collectOverrideKeysFromObject(
  obj: unknown,
  fields: readonly string[],
  layer0: Readonly<Record<string, number>> | undefined,
): Set<string> {
  const keys = new Set<string>()
  if (!isPlainRecord(obj)) return keys
  for (const field of fields) {
    if (!Object.hasOwn(obj, field) || obj[field] === undefined) continue
    if (layer0 !== undefined && Object.hasOwn(layer0, field) && obj[field] === layer0[field]) continue
    keys.add(field)
  }
  return keys
}

/**
 * Collect caller threshold overrides from a deal payload.
 * Present Layer 0 defaults are treated as undeclared so Layer 1 overlays still apply;
 * values that differ from Layer 0 win key-by-key, matching deals_analyze_deal explicit overrides.
 */
export function collectExplicitThresholdKeysFromDeal(dealInput: unknown): Set<string> {
  const keys = new Set<string>()
  if (!isPlainRecord(dealInput)) return keys
  const merge = (next: ReadonlySet<string>) => { for (const key of next) keys.add(key) }
  const fd = isPlainRecord(dealInput.fixedDelivery) ? dealInput.fixedDelivery : undefined
  merge(collectOverrideKeysFromObject(fd?.rules, FIXED_DELIVERY_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['fixed-delivery']))
  merge(collectOverrideKeysFromObject(dealInput.tradeEpc, TRADE_EPC_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['trade-epc']))
  merge(collectOverrideKeysFromObject(dealInput.recurringSaas, SAAS_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['recurring-saas']))
  merge(collectOverrideKeysFromObject(dealInput.timeMaterial, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['time-material']))
  merge(collectOverrideKeysFromObject(dealInput.milestoneMfg, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['milestone-mfg']))
  merge(collectOverrideKeysFromObject(dealInput.composite, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS.composite))
  merge(collectOverrideKeysFromObject(dealInput.generalFallback, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['general-fallback']))
  return keys
}

export function collectExplicitCompositeSubKeysFromDeal(dealInput: unknown): Map<number, Set<string>> {
  const out = new Map<number, Set<string>>()
  if (!isPlainRecord(dealInput) || !isPlainRecord(dealInput.composite) || !Array.isArray(dealInput.composite.subPackages)) {
    return out
  }
  dealInput.composite.subPackages.forEach((rawSp, idx) => {
    if (!isPlainRecord(rawSp)) return
    const keys = new Set<string>()
    const merge = (next: ReadonlySet<string>) => { for (const key of next) keys.add(key) }
    const fd = isPlainRecord(rawSp.fixedDelivery) ? rawSp.fixedDelivery : undefined
    merge(collectOverrideKeysFromObject(fd?.rules, FIXED_DELIVERY_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['fixed-delivery']))
    merge(collectOverrideKeysFromObject(rawSp.tradeEpc, TRADE_EPC_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['trade-epc']))
    merge(collectOverrideKeysFromObject(rawSp.recurringSaas, SAAS_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['recurring-saas']))
    merge(collectOverrideKeysFromObject(rawSp.timeMaterial, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['time-material']))
    merge(collectOverrideKeysFromObject(rawSp.milestoneMfg, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['milestone-mfg']))
    merge(collectOverrideKeysFromObject(rawSp.generalFallback, MARGIN_THRESHOLD_KEYS, LAYER0_THRESHOLD_DEFAULTS['general-fallback']))
    if (keys.size > 0) out.set(idx, keys)
  })
  return out
}

export function resolveEffectivePolicy(
  blueprint: DealArchetypeBlueprintRecord,
  options: ResolveEffectivePolicyOptions = {},
): EffectivePolicy {
  const hasExplicit = options.explicitKeys !== undefined || options.explicitSubKeys !== undefined
  const resolutionMode: ThresholdResolutionMode = hasExplicit
    ? {
      kind: 'explicit-caller-keys-win',
      explicitKeys: options.explicitKeys ?? new Set<string>(),
      ...(options.explicitSubKeys ? { explicitSubKeys: options.explicitSubKeys } : {}),
    }
    : { kind: 'company-policy-wins' }
  return {
    archetypeId: blueprint.id,
    thresholds: blueprint.thresholds,
    defaultThresholds: blueprint.defaultThresholds,
    overriddenThresholdKeys: blueprint.overriddenThresholdKeys,
    blueprint,
    ...(options.blueprintById ? { blueprintById: options.blueprintById } : {}),
    resolutionMode,
  }
}

function resolveThreshold(
  mode: ThresholdResolutionMode,
  overriddenKeys: ReadonlySet<string>,
  thresholds: Readonly<Record<string, number>>,
  key: string,
  inputVal: number | undefined,
  archetypeId: DealArchetypeId,
): number | undefined {
  if (mode.kind === 'explicit-caller-keys-win') {
    if (mode.explicitKeys.has(key) && inputVal !== undefined) {
      const limits = ARCHETYPE_THRESHOLD_LIMITS[archetypeId]?.[key]
      if (limits !== undefined && (typeof inputVal !== 'number' || !Number.isSafeInteger(inputVal)
        || inputVal < limits.min || inputVal > limits.max)) {
        throw new Error('invalid argument: 显式阈值超出该单型的阈值合法范围，拒绝覆盖 Layer 1 基线')
      }
      return inputVal
    }
    // Omitted keys read the merged blueprint even under partial explicit sets (BUG-498).
    if (Object.hasOwn(thresholds, key)) return thresholds[key]
    return inputVal
  }
  if (inputVal === undefined) return Object.hasOwn(thresholds, key) ? thresholds[key] : undefined
  if (overriddenKeys.has(key) && Object.hasOwn(thresholds, key)) return thresholds[key]
  return inputVal
}

function requireHydratedThreshold(resolved: number | undefined, inputVal: number | undefined, key: string): number {
  const value = resolved ?? inputVal
  if (value === undefined) throw new Error(`单型蓝图与输入均缺少必填阈值：${redactErrorText(key)}`)
  return value
}

function applySingleArchetypeThresholds(
  input: RawDealAnalyzeInput,
  blueprint: DealArchetypeBlueprintRecord,
  mode: ThresholdResolutionMode,
): DealAnalyzeInput {
  const overridden = new Set(blueprint.overriddenThresholdKeys)
  const th = blueprint.thresholds

  if (input.archetypeId === 'fixed-delivery' && input.fixedDelivery) {
    const curRules = input.fixedDelivery.rules ?? {}
    const nextRules = createNullProtoDict<number>()
    for (const key of FIXED_DELIVERY_THRESHOLD_KEYS) {
      const val = resolveThreshold(mode, overridden, th, key, curRules[key], blueprint.id)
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
        floorNetMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'floorNetMarginBps', t.floorNetMarginBps, blueprint.id), t.floorNetMarginBps, 'floorNetMarginBps'),
        targetNetMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'targetNetMarginBps', t.targetNetMarginBps, blueprint.id), t.targetNetMarginBps, 'targetNetMarginBps'),
        peakCashCapCents: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'peakCashCapCents', t.peakCashCapCents, blueprint.id), t.peakCashCapCents, 'peakCashCapCents'),
        logisticsVatRateBps: resolveThreshold(mode, overridden, th, 'logisticsVatRateBps', t.logisticsVatRateBps, blueprint.id) ?? t.logisticsVatRateBps,
        retentionExtraDays: resolveThreshold(mode, overridden, th, 'retentionExtraDays', t.retentionExtraDays, blueprint.id) ?? t.retentionExtraDays,
      },
    }
  }
  if (input.archetypeId === 'recurring-saas' && input.recurringSaas) {
    const s = input.recurringSaas
    return {
      ...(input as DealAnalyzeInput),
      recurringSaas: {
        ...s,
        maxPaybackMonthsTenths: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'maxPaybackMonthsTenths', s.maxPaybackMonthsTenths, blueprint.id), s.maxPaybackMonthsTenths, 'maxPaybackMonthsTenths'),
        targetPaybackMonthsTenths: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'targetPaybackMonthsTenths', s.targetPaybackMonthsTenths, blueprint.id), s.targetPaybackMonthsTenths, 'targetPaybackMonthsTenths'),
        floorMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'floorMarginBps', s.floorMarginBps, blueprint.id), s.floorMarginBps, 'floorMarginBps'),
        targetMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'targetMarginBps', s.targetMarginBps, blueprint.id), s.targetMarginBps, 'targetMarginBps'),
      },
    }
  }
  if (input.archetypeId === 'time-material' && input.timeMaterial) {
    const tm = input.timeMaterial
    return {
      ...(input as DealAnalyzeInput),
      timeMaterial: {
        ...tm,
        floorMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'floorMarginBps', tm.floorMarginBps, blueprint.id), tm.floorMarginBps, 'floorMarginBps'),
        targetMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'targetMarginBps', tm.targetMarginBps, blueprint.id), tm.targetMarginBps, 'targetMarginBps'),
      },
    }
  }
  if (input.archetypeId === 'milestone-mfg' && input.milestoneMfg) {
    const m = input.milestoneMfg
    return {
      ...(input as DealAnalyzeInput),
      milestoneMfg: {
        ...m,
        floorMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'floorMarginBps', m.floorMarginBps, blueprint.id), m.floorMarginBps, 'floorMarginBps'),
        targetMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'targetMarginBps', m.targetMarginBps, blueprint.id), m.targetMarginBps, 'targetMarginBps'),
      },
    }
  }
  if (input.archetypeId === 'composite' && input.composite) {
    const c = input.composite
    return {
      ...(input as DealAnalyzeInput),
      composite: {
        ...(c as DealAnalyzeInput['composite'] & object),
        floorMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'floorMarginBps', c.floorMarginBps, blueprint.id), c.floorMarginBps, 'floorMarginBps'),
        targetMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'targetMarginBps', c.targetMarginBps, blueprint.id), c.targetMarginBps, 'targetMarginBps'),
      },
    }
  }
  if (input.archetypeId === 'general-fallback' && input.generalFallback) {
    const g = input.generalFallback
    return {
      ...(input as DealAnalyzeInput),
      generalFallback: {
        ...g,
        floorMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'floorMarginBps', g.floorMarginBps, blueprint.id), g.floorMarginBps, 'floorMarginBps'),
        targetMarginBps: requireHydratedThreshold(resolveThreshold(mode, overridden, th, 'targetMarginBps', g.targetMarginBps, blueprint.id), g.targetMarginBps, 'targetMarginBps'),
      },
    }
  }
  return input as DealAnalyzeInput
}

/**
 * Apply an `EffectivePolicy` across both top-level deal fields and any
 * `composite.subPackages[]` in a single pass.
 */
export function applyEffectivePolicyToInput(
  input: RawDealAnalyzeInput,
  policy: EffectivePolicy,
): DealAnalyzeInput {
  const topHydrated = applySingleArchetypeThresholds(input, policy.blueprint, policy.resolutionMode)
  if (topHydrated.archetypeId !== 'composite' || !topHydrated.composite || !policy.blueprintById) {
    return topHydrated
  }
  const explicitByIndex = policy.resolutionMode.kind === 'explicit-caller-keys-win'
    ? policy.resolutionMode.explicitSubKeys
    : undefined
  const nextSubPackages = topHydrated.composite.subPackages.map((sp, index) => {
    const childBp = policy.blueprintById!.get(sp.archetypeId)
    if (!childBp) return sp
    const subExplicit = explicitByIndex?.get(index)
    const childMode: ThresholdResolutionMode = policy.resolutionMode.kind === 'explicit-caller-keys-win'
      ? { kind: 'explicit-caller-keys-win', explicitKeys: subExplicit ?? new Set<string>() }
      : { kind: 'company-policy-wins' }
    const childWrapper: RawDealAnalyzeInput = {
      archetypeId: sp.archetypeId,
      dealId: sp.id,
      title: sp.label,
      customer: topHydrated.customer,
      asOf: topHydrated.asOf,
      ...(sp.fixedDelivery ? { fixedDelivery: sp.fixedDelivery } : {}),
      ...(sp.tradeEpc ? { tradeEpc: sp.tradeEpc } : {}),
      ...(sp.recurringSaas ? { recurringSaas: sp.recurringSaas } : {}),
      ...(sp.timeMaterial ? { timeMaterial: sp.timeMaterial } : {}),
      ...(sp.milestoneMfg ? { milestoneMfg: sp.milestoneMfg } : {}),
      ...(sp.generalFallback ? { generalFallback: sp.generalFallback } : {}),
      unknowns: [],
      evidence: [],
    }
    const hydrated = applySingleArchetypeThresholds(childWrapper, childBp, childMode)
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
    ...topHydrated,
    composite: {
      ...topHydrated.composite,
      subPackages: nextSubPackages,
    },
  } as DealAnalyzeInput
}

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
  // Builtin clauseRules are a display/disable catalog; the kernel owns their triggers.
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
      if (!childOverlays) childOverlays = createNullProtoDict<DealBlueprintOverlayItem>() as Partial<Record<LeafArchetypeId, DealBlueprintOverlayItem>>
      childOverlays[id] = item
    }
  }
  if (!base && !childOverlays) return undefined
  return {
    ...(base ?? {}),
    ...(childOverlays ? { childOverlays } : {}),
  }
}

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
  const diffThresholds = createNullProtoDict<number>()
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
