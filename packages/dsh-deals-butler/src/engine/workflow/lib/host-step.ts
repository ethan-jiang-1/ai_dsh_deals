/**
 * Node-only single host-deterministic step executor extracted from
 * `runner-loop.ts` so every private `workflow/lib/*.ts` file stays <= 600L.
 */
import { buildDealMustNegotiateText } from '../../deal-clause-text.ts'
import {
  evaluateDealEconomics,
  isDealAnalyzeInput,
  isPlainRecord,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealClause,
  type DealCustomKernelFn,
  type DealEvaluationResult,
  type DealUnknown,
  type DealVerdict,
} from '../../deal-economics-core.ts'
import { resolveArchetypeIdAlias } from '../../policy/values.ts'
import { type DealArchetypeBlueprintRecord } from '../../policy/types.ts'
import { collectExplicitCompositeSubKeysFromDeal, collectExplicitThresholdKeysFromDeal, evaluateDealWithBlueprint } from '../../policy/index.ts'
import type { MultiRoleWorkflowSpec, WorkflowStepSpec } from '../contract.ts'
import { stripDowngradedStepOutput } from './deal-slice.ts'
import { evaluateExitGate, type GateReceipt } from './gates.ts'
import { runHostDeterministicOperator, type HostOperatorResult } from './host-operators.ts'
import { MAX_WORKFLOW_RETRIES } from './waves-and-validate.ts'

export interface SerializedEvaluationSummary {
  readonly archetypeId: string
  readonly verdict: DealVerdict
  readonly confidence: string
  readonly revExVatCents: string
  readonly netProfitCents: string
  readonly peakCashOutCents: string
  readonly primaryUnit: string
  readonly primaryDirection: string
  readonly primaryValueBps: string | null
  readonly primaryValueTenthsMonth: string | null
}

export interface WorkflowAuditDelta {
  readonly preVerdict: DealVerdict
  readonly postVerdict: DealVerdict
  readonly preNetProfitCents: string
  readonly postNetProfitCents: string
  readonly preventedOverstatementCents: string
  readonly primaryUnit: 'bps' | 'tenths-month'
  readonly prePrimaryValue: string | null
  readonly postPrimaryValue: string | null
  readonly flippedLocks: readonly string[]
}

export interface WorkflowStepExecutionRecord {
  readonly stepId: string
  readonly roleId: string
  readonly titleZh: string
  readonly titleEn?: string
  readonly kind: 'llm-subagent' | 'host-deterministic'
  readonly wave: number
  readonly status: 'completed' | 'skipped' | 'degraded' | 'escalated' | 'blocked' | 'clarified' | 'aborted' | 'error'
  readonly attempts: number
  readonly subagentName?: string
  readonly skipReason?: string
  readonly allowedEvidenceScopes?: readonly string[]
  readonly entryAction?: string
  readonly exitAction?: string
  readonly note?: string
}

export function serializeEvaluation(ev: DealEvaluationResult): SerializedEvaluationSummary {
  return {
    archetypeId: ev.archetypeId,
    verdict: ev.verdict,
    confidence: ev.confidence,
    revExVatCents: ev.revExVatCents.toString(),
    netProfitCents: ev.netProfitCents.toString(),
    peakCashOutCents: ev.peakCashOutCents.toString(),
    primaryUnit: ev.primaryMetric.unit,
    primaryDirection: ev.primaryMetric.direction,
    primaryValueBps: ev.primaryMetric.valueBps === null ? null : ev.primaryMetric.valueBps.toString(),
    primaryValueTenthsMonth: ev.primaryMetric.valueTenthsMonth === null ? null : ev.primaryMetric.valueTenthsMonth.toString(),
  }
}

export function applyWorkflowExitAction(
  action: string,
  flags: { hasBlocked: boolean; hasEscalated: boolean; hasDegraded: boolean },
): 'blocked' | 'escalated' | 'degraded' | 'completed' {
  if (action === 'block') { flags.hasBlocked = true; return 'blocked' }
  if (action === 'escalate-boss') { flags.hasEscalated = true; return 'escalated' }
  if (action === 'downgrade-unverified' || action === 'retry') { flags.hasDegraded = true; return 'degraded' }
  return 'completed'
}

