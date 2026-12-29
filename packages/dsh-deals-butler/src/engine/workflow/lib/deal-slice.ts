/**
 * Browser-safe deal payload inspection, step input slicing, metric derivation,
 * downgraded-flag stripping, and blocking-unknown check for v2 workflows.
 */
import { ANALYZE_PAYLOAD_SCHEMAS } from '../../analyze-payload-schemas.ts'
import { DEFAULT_ARCHETYPE_THRESHOLDS, evaluateDealEconomics, isDealAnalyzeInput, isPlainRecord, type DealArchetypeId } from '../../deal-economics-core.ts'
import { resolveArchetypeIdAlias } from '../../policy/values.ts'
import { FIXED_DELIVERY_THRESHOLD_KEYS, MARGIN_THRESHOLD_KEYS, SAAS_THRESHOLD_KEYS, TRADE_EPC_THRESHOLD_KEYS } from '../../policy/index.ts'
import type { WorkflowStepSpec } from '../contract.ts'
import { validateDshSubsetValue } from './dsh-schema.ts'

const ANALYZE_ARCHETYPE_PAYLOAD_KEY: Readonly<Record<string, string>> = {
  'fixed-delivery': 'fixedDelivery',
  'trade-epc': 'tradeEpc',
  'recurring-saas': 'recurringSaas',
  'time-material': 'timeMaterial',
  'milestone-mfg': 'milestoneMfg',
  composite: 'composite',
  'general-fallback': 'generalFallback',
}

function clonePlainValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => clonePlainValue(item))
  if (!isPlainRecord(value)) return value
  const out: Record<string, unknown> = Object.create(null)
  for (const [key, child] of Object.entries(value)) out[key] = clonePlainValue(child)
  return out
}

function fillMissingThresholds(
  archetypeId: string,
  target: Record<string, unknown>,
  keys: readonly string[],
  prefix: string,
  missingOut: string[],
): void {
  const defaults = Object.hasOwn(DEFAULT_ARCHETYPE_THRESHOLDS, archetypeId)
    ? DEFAULT_ARCHETYPE_THRESHOLDS[archetypeId as DealArchetypeId]
    : undefined
  for (const key of keys) {
    if (target[key] === undefined || target[key] === null) {
      if (defaults !== undefined && Object.hasOwn(defaults, key)) {
        target[key] = defaults[key]
      } else {
        missingOut.push(`missing required property "${prefix}.${key}"`)
      }
    }
  }
}

function fillPayloadThresholds(
  archetypeId: string,
  payload: unknown,
  prefix: string,
  missingOut: string[],
): void {
  if (!isPlainRecord(payload)) return
  if (archetypeId === 'fixed-delivery') {
    if (isPlainRecord(payload.rules)) {
      fillMissingThresholds(archetypeId, payload.rules, FIXED_DELIVERY_THRESHOLD_KEYS, `${prefix}.rules`, missingOut)
    }
    return
  }
  if (archetypeId === 'trade-epc') {
    fillMissingThresholds(archetypeId, payload, TRADE_EPC_THRESHOLD_KEYS, prefix, missingOut)
    return
  }
  if (archetypeId === 'recurring-saas') {
    fillMissingThresholds(archetypeId, payload, SAAS_THRESHOLD_KEYS, prefix, missingOut)
    return
  }
  if (archetypeId === 'time-material' || archetypeId === 'milestone-mfg' || archetypeId === 'general-fallback') {
    fillMissingThresholds(archetypeId, payload, MARGIN_THRESHOLD_KEYS, prefix, missingOut)
  }
}

function hydrateDealInputForKernelProbe(dealInput: unknown): { readonly probe: unknown; readonly missing: string[] } {
  const missing: string[] = []
  if (!isPlainRecord(dealInput)) return { probe: dealInput, missing }
  const probe = clonePlainValue(dealInput) as Record<string, unknown>
  if (typeof probe.archetypeId === 'string') {
    probe.archetypeId = resolveArchetypeIdAlias(probe.archetypeId) ?? probe.archetypeId
  }
  if (typeof probe.title !== 'string' || probe.title.trim() === '') {
    probe.title = typeof probe.dealId === 'string' && probe.dealId.trim() !== '' ? probe.dealId : '未命名单据'
  }
  if (typeof probe.customer !== 'string') probe.customer = ''
  if (typeof probe.asOf !== 'string' || probe.asOf.trim() === '') probe.asOf = '1970-01-01'
  if (!Array.isArray(probe.unknowns)) probe.unknowns = []
  if (!Array.isArray(probe.evidence)) probe.evidence = []
  const archetypeId = typeof probe.archetypeId === 'string' ? probe.archetypeId : ''
  if (archetypeId === 'composite' && isPlainRecord(probe.composite)) {
    fillMissingThresholds('composite', probe.composite, MARGIN_THRESHOLD_KEYS, 'composite', missing)
    const subs = Array.isArray(probe.composite.subPackages) ? probe.composite.subPackages : []
    for (let i = 0; i < subs.length; i += 1) {
      const rawSp = subs[i]
      if (!isPlainRecord(rawSp) || typeof rawSp.archetypeId !== 'string') continue
      const subId = resolveArchetypeIdAlias(rawSp.archetypeId) ?? rawSp.archetypeId
      rawSp.archetypeId = subId
      const payloadKey = ANALYZE_ARCHETYPE_PAYLOAD_KEY[subId]
      if (payloadKey) fillPayloadThresholds(subId, rawSp[payloadKey], `composite.subPackages[${i}].${payloadKey}`, missing)
    }
  } else {
    const payloadKey = ANALYZE_ARCHETYPE_PAYLOAD_KEY[archetypeId]
    if (payloadKey) fillPayloadThresholds(archetypeId, probe[payloadKey], payloadKey, missing)
  }
  return { probe, missing }
}

