/**
 * Single-track preflight & wave-eligibility core shared by BOTH
 * `dryRunWorkflow()` and `runWorkflow()` (zero drift between dry-run & live).
 * Browser-safe: zero `node:*` imports, zero external packages, zero `any`.
 */
import { evaluatePredicate } from '../../deal-economics-core.ts'
import { isPlainRecord } from '../../deal-economics-core.ts'
import type {
  EntryGateFailAction,
  HostOperatorId,
  MultiRoleWorkflowSpec,
  WorkflowStepSpec,
} from '../contract.ts'
import { deriveDealMetrics } from './deal-slice.ts'
import type { ValidationIssue } from './dsh-schema.ts'
import { evaluateEntryGate, type ClarifyQuestionSpec, type GateReceipt } from './gates.ts'
import {
  computeWorkflowWaves,
  validateMultiRoleWorkflowSpec,
  workflowDealArchetypeMismatch,
} from './waves-and-validate.ts'

export interface DryRunStepPlan {
  readonly stepId: string
  readonly roleId: string
  readonly titleZh: string
  readonly kind: 'llm-subagent' | 'host-deterministic'
  readonly wave: number
  readonly willRun: boolean
  readonly skipReason?: string
  readonly entryAction: 'pass' | EntryGateFailAction
  readonly entryReceipt: GateReceipt
  readonly exitCheckCount: number
  readonly hostOperator?: HostOperatorId
}

export interface DryRunResult {
  readonly workflowId: string
  readonly title: string
  readonly valid: boolean
  readonly issues: readonly ValidationIssue[]
  readonly waves: readonly (readonly DryRunStepPlan[])[]
  readonly estimatedLlmCalls: number
  readonly humanApprovalBeforeStart: boolean
  readonly predictedAction: 'ready' | 'clarify' | 'block' | 'degrade' | 'approval-required'
  readonly clarifyQuestions: readonly ClarifyQuestionSpec[]
}

export type WorkflowPreflightOutcome =
  | { readonly kind: 'invalid-spec'; readonly issues: readonly ValidationIssue[] }
  | { readonly kind: 'approval-required'; readonly promptZh: string; readonly waves: readonly (readonly WorkflowStepSpec[])[] }
  | { readonly kind: 'archetype-mismatch'; readonly question: ClarifyQuestionSpec; readonly message: string; readonly waves: readonly (readonly WorkflowStepSpec[])[] }
  | { readonly kind: 'ready'; readonly waves: readonly (readonly WorkflowStepSpec[])[] }

/**
 * Shared preflight gate evaluated identically by `dryRunWorkflow()` and `runWorkflow()`.
 * Single deterministic precedence: `invalid-spec` -> `archetype-mismatch` -> `approval-required` -> `ready`.
 */
export function preflightWorkflowExecution(
  workflow: MultiRoleWorkflowSpec,
  dealInput: unknown,
  options: { readonly humanApproved?: boolean; readonly validateFullSpec?: boolean } = {},
): WorkflowPreflightOutcome {
  if (!isPlainRecord(workflow)) {
    return {
      kind: 'invalid-spec',
      issues: [{ jsonPath: '$', message: 'workflow spec must be a JSON object', fixHint: 'Provide a valid v2 workflow.json object.' }],
    }
  }
  const waveCheck = options.validateFullSpec === true
    ? validateMultiRoleWorkflowSpec(workflow)
    : computeWorkflowWaves(workflow.steps)
  if (!waveCheck.ok) {
    return { kind: 'invalid-spec', issues: waveCheck.issues }
  }
  const archetypeMismatch = workflowDealArchetypeMismatch(workflow, dealInput)
  if (archetypeMismatch) {
    return {
      kind: 'archetype-mismatch',
      message: archetypeMismatch,
      waves: waveCheck.waves,
      question: {
        id: 'workflow_archetype_mismatch',
        header: '适用单型',
        question: archetypeMismatch,
        fieldPath: 'archetypeId',
      },
    }
  }
  if (workflow.humanApprovalGate?.requiredBeforeStart === true && !options.humanApproved) {
    return { kind: 'approval-required', promptZh: workflow.humanApprovalGate.promptZh, waves: waveCheck.waves }
  }
  return { kind: 'ready', waves: waveCheck.waves }
}

export interface SkippedWaveStep {
  readonly step: WorkflowStepSpec
  readonly skipReason: 'disabled-by-override' | 'runWhen-false'
}

/** Shared wave step filter so dry-run and live agree on disabled / runWhen skips. */
export function partitionWaveSteps(
  waveSteps: readonly WorkflowStepSpec[],
  dealMetrics: ReadonlyMap<string, number | boolean | string>,
): {
  readonly active: WorkflowStepSpec[]
  readonly skipped: SkippedWaveStep[]
} {
  const active: WorkflowStepSpec[] = []
  const skipped: SkippedWaveStep[] = []
  for (const step of waveSteps) {
    if (step.enabled === false) {
      skipped.push({ step, skipReason: 'disabled-by-override' })
      continue
    }
    if (step.runWhen && !evaluatePredicate(step.runWhen, dealMetrics)) {
      skipped.push({ step, skipReason: 'runWhen-false' })
      continue
    }
    active.push(step)
  }
  return { active, skipped }
}

