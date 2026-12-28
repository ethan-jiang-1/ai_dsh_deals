/**
 * Low-level Node FS public entrypoint for the `ledger` deep module.
 *
 * Strictly acyclic: NEVER imports `l1.ts`, `snapshot.ts`, or `remote-cache.ts`,
 * so those modules can depend on `ledger/io.ts` without introducing cycles.
 */
export {
  EVIDENCE_ID_PATTERN,
  MAX_SOURCE_BYTES,
  SNAPSHOT_DIR,
  VERIFIABLE_EXTENSIONS,
  assertValidEvidenceLocator,
  formatLegacyEvidenceLocator,
  isEvidenceLocator,
  parseDocumentLocatorOffsets,
  validateEvidenceLocator,
  type EvidenceLocator,
  type EvidenceLocatorValidationResult,
} from './contract.ts'

export {
  addReadSource,
  effectiveOpportunityMapping,
  loadContext,
  loadHybridIntakeConfig,
  loadTable,
  mappedSourceColumns,
  sliceLoadedContext,
  type HybridIntakeConfig,
  type LoadedContext,
  type LoadedTable,
  type TableRowRecord,
  type TableSourceEntry,
} from './lib/tables.ts'

export {
  clipUtf16Safe,
  createEvidenceChecker,
  decorateEvidenceIds,
  documentEvidence,
  evidenceIdOf,
  readSourceFile,
  snapshotEvidence,
  tableEvidence,
  type EvidenceLike,
  type EvidenceSourceMeta,
  type EvidenceSummary,
  type ReadSourceFileResult,
} from './lib/evidence.ts'
