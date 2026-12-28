/**
 * Node-only execution entrypoint for the `workflow` deep module.
 * Exposes `runWorkflow()`, `SubagentRunnerPort` adapters, workspace source
 * helpers, role prompt builder, and bounded audit metadata serializer.
 * Zero `export *` barrels, zero `any`.
 */
export {
  ChildRolePolicyStore,
  createDshSubagentRunnerPort,
  createInMemorySubagentRunnerPort,
  mintSubagentName,
  type ChildRolePolicy,
  type InMemorySubagentRunnerPort,
  type SubagentActivationLike,
  type SubagentRunHandle,
  type SubagentRunRequest,
  type SubagentRunResult,
  type SubagentRunnerPort,
  type SubagentsServiceLike,
} from './lib/subagent-port.ts'

export {
  MAX_ROLE_INPUT_SLICE_BYTES,
  buildRoleTaskPrompt,
} from './lib/role-prompt.ts'

export {
  isEvidencePathAllowedByScopes,
  listWorkspaceSourceFiles,
  normalizeWorkflowDealInput,
  type VerifiedChip,
} from './lib/workspace-sources.ts'

export {
  DEFAULT_STEP_TIMEOUT_MS,
  runMultiRoleWorkflow,
  runMultiRoleWorkflow as runWorkflow,
  type RunWorkflowOptions,
  type SerializedEvaluationSummary,
  type WorkflowAuditDelta,
  type WorkflowAuditRunResult,
  type WorkflowStepExecutionRecord,
} from './lib/runner-loop.ts'

export {
  MAX_WORKFLOW_AUDIT_META_BYTES,
  buildWorkflowAuditMeta,
} from './lib/audit-meta.ts'
