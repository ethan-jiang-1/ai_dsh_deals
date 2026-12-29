/**
 * Node-only wave execution loop for v2 Multi-Role Workflows.
 * Shares single-track `preflightWorkflowExecution` and `partitionWaveSteps`
 * with `dryRunWorkflow()`, accepts an injectable `SubagentRunnerPort` (or wraps
 * legacy `{ subagents, parentAgent, policyStore }` via `createDshSubagentRunnerPort`).
 */
import { randomUUID } from 'node:crypto'
import {
  isPlainRecord,
  type DealArchetypeId,
  type DealClause,
  type DealCustomKernelFn,
  type DealUnknown,
  type DealVerdict,
} from '../../deal-economics-core.ts'
import type { DealArchetypeBlueprintRecord } from '../../policy/types.ts'
import { redactErrorText } from '../../schema-boundary.ts'
import type { MultiRoleWorkflowSpec, WorkflowStepSpec } from '../contract.ts'
import { buildStepInputSlice, deriveDealMetrics, stripDowngradedStepOutput } from './deal-slice.ts'
import { partitionWaveSteps, preflightWorkflowExecution } from './dry-run.ts'
import { evaluateEntryGate, evaluateExitGate, type ClarifyQuestionSpec, type GateReceipt } from './gates.ts'
import {
  applyWorkflowExitAction,
  executeHostStep,
  stepBaseFields,
  type SerializedEvaluationSummary,
  type WorkflowAuditDelta,
  type WorkflowStepExecutionRecord,
} from './host-step.ts'
import { buildRoleTaskPrompt } from './role-prompt.ts'
import {
  createDshSubagentRunnerPort,
  mintSubagentName,
  type ChildRolePolicyStore,
  type SubagentRunHandle,
  type SubagentRunnerPort,
  type SubagentsServiceLike,
} from './subagent-port.ts'
import { MAX_WORKFLOW_CONCURRENT, MAX_WORKFLOW_RETRIES, SUBAGENT_FORBIDDEN_TOOLS, SUBAGENT_PERMITTED_TOOLS } from './waves-and-validate.ts'
import {
  MAX_META_CHIPS,
  applyWorkspaceHistoryPolicy,
  listWorkspaceSourceFiles,
  loadWorkspaceHistoryPolicy,
  normalizeWorkflowDealInput,
  preVerifyStepEvidence,
  pushHistoryBaselineUnknowns,
  type VerifiedChip,
} from './workspace-sources.ts'

export type { SerializedEvaluationSummary, WorkflowAuditDelta, WorkflowStepExecutionRecord }

export const DEFAULT_STEP_TIMEOUT_MS = 90_000
const FORBIDDEN_SET: ReadonlySet<string> = new Set(SUBAGENT_FORBIDDEN_TOOLS)
const PERMITTED_SET: ReadonlySet<string> = new Set(SUBAGENT_PERMITTED_TOOLS)

export interface WorkflowAuditRunResult {
  readonly ok: boolean
  readonly workflowId: string
  readonly title: string
  readonly mode: 'live'
  readonly status: 'completed' | 'clarified' | 'approval-required' | 'degraded' | 'escalated' | 'blocked' | 'aborted' | 'error'
  readonly verdict: DealVerdict
  readonly archetypeId?: string
  readonly dealId?: string
  readonly dealTitle?: string
  readonly customer?: string
  readonly auditDelta?: WorkflowAuditDelta
  readonly escalated: boolean
  readonly humanApprovalNeeded: boolean
  readonly humanApprovalPrompt?: string
  readonly asOf: string
  readonly dataDir: string
  readonly headline: string
  readonly steps: readonly WorkflowStepExecutionRecord[]
  readonly gateReceipts: readonly GateReceipt[]
  readonly unknowns: readonly DealUnknown[]
  readonly evidenceChips: readonly VerifiedChip[]
  readonly askUserQuestions: readonly ClarifyQuestionSpec[]
  readonly evaluation?: SerializedEvaluationSummary
  readonly clauses?: readonly DealClause[]
  readonly mustNegotiateText?: string
  readonly notes: readonly string[]
  readonly error?: string
}

