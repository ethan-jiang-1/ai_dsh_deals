/** Public wave/validation sub-entry (B2: each public entry <=15 exports). */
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
