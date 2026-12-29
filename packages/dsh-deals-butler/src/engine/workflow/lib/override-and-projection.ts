/**
 * Browser-safe Layer 1 monotonic workflow override merger and summary
 * projection builder. Zero `node:*` imports, zero external packages, zero `any`.
 */
import { isPlainRecord } from '../../deal-economics-core.ts'
import type {
  EntryGateFailAction,
  ExitGateFailAction,
  HumanApprovalGateSpec,
  MultiRoleWorkflowSpec,
  WorkflowGateCheckSpec,
  WorkflowGateSpec,
  WorkflowOverrideEntry,
  WorkflowStepSpec,
  WorkflowStepSummaryProjection,
  WorkflowSummaryProjection,
} from '../contract.ts'
import type { ValidationIssue } from './dsh-schema.ts'
import {
  ENTRY_FAIL_SET,
  EXIT_FAIL_SET,
  MAX_WORKFLOW_RETRIES,
  computeWorkflowWaves,
  validateGateChecks,
} from './waves-and-validate.ts'

const EXIT_STRICTNESS_RANK: Readonly<Record<ExitGateFailAction, number>> = Object.freeze({
  retry: 1,
  'downgrade-unverified': 2,
  'escalate-boss': 3,
  block: 4,
})

const ENTRY_STRICTNESS_RANK: Readonly<Record<EntryGateFailAction, number>> = Object.freeze({
  degrade: 1,
  clarify: 2,
  block: 3,
})

