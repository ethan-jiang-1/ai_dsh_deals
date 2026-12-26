/**
 * Pure, browser-safe v2 Multi-Role Workflow contract constants, types, and
 * override JSON serializer. Kept free of `workflow-gate-core.ts` runtime
 * validators and `analyze-payload-schemas.ts` so `declarative-eval.ts` and
 * browser views (`archetype-hub-view.ts`) import only this tiny contract leaf.
 *
 * Strictly zero `node:*` imports, zero external packages, zero explicit `any`.
 */
import type { ClausePredicate, DealArchetypeId } from './deal-economics-core.ts'

export const HOST_OPERATORS = Object.freeze([
  'reconcile-composite-locks-and-evaluate',
  'evaluate-deal-with-audit',
  'moq-stress-sweep',
  'aggregate-audit-verdict',
] as const)
export type HostOperatorId = (typeof HOST_OPERATORS)[number]

export const GATE_CHECK_KINDS = Object.freeze([
  'required-fields',
  'required-sources',
  'output-schema',
  'evidence-verified',
  'no-mental-math',
  'unknowns-budget',
  'accounting-conserved',
  'verdict-matches-clauses',
  'predicate',
] as const)
export type GateCheckKind = (typeof GATE_CHECK_KINDS)[number]

export const ENTRY_GATE_CHECK_KINDS = Object.freeze([
  'required-fields',
  'required-sources',
  'unknowns-budget',
  'predicate',
] as const)
export const EXIT_GATE_CHECK_KINDS = Object.freeze([
  'output-schema',
  'evidence-verified',
  'no-mental-math',
  'accounting-conserved',
  'verdict-matches-clauses',
  'predicate',
] as const)

export const ENTRY_FAIL_ACTIONS = Object.freeze(['block', 'clarify', 'degrade'] as const)
export type EntryGateFailAction = (typeof ENTRY_FAIL_ACTIONS)[number]

export const EXIT_FAIL_ACTIONS = Object.freeze(['retry', 'downgrade-unverified', 'escalate-boss', 'block'] as const)
export type ExitGateFailAction = (typeof EXIT_FAIL_ACTIONS)[number]

export interface WorkflowGateCheckSpec<TFail extends string = EntryGateFailAction | ExitGateFailAction> {
  readonly id: string
  readonly kind: GateCheckKind
  readonly labelZh: string
  readonly labelEn: string
  readonly severity: 'blocker' | 'warn'
  readonly lockLevel: 'invariant' | 'policy'
  readonly onFail: TFail
  readonly enabled?: boolean
  readonly params?: Readonly<Record<string, unknown>>
}

export interface WorkflowGateSpec<TFail extends string> {
  readonly description: string
  readonly checks: readonly WorkflowGateCheckSpec<TFail>[]
  readonly maxRetries?: number
}

export interface WorkflowStepInputBinding {
  readonly from: string
  readonly select: readonly string[]
  readonly required: boolean
}

export interface WorkflowStepSpec {
  readonly stepId: string
  readonly roleId: string
  readonly titleZh: string
  readonly titleEn: string
  readonly kind: 'llm-subagent' | 'host-deterministic'
  readonly mission: string
  readonly promptRef?: string
  readonly roleRef?: string
  readonly hostOperator?: HostOperatorId
  readonly dependsOn: readonly string[]
  readonly runWhen?: ClausePredicate
  readonly inputs: readonly WorkflowStepInputBinding[]
  readonly allowedTools?: readonly string[]
  readonly allowedEvidenceScopes?: readonly string[]
  readonly outputSchema?: Readonly<Record<string, unknown>>
  readonly entryGate: WorkflowGateSpec<EntryGateFailAction>
  readonly exitGate: WorkflowGateSpec<ExitGateFailAction>
  readonly enabled?: boolean
}

export interface MultiRoleWorkflowLimits {
  readonly maxTotalAgents: number
  readonly maxConcurrentAgents: number
  readonly maxRetriesPerStep: number
}

export interface HumanApprovalGateSpec {
  readonly requiredBeforeStart?: boolean
  readonly requiredBeforeEscalation?: boolean
  readonly promptZh: string
}