export function stepBaseFields(step: WorkflowStepSpec, wave: number) {
  return {
    stepId: step.stepId,
    roleId: step.roleId,
    titleZh: step.titleZh,
    ...(step.titleEn !== undefined ? { titleEn: step.titleEn } : {}),
    ...(step.allowedEvidenceScopes !== undefined ? { allowedEvidenceScopes: step.allowedEvidenceScopes } : {}),
    kind: step.kind,
    wave,
  }
}

function resolveBlueprintForDeal(
  dealInput: unknown,
  blueprints: readonly DealArchetypeBlueprintRecord[],
): DealArchetypeBlueprintRecord | undefined {
  if (!isPlainRecord(dealInput) || typeof dealInput.archetypeId !== 'string') return undefined
  const canonicalId = resolveArchetypeIdAlias(dealInput.archetypeId) ?? dealInput.archetypeId
  return blueprints.find((b) => b.id === canonicalId)
}

export function executeHostStep(params: {
  readonly workflow: MultiRoleWorkflowSpec
  readonly step: WorkflowStepSpec
  readonly waveIndex: number
  readonly dealInput: unknown
  readonly hostDealInput: unknown
  readonly blueprints: readonly DealArchetypeBlueprintRecord[]
  readonly blueprintById: ReadonlyMap<DealArchetypeId, DealArchetypeBlueprintRecord>
  readonly customKernels?: ReadonlyMap<DealArchetypeId, DealCustomKernelFn>
  readonly stepOutputs: Record<string, unknown>
  readonly gateReceipts: GateReceipt[]
  readonly stepStatuses: Record<string, string>
  readonly unknowns: DealUnknown[]
  readonly notes: string[]
  readonly flags: { hasBlocked: boolean; hasEscalated: boolean; hasDegraded: boolean }
}): {
  readonly record: WorkflowStepExecutionRecord
  readonly verdict: DealVerdict
  readonly evaluation?: SerializedEvaluationSummary
  readonly clauses?: readonly DealClause[]
  readonly mustNegotiateText?: string
  readonly auditDelta?: WorkflowAuditDelta
} {
  const { workflow, step, waveIndex, dealInput, hostDealInput, blueprints, blueprintById, customKernels, stepOutputs, gateReceipts, stepStatuses, unknowns, notes, flags } = params
  const stepMaxRetries = Math.min(MAX_WORKFLOW_RETRIES, Math.max(0, step.exitGate.maxRetries ?? 0))
  const workflowMaxRetries = Math.min(MAX_WORKFLOW_RETRIES, Math.max(0, workflow.limits.maxRetriesPerStep ?? MAX_WORKFLOW_RETRIES))
  const maxRetries = Math.min(stepMaxRetries, workflowMaxRetries)
  const gateStep = maxRetries === stepMaxRetries ? step : { ...step, exitGate: { ...step.exitGate, maxRetries } }
  const bp = resolveBlueprintForDeal(dealInput, blueprints)
  const typedDealInput: DealAnalyzeInput | undefined = isDealAnalyzeInput(hostDealInput) ? hostDealInput : undefined
  let opRes: HostOperatorResult | undefined
  let exitReceipt: GateReceipt | undefined
  let hostAttempts = 0
  try {
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      hostAttempts = attempt + 1
      opRes = runHostDeterministicOperator(step.hostOperator!, {
        dealInput: typedDealInput,
        blueprint: bp,
        blueprintById,
        ...(customKernels ? { customKernels } : {}),
        stepOutputs,
        gateReceipts,
        stepStatuses,
      })
      const exitPayload = { verdict: opRes.verdict, evaluation: opRes.evaluation, clauses: opRes.evaluation?.clauses ?? [], injectedUnknowns: opRes.injectedUnknowns, notes: opRes.notes }
      exitReceipt = evaluateExitGate(gateStep, exitPayload, { attempt, dealInput, evidenceVerifier: () => ({ verified: true }) })
      gateReceipts.push(exitReceipt)
      if (exitReceipt.action === 'retry' && attempt < maxRetries) continue
      stepOutputs[step.stepId] = exitReceipt.downgradedPaths.length > 0 ? stripDowngradedStepOutput(exitPayload, exitReceipt.downgradedPaths) : exitPayload
      break
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    flags.hasBlocked = true
    unknowns.push({ item: '宿主算子执行失败', reason: message, needed: '修正单据语义后再核查', impactsEconomics: true })
    notes.push(message)
    return {
      verdict: '不能接',
      record: { ...stepBaseFields(step, waveIndex), status: 'blocked', attempts: hostAttempts || 1, exitAction: 'block', note: message },
    }
  }
  if (!opRes || !exitReceipt) {
    flags.hasBlocked = true
    return {
      verdict: '不能接',
      record: { ...stepBaseFields(step, waveIndex), status: 'blocked', attempts: hostAttempts || 1, exitAction: 'block', note: '宿主步骤未产出出口回执' },
    }
  }
  unknowns.push(...opRes.injectedUnknowns)
  notes.push(...opRes.notes)
  if (opRes.escalated) flags.hasEscalated = true
  const hostStatus = applyWorkflowExitAction(exitReceipt.action, flags)
  let evaluation: SerializedEvaluationSummary | undefined
  let clauses: readonly DealClause[] | undefined
  let mustNegotiateText: string | undefined
  let auditDelta: WorkflowAuditDelta | undefined
  if (opRes.evaluation) {
    evaluation = serializeEvaluation(opRes.evaluation)
    clauses = opRes.evaluation.clauses
    mustNegotiateText = buildDealMustNegotiateText(opRes.evaluation.clauses)
  }
  if (opRes.flippedLocks && opRes.flippedLocks.length > 0 && opRes.evaluation && typedDealInput !== undefined) {
    try {
      const explicitThresholdKeys = collectExplicitThresholdKeysFromDeal(typedDealInput)
      const explicitSubKeys = collectExplicitCompositeSubKeysFromDeal(typedDealInput)
      const preEval = bp
        ? evaluateDealWithBlueprint(typedDealInput, bp, {}, { explicitThresholdKeys, explicitSubKeys, blueprintById, ...(customKernels ? { customKernels } : {}) }).result
        : evaluateDealEconomics(typedDealInput, {}, undefined, customKernels)
      const prevented = preEval.netProfitCents - opRes.evaluation.netProfitCents
      const unit = opRes.evaluation.primaryMetric.unit
      const prePrim = unit === 'tenths-month' ? preEval.primaryMetric.valueTenthsMonth : preEval.primaryMetric.valueBps
      const postPrim = unit === 'tenths-month' ? opRes.evaluation.primaryMetric.valueTenthsMonth : opRes.evaluation.primaryMetric.valueBps
      auditDelta = {
        preVerdict: preEval.verdict,
        postVerdict: exitReceipt.action === 'block' ? '不能接' : (hostStatus === 'completed' ? opRes.verdict : '待核实'),
        preNetProfitCents: preEval.netProfitCents.toString(),
        postNetProfitCents: opRes.evaluation.netProfitCents.toString(),
        preventedOverstatementCents: prevented.toString(),
        primaryUnit: unit,
        prePrimaryValue: prePrim === null ? null : prePrim.toString(),
        postPrimaryValue: postPrim === null ? null : postPrim.toString(),
        flippedLocks: [...opRes.flippedLocks],
      }
    } catch {
      auditDelta = undefined
    }
  }
  const verdict: DealVerdict = exitReceipt.action === 'block'
    ? '不能接'
    : (hostStatus === 'completed' ? opRes.verdict : (opRes.verdict === '能接' ? '待核实' : opRes.verdict))
  return {
    verdict,
    ...(evaluation ? { evaluation } : {}),
    ...(clauses ? { clauses } : {}),
    ...(mustNegotiateText ? { mustNegotiateText } : {}),
    ...(auditDelta ? { auditDelta } : {}),
    record: { ...stepBaseFields(step, waveIndex), status: hostStatus, attempts: hostAttempts, exitAction: exitReceipt.action, note: opRes.notes.join('；') },
  }
}
