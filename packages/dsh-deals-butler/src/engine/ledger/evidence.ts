/** Public evidence sub-entry (B2: each public entry <=15 exports). */
export {
  clipUtf16Safe,
  createEvidenceChecker,
  decorateEvidenceIds,
  documentEvidence,
  evidenceIdOf,
  snapshotEvidence,
  tableEvidence,
  type EvidenceLike,
} from './lib/evidence.ts'
export {
  type LoadedContext,
  type LoadedTable,
  type TableRowRecord,
  type TableSourceEntry,
} from './lib/tables.ts'