export interface MultiRoleWorkflowSpec {
  readonly schemaVersion: '2.0.0'
  readonly id: string
  readonly title: string
  readonly stage: 'intake-clarify' | 'pre-analyze' | 'analyze-review' | 'post-verdict' | 'cadence-followup'
  readonly executor: 'guided-sop' | 'host-pipeline' | 'dsh-workflow' | 'schedule-template'
  readonly summary: string
  readonly slashTrigger?: string
  readonly needsPresetAuth: boolean
  readonly readonlyGuarantee: string
  readonly applicableArchetypes: readonly DealArchetypeId[]
  readonly limits: MultiRoleWorkflowLimits
  readonly humanApprovalGate?: HumanApprovalGateSpec
  readonly inputContract: {
    readonly requiredKeys: readonly string[]
    readonly qualityNotes: string
  }
  readonly outputContract: {
    readonly requiredKeys: readonly string[]
    readonly qualityNotes: string
  }
  readonly steps: readonly WorkflowStepSpec[]
}

export interface CheckOverrideEntry {
  readonly enabled?: boolean
  readonly severity?: 'blocker' | 'warn'
  readonly onFail?: EntryGateFailAction | ExitGateFailAction
  readonly params?: Readonly<Record<string, unknown>>
}

export interface StepOverrideEntry {
  readonly enabled?: boolean
  readonly maxRetries?: number
  readonly extraEntryChecks?: readonly WorkflowGateCheckSpec<EntryGateFailAction>[]
  readonly extraExitChecks?: readonly WorkflowGateCheckSpec<ExitGateFailAction>[]
  readonly disabledCheckIds?: readonly string[]
  readonly checkOverrides?: Readonly<Record<string, CheckOverrideEntry>>
}

export interface WorkflowOverrideEntry {
  readonly enabled?: boolean
  readonly humanApprovalBeforeStart?: boolean
  readonly humanApprovalBeforeEscalation?: boolean
  readonly stepOverrides?: Readonly<Record<string, StepOverrideEntry>>
}

export interface WorkflowStepSummaryProjection {
  readonly stepId: string
  readonly roleId: string
  readonly titleZh: string
  readonly titleEn: string
  readonly kind: 'llm-subagent' | 'host-deterministic'
  readonly wave: number
  readonly dependsOn: readonly string[]
  readonly hostOperator?: HostOperatorId
  readonly promptRef?: string
  readonly roleRef?: string
  readonly entryCheckCount: number
  readonly exitCheckCount: number
  readonly invariantCheckCount: number
  readonly policyCheckCount: number
  readonly entryChecks: readonly {
    readonly id: string
    readonly kind: GateCheckKind
    readonly labelZh: string
    readonly labelEn: string
    readonly lockLevel: 'invariant' | 'policy'
    readonly severity: 'blocker' | 'warn'
    readonly onFail: EntryGateFailAction
  }[]
  readonly exitChecks: readonly {
    readonly id: string
    readonly kind: GateCheckKind
    readonly labelZh: string
    readonly labelEn: string
    readonly lockLevel: 'invariant' | 'policy'
    readonly severity: 'blocker' | 'warn'
    readonly onFail: ExitGateFailAction
  }[]
  readonly allowedTools: readonly string[]
  readonly allowedEvidenceScopes: readonly string[]
  readonly enabled: boolean
}

export interface WorkflowSummaryProjection {
  readonly id: string
  readonly schemaVersion: '2.0.0'
  readonly title: string
  readonly roleCount: number
  readonly stepCount: number
  readonly waveCount: number
  readonly gateCheckCount: number
  readonly invariantCheckCount: number
  readonly policyCheckCount: number
  readonly maxTotalAgents: number
  readonly requiresApprovalBeforeStart: boolean
  readonly requiresApprovalBeforeEscalation: boolean
  readonly steps: readonly WorkflowStepSummaryProjection[]
}

export function buildWorkflowOverrideJson(
  archetypeId: DealArchetypeId,
  payload: {
    readonly attach?: readonly string[]
    readonly detach?: readonly string[]
    readonly workflowOverrides?: Readonly<Record<string, WorkflowOverrideEntry>>
  },
): string {
  const out: Record<string, unknown> = { archetypeId }
  if (payload.attach && payload.attach.length > 0) out.attach = [...payload.attach]
  if (payload.detach && payload.detach.length > 0) out.detach = [...payload.detach]
  if (payload.workflowOverrides && Object.keys(payload.workflowOverrides).length > 0) {
    out.workflowOverrides = payload.workflowOverrides
  }
  return JSON.stringify(out, null, 2)
}
