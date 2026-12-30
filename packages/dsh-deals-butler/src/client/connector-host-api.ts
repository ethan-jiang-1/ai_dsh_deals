/**
 * Browser-safe same-origin Host API wrappers for managed MCP connectors,
 * read-only guard policy, mapping, sync, per-session scopes, and single-bundle undo.
 * Zero Node built-ins, zero external dependencies, zero explicit `any`.
 */
import type { ReadonlyGuardPolicy } from '../engine/guard-policy.ts'
import type { DataSourceMappingSpec, EntityAliasEntry } from '../engine/connector-mapping.ts'

export type ConnectorAuthMode = 'none' | 'bearer-ref' | 'oauth'

export interface HostManagedOAuthSpec {
  readonly credentialKey: string
  readonly clientId?: string
  readonly scope?: string
}

export interface HostOAuthDiscoveryView {
  readonly resourceMetadataUrl?: string
  readonly authorizationServer: string
  readonly authorizationEndpoint: string
  readonly tokenEndpoint: string
  readonly registrationEndpoint?: string
  readonly dcrSupported?: boolean
  readonly discoveryKind?: 'rfc8414' | 'oidc'
  readonly prmFallbackUsed?: boolean
  readonly scopes: readonly string[]
  readonly supportedScopes?: readonly string[]
}

export interface HostManagedServerInput {
  readonly serverName: string
  readonly displayName?: string
  readonly transport?: 'streamable-http'
  readonly url: string
  readonly authMode?: ConnectorAuthMode
  readonly headerName?: string
  readonly credentialRef?: string
  readonly oauth?: HostManagedOAuthSpec
  readonly enabled?: boolean
}

export type HostManagedServerStatus =
  | 'connected'
  | 'disconnected'
  | 'closed'
  | 'failed'
  | 'connecting'
  | 'quarantined'
  | 'reconnecting'
  | 'waiting-credentials'
  | 'waiting-authorization'
  | 'registered'
  | 'configured'
  | 'disabled'

export interface HostManagedServerView {
  readonly serverName: string
  readonly displayName: string
  readonly transport: 'streamable-http'
  readonly url: string
  readonly authMode?: ConnectorAuthMode
  readonly headerName?: string
  readonly credentialRef?: string
  readonly oauth?: HostManagedOAuthSpec
  readonly accountKey?: string
  readonly authorizationPhase?: string
  readonly adopted?: boolean
  readonly enabled: boolean
  readonly status: HostManagedServerStatus
  readonly managed: boolean
  readonly toolLoading: 'eager' | 'on-demand' | 'unknown'
  readonly error?: string
}

export interface HostLiveToolView {
  readonly serverName: string
  readonly rawName: string
  readonly qualifiedName: string
  readonly description: string
  readonly readOnly: boolean
  readonly allowedByPolicy: boolean
  readonly liveHash: string
  readonly pinnedHash: string | null
  readonly driftDetected: boolean
}

export interface HostHistorySummary {
  readonly canUndo: boolean
  readonly historyCount: number
  readonly lastSavedAt: string | null
}

export interface HostRemoteCacheMetaView {
  readonly providerLabel?: string
  readonly fetchedAt?: string
  readonly readOnlyVerified?: boolean
}

export interface HostConnectorRuntimeSnapshot {
  readonly ok?: boolean
  readonly ledgerSignature?: string
  readonly servers: readonly HostManagedServerView[]
  readonly liveTools: readonly HostLiveToolView[]
  readonly quarantinedServers: readonly string[]
  readonly policy: ReadonlyGuardPolicy | null
  readonly mapping: Readonly<Record<string, unknown>> | null
  readonly remoteCacheMeta: HostRemoteCacheMetaView | null
  readonly sessionExcludedServers: readonly string[]
  readonly history: HostHistorySummary
}

export interface HostProbeToolView {
  readonly rawName: string
  readonly qualifiedName: string
  readonly description: string
  readonly hash?: string
}

export interface HostProbeBindingView {
  readonly domain: string
  readonly toolName: string
  readonly unit?: 'wan' | 'yuan'
  readonly recordsPath?: string
  readonly nextCursorPath?: string
  readonly cursorParam?: string
}

