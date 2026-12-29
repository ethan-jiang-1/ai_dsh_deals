/**
 * Single-owner blueprint evaluator & deterministic MOQ stress-sweep pipeline
 * consuming `EffectivePolicy` (browser-safe, zero `node:*`, zero `any`).
 */
import {
  assertValidEvaluationResult,
  evaluateDealEconomics,
  finalizeDealEvaluation,
  type AdjusterDelta,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealBlueprintOverlay,
  type DealCustomKernelFn,
  type DealEvaluationResult,
  type DealLeverPatch,
  type DealVerdict,
  type MilestoneMfgInput,
  type RawDealAnalyzeInput,
} from '../../deal-economics-core.ts'
import { sanitizeShortLabel } from '../../short-label.ts'
import { redactErrorText } from '../../schema-boundary.ts'
import {
  applyEffectivePolicyToInput,
  extractBlueprintOverlay,
  resolveEffectivePolicy,
  type EffectivePolicy,
} from './effective-policy.ts'
import type {
  BlueprintEvalOutcome,
  DealArchetypeBlueprintRecord,
} from './types-and-aliases.ts'

export interface PolicyEvalOptions {
  readonly customKernel?: (input: DealAnalyzeInput, patch: DealLeverPatch, overlay?: DealBlueprintOverlay) => DealEvaluationResult
  readonly customKernels?: ReadonlyMap<DealArchetypeId, DealCustomKernelFn>
}

export function evaluateDealWithPolicy(
  input: RawDealAnalyzeInput,
  policy: EffectivePolicy,
  patch: DealLeverPatch = {},
  options: PolicyEvalOptions = {},
): BlueprintEvalOutcome {
  const effectiveInput = applyEffectivePolicyToInput(input, policy)
  const overlay = extractBlueprintOverlay(policy.blueprint, policy.blueprintById, effectiveInput)
  let result: DealEvaluationResult
  let customKernelFallbackReason: string | undefined
  const resolvedCustomKernel = typeof options.customKernel === 'function'
    ? options.customKernel
    : options.customKernels?.get(effectiveInput.archetypeId)
  if (typeof resolvedCustomKernel === 'function') {
    try {
      const candidate = resolvedCustomKernel(effectiveInput, patch, overlay)
      result = finalizeDealEvaluation(
        assertValidEvaluationResult(effectiveInput.archetypeId, candidate, 'customKernel'),
        effectiveInput.unknowns,
      )
    } catch (error) {
      customKernelFallbackReason = sanitizeShortLabel(redactErrorText(error instanceof Error ? error.message : String(error)), 160)
      result = evaluateDealEconomics(effectiveInput, patch, overlay)
    }
  } else {
    result = evaluateDealEconomics(effectiveInput, patch, overlay, options.customKernels)
  }

  if (result.customKernelFallbackReason !== undefined) {
    customKernelFallbackReason = customKernelFallbackReason === undefined
      ? result.customKernelFallbackReason
      : sanitizeShortLabel(`${customKernelFallbackReason}；${result.customKernelFallbackReason}`, 320)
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
    appliedThresholds: policy.thresholds,
    adjusterDeltas,
    activeCustomClauses,
    disabledClauseIds: [...(overlay?.disabledClauseIds ?? [])],
    ...(overlay ? { overlay } : {}),
    ...(customKernelFallbackReason !== undefined ? { customKernelFallbackReason } : {}),
  }
}

export function evaluateDealWithBlueprint(
  input: RawDealAnalyzeInput,
  blueprint: DealArchetypeBlueprintRecord,
  patch: DealLeverPatch = {},
  options: {
    readonly explicitThresholdKeys?: ReadonlySet<string>
    readonly blueprintById?: ReadonlyMap<DealArchetypeId, DealArchetypeBlueprintRecord>
    readonly explicitSubKeys?: ReadonlyMap<number, ReadonlySet<string>>
    readonly customKernel?: (input: DealAnalyzeInput, patch: DealLeverPatch, overlay?: DealBlueprintOverlay) => DealEvaluationResult
    readonly customKernels?: ReadonlyMap<DealArchetypeId, DealCustomKernelFn>
  } = {},
): BlueprintEvalOutcome {
  const policy = resolveEffectivePolicy(blueprint, {
    ...(options.blueprintById ? { blueprintById: options.blueprintById } : {}),
    ...(options.explicitThresholdKeys !== undefined ? { explicitKeys: options.explicitThresholdKeys } : {}),
    ...(options.explicitSubKeys !== undefined ? { explicitSubKeys: options.explicitSubKeys } : {}),
  })
  return evaluateDealWithPolicy(input, policy, patch, {
    ...(options.customKernel ? { customKernel: options.customKernel } : {}),
    ...(options.customKernels ? { customKernels: options.customKernels } : {}),
  })
}

export interface MoqStressScenario {
  readonly ratioBps: number
  readonly orderQty: number
  readonly verdict: DealVerdict
  readonly netProfitCents: bigint
  readonly marginBps: bigint | null
  readonly breakEvenQty: bigint | null
}

function isEffectivePolicy(
  value: EffectivePolicy | DealArchetypeBlueprintRecord,
): value is EffectivePolicy {
  return 'resolutionMode' in value && 'blueprint' in value
}

/**
 * Deterministic zero-LLM `host-pipeline` for `wf-oem-moq-stress`.
 * Evaluates 40% / 70% / 100% / 130% order quantities using pure BigInt math.
 * Passing a blueprint defaults to `company-policy-wins` (no stale sample input override).
 */
export function runMoqStressSweep(
  input: MilestoneMfgInput,
  policyOrBlueprint?: EffectivePolicy | DealArchetypeBlueprintRecord,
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
  const policy = policyOrBlueprint === undefined
    ? undefined
    : (isEffectivePolicy(policyOrBlueprint) ? policyOrBlueprint : resolveEffectivePolicy(policyOrBlueprint))

  for (const ratioBps of ratios) {
    const qty = Math.min(100_000_000, Math.max(1, Number((BigInt(baseQty) * BigInt(ratioBps) + 5000n) / 10000n)))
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
    const evaluated = policy
      ? evaluateDealWithPolicy(scenarioInput, policy, {}, customKernel ? { customKernel } : {}).result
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