export function applyWorkflowOverride(
  base: MultiRoleWorkflowSpec,
  override: WorkflowOverrideEntry | undefined,
): { readonly workflow: MultiRoleWorkflowSpec; readonly warnings: readonly string[]; readonly enabled: boolean } {
  const warnings: string[] = []
  if (!override) return { workflow: base, warnings, enabled: true }
  const enabled = override.enabled !== false
  if (override.humanApprovalBeforeStart === false && base.humanApprovalGate?.requiredBeforeStart === true) {
    warnings.push(`workflowOverride(${base.id}): 禁止关闭已锁定的启动前人工确认`)
  }
  if (override.humanApprovalBeforeEscalation === false && (base.humanApprovalGate?.requiredBeforeEscalation ?? true) === true) {
    warnings.push(`workflowOverride(${base.id}): 禁止关闭已锁定的升级人工确认`)
  }
  const humanApprovalGate: HumanApprovalGateSpec | undefined = (
    base.humanApprovalGate !== undefined
    || override.humanApprovalBeforeStart !== undefined
    || override.humanApprovalBeforeEscalation !== undefined
  )
    ? {
      promptZh: base.humanApprovalGate?.promptZh ?? '请老板确认是否继续执行该多角色核查流程。',
      requiredBeforeStart: (base.humanApprovalGate?.requiredBeforeStart === true) || (override.humanApprovalBeforeStart === true),
      requiredBeforeEscalation: (base.humanApprovalGate?.requiredBeforeEscalation ?? true) || (override.humanApprovalBeforeEscalation === true),
    }
    : undefined

  const stepOverrides = override.stepOverrides ?? null
  const nextSteps: WorkflowStepSpec[] = base.steps.map((step) => {
    const so = stepOverrides && Object.hasOwn(stepOverrides, step.stepId) ? stepOverrides[step.stepId] : undefined
    if (!so) return step
    const disabledSet = new Set(Array.isArray(so.disabledCheckIds) ? so.disabledCheckIds : [])
    const checkOverrides = so.checkOverrides ?? null

    const mergeGate = <TFail extends EntryGateFailAction | ExitGateFailAction>(
      gate: WorkflowGateSpec<TFail>,
      phase: 'entry' | 'exit',
      extraChecks: readonly WorkflowGateCheckSpec<TFail>[] | undefined,
    ): WorkflowGateSpec<TFail> => {
      const strictness = (phase === 'entry' ? ENTRY_STRICTNESS_RANK : EXIT_STRICTNESS_RANK) as Readonly<Record<string, number>>
      const mergedChecks: WorkflowGateCheckSpec<TFail>[] = gate.checks.map((check) => {
        const isInvariant = check.lockLevel === 'invariant'
        if (disabledSet.has(check.id)) {
          if (isInvariant) {
            warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止禁用 invariant 门禁 "${check.id}"`)
            return check
          }
          return { ...check, enabled: false }
        }
        const co = checkOverrides && Object.hasOwn(checkOverrides, check.id) ? checkOverrides[check.id] : undefined
        if (!co) return check
        let nextEnabled = check.enabled ?? true
        if (co.enabled === false) {
          if (isInvariant) warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止禁用 invariant 门禁 "${check.id}"`)
          else nextEnabled = false
        }
        let nextSeverity = check.severity
        if (co.severity === 'warn' && check.severity === 'blocker' && isInvariant) {
          warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止降级 invariant 门禁 "${check.id}" 严重级`)
        } else if (co.severity === 'blocker' || co.severity === 'warn') {
          nextSeverity = co.severity
        }
        let nextOnFail = check.onFail
        if (co.onFail !== undefined) {
          const validSet = phase === 'entry' ? ENTRY_FAIL_SET : EXIT_FAIL_SET
          if (!validSet.has(co.onFail)) {
            warnings.push(`workflowOverride(${base.id}/${step.stepId}): 非法 onFail "${co.onFail}"`)
          } else if (isInvariant && (strictness[co.onFail] ?? 0) < (strictness[check.onFail] ?? 0)) {
            warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止弱化 invariant 门禁 "${check.id}" 失败动作`)
          } else {
            nextOnFail = co.onFail as TFail
          }
        }
        let nextParams = check.params
        if (co.params !== undefined) {
          if (isInvariant) {
            warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止修改 invariant 门禁 "${check.id}" 的 params`)
          } else if (isPlainRecord(co.params)) {
            const safeParams: Record<string, unknown> = Object.create(null)
            if (check.params) {
              for (const [pk, pv] of Object.entries(check.params)) safeParams[pk] = pv
            }
            for (const [pk, pv] of Object.entries(co.params)) {
              if (pk === '__proto__' || pk === 'constructor' || pk === 'prototype') continue
              safeParams[pk] = pv
            }
            nextParams = safeParams
          }
        }
        return {
          ...check,
          enabled: nextEnabled,
          severity: nextSeverity,
          onFail: nextOnFail,
          ...(nextParams ? { params: nextParams } : {}),
        }
      })

      if (Array.isArray(extraChecks)) {
        const extraIssues: ValidationIssue[] = []
        validateGateChecks(extraChecks, `${base.id}/${step.stepId}.${phase}Extra`, phase, extraIssues)
        if (extraIssues.length > 0) {
          for (const iss of extraIssues) warnings.push(`workflowOverride(${base.id}/${step.stepId}): 忽略非法追加门禁 (${iss.message})`)
        } else {
          for (const extra of extraChecks) {
            const idx = mergedChecks.findIndex((c) => c.id === extra.id)
            if (idx >= 0) {
              if (mergedChecks[idx].lockLevel === 'invariant') {
                warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止覆盖 invariant 门禁 "${extra.id}"`)
                continue
              }
              mergedChecks[idx] = extra
            } else {
              mergedChecks.push(extra)
            }
          }
        }
      }

      const nextMaxRetries = phase === 'exit' && typeof so.maxRetries === 'number' && Number.isSafeInteger(so.maxRetries)
        ? Math.min(MAX_WORKFLOW_RETRIES, Math.max(0, so.maxRetries))
        : gate.maxRetries
      return {
        ...gate,
        checks: mergedChecks,
        ...(nextMaxRetries !== undefined ? { maxRetries: nextMaxRetries } : {}),
      }
    }

    const hasInvariantChecks = step.kind === 'host-deterministic'
      || step.entryGate.checks.some((c) => c.lockLevel === 'invariant')
      || step.exitGate.checks.some((c) => c.lockLevel === 'invariant')
    if (so.enabled === false && hasInvariantChecks) {
      warnings.push(`workflowOverride(${base.id}/${step.stepId}): 禁止停用含 invariant 门禁或宿主裁判的步骤`)
    }
    return {
      ...step,
      ...(so.enabled === false && !hasInvariantChecks ? { enabled: false } : {}),
      entryGate: mergeGate(step.entryGate, 'entry', so.extraEntryChecks),
      exitGate: mergeGate(step.exitGate, 'exit', so.extraExitChecks),
    }
  })

  return {
    enabled,
    warnings,
    workflow: {
      ...base,
      ...(humanApprovalGate ? { humanApprovalGate } : {}),
      steps: nextSteps,
    },
  }
}