function analyzeKernelSemanticErrors(dealInput: unknown): string[] {
  const { probe, missing } = hydrateDealInputForKernelProbe(dealInput)
  if (missing.length > 0) return missing
  if (!isDealAnalyzeInput(probe)) return ['analyze semantic: 单据未满足核算输入合同']
  try {
    evaluateDealEconomics(probe)
    return []
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return [`analyze semantic: ${message}`]
  }
}

/** Array-cardinality rules declared in the analyze schema descriptions (BUG-378). */
function analyzeArrayCardinalityErrors(archetypeId: string, payload: unknown, prefix: string): string[] {
  const out: string[] = []
  if (archetypeId === 'time-material' && isPlainRecord(payload)) {
    if (!Array.isArray(payload.roles) || payload.roles.length < 1) out.push(`${prefix}.roles must contain at least 1 role`)
  }
  if (archetypeId === 'composite' && isPlainRecord(payload)) {
    const subs = Array.isArray(payload.subPackages) ? payload.subPackages : []
    if (subs.length < 2 || subs.length > 6) out.push(`${prefix}.subPackages must contain 2..6 subpackages (actual ${subs.length})`)
  }
  return out
}

/**
 * BUG-378: entry `required-fields` checks must cover the same fields that
 * `deals_analyze_deal`'s payload schema declares required (including nested
 * object/array-item required fields and composite subpackage payloads).
 */
export function analyzeRequiredMissingPaths(dealInput: unknown): string[] {
  if (!isPlainRecord(dealInput)) return []
  const rawArchetypeId = typeof dealInput.archetypeId === 'string' ? dealInput.archetypeId.trim() : ''
  if (rawArchetypeId === '') return ['archetypeId']
  const archetypeId = resolveArchetypeIdAlias(rawArchetypeId) ?? rawArchetypeId
  const out: string[] = []
  const schemaMap: Readonly<Record<string, unknown>> = ANALYZE_PAYLOAD_SCHEMAS
  const validateOne = (key: string, schema: unknown, value: unknown, prefix: string): void => {
    out.push(...validateDshSubsetValue(schema as Readonly<Record<string, unknown>>, value, prefix))
    out.push(...analyzeArrayCardinalityErrors(key, value, prefix))
  }
  if (archetypeId === 'composite') {
    const composite = dealInput.composite
    if (!isPlainRecord(composite)) return ['composite']
    validateOne('composite', schemaMap['composite'], composite, 'composite')
    const subs = Array.isArray(composite.subPackages) ? composite.subPackages : []
    for (let i = 0; i < subs.length; i += 1) {
      const sub = subs[i]
      if (!isPlainRecord(sub)) continue
      const rawSubId = typeof sub.archetypeId === 'string' ? sub.archetypeId.trim() : ''
      const subId = resolveArchetypeIdAlias(rawSubId) ?? rawSubId
      const payloadKey = subId !== '' ? ANALYZE_ARCHETYPE_PAYLOAD_KEY[subId] : undefined
      if (!payloadKey) continue
      const payload = sub[payloadKey]
      if (!isPlainRecord(payload)) {
        out.push(`missing required property "composite.subPackages[${i}].${payloadKey}"`)
        continue
      }
      validateOne(subId, schemaMap[payloadKey], payload, `composite.subPackages[${i}].${payloadKey}`)
    }
    const compositeStructural = [...new Set(out)]
    if (compositeStructural.length > 0) return compositeStructural
    return analyzeKernelSemanticErrors(dealInput)
  }
  const payloadKey = ANALYZE_ARCHETYPE_PAYLOAD_KEY[archetypeId]
  if (!payloadKey) return [`archetypeId must be one of the supported archetypes (got ${archetypeId})`]
  const payload = dealInput[payloadKey]
  if (!isPlainRecord(payload)) return [`${payloadKey}`]
  validateOne(archetypeId, schemaMap[payloadKey], payload, payloadKey)
  const structural = [...new Set(out)]
  if (structural.length > 0) return structural
  return analyzeKernelSemanticErrors(dealInput)
}

export function getByPath(root: unknown, path: string): unknown {
  if (!path) return root
  const parts = path.split('.')
  let cur: unknown = root
  for (const part of parts) {
    if (!isPlainRecord(cur) || !Object.hasOwn(cur, part)) return undefined
    cur = cur[part]
  }
  return cur
}

