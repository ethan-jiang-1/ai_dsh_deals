/**
 * Public entrypoint for the `connectors` deep module:
 * - Hardened owner-only persistence & single-bundle `.history/` rollback store
 * - Generic schema-agnostic MCP sync engine (multi-domain L0 + L1 + SWR)
 * - Read-only Hybrid Ledger merger (Pure-Local / Pure-Cloud / Hybrid)
 */
export {
  CONNECTOR_HISTORY_DIR,
  CONNECTOR_OVERLAY_DIR,
  CONNECTOR_SERVERS_REL,
  CONNECTOR_SESSION_SCOPES_REL,
  GUARD_POLICY_REL,
  MAPPING_CONFIG_REL,
  loadConnectorGuardPolicy,
  loadConnectorHistorySummary,
  loadConnectorMappingConfig,
  loadManagedMcpServers,
  loadSessionConnectorScopes,
  pruneSessionConnectorScope,
  saveConnectorGuardPolicy,
  saveConnectorMappingConfig,
  saveManagedMcpServers,
  saveSessionConnectorScope,
  undoConnectorTransaction,
  validateManagedMcpServerRecord,
  withConnectorLock,
} from './lib/store.ts'

export {
  validateAliases,
  validateDomainBindings,
  validateL1Caps,
} from './lib/validate.ts'

export {
  MAX_SYNC_CALL_BYTES,
  MAX_SYNC_CALL_TIMEOUT_MS,
  MAX_SYNC_L1_DOCS,
  MAX_SYNC_PAGES,
  MAX_SYNC_ROWS_PER_TABLE,
  autoDraftDomainBindings,
  commitConnectorWizardBundle,
  extractJsonFromMcpToolResult,
  extractRecordsFromPayload,
  neutralizeCsvCell,
  safeL1Filename,
  serializeSafeCsv,
  serializeSafeRemoteL1Markdown,
  syncConnectorDomains,
} from './lib/sync.ts'

export {
  loadRemoteL0Table,
  mergeLocalAndRemoteTable,
  type HybridRowLike,
  type HybridTableLike,
  type RemoteL0LoadedTable,
} from './lib/hybrid-merge.ts'

export type {
  ConflictPreference,
  ConnectorHistorySummary,
  ConnectorServersFile,
  ConnectorToolInvoker,
  ConnectorWizardBundleInput,
  DomainSyncBinding,
  DomainSyncOutcome,
  ExtendedMappingConfig,
  ManagedMcpServerRecord,
  RemoteCacheMetaFile,
  RemoteConflictRecord,
  RemoteDomainMetaEntry,
  SessionScopeRecord,
  SessionScopesFile,
  SyncConnectorResult,
  SyncDomain,
} from './lib/types.ts'