export function dryRunMultiRoleWorkflow(
  workflow: MultiRoleWorkflowSpec,
  dealInput: unknown,
  context: { readonly sourceFiles: readonly string[]; readonly humanApproved?: boolean } = { sourceFiles: [] },
): DryRunResult {
  const preflight = preflightWorkflowExecution(workflow, dealInput, {
    humanApproved: context.humanApproved,
    validateFullSpec: true,
  })
  if (preflight.kind === 'invalid-spec') {
    const safeId = isPlainRecord(workflow) && typeof workflow.id === 'string' ? workflow.id : ''
    const safeTitle = isPlainRecord(workflow) && typeof workflow.title === 'string' ? workflow.title : ''
    const approvalStart = isPlainRecord(workflow) && isPlainRecord(workflow.humanApprovalGate)
      ? workflow.humanApprovalGate.requiredBeforeStart === true
      : false
    return {
      workflowId: safeId,
      title: safeTitle,
      valid: false,
      issues: preflight.issues,
      waves: [],
      estimatedLlmCalls: 0,
      humanApprovalBeforeStart: approvalStart,
      predictedAction: 'block',
      clarifyQuestions: [],
    }
  }

  const approvalRequired = preflight.kind === 'approval-required'
  const waveList = preflight.waves
  const dealMetrics = deriveDealMetrics(dealInput)
  const waves: DryRunStepPlan[][] = []
  const clarifyQuestions: ClarifyQuestionSpec[] = []
  let estimatedLlmCalls = 0
  let predictedAction: DryRunResult['predictedAction'] = approvalRequired ? 'approval-required' : 'ready'

  let dryRunStopped = false
  waveList.forEach((waveSteps, waveIndex) => {
    if (dryRunStopped) return
    const { skipped } = partitionWaveSteps(waveSteps, dealMetrics)
    const skippedById = new Map<string, 'disabled-by-override' | 'runWhen-false'>(
      skipped.map((entry) => [entry.step.stepId, entry.skipReason]),
    )
    const wavePlans: DryRunStepPlan[] = []
    let waveLlmCalls = 0
    let waveBlocked = false
    let waveClarified = false
    for (const step of waveSteps) {
      if (waveBlocked) break
      const skipReason = skippedById.get(step.stepId)
      if (skipReason !== undefined) {
        wavePlans.push({
          stepId: step.stepId,
          roleId: step.roleId,
          titleZh: step.titleZh,
          kind: step.kind,
          wave: waveIndex,
          willRun: false,
          skipReason,
          entryAction: 'pass',
          entryReceipt: {
            stepId: step.stepId,
            roleId: step.roleId,
            phase: 'entry',
            action: 'pass',
            attempt: 0,
            checks: [],
            downgradedPaths: [],
            failureDiffs: [],
            ...(skipReason === 'runWhen-false' ? { clarifyQuestions: [] } : {}),
          },
          exitCheckCount: skipReason === 'disabled-by-override' ? 0 : step.exitGate.checks.filter((c) => c.enabled !== false).length,
          ...(step.hostOperator ? { hostOperator: step.hostOperator } : {}),
        })
        continue
      }
      const entryReceipt = evaluateEntryGate(step, dealInput, { sourceFiles: context.sourceFiles })
      if (step.kind === 'llm-subagent' && entryReceipt.action !== 'block' && entryReceipt.action !== 'clarify') {
        waveLlmCalls += 1
      }
      if (entryReceipt.action === 'block') waveBlocked = true
      if (entryReceipt.action === 'clarify') waveClarified = true
      if (entryReceipt.action !== 'pass') {
        if (entryReceipt.clarifyQuestions) clarifyQuestions.push(...entryReceipt.clarifyQuestions)
        if (predictedAction === 'ready' || predictedAction === 'degrade') {
          predictedAction = entryReceipt.action
        } else if (predictedAction === 'clarify' && entryReceipt.action === 'block') {
          predictedAction = 'block'
        }
      }
      wavePlans.push({
        stepId: step.stepId,
        roleId: step.roleId,
        titleZh: step.titleZh,
        kind: step.kind,
        wave: waveIndex,
        willRun: true,
        entryAction: entryReceipt.action,
        entryReceipt,
        exitCheckCount: step.exitGate.checks.filter((c) => c.enabled !== false).length,
        ...(step.hostOperator ? { hostOperator: step.hostOperator } : {}),
      })
    }
    if (!approvalRequired && !waveBlocked && !waveClarified) estimatedLlmCalls += waveLlmCalls
    waves.push(wavePlans)
    if (!approvalRequired && (waveBlocked || waveClarified)) dryRunStopped = true
  })

  if (preflight.kind === 'archetype-mismatch') {
    predictedAction = 'clarify'
    estimatedLlmCalls = 0
    clarifyQuestions.unshift(preflight.question)
  }

  return {
    workflowId: workflow.id,
    title: workflow.title,
    valid: true,
    issues: [],
    waves,
    estimatedLlmCalls,
    humanApprovalBeforeStart: workflow.humanApprovalGate?.requiredBeforeStart === true,
    predictedAction,
    clarifyQuestions,
  }
}