export function deriveDealMetrics(input: unknown): ReadonlyMap<string, number | boolean | string> {
  const map = new Map<string, number | boolean | string>()
  map.set('always', true)
  if (!isPlainRecord(input)) return map
  if (typeof input.archetypeId === 'string') map.set('deal.archetypeId', input.archetypeId)
  if (isPlainRecord(input.composite) && Array.isArray(input.composite.subPackages)) {
    let hasTrade = false
    let hasDeliveryOrOps = false
    for (const rawSp of input.composite.subPackages) {
      if (!isPlainRecord(rawSp) || typeof rawSp.archetypeId !== 'string') continue
      if (rawSp.archetypeId === 'trade-epc') hasTrade = true
      if (['fixed-delivery', 'recurring-saas', 'time-material', 'milestone-mfg'].includes(rawSp.archetypeId)) {
        hasDeliveryOrOps = true
      }
      map.set(`hasSubPackage.${rawSp.archetypeId}`, true)
    }
    map.set('hasSubPackage.trade-epc', hasTrade)
    map.set('hasDeliveryOrOpsSubPackage', hasDeliveryOrOps)
  } else {
    map.set('hasSubPackage.trade-epc', false)
    map.set('hasDeliveryOrOpsSubPackage', false)
  }
  if (isPlainRecord(input.tradeEpc)) {
    const custDays = input.tradeEpc.customerPayDays
    const supDays = input.tradeEpc.supplierPayDays
    if (typeof custDays === 'number' && typeof supDays === 'number' && Number.isFinite(custDays) && Number.isFinite(supDays)) {
      map.set('deal.cashGapDays', Math.max(0, custDays - supDays))
    }
  }
  return map
}

export function buildStepMetrics(
  stepOutput: unknown,
  dealMetrics: ReadonlyMap<string, number | boolean | string>,
): ReadonlyMap<string, number | boolean | string> {
  const map = new Map<string, number | boolean | string>(dealMetrics)
  if (isPlainRecord(stepOutput)) {
    for (const [k, v] of Object.entries(stepOutput)) {
      if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') {
        map.set(`step.${k}`, v)
      }
    }
  }
  return map
}

function pickSelectedFields(source: unknown, select: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = Object.create(null)
  for (const fieldPath of select) {
    const val = getByPath(source, fieldPath)
    if (val !== undefined) out[fieldPath] = val
  }
  return out
}

export function buildStepInputSlice(
  step: WorkflowStepSpec,
  dealInput: unknown,
  stepOutputs: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const slice: Record<string, unknown> = Object.create(null)
  for (const binding of step.inputs) {
    const src = binding.from === '$input'
      ? dealInput
      : (Object.hasOwn(stepOutputs, binding.from) ? stepOutputs[binding.from] : undefined)
    if (src === undefined) continue
    slice[binding.from] = pickSelectedFields(src, binding.select)
  }
  return slice
}

export function hasBlockingEconomicUnknowns(
  dealInput: unknown,
  evaluation: unknown,
  injectedUnknowns: readonly unknown[] = [],
): boolean {
  if (injectedUnknowns.length > 0) return true
  const hasEconomicUnknown = (list: unknown): boolean => (
    Array.isArray(list)
    && list.some((u) => isPlainRecord(u) && u.impactsEconomics !== false)
  )
  if (isPlainRecord(evaluation) && hasEconomicUnknown(evaluation.unknowns)) return true
  if (isPlainRecord(dealInput) && hasEconomicUnknown(dealInput.unknowns)) return true
  return false
}

/**
 * Strip unverified boolean claims listed in `downgradedPaths` from a step output
 * before storing it into `stepOutputs`, ensuring unverified `true` flags never
 * leak downstream after `downgrade-unverified`.
 */
export function stripDowngradedStepOutput(
  stepOutput: unknown,
  downgradedPaths: readonly string[],
): unknown {
  if (!isPlainRecord(stepOutput) || downgradedPaths.length === 0) return stepOutput
  const clonedMap = new Map<string, unknown>(Object.entries(stepOutput))
  for (const path of downgradedPaths) {
    const indexed = /^([A-Za-z0-9_]+)\[(\d+)\]\.([A-Za-z0-9_]+)$/.exec(path)
    if (indexed) {
      const [, listKey, rawIdx, fieldKey] = indexed
      const idx = Number(rawIdx)
      const list = clonedMap.get(listKey)
      if (Array.isArray(list) && idx >= 0 && idx < list.length && isPlainRecord(list[idx])) {
        const nextList = list.slice()
        nextList[idx] = { ...(list[idx] as Record<string, unknown>), [fieldKey]: false }
        clonedMap.set(listKey, nextList)
      }
      continue
    }
    if (/^[A-Za-z0-9_]+$/.test(path) && clonedMap.has(path)) {
      clonedMap.set(path, false)
    }
  }
  return Object.fromEntries(clonedMap)
}
