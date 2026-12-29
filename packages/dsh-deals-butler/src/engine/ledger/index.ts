/**
 * Browser-safe public entrypoint for the `ledger` deep module.
 * Zero `node:*` runtime imports, zero `export *` barrels, zero `any`.
 *
 * B2 narrowing: 71 → 34 exported slots by deleting unimported re-exports
 * (callers still enter through this public entry; no deep imports added).
 */
export {
  EVIDENCE_ID_PATTERN,
  MISSING_EXPECTED_CLOSE_ERROR,
  dedupeById,
  disambiguateEntityIds,
  parseInteractionRecord,
  parseSignalRecord,
  resolveQuoteOpportunityId,
  summarizeContractRecords,
  summarizeOpportunityRecords,
  summarizeReceivableRecords,
  validateEvidenceLocator,
  type ParsedOpportunityRecord,
  type SummarizedValidReceivable,
} from './contract.ts'

export {
  clipUtf16Safe,
  createEvidenceChecker,
  decorateEvidenceIds,
  documentEvidence,
  evidenceIdOf,
  loadContext,
  loadHybridIntakeConfig,
  loadTable,
  readSourceFile,
  sliceLoadedContext,
  snapshotEvidence,
  tableEvidence,
  type EvidenceLike,
  type LoadedContext,
  type LoadedTable,
  type TableRowRecord,
  type TableSourceEntry,
} from './io.ts'

export {
  computeLedgerSignature,
} from './lib/signature.ts'

export {
  loadWorkspaceLedger,
  type WorkspaceLedger,
} from './lib/workspace-loader.ts'

export {
  withLedgerReadAudit,
} from '../read-audit.ts'
