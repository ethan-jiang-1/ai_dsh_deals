/**
 * Public Node FS facade for the `ledger` deep module.
 * Combines pure browser-safe contracts (`contract.ts`), low-level table &
 * evidence IO (`io.ts`), `loadWorkspaceLedger()`, and `computeLedgerSignature()`.
 *
 * Zero `export *` barrels, zero `any`.
 */
export {
  EVIDENCE_ID_PATTERN,
  MAX_SOURCE_BYTES,
  MISSING_EXPECTED_CLOSE_ERROR,
  SNAPSHOT_DIR,
  VERIFIABLE_EXTENSIONS,
  assertValidEvidenceLocator,
  dedupeById,
  disambiguateEntityIds,
  formatLegacyEvidenceLocator,
  isEvidenceLocator,
  parseContractRecords,
  parseDocumentLocatorOffsets,
  parseInteractionRecord,
  parseOpportunityRecord,
  parseReceivableRecord,
  parseSignalRecord,
  relatedEntityIds,
  resolveQuoteOpportunityId,
  sessionMatchesMatterAnchor,
  summarizeContractRecords,
  summarizeOpportunityRecords,
  summarizeReceivableRecords,
  validateEvidenceLocator,
  type CanonicalEntityKind,
  type ContractQuarterWindow,
  type ContractSummary,
  type EntityIdentityRecord,
  type EvidenceLocator,
  type EvidenceLocatorValidationResult,
  type OpportunityRulesInput,
  type OpportunitySummary,
  type ParsedOpportunityRecord,
  type RawTableRecord,
  type ReceivableParseResult,
  type ReceivableRejectionReason,
  type ReceivableSummary,
  type SnapshotIdentityLike,
  type SummarizedInvalidAmountContract,
  type SummarizedValidContract,
  type SummarizedValidReceivable,
  type UnmatchedReceivableRow,
} from './contract.ts'

export {
  addReadSource,
  clipUtf16Safe,
  createEvidenceChecker,
  decorateEvidenceIds,
  documentEvidence,
  effectiveOpportunityMapping,
  evidenceIdOf,
  loadContext,
  loadHybridIntakeConfig,
  loadTable,
  mappedSourceColumns,
  readSourceFile,
  sliceLoadedContext,
  snapshotEvidence,
  tableEvidence,
  type EvidenceLike,
  type EvidenceSourceMeta,
  type EvidenceSummary,
  type HybridIntakeConfig,
  type LoadedContext,
  type LoadedTable,
  type ReadSourceFileResult,
  type TableRowRecord,
  type TableSourceEntry,
} from './io.ts'

export { computeLedgerSignature } from './lib/signature.ts'
export {
  loadWorkspaceLedger,
  type LoadWorkspaceLedgerOptions,
  type WorkspaceLedger,
} from './lib/workspace-loader.ts'

export { withLedgerReadAudit, type LedgerReadAudit } from '../read-audit.ts'
