/**
 * Boss-facing source ledger — one projection for every source count on
 * Knowledge Map / Data Assistant (real-host audit R-01/R-05).
 *
 * Why a helper: V12 derived "external sync" from connector host state only
 * (hero badge), while the cloud list came from snapshot.remoteCache and the
 * local count was summed three different ways. Every surface must read the
 * same ledger so the numbers cannot disagree again.
 */
import {
  collectSnapshotSources,
  resolveDisplayRulesSource,
  type SnapshotSummaryInput,
} from './snapshot-summary.ts'

export interface LocalReadLedger {
  readonly tables: number
  readonly docs: number
  readonly snapshots: number
  readonly rules: number
  readonly total: number
}

export interface RemoteCacheLedgerSource {
  readonly id: string
  readonly label: string
  readonly fetchedAt: string
}

export interface SourceLedger {
  readonly local: LocalReadLedger
  readonly remoteCache: readonly RemoteCacheLedgerSource[]
  /** Union of connected host-managed servers + connected official sources + remoteCache, deduped by id. */
  readonly externalCount: number
}

type LooseRecord = Record<string, unknown>

function recordOf(value: unknown): LooseRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as LooseRecord) : null
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Snapshot-only read of the remote read-only cache sources. Accepts the
 * snapshot's loose runtime shape (HostSnapshotLike) rather than a cast at
 * every call site.
 */
export function remoteCacheLedgerSources(snapshot: unknown): readonly RemoteCacheLedgerSource[] {
  const root = recordOf(snapshot)
  const remote = root ? recordOf(root.remoteCache) : null
  if (!remote || remote.configured !== true || !Array.isArray(remote.sources)) return []
  const out: RemoteCacheLedgerSource[] = []
  const seen = new Set<string>()
  for (const raw of remote.sources) {
    const source = recordOf(raw)
    if (!source) continue
    const id = textOf(source.id)
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    out.push({
      id,
      label: textOf(source.providerLabel) || id,
      fetchedAt: textOf(source.fetchedAt),
    })
  }
  return out
}

/** Connected external ids, aligned with the Data Assistant cloud list's active && !quarantined predicate. */
function connectedExternalIds(connector: LooseRecord | null, remote: readonly RemoteCacheLedgerSource[]): Set<string> {
  const ids = new Set<string>()
  if (connector === null) {
    for (const source of remote) ids.add(source.id)
    return ids
  }
  const quarantined = Array.isArray(connector.hostQuarantinedServers)
    ? connector.hostQuarantinedServers.filter((value): value is string => typeof value === 'string')
    : []
  const hostServers = Array.isArray(connector.hostManagedServers) ? connector.hostManagedServers : []
  for (const raw of hostServers) {
    const server = recordOf(raw)
    const name = server ? textOf(server.serverName) : ''
    if (!server || name === '' || quarantined.includes(name)) continue
    if (server.enabled === true && server.status === 'connected') ids.add(name)
  }
  const official = Array.isArray(connector.official) ? connector.official : []
  for (const raw of official) {
    const item = recordOf(raw)
    if (!item || textOf(item.phase) !== 'connected' || item.bossVisible === false) continue
    const id = textOf(item.id)
    if (id !== '') ids.add(id)
  }
  for (const source of remote) {
    if (!quarantined.includes(source.id)) ids.add(source.id)
  }
  return ids
}

export function deriveSourceLedger(
  snapshot: (SnapshotSummaryInput & { readonly ok?: boolean }) | null | undefined,
  connector: unknown,
): SourceLedger {
  const usable = snapshot && snapshot.ok !== false ? snapshot : null
  const collected = usable ? collectSnapshotSources(usable) : null
  const rulesSource = usable ? resolveDisplayRulesSource(usable) : null
  const tables = collected?.tables.length ?? 0
  const docs = collected?.docs.length ?? 0
  const snapshots = collected?.snapshots.length ?? 0
  const rules = rulesSource ? 1 : 0
  const remoteCache = remoteCacheLedgerSources(usable)
  const externalCount = connectedExternalIds(recordOf(connector), remoteCache).size
  return {
    local: { tables, docs, snapshots, rules, total: tables + docs + snapshots + rules },
    remoteCache,
    externalCount,
  }
}