export interface RunWorkflowOptions {
  readonly workflow: MultiRoleWorkflowSpec
  readonly roleMarkdownById: Readonly<Record<string, string>>
  readonly dealInput: unknown
  readonly dataDir: string
  readonly workspace: string
  readonly blueprints: readonly DealArchetypeBlueprintRecord[]
  readonly runnerPort?: SubagentRunnerPort
  readonly parentAgent?: unknown
  readonly subagents?: SubagentsServiceLike
  readonly policyStore?: ChildRolePolicyStore
  readonly signal: AbortSignal
  readonly asOf?: string
  readonly humanApproved?: boolean
  readonly stepTimeoutMs?: number
  readonly customKernels?: ReadonlyMap<DealArchetypeId, DealCustomKernelFn>
}

function computeEffectiveAllowedTools(step: WorkflowStepSpec): readonly string[] {
  const raw = step.allowedTools ?? ['read', 'glob', 'grep', 'structured_output']
  const filtered = raw.filter((t) => PERMITTED_SET.has(t) && !FORBIDDEN_SET.has(t))
  if (!filtered.includes('structured_output')) filtered.push('structured_output')
  return [...new Set(filtered)]
}

function buildHeadline(
  title: string,
  status: WorkflowAuditRunResult['status'],
  verdict: DealVerdict,
  stepCount: number,
  escalated: boolean,
): string {
  switch (status) {
    case 'completed': return `${title}：已完成 ${stepCount} 步核查，判定「${verdict}」。`
    case 'degraded': return `${title}：存在未通过原文核验项，已自动降级为待核实（当前「${verdict}」）。`
    case 'escalated': return `${title}：触发策略红线，需老板拍板（当前「${verdict}」${escalated ? ' · 已升级' : ''}）。`
    case 'clarified': return `${title}：入口信息不足，尚未派出子角色，请先补充关键信息。`
    case 'approval-required': return `${title}：流程要求老板确认后再启动（尚未派出子角色）。`
    case 'blocked': return `${title}：门禁阻断，未能继续执行。`
    case 'aborted': return `${title}：已按取消信号中止并释放全部子角色。`
    case 'error': return `${title}：执行异常。`
  }
}

function resolveRunnerPort(options: RunWorkflowOptions): SubagentRunnerPort {
  if (options.runnerPort) return options.runnerPort
  if (options.subagents && options.policyStore) {
    return createDshSubagentRunnerPort(options.subagents, {
      parentAgent: options.parentAgent,
      policyStore: options.policyStore,
      dataDir: options.dataDir,
    })
  }
  throw new Error('runWorkflow requires runnerPort or { subagents, policyStore }')
}

