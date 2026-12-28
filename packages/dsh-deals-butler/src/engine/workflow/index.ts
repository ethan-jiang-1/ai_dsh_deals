/**
 * Browser-safe public entrypoint for the `workflow` deep module.
 * Zero `node:*` runtime imports, zero `export *` barrels, zero `any`.
 */
export {
  ENTRY_FAIL_ACTIONS,
  ENTRY_GATE_CHECK_KINDS,
  EXIT_FAIL_ACTIONS,
  EXIT_GATE_CHECK_KINDS,
  GATE_CHECK_KINDS,
  HOST_OPERATORS,
  buildWorkflowOverrideJson,
  type CheckOverrideEntry,
  type EntryGateFailAction,
  type ExitGateFailAction,
  type GateCheckKind,
  type HostOperatorId,
  type HumanApprovalGateSpec,
  type MultiRoleWorkflowLimits,
  type MultiRoleWorkflowSpec,
  type StepOverrideEntry,
  type WorkflowGateCheckSpec,
  type WorkflowGateSpec,
  type WorkflowOverrideEntry,
  type WorkflowStepInputBinding,
  type WorkflowStepSpec,
  type WorkflowStepSummaryProjection,
  type WorkflowSummaryProjection,
} from './contract.ts'

export {
  assertDshSubsetObjectSchema,
  validateDshSubsetValue,
  type ValidationIssue,
} from './lib/dsh-schema.ts'

export {
  MAX_ROLE_MD_BYTES,
  MAX_WORKFLOW_AGENTS,
  MAX_WORKFLOW_CONCURRENT,
  MAX_WORKFLOW_MD_BYTES,
  MAX_WORKFLOW_RETRIES,
  SUBAGENT_FORBIDDEN_TOOLS,
  SUBAGENT_PERMITTED_TOOLS,
  WORKFLOW_V2_SCHEMA_VERSION,
  computeWorkflowWaves,
  isMultiRoleWorkflowSpec,
  validateMultiRoleWorkflowSpec,
  validateMultiRoleWorkflowSpec as validateWorkflow,
  workflowDealArchetypeMismatch,
} from './lib/waves-and-validate.ts'

export {
  buildStepInputSlice,
  deriveDealMetrics,
  hasBlockingEconomicUnknowns,
  stripDowngradedStepOutput,
} from './lib/deal-slice.ts'

export {
  evaluateEntryGate,
  evaluateExitGate,
  type ClarifyQuestionSpec,
  type EntryGateReceipt,
  type EvidenceRefCandidate,
  type EvidenceVerifyOutcome,
  type GateCheckResult,
  type GateReceipt,
} from './lib/gates.ts'

export {
  applyWorkflowOverride,
  buildWorkflowSummaryProjection,
} from './lib/override-and-projection.ts'

export {
  runHostDeterministicOperator,
  type HostOperatorResult,
} from './lib/host-operators.ts'

export {
  dryRunMultiRoleWorkflow,
  dryRunMultiRoleWorkflow as dryRunWorkflow,
  partitionWaveSteps,
  preflightWorkflowExecution,
  type DryRunResult,
  type DryRunStepPlan,
  type SkippedWaveStep,
  type WorkflowPreflightOutcome,
} from './lib/dry-run.ts'
