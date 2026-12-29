/**
 * Browser-safe public entrypoint for the `workflow` deep module.
 * Zero `node:*` runtime imports, zero `export *` barrels, zero `any`.
 *
 * B2: each public entry <=15 exports. Contract/build stays on the main entry;
 * schema, waves, gates, override and runtime live on narrow sibling entries.
 */
export {
  buildWorkflowOverrideJson,
  type MultiRoleWorkflowSpec,
  type WorkflowOverrideEntry,
  type WorkflowStepSpec,
} from './contract.ts'