export function buildWorkflowSummaryProjection(workflow: MultiRoleWorkflowSpec): WorkflowSummaryProjection {
  const waveRes = computeWorkflowWaves(workflow.steps)
  const waveByStep = new Map<string, number>()
  waveRes.waves.forEach((steps, wIdx) => {
    for (const s of steps) waveByStep.set(s.stepId, wIdx)
  })
  const roleSet = new Set<string>()
  let gateCheckCount = 0
  let invariantCheckCount = 0
  let policyCheckCount = 0

  const stepSummaries: WorkflowStepSummaryProjection[] = workflow.steps.map((step) => {
    roleSet.add(step.roleId)
    const entryChecks = step.entryGate.checks.filter((c) => c.enabled !== false).map((c) => ({
      id: c.id,
      kind: c.kind,
      labelZh: c.labelZh,
      labelEn: c.labelEn,
      lockLevel: c.lockLevel,
      severity: c.severity,
      onFail: c.onFail,
    }))
    const exitChecks = step.exitGate.checks.filter((c) => c.enabled !== false).map((c) => ({
      id: c.id,
      kind: c.kind,
      labelZh: c.labelZh,
      labelEn: c.labelEn,
      lockLevel: c.lockLevel,
      severity: c.severity,
      onFail: c.onFail,
    }))
    const allChecks = [...entryChecks, ...exitChecks]
    const invCount = allChecks.filter((c) => c.lockLevel === 'invariant').length
    const polCount = allChecks.filter((c) => c.lockLevel === 'policy').length
    gateCheckCount += allChecks.length
    invariantCheckCount += invCount
    policyCheckCount += polCount

    return {
      stepId: step.stepId,
      roleId: step.roleId,
      titleZh: step.titleZh,
      titleEn: step.titleEn,
      kind: step.kind,
      wave: waveByStep.get(step.stepId) ?? 0,
      dependsOn: [...step.dependsOn],
      ...(step.hostOperator ? { hostOperator: step.hostOperator } : {}),
      ...(step.promptRef ? { promptRef: step.promptRef } : {}),
      ...(step.roleRef ? { roleRef: step.roleRef } : {}),
      entryCheckCount: entryChecks.length,
      exitCheckCount: exitChecks.length,
      invariantCheckCount: invCount,
      policyCheckCount: polCount,
      entryChecks,
      exitChecks,
      allowedTools: [...(step.allowedTools ?? [])],
      allowedEvidenceScopes: [...(step.allowedEvidenceScopes ?? [])],
      enabled: step.enabled !== false,
    }
  })

  return {
    id: workflow.id,
    schemaVersion: '2.0.0',
    title: workflow.title,
    roleCount: roleSet.size,
    stepCount: workflow.steps.length,
    waveCount: waveRes.waves.length,
    gateCheckCount,
    invariantCheckCount,
    policyCheckCount,
    maxTotalAgents: workflow.limits.maxTotalAgents,
    requiresApprovalBeforeStart: workflow.humanApprovalGate?.requiredBeforeStart === true,
    requiresApprovalBeforeEscalation: workflow.humanApprovalGate?.requiredBeforeEscalation ?? true,
    steps: stepSummaries,
  }
}
