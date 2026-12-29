/** Public workspace/signature sub-entry (B2: each public entry <=15 exports). */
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
