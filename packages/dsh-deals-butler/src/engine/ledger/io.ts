/**
 * Low-level Node FS public entrypoint for the `ledger` deep module.
 * Zero duplicate re-exports from `contract.ts`, `context.ts`, or `evidence.ts`.
 */
export {
  addReadSource,
  effectiveOpportunityMapping,
  mappedSourceColumns,
  type HybridIntakeConfig,
} from './lib/tables.ts'

export {
  type EvidenceSourceMeta,
  type EvidenceSummary,
  type ReadSourceFileResult,
} from './lib/evidence.ts'
