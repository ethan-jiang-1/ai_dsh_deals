/**
 * Domain types for managed MCP connectors, multi-domain sync bindings,
 * persistent session scopes, atomic history snapshots, and hybrid ledger merge.
 *
 * Strictly zero Node built-ins and zero `ledger/` imports.
 */
import type { DataSourceMappingSpec, EntityAliasEntry } from '../../connector-mapping.ts'
import type { ReadonlyGuardPolicy } from '../../guard-policy.ts'
import type { RemoteCacheDomain, RemoteProvenanceHeader } from '../../remote-cache-core.ts'

export type SyncDomain = RemoteCacheDomain | 'l1'
export type ConflictPreference = 'prefer-newer-verified' | 'prefer-local'

export interface ManagedMcpServerRecord {
  readonly serverName: string
  readonly displayName: string
  readonly transport: 'streamable-http'
  readonly url: string
  readonly authMode?: 'none' | 'bearer-ref' | 'oauth'
  readonly headerName?: string
  readonly credentialRef?: string
  readonly oauth?: {
    readonly credentialKey: string
    readonly clientId?: string
    readonly scope?: string
  }
  readonly enabled: boolean
  readonly createdAt?: string
  readonly updatedAt?: string
}

export interface ConnectorServersFile {
  readonly schemaVersion: 1
  readonly servers: readonly ManagedMcpServerRecord[]
}

export interface SessionScopeRecord {
  readonly excludedServers: readonly string[]
  readonly updatedAt: string
}

export interface SessionScopesFile {
  readonly schemaVersion: 1
  readonly sessions: Readonly<Record<string, SessionScopeRecord>>
}

export interface DomainSyncBinding {
  readonly domain: SyncDomain
  readonly toolName: string
  readonly recordsPath?: string
  readonly nextCursorPath?: string
  readonly cursorParam?: string
  readonly unit?: 'wan' | 'yuan'
  readonly fields?: Readonly<Record<string, string | null>>
  readonly stageMap?: Readonly<Record<string, string>>
}

export interface ExtendedMappingConfig extends DataSourceMappingSpec {
  readonly conflictPreference?: ConflictPreference
  readonly aliases?: readonly EntityAliasEntry[]
  readonly l1Caps?: {
    readonly maxDays?: number
    readonly maxSegmentsPerDeal?: number
    readonly maxBytesPerDeal?: number
  }
  readonly bindings?: readonly DomainSyncBinding[]
}

export interface RemoteDomainMetaEntry {
  readonly fetchedAt: string
  readonly status: 'fresh' | 'stale-cache' | 'error'
  readonly rowCount?: number
  readonly error?: string
  readonly toolName?: string
}

export interface RemoteCacheMetaFile {
  readonly schemaVersion: 1
  readonly sourceId: string
  readonly providerLabel: string
  readonly fetchedAt: string
  readonly sourceUri?: string
  readonly readOnlyVerified: boolean
  readonly domains?: Readonly<Partial<Record<SyncDomain, RemoteDomainMetaEntry>>>
}

export interface ConnectorHistorySummary {
  readonly canUndo: boolean
  readonly historyCount: number
  readonly lastSavedAt: string | null
}

export type ConnectorToolInvoker = (
  qualifiedToolName: string,
  args: Readonly<Record<string, unknown>>,
  signal?: AbortSignal,
) => Promise<unknown>

export interface DomainSyncOutcome {
  readonly domain: SyncDomain
  readonly status: 'fresh' | 'stale-cache' | 'skipped' | 'error'
  readonly rowCount: number
  readonly message?: string
}

export type SyncConnectorResult =
  | {
    readonly ok: true
    readonly fetchedAt: string
    readonly domains: readonly DomainSyncOutcome[]
    readonly warnings: readonly string[]
    readonly history?: ConnectorHistorySummary
  }
  | {
    readonly ok: false
    readonly code: string
    readonly message: string
    readonly domains?: readonly DomainSyncOutcome[]
  }

export interface ConnectorWizardBundleInput {
  readonly servers?: readonly unknown[]
  readonly policy?: ReadonlyGuardPolicy
  readonly mapping?: ExtendedMappingConfig | Readonly<Record<string, unknown>>
}

export interface RemoteConflictRecord {
  readonly id: string
  readonly dealId: string
  readonly dealName: string
  readonly selectedSide: 'local' | 'remote'
  readonly localSource: {
    readonly label: string
    readonly amountCents: number
    readonly stage: string
    readonly updatedAt: string
  }
  readonly remoteSource: {
    readonly label: string
    readonly amountCents: number
    readonly stage: string
    readonly updatedAt: string
    readonly verified: boolean
  }
  readonly deltaCents: number
  readonly conflictNote: string
  readonly compareMarkdown: string
  readonly remoteRowNumber: number
  readonly remoteFile: string
  readonly remoteExcerpt: string
  readonly provenanceHeader: RemoteProvenanceHeader
}
