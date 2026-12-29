/**
 * Browser-safe public entrypoint for the `ledger` deep module.
 * Zero `node:*` runtime imports, zero `export *` barrels, zero `any`.
 *
 * B2: each public entry <=15 exports. Main entry exposes the contract records
 * API (13); evidence/context/workspace live on narrow sibling entries.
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