export interface HostProbeResult {
  readonly ok: boolean
  readonly code?: string
  readonly message?: string
  readonly serverName?: string
  readonly displayName?: string
  readonly url?: string
  readonly authRequired?: boolean
  readonly authMode?: ConnectorAuthMode
  readonly suggestedCredentialKey?: string
  readonly suggestedCallbackPath?: string
  readonly toolLoading?: 'eager' | 'on-demand'
  readonly oauthDiscovery?: HostOAuthDiscoveryView
  readonly instructionsWarning?: string | null
  readonly readTools?: readonly HostProbeToolView[]
  readonly blockedWriteTools?: readonly HostProbeToolView[]
  readonly bindings?: readonly HostProbeBindingView[]
  readonly mappingDraft?: DataSourceMappingSpec | null
  readonly previewRows?: readonly Readonly<Record<string, string>>[]
  readonly dryRunAlert?: { readonly code: string; readonly message: string } | null
}

export interface HostMutationResult {
  readonly ok: boolean
  readonly code?: string
  readonly message?: string
  readonly ledgerSignature?: string
  readonly runtime?: HostConnectorRuntimeSnapshot
  readonly sync?: Readonly<Record<string, unknown>> | null
  readonly sessionId?: string
  readonly excludedServers?: readonly string[]
  readonly server?: HostManagedServerView
  readonly accountKey?: string
}

const ROUTES = Object.freeze({
  runtime: '/deals-butler/connector-runtime',
  probe: '/deals-butler/connector-probe',
  oauthStage: '/deals-butler/connector-oauth-stage',
  inspectLive: '/deals-butler/connector-inspect-live',
  servers: '/deals-butler/connector-servers',
  policy: '/deals-butler/connector-policy',
  mapping: '/deals-butler/connector-mapping',
  commit: '/deals-butler/connector-commit',
  sync: '/deals-butler/connector-sync',
  sessionScope: '/deals-butler/connector-session-scope',
  undo: '/deals-butler/connector-undo',
})

const INTENTS = Object.freeze({
  probe: 'probe-connector',
  oauthStage: 'stage-oauth-connector',
  inspectLive: 'inspect-live-connector',
  servers: 'save-connector-servers',
  policy: 'save-connector-policy',
  mapping: 'save-connector-mapping',
  commit: 'commit-connector-wizard',
  sync: 'sync-connector',
  sessionScope: 'save-session-connector-scope',
  undo: 'undo-connector',
})

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

async function readJsonSafe(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const raw: unknown = await response.json()
    return asRecord(raw)
  } catch {
    return null
  }
}

function parseRuntimeSnapshot(raw: unknown): HostConnectorRuntimeSnapshot | null {
  const rec = asRecord(raw)
  if (!rec || !Array.isArray(rec.servers)) return null
  const histRec = asRecord(rec.history)
  return {
    ok: rec.ok === true,
    ...(typeof rec.ledgerSignature === 'string' ? { ledgerSignature: rec.ledgerSignature } : {}),
    servers: rec.servers
      .map((item) => parseManagedServerView(item))
      .filter((item): item is HostManagedServerView => item !== null),
    liveTools: Array.isArray(rec.liveTools) ? rec.liveTools as readonly HostLiveToolView[] : [],
    quarantinedServers: Array.isArray(rec.quarantinedServers)
      ? rec.quarantinedServers.filter((s): s is string => typeof s === 'string')
      : [],
    policy: asRecord(rec.policy) as ReadonlyGuardPolicy | null,
    mapping: asRecord(rec.mapping),
    remoteCacheMeta: asRecord(rec.remoteCacheMeta) as HostRemoteCacheMetaView | null,
    sessionExcludedServers: Array.isArray(rec.sessionExcludedServers)
      ? rec.sessionExcludedServers.filter((s): s is string => typeof s === 'string')
      : [],
    history: {
      canUndo: histRec?.canUndo === true,
      historyCount: typeof histRec?.historyCount === 'number' ? histRec.historyCount : 0,
      lastSavedAt: typeof histRec?.lastSavedAt === 'string' ? histRec.lastSavedAt : null,
    },
  }
}

