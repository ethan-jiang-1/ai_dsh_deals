/**
 * Browser-safe public entrypoint for the `workflow` deep module.
 * Zero `node:*` runtime imports, zero `export *` barrels, zero `any`.
 *
 * B2 narrowing: 63 → 23 exported slots by deleting unimported re-exports
 * (callers still enter through this public entry; no deep imports added).
 */
export {
  buildWorkflowOverrideJson,
  type MultiRoleWorkflowSpec,
  type WorkflowOverrideEntry,
  type WorkflowStepSpec,
} from './contract.ts'

export {
  assertDshSubsetObjectSchema,
  validateDshSubsetValue,
} from './lib/dsh-schema.ts'

export {
  MAX_ROLE_MD_BYTES,
  MAX_WORKFLOW_AGENTS,
  MAX_WORKFLOW_MD_BYTES,
  MAX_WORKFLOW_RETRIES,
  SUBAGENT_FORBIDDEN_TOOLS,
  WORKFLOW_V2_SCHEMA_VERSION,
  computeWorkflowWaves,
  isMultiRoleWorkflowSpec,
  validateMultiRoleWorkflowSpec,
  validateMultiRoleWorkflowSpec as validateWorkflow,
} from './lib/waves-and-validate.ts'

export {
  evaluateEntryGate,
  evaluateExitGate,
} from './lib/gates.ts'

export {
  applyWorkflowOverride,
  buildWorkflowSummaryProjection,
} from './lib/override-and-projection.ts'

export {
  runHostDeterministicOperator,
} from './lib/host-operators.ts'

export {
  dryRunMultiRoleWorkflow,
  dryRunMultiRoleWorkflow as dryRunWorkflow,
} from './lib/dry-run.ts'
