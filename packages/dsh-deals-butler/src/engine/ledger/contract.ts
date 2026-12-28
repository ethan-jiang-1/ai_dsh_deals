/**
 * Browser-safe public entrypoint for the `ledger` deep module.
 * Zero `node:*` runtime imports, zero `export *` barrels, zero `any`.
 */

export const SNAPSHOT_DIR = '快照'
export const MAX_SOURCE_BYTES = 2 * 1024 * 1024
export const EVIDENCE_ID_PATTERN = /^ev_[0-9a-f]{20}$/
export const VERIFIABLE_EXTENSIONS: ReadonlySet<string> = new Set(['.md', '.markdown', '.txt', '.csv', '.json'])

export {
  assertValidEvidenceLocator,
  formatLegacyEvidenceLocator,
  isEvidenceLocator,
  parseDocumentLocatorOffsets,
  validateEvidenceLocator,
  type EvidenceLocator,
  type EvidenceLocatorValidationResult,
} from './lib/evidence-locator.ts'

export {
  dedupeById,
  disambiguateEntityIds,
  relatedEntityIds,
  resolveQuoteOpportunityId,
  sessionMatchesMatterAnchor,
  type CanonicalEntityKind,
  type EntityIdentityRecord,
  type SnapshotIdentityLike,
} from './lib/entity-identity.ts'

export {
  MISSING_EXPECTED_CLOSE_ERROR,
  parseContractRecords,
  parseInteractionRecord,
  parseOpportunityRecord,
  parseReceivableRecord,
  parseSignalRecord,
  summarizeContractRecords,
  summarizeOpportunityRecords,
  summarizeReceivableRecords,
  type ContractQuarterWindow,
  type ContractSummary,
  type OpportunityRulesInput,
  type OpportunitySummary,
  type ParsedOpportunityRecord,
  type RawTableRecord,
  type ReceivableParseResult,
  type ReceivableRejectionReason,
  type ReceivableSummary,
  type SummarizedInvalidAmountContract,
  type SummarizedValidContract,
  type SummarizedValidReceivable,
  type UnmatchedReceivableRow,
} from './lib/records.ts'