function parseManagedServerView(raw: unknown): HostManagedServerView | null {
  const rec = asRecord(raw)
  if (!rec || typeof rec.serverName !== 'string' || typeof rec.url !== 'string') return null
  const oauthRec = asRecord(rec.oauth)
  const oauth: HostManagedOAuthSpec | undefined = oauthRec && typeof oauthRec.credentialKey === 'string'
    ? {
        credentialKey: oauthRec.credentialKey,
        ...(typeof oauthRec.clientId === 'string' ? { clientId: oauthRec.clientId } : {}),
        ...(typeof oauthRec.scope === 'string' ? { scope: oauthRec.scope } : {}),
      }
    : undefined
  const authMode: ConnectorAuthMode | undefined = rec.authMode === 'none' || rec.authMode === 'bearer-ref' || rec.authMode === 'oauth'
    ? rec.authMode
    : undefined
  const toolLoading: 'eager' | 'on-demand' | 'unknown' = rec.toolLoading === 'eager' || rec.toolLoading === 'on-demand'
    ? rec.toolLoading
    : 'unknown'
  const status: HostManagedServerStatus = typeof rec.status === 'string'
    ? rec.status as HostManagedServerStatus
    : 'registered'
  return {
    serverName: rec.serverName,
    displayName: typeof rec.displayName === 'string' ? rec.displayName : rec.serverName,
    transport: 'streamable-http',
    url: rec.url,
    ...(authMode ? { authMode } : {}),
    ...(typeof rec.headerName === 'string' ? { headerName: rec.headerName } : {}),
    ...(typeof rec.credentialRef === 'string' ? { credentialRef: rec.credentialRef } : {}),
    ...(oauth ? { oauth } : {}),
    ...(typeof rec.accountKey === 'string' ? { accountKey: rec.accountKey } : {}),
    ...(typeof rec.authorizationPhase === 'string' ? { authorizationPhase: rec.authorizationPhase } : {}),
    ...(typeof rec.adopted === 'boolean' ? { adopted: rec.adopted } : {}),
    enabled: rec.enabled !== false,
    status,
    managed: rec.managed !== false,
    toolLoading,
    ...(typeof rec.error === 'string' ? { error: rec.error } : {}),
  }
}

async function postHostJson(
  url: string,
  intent: string,
  body: Record<string, unknown>,
): Promise<HostMutationResult> {
  if (typeof fetch !== 'function') {
    return { ok: false, code: 'FETCH_UNAVAILABLE', message: 'Host fetch unavailable' }
  }
  try {
    const res = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        'x-deals-butler-intent': intent,
      },
      body: JSON.stringify(body),
    })
    const data = await readJsonSafe(res)
    if (!data) {
      return { ok: false, code: `HTTP_${res.status}`, message: `HTTP ${res.status}` }
    }
    const runtime = parseRuntimeSnapshot(data.runtime)
    const serverView = parseManagedServerView(data.server)
    return {
      ok: res.ok && data.ok === true,
      ...(typeof data.code === 'string' ? { code: data.code } : {}),
      ...(typeof data.message === 'string' ? { message: data.message } : {}),
      ...(typeof data.ledgerSignature === 'string' ? { ledgerSignature: data.ledgerSignature } : {}),
      ...(runtime ? { runtime } : {}),
      ...(asRecord(data.sync) ? { sync: asRecord(data.sync) } : {}),
      ...(typeof data.sessionId === 'string' ? { sessionId: data.sessionId } : {}),
      ...(Array.isArray(data.excludedServers)
        ? { excludedServers: data.excludedServers.filter((s): s is string => typeof s === 'string') }
        : {}),
      ...(serverView ? { server: serverView } : {}),
      ...(typeof data.accountKey === 'string' ? { accountKey: data.accountKey } : {}),
    }
  } catch (error) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: error instanceof Error ? error.message : String(error),
    }
  }
}