export async function runMultiRoleWorkflow(options: RunWorkflowOptions): Promise<WorkflowAuditRunResult> {
  const {
    workflow,
    roleMarkdownById,
    dealInput: rawDealInput,
    dataDir,
    blueprints,
    signal,
    humanApproved = false,
    stepTimeoutMs = DEFAULT_STEP_TIMEOUT_MS,
    customKernels,
  } = options
  const runnerPort = resolveRunnerPort(options)
  const asOf = options.asOf ?? new Date().toISOString().slice(0, 10)
  const dealInput = normalizeWorkflowDealInput(rawDealInput, asOf)
  const historyPolicy = await loadWorkspaceHistoryPolicy(dataDir)
  const hostDealInput = applyWorkspaceHistoryPolicy(dealInput, historyPolicy)
  const stepRecords: WorkflowStepExecutionRecord[] = []
  const gateReceipts: GateReceipt[] = []
  const stepOutputs: Record<string, unknown> = Object.create(null)
  const stepStatuses: Record<string, string> = Object.create(null)
  const stopTheLineSteps = new Set<string>()
  const unknowns: DealUnknown[] = []
  const notes: string[] = []
  const evidenceChips: VerifiedChip[] = []
  const chipIds = new Set<string>()
  const blueprintById = new Map<DealArchetypeId, DealArchetypeBlueprintRecord>(blueprints.map((b) => [b.id, b]))
  let totalActivationsStarted = 0

  const baseEnvelope = (
    status: WorkflowAuditRunResult['status'],
    verdict: DealVerdict,
    extra: Partial<WorkflowAuditRunResult> = {},
  ): WorkflowAuditRunResult => ({
    ok: status !== 'error',
    workflowId: workflow.id,
    title: workflow.title,
    mode: 'live',
    status,
    verdict,
    escalated: false,
    humanApprovalNeeded: false,
    asOf,
    dataDir,
    headline: buildHeadline(workflow.title, status, verdict, stepRecords.length, extra.escalated === true),
    steps: stepRecords,
    gateReceipts,
    unknowns,
    evidenceChips,
    askUserQuestions: [],
    notes,
    ...extra,
  })

  const preflight = preflightWorkflowExecution(workflow, dealInput, { humanApproved, validateFullSpec: false })
  if (preflight.kind === 'approval-required') {
    return baseEnvelope('approval-required', '待核实', {
      humanApprovalNeeded: true,
      humanApprovalPrompt: preflight.promptZh,
      notes: [preflight.promptZh],
    })
  }
  if (preflight.kind === 'invalid-spec') {
    return baseEnvelope('error', '待核实', {
      notes: [],
      error: preflight.issues.map((i) => `${i.jsonPath}: ${i.message}`).join('；'),
    })
  }
  if (preflight.kind === 'archetype-mismatch') {
    return baseEnvelope('clarified', '待核实', {
      askUserQuestions: [preflight.question],
      notes: [preflight.message],
    })
  }

  const sourceFiles = listWorkspaceSourceFiles(dataDir)
  const dealMetrics = deriveDealMetrics(dealInput)
  const flags = { hasBlocked: false, hasEscalated: false, hasDegraded: false }
  let finalVerdict: DealVerdict = '待核实'
  let finalEvaluation: SerializedEvaluationSummary | undefined
  let finalClauses: readonly DealClause[] | undefined
  let finalMustNegotiateText: string | undefined
  let finalAuditDelta: WorkflowAuditDelta | undefined
  const dealObj = isPlainRecord(dealInput) ? dealInput : null
  const runArchetypeId = typeof dealObj?.archetypeId === 'string' ? dealObj.archetypeId : undefined
  const runDealId = typeof dealObj?.dealId === 'string' ? dealObj.dealId : undefined
  const runDealTitle = typeof dealObj?.title === 'string' ? dealObj.title : undefined
  const runCustomer = typeof dealObj?.customer === 'string' ? dealObj.customer : undefined

  const runLlmStep = async (step: WorkflowStepSpec, waveIndex: number): Promise<WorkflowStepExecutionRecord> => {
    const stepMaxRetries = Math.min(MAX_WORKFLOW_RETRIES, Math.max(0, step.exitGate.maxRetries ?? 0))
    const workflowMaxRetries = Math.min(MAX_WORKFLOW_RETRIES, Math.max(0, workflow.limits.maxRetriesPerStep ?? MAX_WORKFLOW_RETRIES))
    const maxRetries = Math.min(stepMaxRetries, workflowMaxRetries)
    const gateStep = maxRetries === stepMaxRetries ? step : { ...step, exitGate: { ...step.exitGate, maxRetries } }
    const inputSlice = buildStepInputSlice(step, dealInput, stepOutputs)
    const roleMarkdown = Object.hasOwn(roleMarkdownById, step.stepId)
      ? roleMarkdownById[step.stepId]
      : (Object.hasOwn(roleMarkdownById, step.roleId) ? roleMarkdownById[step.roleId] : '')
    const allowedTools = computeEffectiveAllowedTools(step)
    const allowedEvidenceScopes = step.allowedEvidenceScopes ?? ['原始资料/', '报价/']
    const scopedFiles = allowedEvidenceScopes.length === 0
      ? []
      : sourceFiles.filter((file) => allowedEvidenceScopes.some((sc) => {
        const norm = sc.replace(/\\/g, '/').replace(/\/+$/g, '')
        return norm !== '' && (file === norm || file.startsWith(`${norm}/`))
      }))
    let retryDiffs: string[] = []
    let lastSubagentName = ''
    let lastExitAction = 'pass'

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      if (signal.aborted) return { ...stepBaseFields(step, waveIndex), status: 'aborted', attempts: attempt }
      if (totalActivationsStarted >= workflow.limits.maxTotalAgents) {
        // BUG-334: enforce the declared total activation budget at runtime too.
        flags.hasDegraded = true
        return { ...stepBaseFields(step, waveIndex), status: 'error', attempts: attempt, note: '总 agent 激活预算已耗尽（limits.maxTotalAgents）' }
      }
      totalActivationsStarted += 1
      const childId = randomUUID()
      const name = mintSubagentName(step.roleId, attempt)
      lastSubagentName = name
      let handle: SubagentRunHandle | undefined
      let disposed = false
      const disposeOnce = async (): Promise<void> => {
        if (!handle || disposed) return
        disposed = true
        await handle.dispose()
      }
      const disposeSafely = (reason: string): void => {
        void disposeOnce().catch((err: unknown) => {
          notes.push(`${step.stepId}: 子角色释放异常（${reason}）：${redactErrorText(err instanceof Error ? err.message : String(err))}`)
        })
      }
      const stepAbort = new AbortController()
      let rejectOnParentAbort: ((reason: unknown) => void) | undefined
      const abortPromise = new Promise<never>((_resolve, reject) => {
        rejectOnParentAbort = reject
      })
      // Avoid unhandled rejection if handle.result finishes before abort fires.
      abortPromise.catch(() => {})
      const onParentAbort = () => {
        stepAbort.abort(signal.reason)
        if (handle !== undefined) disposeSafely('parent-abort')
        rejectOnParentAbort?.(signal.reason ?? new Error('parent-abort'))
      }
      signal.addEventListener('abort', onParentAbort, { once: true })

      try {
        const promptText = buildRoleTaskPrompt(step, roleMarkdown, inputSlice, retryDiffs, scopedFiles)
        handle = await runnerPort.start({
          stepId: step.stepId,
          roleId: step.roleId,
          label: `${step.stepId} (${step.titleZh})`,
          name,
          childId,
          promptText,
          ...(step.outputSchema ? { outputSchema: step.outputSchema } : {}),
          allowedTools,
          allowedEvidenceScopes,
          retryDiffs: [...retryDiffs],
          signal: stepAbort.signal,
        })
        if (signal.aborted) {
          disposeSafely('aborted-after-start')
          return { ...stepBaseFields(step, waveIndex), status: 'aborted', attempts: attempt + 1, subagentName: name }
        }
        const effectiveTimeoutMs = Number.isFinite(stepTimeoutMs) && stepTimeoutMs > 0 ? stepTimeoutMs : DEFAULT_STEP_TIMEOUT_MS
        let timedOut = false
        let timeoutHandle: ReturnType<typeof setTimeout> | undefined
        const childResult = await Promise.race([
          handle.result,
          abortPromise,
          new Promise<never>((_resolve, reject) => {
            timeoutHandle = setTimeout(() => {
              timedOut = true
              const timeoutErr = new Error(`子角色单步超时（${effectiveTimeoutMs}ms），已中止并释放激活`)
              stepAbort.abort(timeoutErr)
              disposeSafely('step-timeout')
              reject(timeoutErr)
            }, effectiveTimeoutMs)
            timeoutHandle.unref?.()
          }),
        ]).finally(() => { if (timeoutHandle !== undefined) clearTimeout(timeoutHandle) })
        if (timedOut) throw new Error(`子角色单步超时（${effectiveTimeoutMs}ms），已中止并释放激活`)
        if (signal.aborted || childResult.stopReason === 'aborted') {
          return { ...stepBaseFields(step, waveIndex), status: 'aborted', attempts: attempt + 1, subagentName: name }
        }
        if (childResult.stopReason !== 'completed') {
          const reason = childResult.diagnostic || `stopReason=${childResult.stopReason}`
          retryDiffs = [`子角色未正常结束：${reason}`]
          if (attempt < maxRetries) continue
          flags.hasDegraded = true
          return { ...stepBaseFields(step, waveIndex), status: 'error', attempts: attempt + 1, subagentName: name, note: reason }
        }
        const structured = childResult.structured
        const attemptChips: VerifiedChip[] = []
        const attemptChipIds = new Set<string>()
        const verifier = await preVerifyStepEvidence(dataDir, structured, attemptChips, attemptChipIds)
        const receipt = evaluateExitGate(gateStep, structured, { attempt, dealInput, evidenceVerifier: verifier })
        gateReceipts.push(receipt)
        lastExitAction = receipt.action
        if (receipt.action === 'retry' && attempt < maxRetries) {
          retryDiffs = [...receipt.failureDiffs]
          continue
        }
        for (const chip of attemptChips) {
          if (chipIds.has(chip.evidenceId)) continue
          if (evidenceChips.length >= MAX_META_CHIPS) break
          chipIds.add(chip.evidenceId)
          evidenceChips.push(chip)
        }
        stepOutputs[step.stepId] = receipt.downgradedPaths.length > 0
          ? stripDowngradedStepOutput(structured, receipt.downgradedPaths)
          : structured
        const stepStatus = applyWorkflowExitAction(receipt.action, flags)
        return { ...stepBaseFields(step, waveIndex), status: stepStatus, attempts: attempt + 1, subagentName: name, exitAction: receipt.action }
      } catch (err) {
        if (signal.aborted) {
          return { ...stepBaseFields(step, waveIndex), status: 'aborted', attempts: attempt + 1, subagentName: name }
        }
        flags.hasDegraded = true
        return { ...stepBaseFields(step, waveIndex), status: 'error', attempts: attempt + 1, subagentName: name, note: err instanceof Error ? err.message : String(err) }
      } finally {
        signal.removeEventListener('abort', onParentAbort)
        try { await disposeOnce() } catch (error) {
          notes.push(`activation teardown warning: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }
    return { ...stepBaseFields(step, waveIndex), status: flags.hasDegraded ? 'degraded' : 'completed', attempts: maxRetries + 1, subagentName: lastSubagentName, exitAction: lastExitAction }
  }

  for (let wIdx = 0; wIdx < preflight.waves.length; wIdx += 1) {
    if (signal.aborted) return baseEnvelope('aborted', '待核实', { escalated: flags.hasEscalated, humanApprovalNeeded: flags.hasEscalated })
    const { active: activeSteps, skipped } = partitionWaveSteps(preflight.waves[wIdx], dealMetrics)
    for (const { step, skipReason } of skipped) {
      stepRecords.push({ ...stepBaseFields(step, wIdx), status: 'skipped', attempts: 0, skipReason })
    }
    const clarifiedQuestions: ClarifyQuestionSpec[] = []
    let sawClarify = false
    for (const step of activeSteps) {
      const entry = evaluateEntryGate(step, dealInput, { sourceFiles, stepOutputs })
      gateReceipts.push(entry)
      if (entry.action === 'block') {
        stepRecords.push({ ...stepBaseFields(step, wIdx), status: 'blocked', attempts: 0, entryAction: 'block', note: entry.failureDiffs.join('；') })
        return baseEnvelope('blocked', '不能接', { escalated: flags.hasEscalated, humanApprovalNeeded: flags.hasEscalated, notes: entry.failureDiffs })
      }
      if (entry.action === 'clarify') {
        sawClarify = true
        clarifiedQuestions.push(...entry.clarifyQuestions)
        stepRecords.push({ ...stepBaseFields(step, wIdx), status: 'clarified', attempts: 0, entryAction: 'clarify', note: entry.failureDiffs.join('；') })
      } else if (entry.action === 'degrade') {
        flags.hasDegraded = true
      }
    }
    if (sawClarify || clarifiedQuestions.length > 0) {
      return baseEnvelope('clarified', '待核实', { escalated: flags.hasEscalated, askUserQuestions: clarifiedQuestions, notes: clarifiedQuestions.map((q) => q.question) })
    }

    const llmSteps: WorkflowStepSpec[] = []
    for (const step of activeSteps) {
      if (step.kind !== 'llm-subagent') continue
      const brokenDeps = step.dependsOn.filter((dep) => {
        if (stopTheLineSteps.has(dep)) return true
        const st = stepStatuses[dep]
        return st === 'error' || st === 'blocked' || st === 'aborted'
      })
      if (brokenDeps.length > 0) {
        flags.hasDegraded = true
        stepStatuses[step.stepId] = 'skipped'
        stopTheLineSteps.add(step.stepId)
        stepRecords.push({
          ...stepBaseFields(step, wIdx),
          status: 'skipped',
          attempts: 0,
          skipReason: `stop-the-line: 上游依赖异常（${brokenDeps.join('、')}）`,
          note: `上游依赖步骤异常/阻断（${brokenDeps.join('、')}），按止停线跳过下游子角色派出`,
        })
      } else {
        llmSteps.push(step)
      }
    }
    const hostSteps = activeSteps.filter((s) => s.kind === 'host-deterministic')

    let maxConcurrency = Math.min(workflow.limits.maxConcurrentAgents, MAX_WORKFLOW_CONCURRENT)
    if (typeof runnerPort.capacity === 'function') {
      try {
        const cap = runnerPort.capacity()
        if (cap && Number.isFinite(cap.limit - cap.running)) {
          maxConcurrency = Math.min(maxConcurrency, Math.max(0, cap.limit - cap.running))
        }
      } catch (error) {
        notes.push(`capacityOf fallback to workflow limit: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (llmSteps.length > 0 && maxConcurrency <= 0) {
      // BUG-338: zero free slots is "capacity full", not "capacity unknown".
      flags.hasDegraded = true
      for (const step of llmSteps) {
        stepStatuses[step.stepId] = 'error'
        stepRecords.push({ ...stepBaseFields(step, wIdx), status: 'error', attempts: 0, note: '容量不足：subagent 并发池当前无可用槽位，本波未派出子角色。' })
      }
    }
    for (let i = 0; i < llmSteps.length && maxConcurrency > 0; i += maxConcurrency) {
      const batch = llmSteps.slice(i, i + maxConcurrency)
      const records = await Promise.all(batch.map((step) => runLlmStep(step, wIdx)))
      for (const rec of records) stepStatuses[rec.stepId] = rec.status
      stepRecords.push(...records)
      if (signal.aborted || records.some((r) => r.status === 'aborted')) {
        return baseEnvelope('aborted', '待核实', { escalated: flags.hasEscalated, humanApprovalNeeded: flags.hasEscalated })
      }
      if (flags.hasBlocked || records.some((r) => r.status === 'blocked')) {
        return baseEnvelope('blocked', '不能接', { escalated: flags.hasEscalated, humanApprovalNeeded: flags.hasEscalated && (workflow.humanApprovalGate?.requiredBeforeEscalation ?? true) })
      }
    }

    for (const step of hostSteps) {
      if (!step.hostOperator) continue
      const brokenDeps = step.dependsOn.filter((dep) => {
        if (stopTheLineSteps.has(dep)) return true
        const st = stepStatuses[dep]
        return st === 'error' || st === 'blocked' || st === 'aborted'
      })
      if (brokenDeps.length > 0) {
        flags.hasDegraded = true
        stepStatuses[step.stepId] = 'skipped'
        stopTheLineSteps.add(step.stepId)
        stepRecords.push({
          ...stepBaseFields(step, wIdx),
          status: 'skipped',
          attempts: 0,
          skipReason: `stop-the-line: 上游依赖异常（${brokenDeps.join('、')}）`,
          note: `上游依赖步骤异常/阻断（${brokenDeps.join('、')}），按止停线跳过下游宿主步骤`,
        })
        continue
      }
      const hostRes = executeHostStep({
        workflow,
        step,
        waveIndex: wIdx,
        dealInput,
        hostDealInput,
        blueprints,
        blueprintById,
        customKernels,
        stepOutputs,
        gateReceipts,
        stepStatuses,
        unknowns,
        notes,
        flags,
      })
      stepStatuses[step.stepId] = hostRes.record.status
      finalVerdict = hostRes.verdict
      if (hostRes.evaluation) finalEvaluation = hostRes.evaluation
      if (hostRes.clauses) finalClauses = hostRes.clauses
      if (hostRes.mustNegotiateText) finalMustNegotiateText = hostRes.mustNegotiateText
      if (hostRes.auditDelta) finalAuditDelta = hostRes.auditDelta
      stepRecords.push(hostRes.record)
      if (hostRes.record.status === 'blocked' || hostRes.record.status === 'error') {
        stopTheLineSteps.add(step.stepId)
      }
      if (flags.hasBlocked || hostRes.record.status === 'blocked') {
        return baseEnvelope('blocked', '不能接', {
          escalated: flags.hasEscalated,
          humanApprovalNeeded: flags.hasEscalated && (workflow.humanApprovalGate?.requiredBeforeEscalation ?? true),
          ...(runArchetypeId ? { archetypeId: runArchetypeId } : {}),
          ...(runDealId ? { dealId: runDealId } : {}),
          ...(runDealTitle ? { dealTitle: runDealTitle } : {}),
          ...(runCustomer ? { customer: runCustomer } : {}),
          ...(finalAuditDelta ? { auditDelta: finalAuditDelta } : {}),
          ...(finalEvaluation ? { evaluation: finalEvaluation } : {}),
          ...(finalClauses ? { clauses: finalClauses } : {}),
          ...(finalMustNegotiateText ? { mustNegotiateText: finalMustNegotiateText } : {}),
        })
      }
    }
  }

  pushHistoryBaselineUnknowns(hostDealInput, unknowns)
  const hasBlockingEconomicUnknown = unknowns.some((u) => u.impactsEconomics !== false)
  const finalStatus: WorkflowAuditRunResult['status'] = flags.hasBlocked ? 'blocked' : flags.hasEscalated ? 'escalated' : flags.hasDegraded ? 'degraded' : 'completed'
  if ((finalStatus !== 'completed' || hasBlockingEconomicUnknown) && finalVerdict === '能接') finalVerdict = '待核实'
  if (finalAuditDelta && finalAuditDelta.postVerdict !== finalVerdict) finalAuditDelta = { ...finalAuditDelta, postVerdict: finalVerdict }
  const humanApprovalNeeded = flags.hasEscalated && (workflow.humanApprovalGate?.requiredBeforeEscalation ?? true)

  return baseEnvelope(finalStatus, finalVerdict, {
    escalated: flags.hasEscalated,
    humanApprovalNeeded,
    ...(humanApprovalNeeded && workflow.humanApprovalGate?.promptZh ? { humanApprovalPrompt: workflow.humanApprovalGate.promptZh } : {}),
    ...(runArchetypeId ? { archetypeId: runArchetypeId } : {}),
    ...(runDealId ? { dealId: runDealId } : {}),
    ...(runDealTitle ? { dealTitle: runDealTitle } : {}),
    ...(runCustomer ? { customer: runCustomer } : {}),
    ...(finalAuditDelta ? { auditDelta: finalAuditDelta } : {}),
    ...(finalEvaluation ? { evaluation: finalEvaluation } : {}),
    ...(finalClauses ? { clauses: finalClauses } : {}),
    ...(finalMustNegotiateText ? { mustNegotiateText: finalMustNegotiateText } : {}),
  })
}