export async function fetchConnectorRuntime(
  sessionId?: string,
): Promise<{ readonly ok: true; readonly runtime: HostConnectorRuntimeSnapshot } | { readonly ok: false; readonly code: string; readonly message: string }> {
  if (typeof fetch !== 'function') {
    return { ok: false, code: 'FETCH_UNAVAILABLE', message: 'Host fetch unavailable' }
  }
  try {
    const qs = sessionId && sessionId.trim() !== ''
      ? `?sessionId=${encodeURIComponent(sessionId.trim())}`
      : ''
    const res = await fetch(`${ROUTES.runtime}${qs}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
    const data = await readJsonSafe(res)
    if (!res.ok || !data || data.ok !== true) {
      return {
        ok: false,
        code: typeof data?.code === 'string' ? data.code : `HTTP_${res.status}`,
        message: typeof data?.message === 'string' ? data.message : `HTTP ${res.status}`,
      }
    }
    const runtime = parseRuntimeSnapshot(data)
    if (!runtime) {
      return { ok: false, code: 'INVALID_RUNTIME', message: 'Invalid connector runtime payload' }
    }
    return { ok: true, runtime }
  } catch (error) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: error instanceof Error ? error.message : String(error),
    }
  }
}

export async function postConnectorProbe(input: {
  readonly serverName: string
  readonly displayName?: string
  readonly url: string
  readonly headerName?: string
  readonly credentialRef?: string
}): Promise<HostProbeResult> {
  if (typeof fetch !== 'function') {
    return { ok: false, code: 'FETCH_UNAVAILABLE', message: 'Host fetch unavailable' }
  }
  try {
    const res = await fetch(ROUTES.probe, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        'x-deals-butler-intent': INTENTS.probe,
      },
      body: JSON.stringify(input),
    })
    const data = await readJsonSafe(res)
    if (!data) {
      return { ok: false, code: `HTTP_${res.status}`, message: `HTTP ${res.status}` }
    }
    const dryRunAlertRec = asRecord(data.dryRunAlert)
    const oauthDiscRec = asRecord(data.oauthDiscovery)
    const oauthDiscovery: HostOAuthDiscoveryView | undefined = oauthDiscRec
      && typeof oauthDiscRec.authorizationServer === 'string'
      && typeof oauthDiscRec.authorizationEndpoint === 'string'
      && typeof oauthDiscRec.tokenEndpoint === 'string'
      ? {
          ...(typeof oauthDiscRec.resourceMetadataUrl === 'string' ? { resourceMetadataUrl: oauthDiscRec.resourceMetadataUrl } : {}),
          authorizationServer: oauthDiscRec.authorizationServer,
          authorizationEndpoint: oauthDiscRec.authorizationEndpoint,
          tokenEndpoint: oauthDiscRec.tokenEndpoint,
          ...(typeof oauthDiscRec.registrationEndpoint === 'string' ? { registrationEndpoint: oauthDiscRec.registrationEndpoint } : {}),
          ...(typeof oauthDiscRec.dcrSupported === 'boolean' ? { dcrSupported: oauthDiscRec.dcrSupported } : {}),
          ...(oauthDiscRec.discoveryKind === 'rfc8414' || oauthDiscRec.discoveryKind === 'oidc' ? { discoveryKind: oauthDiscRec.discoveryKind } : {}),
          ...(oauthDiscRec.prmFallbackUsed === true ? { prmFallbackUsed: true } : {}),
          scopes: Array.isArray(oauthDiscRec.scopes) ? oauthDiscRec.scopes.filter((s): s is string => typeof s === 'string') : [],
        }
      : undefined
    const authMode = data.authMode === 'none' || data.authMode === 'bearer-ref' || data.authMode === 'oauth'
      ? data.authMode
      : undefined
    const toolLoading = data.toolLoading === 'eager' || data.toolLoading === 'on-demand'
      ? data.toolLoading
      : undefined
    return {
      ok: res.ok && data.ok === true,
      ...(typeof data.code === 'string' ? { code: data.code } : {}),
      ...(typeof data.message === 'string' ? { message: data.message } : {}),
      ...(typeof data.serverName === 'string' ? { serverName: data.serverName } : {}),
      ...(typeof data.displayName === 'string' ? { displayName: data.displayName } : {}),
      ...(typeof data.url === 'string' ? { url: data.url } : {}),
      ...(data.authRequired === true ? { authRequired: true } : {}),
      ...(authMode ? { authMode } : {}),
      ...(typeof data.suggestedCredentialKey === 'string' ? { suggestedCredentialKey: data.suggestedCredentialKey } : {}),
      ...(typeof data.suggestedCallbackPath === 'string' ? { suggestedCallbackPath: data.suggestedCallbackPath } : {}),
      ...(toolLoading ? { toolLoading } : {}),
      ...(oauthDiscovery ? { oauthDiscovery } : {}),
      instructionsWarning: typeof data.instructionsWarning === 'string' ? data.instructionsWarning : null,
      readTools: Array.isArray(data.readTools) ? data.readTools as readonly HostProbeToolView[] : [],
      blockedWriteTools: Array.isArray(data.blockedWriteTools) ? data.blockedWriteTools as readonly HostProbeToolView[] : [],
      bindings: Array.isArray(data.bindings) ? data.bindings as readonly HostProbeBindingView[] : [],
      mappingDraft: asRecord(data.mappingDraft) as DataSourceMappingSpec | null,
      previewRows: Array.isArray(data.previewRows) ? data.previewRows as readonly Readonly<Record<string, string>>[] : [],
      dryRunAlert: dryRunAlertRec && typeof dryRunAlertRec.code === 'string' && typeof dryRunAlertRec.message === 'string'
        ? { code: dryRunAlertRec.code, message: dryRunAlertRec.message }
        : null,
    }
  } catch (error) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: error instanceof Error ? error.message : String(error),
    }
  }
}

export function postConnectorOAuthStage(input: {
  readonly serverName: string
  readonly displayName?: string
  readonly url: string
  readonly credentialKey?: string
  readonly clientId?: string
  readonly scope?: string
}): Promise<HostMutationResult> {
  return postHostJson(ROUTES.oauthStage, INTENTS.oauthStage, input)
}

export async function postConnectorInspectLive(input: {
  readonly serverName: string
  readonly displayName?: string
}): Promise<HostProbeResult> {
  if (typeof fetch !== 'function') {
    return { ok: false, code: 'FETCH_UNAVAILABLE', message: 'Host fetch unavailable' }
  }
  try {
    const res = await fetch(ROUTES.inspectLive, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        'x-deals-butler-intent': INTENTS.inspectLive,
      },
      body: JSON.stringify(input),
    })
    const data = await readJsonSafe(res)
    if (!data) {
      return { ok: false, code: `HTTP_${res.status}`, message: `HTTP ${res.status}` }
    }
    const dryRunAlertRec = asRecord(data.dryRunAlert)
    const toolLoading = data.toolLoading === 'eager' || data.toolLoading === 'on-demand'
      ? data.toolLoading
      : undefined
    return {
      ok: res.ok && data.ok === true,
      ...(typeof data.code === 'string' ? { code: data.code } : {}),
      ...(typeof data.message === 'string' ? { message: data.message } : {}),
      ...(typeof data.serverName === 'string' ? { serverName: data.serverName } : {}),
      ...(typeof data.displayName === 'string' ? { displayName: data.displayName } : {}),
      ...(toolLoading ? { toolLoading } : {}),
      readTools: Array.isArray(data.readTools) ? data.readTools as readonly HostProbeToolView[] : [],
      blockedWriteTools: Array.isArray(data.blockedWriteTools) ? data.blockedWriteTools as readonly HostProbeToolView[] : [],
      bindings: Array.isArray(data.bindings) ? data.bindings as readonly HostProbeBindingView[] : [],
      mappingDraft: asRecord(data.mappingDraft) as DataSourceMappingSpec | null,
      previewRows: Array.isArray(data.previewRows) ? data.previewRows as readonly Readonly<Record<string, string>>[] : [],
      dryRunAlert: dryRunAlertRec && typeof dryRunAlertRec.code === 'string' && typeof dryRunAlertRec.message === 'string'
        ? { code: dryRunAlertRec.code, message: dryRunAlertRec.message }
        : null,
    }
  } catch (error) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: error instanceof Error ? error.message : String(error),
    }
  }
}

export function postConnectorServers(servers: readonly HostManagedServerInput[]): Promise<HostMutationResult> {
  return postHostJson(ROUTES.servers, INTENTS.servers, { servers })
}

export function postConnectorPolicy(policy: ReadonlyGuardPolicy): Promise<HostMutationResult> {
  return postHostJson(ROUTES.policy, INTENTS.policy, { policy })
}

export function postConnectorMapping(mapping: {
  readonly spec: DataSourceMappingSpec
  readonly bindings?: readonly HostProbeBindingView[]
  readonly aliases?: readonly EntityAliasEntry[]
  readonly conflictPreference?: 'prefer-newer-verified' | 'prefer-local'
}): Promise<HostMutationResult> {
  const payload: Record<string, unknown> = {
    ...mapping.spec,
    ...(mapping.bindings ? { bindings: mapping.bindings } : {}),
    ...(mapping.aliases ? { aliases: mapping.aliases } : {}),
    ...(mapping.conflictPreference ? { conflictPreference: mapping.conflictPreference } : {}),
  }
  return postHostJson(ROUTES.mapping, INTENTS.mapping, { mapping: payload })
}

export function postConnectorCommit(body: {
  readonly server?: HostManagedServerInput
  readonly servers?: readonly HostManagedServerInput[]
  readonly policy?: ReadonlyGuardPolicy
  readonly mapping?: Record<string, unknown>
  readonly runSync?: boolean
  readonly reuseStagedHistory?: boolean
}): Promise<HostMutationResult> {
  return postHostJson(ROUTES.commit, INTENTS.commit, body)
}

export function postConnectorSync(body: {
  readonly serverName?: string
  readonly bindings?: readonly HostProbeBindingView[]
  readonly recordHistory?: boolean
} = {}): Promise<HostMutationResult> {
  return postHostJson(ROUTES.sync, INTENTS.sync, body)
}

export function postConnectorSessionScope(
  sessionId: string,
  excludedServers: readonly string[],
): Promise<HostMutationResult> {
  return postHostJson(ROUTES.sessionScope, INTENTS.sessionScope, { sessionId, excludedServers })
}

export function postConnectorUndo(options: { readonly revokeOAuthGrant?: boolean } = {}): Promise<HostMutationResult> {
  return postHostJson(ROUTES.undo, INTENTS.undo, options.revokeOAuthGrant === true ? { revokeOAuthGrant: true } : {})
}
