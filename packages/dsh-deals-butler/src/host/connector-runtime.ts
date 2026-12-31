/**
 * Host-side managed MCP connector runtime (`dealsConnectorRuntime`).
 *
 * Bridges DSH `ctx.mcpManager.register()` (always present in `dsh-web-app`,
 * zero dependency on experimental `dsh-client-ui-connectors`), live `ctx.tools`
 * introspection for exact 64-hex `toolCatalogHash` pinning, server-wide Rug-Pull
 * quarantine, persistent LRU session scope exclusions, and guarded sync.
 */
import { dryRunMappingRows } from '../engine/connector-mapping.ts'
import {
  autoDraftDomainBindings,
  CONNECTOR_SESSION_SCOPES_REL,
  extractJsonFromMcpToolResult,
  extractRecordsFromPayload,
  GUARD_POLICY_REL,
  loadConnectorGuardPolicy,
  loadConnectorHistorySummary,
  loadConnectorMappingConfig,
  loadManagedMcpServers,
  saveSessionConnectorScope,
  validateManagedMcpServerRecord,
  type ConnectorHistorySummary,
  type ConnectorToolInvoker,
  type DomainSyncBinding,
  type ExtendedMappingConfig,
  type ManagedMcpServerRecord,
} from '../engine/connectors/index.ts'
import {
  computeToolCatalogHash,
  evaluateGuardDecision,
  evaluateMcpServerInstructions,
  isProvablyReadOnlyToolName,
  isWriteVerbToolName,
  normalizeGuardPolicy,
  sha256Hex,
  type ReadonlyGuardPolicy,
} from '../engine/guard-policy.ts'
import {
  isBlockedSsrfHost,
  isLoopbackHost,
  REMOTE_CACHE_L0_META,
  sanitizeSourceUri,
} from '../engine/remote-cache-core.ts'
import { confineToDirectory, confineToDirectorySync } from '../engine/safe-path.ts'
import { createNullProtoDict, redactErrorText } from '../engine/schema-boundary.ts'
import { lookup as dnsLookupAll } from 'node:dns/promises'
import { lstatSync, readFileSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { isIP } from 'node:net'

export interface HostMcpManagerLike {
  readonly list?: () => ReadonlyArray<{
    readonly name: string
    readonly configured?: boolean
    readonly status?: { readonly state?: string; readonly lastError?: string }
    readonly authorization?: { readonly phase?: string; readonly reason?: string }
  }>
  readonly register?: (name: string, entry: Record<string, unknown>) => () => void
  readonly restart?: (name: string) => Promise<void>
  readonly signOut?: (name: string) => Promise<void>
}

export interface HostMcpAccountsLike {
  readonly register?: (registration: {
    readonly server: string
    readonly copy: Record<string, unknown>
  }) => () => void
}

export interface HostToolDefLike {
  readonly name: string
  readonly description?: string
  readonly parameters?: unknown
  readonly execute?: (args: unknown, exec: Record<string, unknown>) => Promise<unknown>
}

export interface HostToolsServiceLike {
  readonly getAll?: () => ReadonlyArray<HostToolDefLike>
  readonly get?: (name: string) => HostToolDefLike | undefined
}

export interface HostCredentialsServiceLike {
  readonly resolve?: (key: string) => Promise<{ readonly value?: string } | undefined> | { readonly value?: string } | undefined
  readonly get?: (key: string) => Promise<string | undefined> | string | undefined
}

export interface ConnectorRuntimeHostCtx {
  readonly logger?: { readonly warn?: (message: string) => void }
  readonly get?: (name: string) => unknown
  readonly on?: (event: string, listener: (...args: unknown[]) => unknown, options?: { readonly global?: boolean }) => unknown
  readonly effect?: (fn: () => unknown, label?: string) => unknown
  readonly inject?: (services: string[], callback: (inner: ConnectorRuntimeHostCtx) => unknown) => unknown
}

export interface LiveMcpToolInfo {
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

export interface ConnectorProbeResult {
  readonly ok: true
  readonly serverName: string
  readonly displayName: string
  readonly url: string
  readonly instructionsWarning: string | null
  readonly readTools: ReadonlyArray<{
    readonly rawName: string
    readonly qualifiedName: string
    readonly description: string
    readonly hash: string
  }>
  readonly blockedWriteTools: ReadonlyArray<{
    readonly rawName: string
    readonly qualifiedName: string
    readonly description: string
  }>
  readonly bindings: readonly DomainSyncBinding[]
  readonly mappingDraft: ExtendedMappingConfig
  readonly previewRows: ReadonlyArray<Record<string, unknown>>
  readonly dryRunAlert: { readonly code: string; readonly message: string } | null
}

export interface ConnectorOAuthDiscovery {
  readonly resourceMetadataUrl?: string
  readonly authorizationServer: string
  readonly authorizationEndpoint: string
  readonly tokenEndpoint: string
  readonly registrationEndpoint?: string
  readonly dcrSupported: boolean
  readonly discoveryKind: 'rfc8414' | 'oidc'
  readonly prmFallbackUsed?: boolean
  readonly scopes: readonly string[]
  readonly supportedScopes?: readonly string[]
}

export interface ConnectorProbeOAuthResult {
  readonly ok: true
  readonly authRequired: true
  readonly authMode: 'oauth'
  readonly serverName: string
  readonly displayName: string
  readonly url: string
  readonly suggestedCredentialKey: string
  readonly suggestedCallbackPath: string
  readonly oauthDiscovery: ConnectorOAuthDiscovery
}

export interface ConnectorInspectLiveResult {
  readonly ok: true
  readonly serverName: string
  readonly displayName: string
  readonly toolLoading: 'eager' | 'on-demand'
  readonly readTools: ReadonlyArray<{
    readonly rawName: string
    readonly qualifiedName: string
    readonly description: string
    readonly hash: string
  }>
  readonly blockedWriteTools: ReadonlyArray<{
    readonly rawName: string
    readonly qualifiedName: string
    readonly description: string
  }>
  readonly bindings: readonly DomainSyncBinding[]
  readonly mappingDraft: ExtendedMappingConfig
  readonly previewRows: ReadonlyArray<Record<string, unknown>>
  readonly dryRunAlert: { readonly code: string; readonly message: string } | null
}

export interface DealsConnectorRuntimeApi {
  readonly reconcileManagedServers: () => Promise<void>
  readonly signOutManagedServers: (serverNames: readonly string[]) => Promise<void>
  readonly inspectAndReconcileQuarantine: () => Promise<readonly string[]>
  readonly getQuarantinedServers: () => readonly string[]
  readonly quarantineServer: (serverName: string) => void
  readonly clearQuarantineForServers: (serverNames: readonly string[]) => void
  readonly getSessionExcludedServers: (sessionId: string) => readonly string[]
  readonly isSessionScopeFailClosed: () => boolean
  readonly setSessionExcludedServers: (sessionId: string, excludedServers: readonly string[]) => Promise<{ readonly ok: true } | { readonly ok: false; readonly message: string }>
  readonly reloadSessionScopesFromDisk: () => void
  readonly handleAgentDisposed: (sessionId: string) => Promise<void>
  readonly onPolicyChanged: (listener: () => void) => () => void
  readonly notifyPolicyChanged: () => void
  readonly getLiveMcpCatalog: (policy?: ReadonlyGuardPolicy) => readonly LiveMcpToolInfo[]
  readonly waitForServerTools: (serverName: string, timeoutMs?: number) => Promise<boolean>
  readonly createGuardedSyncInvoker: (policy: ReadonlyGuardPolicy) => ConnectorToolInvoker
  readonly inspectLiveServer: (input: {
    readonly serverName: string
    readonly displayName?: string
  }) => Promise<ConnectorInspectLiveResult | { readonly ok: false; readonly code: string; readonly message: string }>
  readonly probeMcpEndpoint: (input: {
    readonly serverName: string
    readonly displayName?: string
    readonly url: string
    readonly headerName?: string
    readonly credentialRef?: string
  }) => Promise<ConnectorProbeResult | ConnectorProbeOAuthResult | { readonly ok: false; readonly code: string; readonly message: string }>
  readonly getRuntimeSnapshot: (sessionId?: string) => Promise<{
    readonly servers: ReadonlyArray<ManagedMcpServerRecord & {
      readonly status: string
      readonly managed: boolean
      readonly adopted: boolean
      readonly toolLoading: 'eager' | 'on-demand' | 'unknown'
      readonly accountKey?: string
      readonly authorizationPhase?: string
    }>
    readonly liveTools: readonly LiveMcpToolInfo[]
    readonly quarantinedServers: readonly string[]
    readonly policy: ReadonlyGuardPolicy
    readonly mapping: ExtendedMappingConfig | null
    readonly remoteCacheMeta: Record<string, unknown> | null
    readonly sessionExcludedServers: readonly string[]
    readonly history: ConnectorHistorySummary
  }>
}

const MCP_TOOL_RE = /^mcp__([A-Za-z0-9_-]{1,32})__([A-Za-z0-9_.-]{1,128})$/
const PROBE_TIMEOUT_MS = 8_000
const MAX_PROBE_RESPONSE_BYTES = 4 * 1024 * 1024

function warnHost(ctx: ConnectorRuntimeHostCtx, message: string): void {
  if (typeof ctx.logger?.warn === 'function') {
    ctx.logger.warn(message)
  } else if (typeof console !== 'undefined' && typeof console.warn === 'function') {
    console.warn(message)
  }
}

export interface DealsConnectorRuntimeOptions {
  readonly dnsLookup?: (hostname: string) => Promise<ReadonlyArray<{ readonly address: string }>>
}

export function createDealsConnectorRuntime(
  ctx: ConnectorRuntimeHostCtx,
  resolveDataDirFn: () => string,
  options: DealsConnectorRuntimeOptions = {},
): DealsConnectorRuntimeApi {
  const resolveDns = options.dnsLookup ?? ((hostname: string) => dnsLookupAll(hostname, { all: true, verbatim: true }))
  const managedDisposers = new Map<string, { readonly signature: string; readonly dispose: () => void }>()
  const managedAccountDisposers = new Map<string, { readonly signature: string; readonly dispose: () => void }>()
  const quarantinedServers = new Set<string>()
  const sessionExcludedMap = new Map<string, readonly string[]>()
  const sessionMutatedKeys = new Set<string>()
  const policyListeners = new Set<() => void>()
  let mcpManagerRef: HostMcpManagerLike | null = null
  let mcpAccountsRef: HostMcpAccountsLike | null = null
  let sessionHydrated = false
  let sessionScopeCorrupt = false
  let reconcileQueue: Promise<void> = Promise.resolve()

  function getMcpManager(): HostMcpManagerLike | null {
    if (mcpManagerRef) return mcpManagerRef
    const svc = typeof ctx.get === 'function' ? ctx.get('mcpManager') : undefined
    if (svc && typeof svc === 'object') return svc as HostMcpManagerLike
    return null
  }

  function getMcpAccounts(): HostMcpAccountsLike | null {
    if (mcpAccountsRef) return mcpAccountsRef
    const svc = typeof ctx.get === 'function' ? ctx.get('mcpAccounts') : undefined
    if (svc && typeof svc === 'object') return svc as HostMcpAccountsLike
    return null
  }

  function getToolsService(): HostToolsServiceLike | null {
    const svc = typeof ctx.get === 'function' ? ctx.get('tools') : undefined
    if (svc && typeof svc === 'object') return svc as HostToolsServiceLike
    return null
  }

  function getCredentialsService(): HostCredentialsServiceLike | null {
    const svc = typeof ctx.get === 'function' ? ctx.get('credentials') : undefined
    if (svc && typeof svc === 'object') return svc as HostCredentialsServiceLike
    return null
  }

  function ensureSessionScopesHydratedSync(): void {
    if (sessionHydrated) return
    try {
      const file = confineToDirectorySync(resolveDataDirFn(), CONNECTOR_SESSION_SCOPES_REL)
      const linkInfo = lstatSync(file)
      if (linkInfo.isSymbolicLink() || !linkInfo.isFile()) {
        sessionScopeCorrupt = true
        sessionHydrated = false
        warnHost(ctx, 'deals-connector-runtime: session-scopes.json is symlink or non-file; failing closed')
        return
      }
      const info = statSync(file)
      if (!info.isFile() || info.size > 512 * 1024) {
        sessionScopeCorrupt = true
        sessionHydrated = false
        warnHost(ctx, 'deals-connector-runtime: session-scopes.json exceeds 512 KiB or is not a regular file; failing closed')
        return
      }
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as { readonly sessions?: unknown }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.sessions || typeof parsed.sessions !== 'object' || Array.isArray(parsed.sessions)) {
        sessionScopeCorrupt = true
        sessionHydrated = false
        warnHost(ctx, 'deals-connector-runtime: session-scopes.json has invalid schema; failing closed')
        return
      }
      for (const [sid, rawRec] of Object.entries(parsed.sessions as Record<string, unknown>)) {
        if (sessionMutatedKeys.has(sid)) continue
        if (!rawRec || typeof rawRec !== 'object' || Array.isArray(rawRec) || !Array.isArray((rawRec as { excludedServers?: unknown }).excludedServers)) {
          sessionScopeCorrupt = true
          sessionHydrated = false
          warnHost(ctx, 'deals-connector-runtime: session-scopes.json contains invalid session entry; failing closed')
          return
        }
        const excluded = (rawRec as { excludedServers: unknown[] }).excludedServers
          .filter((s): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(s.trim()))
          .map((s) => s.trim())
        sessionExcludedMap.set(sid, excluded)
      }
      sessionScopeCorrupt = false
      sessionHydrated = true
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? (error as NodeJS.ErrnoException).code : undefined
      if (code === 'ENOENT') {
        sessionScopeCorrupt = false
        sessionHydrated = true
        return
      }
      sessionScopeCorrupt = true
      sessionHydrated = false
      warnHost(ctx, `deals-connector-runtime: failed to hydrate session scopes (fail-closed): ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
    }
  }

  async function ensureSessionScopesHydrated(): Promise<void> {
    ensureSessionScopesHydratedSync()
  }

  function reloadSessionScopesFromDisk(): void {
    sessionExcludedMap.clear()
    sessionMutatedKeys.clear()
    sessionScopeCorrupt = false
    sessionHydrated = false
    ensureSessionScopesHydratedSync()
  }

  function effectiveAuthMode(server: ManagedMcpServerRecord): 'none' | 'bearer-ref' | 'oauth' {
    if (server.authMode === 'none' || server.authMode === 'bearer-ref' || server.authMode === 'oauth') {
      return server.authMode
    }
    if (server.oauth) return 'oauth'
    if (server.credentialRef) return 'bearer-ref'
    return 'none'
  }

  function buildBossOAuthAccountCopy(displayName: string): Record<string, unknown> {
    const label = displayName.trim() || '远端数据源'
    return {
      title: { zh: `${label} 账号`, en: `${label} account` },
      connect: { zh: `连接 ${label}`, en: `Connect ${label}` },
      activation: {
        title: { zh: `请先授权 ${label}`, en: `Authorize ${label}` },
        body: { zh: '完成授权后再确认只读字段与前 3 行样本，生效前不会向管家开放数据。', en: 'Authorize first, then confirm read-only fields and sample rows before enabling.' },
      },
      detail: {
        disconnected: { zh: `尚未连接 ${label}。`, en: `Not connected to ${label}.` },
        waitingBrowser: { zh: `请在打开的浏览器窗口中确认 ${label} 授权。`, en: `Confirm ${label} authorization in the browser window.` },
        authorizing: { zh: `正在确认 ${label} 授权状态…`, en: `Confirming ${label} authorization...` },
        connecting: { zh: `正在连接 ${label}…`, en: `Connecting to ${label}...` },
        connected: { zh: `已连接 ${label}，仅作只读核对。`, en: `Connected to ${label} (read-only).` },
        rejected: { zh: `${label} 授权未通过或已失效，请重新连接。`, en: `${label} authorization was rejected. Connect again.` },
        scope: { zh: `${label} 当前授权范围不足，请重新授权。`, en: `${label} needs additional read permissions. Authorize again.` },
      },
      signOut: {
        title: { zh: `退出 ${label}？`, en: `Sign out of ${label}?` },
        body: { zh: '退出后将清除本机保存的授权记录，已拉取的本地只读缓存仍会保留。', en: 'Signing out removes the local grant. Cached read-only data remains available.' },
      },
      notice: {
        connected: { zh: `${label} 已连接，请继续核对只读字段并确认生效。`, en: `${label} connected. Review read-only fields to finish.` },
        signedOut: { zh: `已退出 ${label}。`, en: `Signed out of ${label}.` },
      },
    }
  }

  function serverRegistrationSignature(server: ManagedMcpServerRecord): string {
    return JSON.stringify([
      server.serverName,
      server.url,
      effectiveAuthMode(server),
      server.headerName ?? '',
      server.credentialRef ?? '',
      server.oauth?.credentialKey ?? '',
      server.oauth?.clientId ?? '',
      server.oauth?.scope ?? '',
      server.enabled,
    ])
  }

  function accountRegistrationSignature(server: ManagedMcpServerRecord): string {
    return JSON.stringify([server.serverName, server.displayName, serverRegistrationSignature(server)])
  }

  function buildRegistrationEntry(server: ManagedMcpServerRecord): Record<string, unknown> {
    if (effectiveAuthMode(server) === 'oauth' && server.oauth) {
      return {
        transport: 'streamable-http',
        url: server.url,
        toolLoading: 'eager',
        startupTimeoutMs: 10_000,
        oauth: {
          credentialKey: server.oauth.credentialKey,
          ...(server.oauth.clientId ? { clientId: server.oauth.clientId } : {}),
          ...(server.oauth.scope ? { scope: server.oauth.scope } : {}),
        },
      }
    }
    const headers: Record<string, string> = createNullProtoDict<string>()
    if (server.credentialRef) {
      const headerName = server.headerName ?? 'Authorization'
      headers[headerName] = headerName.toLowerCase() === 'authorization'
        ? `Bearer \${credential:${server.credentialRef}}`
        : `\${credential:${server.credentialRef}}`
    }
    return {
      transport: 'streamable-http',
      url: server.url,
      toolLoading: 'eager',
      startupTimeoutMs: 10_000,
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
    }
  }

  async function reconcileManagedServersNow(): Promise<void> {
    const manager = getMcpManager()
    if (!manager || typeof manager.register !== 'function') return
    const accounts = getMcpAccounts()
    const loaded = await loadManagedMcpServers(resolveDataDirFn())
    const desired = new Map<string, ManagedMcpServerRecord>()
    for (const s of loaded.servers) {
      if (s.enabled) desired.set(s.serverName, s)
    }

    // Dispose removed or changed registrations first.
    // Track disposed names because dsh-mcp-manager unmounts asynchronously and
    // list() can still report them until teardown finishes.
    const disposedManagedThisPass = new Set<string>()
    for (const [name, current] of [...managedDisposers.entries()]) {
      const next = desired.get(name)
      if (!next || serverRegistrationSignature(next) !== current.signature) {
        try {
          current.dispose()
        } catch (error) {
          warnHost(ctx, `deals-connector-runtime: dispose server ${name} failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
        }
        managedDisposers.delete(name)
        disposedManagedThisPass.add(name)
      }
    }
    for (const [name, current] of [...managedAccountDisposers.entries()]) {
      const next = desired.get(name)
      if (!next || effectiveAuthMode(next) !== 'oauth' || accountRegistrationSignature(next) !== current.signature) {
        try {
          current.dispose()
        } catch (error) {
          warnHost(ctx, `deals-connector-runtime: dispose account ${name} failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
        }
        managedAccountDisposers.delete(name)
      }
    }

    // Servers already listed by mcpManager outside our managedDisposers (and not just disposed) are externally owned (adopt-readonly).
    const externalNames = new Set(
      (manager.list?.() ?? [])
        .map((item) => item.name)
        .filter((name) => !managedDisposers.has(name) && !disposedManagedThisPass.has(name)),
    )

    // Register newly added or updated servers (skip external adopt-readonly collisions)
    for (const [name, server] of desired.entries()) {
      if (!managedDisposers.has(name)) {
        if (externalNames.has(name)) {
          warnHost(ctx, `deals-connector-runtime: adopt-readonly external server ${name} without double-registering`)
        } else {
          try {
            const dispose = manager.register(name, buildRegistrationEntry(server))
            managedDisposers.set(name, {
              signature: serverRegistrationSignature(server),
              dispose,
            })
          } catch (error) {
            warnHost(ctx, `deals-connector-runtime: register server ${name} failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
          }
        }
      }

      if (effectiveAuthMode(server) === 'oauth' && accounts && typeof accounts.register === 'function' && !managedAccountDisposers.has(name)) {
        try {
          // Omit packageName intentionally: registers under key `mcp:<name>` with zero Plugins-page collision.
          const dispose = accounts.register({
            server: name,
            copy: buildBossOAuthAccountCopy(server.displayName),
          })
          managedAccountDisposers.set(name, {
            signature: accountRegistrationSignature(server),
            dispose,
          })
        } catch (error) {
          warnHost(ctx, `deals-connector-runtime: mcpAccounts.register(${name}) skipped due to collision/error: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
        }
      }
    }
  }

  async function signOutManagedServers(serverNames: readonly string[]): Promise<void> {
    const manager = getMcpManager()
    if (!manager || typeof manager.signOut !== 'function') return
    for (const rawName of new Set(serverNames)) {
      const name = String(rawName ?? '').trim()
      if (name === '') continue
      try {
        await manager.signOut(name)
      } catch (error) {
        warnHost(ctx, `deals-connector-runtime: signOut ${name} failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
      }
    }
  }

  function reconcileManagedServers(): Promise<void> {
    const run = reconcileQueue.then(reconcileManagedServersNow, reconcileManagedServersNow)
    reconcileQueue = run.catch((error: unknown) => {
      warnHost(ctx, `deals-connector-runtime: reconcile queue error: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
    })
    return run
  }

  function getLiveMcpCatalog(policy?: ReadonlyGuardPolicy): readonly LiveMcpToolInfo[] {
    const toolsSvc = getToolsService()
    const all = typeof toolsSvc?.getAll === 'function' ? toolsSvc.getAll() : []
    const allowedSet = new Set(policy?.allowedMcpTools ?? [])
    const hashes = policy?.toolCatalogHashes ?? {}
    const out: LiveMcpToolInfo[] = []
    for (const def of all) {
      if (!def || typeof def.name !== 'string') continue
      const match = MCP_TOOL_RE.exec(def.name)
      if (!match || match[2] === 'load_tools') continue
      const serverName = match[1]!
      const rawName = match[2]!
      const readOnly = isProvablyReadOnlyToolName(def.name)
      const liveHash = computeToolCatalogHash({
        name: def.name,
        description: typeof def.description === 'string' ? def.description : '',
        parameters: def.parameters ?? null,
      })
      const pinnedHash = Object.hasOwn(hashes, def.name) ? (hashes[def.name] ?? null) : null
      const driftDetected = pinnedHash !== null && pinnedHash.toLowerCase() !== liveHash.toLowerCase()
      out.push({
        serverName,
        rawName,
        qualifiedName: def.name,
        description: typeof def.description === 'string' ? def.description : '',
        readOnly,
        allowedByPolicy: readOnly && allowedSet.has(def.name),
        liveHash,
        pinnedHash,
        driftDetected,
      })
    }
    out.sort((a, b) => a.qualifiedName.localeCompare(b.qualifiedName))
    return out
  }

  function loadPolicySync(): ReadonlyGuardPolicy {
    try {
      const file = confineToDirectorySync(resolveDataDirFn(), GUARD_POLICY_REL)
      const info = statSync(file)
      if (!info.isFile() || info.size > 512 * 1024) return { allowedMcpTools: [], allowedMcpResourceServers: [] }
      return normalizeGuardPolicy(JSON.parse(readFileSync(file, 'utf8')))
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? (error as NodeJS.ErrnoException).code : undefined
      if (code !== 'ENOENT') {
        warnHost(ctx, `deals-connector-runtime: sync guard policy read failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
      }
      return { allowedMcpTools: [], allowedMcpResourceServers: [] }
    }
  }

  function inspectAndReconcileQuarantineSync(): readonly string[] {
    const policy = loadPolicySync()
    const catalog = getLiveMcpCatalog(policy)
    let changed = false
    for (const item of catalog) {
      if (item.driftDetected && !quarantinedServers.has(item.serverName)) {
        quarantinedServers.add(item.serverName)
        changed = true
        warnHost(ctx, `deals-connector-runtime: Rug-Pull detected on ${item.qualifiedName}; quarantined server ${item.serverName}`)
      }
    }
    if (changed) notifyPolicyChanged()
    return [...quarantinedServers].sort()
  }

  async function inspectAndReconcileQuarantine(): Promise<readonly string[]> {
    return inspectAndReconcileQuarantineSync()
  }

  function quarantineServer(serverName: string): void {
    const trimmed = String(serverName ?? '').trim()
    if (trimmed === '' || quarantinedServers.has(trimmed)) return
    quarantinedServers.add(trimmed)
    notifyPolicyChanged()
  }

  function clearQuarantineForServers(serverNames: readonly string[]): void {
    let changed = false
    for (const name of serverNames) {
      if (quarantinedServers.delete(name)) changed = true
    }
    if (changed) notifyPolicyChanged()
  }

  function notifyPolicyChanged(): void {
    for (const listener of [...policyListeners]) {
      try {
        listener()
      } catch (error) {
        warnHost(ctx, `deals-connector-runtime: policy listener error: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
      }
    }
  }

  async function waitForServerTools(serverName: string, timeoutMs = 5_000): Promise<boolean> {
    const prefix = `mcp__${serverName}__`
    const hasTools = (): boolean => {
      const all = getToolsService()?.getAll?.() ?? []
      return all.some((t) => typeof t?.name === 'string' && t.name.startsWith(prefix))
    }
    if (hasTools()) return true
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 80))
      if (hasTools()) return true
    }
    return hasTools()
  }

  function createGuardedSyncInvoker(policy: ReadonlyGuardPolicy): ConnectorToolInvoker {
    return async (qualifiedToolName, args, signal) => {
      const toolsSvc = getToolsService()
      const liveDef = toolsSvc?.get?.(qualifiedToolName)
        ?? toolsSvc?.getAll?.().find((t) => t.name === qualifiedToolName)
      if (!liveDef || typeof liveDef.execute !== 'function') {
        throw new Error(`工具 ${qualifiedToolName} 当前未挂载到运行时，请确认 MCP 服务已连接`)
      }
      const liveHash = computeToolCatalogHash({
        name: liveDef.name,
        description: typeof liveDef.description === 'string' ? liveDef.description : '',
        parameters: liveDef.parameters ?? null,
      })
      const denial = evaluateGuardDecision(qualifiedToolName, args, policy, {
        liveToolHash: liveHash,
        requireToolCatalogHash: true,
        quarantinedServers,
      })
      if (denial !== null) {
        const match = MCP_TOOL_RE.exec(qualifiedToolName)
        if (match && denial.includes('toolCatalogHash')) {
          quarantineServer(match[1]!)
        }
        throw new Error(denial)
      }
      const effectiveSignal = signal ?? AbortSignal.timeout(15_000)
      return await liveDef.execute(args, {
        signal: effectiveSignal,
        deferContext: () => undefined,
        concludeTurn: () => undefined,
      })
    }
  }

  async function resolveProbeHeaders(headerName?: string, credentialRef?: string): Promise<{ readonly ok: true; readonly headers: Record<string, string> } | { readonly ok: false; readonly message: string }> {
    const headers: Record<string, string> = createNullProtoDict<string>()
    headers['content-type'] = 'application/json'
    headers.accept = 'application/json, text/event-stream'
    if (credentialRef) {
      const creds = getCredentialsService()
      let secret: string | undefined
      if (creds && typeof creds.resolve === 'function') {
        const resolved = await creds.resolve(credentialRef)
        secret = typeof resolved?.value === 'string' ? resolved.value : undefined
      } else if (creds && typeof creds.get === 'function') {
        secret = await creds.get(credentialRef)
      } else {
        return { ok: false, message: '当前运行态未提供凭据库，无法解析凭据引用' }
      }
      if (typeof secret !== 'string' || secret.trim() === '') {
        return { ok: false, message: '未在系统凭据库中找到对应的凭据引用' }
      }
      const hdr = headerName?.trim() || 'Authorization'
      headers[hdr] = hdr.toLowerCase() === 'authorization' ? `Bearer ${secret.trim()}` : secret.trim()
    }
    return { ok: true, headers }
  }

  async function readBoundedResponseText(res: Response, maxBytes: number): Promise<{ readonly ok: true; readonly text: string } | { readonly ok: false; readonly message: string }> {
    const contentLengthRaw = res.headers.get('content-length')
    if (contentLengthRaw !== null) {
      const parsedLen = Number.parseInt(contentLengthRaw, 10)
      if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
        await res.body?.cancel().catch((error: unknown) => {
          warnHost(ctx, `deals-connector-runtime: cancel oversized probe body failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
        })
        return { ok: false, message: '远端探测响应超过 4 MiB 安全上限' }
      }
    }
    if (!res.body || typeof res.body.getReader !== 'function') {
      const text = await res.text()
      if (Buffer.byteLength(text, 'utf8') > maxBytes) {
        return { ok: false, message: '远端探测响应超过 4 MiB 安全上限' }
      }
      return { ok: true, text }
    }
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let totalBytes = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) {
          totalBytes += value.byteLength
          if (totalBytes > maxBytes) {
            await reader.cancel().catch((error: unknown) => {
              warnHost(ctx, `deals-connector-runtime: cancel oversized probe stream failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
            })
            return { ok: false, message: '远端探测响应超过 4 MiB 安全上限' }
          }
          chunks.push(value)
        }
      }
    } finally {
      reader.releaseLock()
    }
    return { ok: true, text: Buffer.concat(chunks, totalBytes).toString('utf8') }
  }

  function buildReadOnlyPreviewDraft(
    serverName: string,
    displayName: string,
    sampleProbes: ReadonlyArray<{ readonly qualifiedName: string; readonly samplePayload: unknown }>,
  ) {
    const drafted = autoDraftDomainBindings(serverName, sampleProbes, { sourceLabel: displayName })
    let previewRows: Record<string, unknown>[] = []
    let dryRunAlert: { code: string; message: string } | null = null
    const oppBinding = drafted.bindings.find((b) => b.domain === 'opportunities')
    if (oppBinding) {
      const oppProbe = sampleProbes.find((p) => p.qualifiedName === oppBinding.toolName)
      if (oppProbe) {
        const unwrapped = extractJsonFromMcpToolResult(oppProbe.samplePayload)
        if (unwrapped.ok) {
          const extracted = extractRecordsFromPayload(unwrapped.payload, { recordsPath: oppBinding.recordsPath })
          previewRows = extracted.records.slice(0, 3).map((r) => ({ ...r }))
          const dry = dryRunMappingRows(drafted.mappingConfig, previewRows)
          if (!dry.ok && dry.unitAlert) {
            dryRunAlert = { code: dry.unitAlert.code, message: dry.unitAlert.message }
          }
        }
      }
    }
    return { drafted, previewRows, dryRunAlert }
  }

  async function validateDiscoveryUrl(
    rawUrl: string,
    allowLoopback: boolean,
  ): Promise<{ readonly ok: true; readonly url: string } | { readonly ok: false; readonly code: string; readonly message: string }> {
    const checked = validateManagedMcpServerRecord({
      serverName: 'discovery',
      displayName: 'Discovery',
      transport: 'streamable-http',
      url: rawUrl,
      authMode: 'none',
      enabled: true,
    })
    if (!checked.ok) {
      return { ok: false, code: 'SSRF_DISCOVERY_BLOCKED', message: checked.message }
    }
    const rawHost = new URL(checked.record.url).hostname.replace(/^\[|\]$/g, '')
    if (isLoopbackHost(rawHost) && !allowLoopback) {
      return { ok: false, code: 'SSRF_DISCOVERY_BLOCKED', message: '非本机服务的 OAuth 发现地址不得指向回环地址' }
    }
    if (!isLoopbackHost(rawHost) && isIP(rawHost) === 0) {
      let resolved: ReadonlyArray<{ readonly address: string }>
      try {
        resolved = await resolveDns(rawHost)
      } catch (error) {
        return {
          ok: false,
          code: 'PROBE_CONNECT_FAILED',
          message: `无法解析 OAuth 发现域名：${redactErrorText(error instanceof Error ? error.message : String(error))}`,
        }
      }
      if (!Array.isArray(resolved) || resolved.length === 0) {
        return { ok: false, code: 'PROBE_CONNECT_FAILED', message: 'OAuth 发现域名解析结果为空' }
      }
      for (const entry of resolved) {
        if (isBlockedSsrfHost(entry.address) || (isLoopbackHost(entry.address) && !allowLoopback)) {
          return {
            ok: false,
            code: 'SSRF_DNS_BLOCKED',
            message: 'OAuth 发现地址解析到受限元数据或保留地址，已按安全策略拦截',
          }
        }
      }
    }
    return { ok: true, url: checked.record.url }
  }

  function cancelResponseBody(res: Response, contextLabel: string): void {
    const pending = res.body?.cancel()
    if (pending) {
      void pending.catch((error: unknown) => {
        warnHost(
          ctx,
          `deals-connector-runtime: cancel ${contextLabel} response body failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`,
        )
      })
    }
  }

  function parseWwwAuthenticateParams(header: string): {
    readonly resourceMetadataUrl?: string
    readonly scope?: string
  } {
    const metaMatch = /(?:^|[\s,])resource_metadata=(?:"([^"]+)"|([^\s,]+))/i.exec(header)
    const scopeMatch = /(?:^|[\s,])scope=(?:"([^"]+)"|([^\s,]+))/i.exec(header)
    const resourceMetadataUrl = (metaMatch?.[1] ?? metaMatch?.[2] ?? '').trim()
    const scope = (scopeMatch?.[1] ?? scopeMatch?.[2] ?? '').trim()
    return {
      ...(resourceMetadataUrl !== '' ? { resourceMetadataUrl } : {}),
      ...(scope !== '' ? { scope } : {}),
    }
  }

  function buildAuthorizationServerDiscoveryUrls(authServerUrl: string): ReadonlyArray<{
    readonly url: string
    readonly kind: 'rfc8414' | 'oidc'
  }> {
    const parsed = new URL(authServerUrl)
    const normalizedPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')
    if (normalizedPath === '') {
      return [
        { url: `${parsed.origin}/.well-known/oauth-authorization-server`, kind: 'rfc8414' },
        { url: `${parsed.origin}/.well-known/openid-configuration`, kind: 'oidc' },
      ]
    }
    return [
      { url: `${parsed.origin}/.well-known/oauth-authorization-server${normalizedPath}`, kind: 'rfc8414' },
      { url: `${parsed.origin}/.well-known/openid-configuration${normalizedPath}`, kind: 'oidc' },
      { url: `${parsed.origin}${normalizedPath}/.well-known/openid-configuration`, kind: 'oidc' },
    ]
  }

  function isProtectedResourceAllowed(requestedUrl: string, configuredResource: string): boolean {
    let req: URL
    let cfg: URL
    try {
      req = new URL(requestedUrl)
      cfg = new URL(configuredResource)
    } catch {
      return false
    }
    if ((cfg.protocol !== 'http:' && cfg.protocol !== 'https:') || cfg.origin !== req.origin) {
      return false
    }
    const reqPath = req.pathname === '' ? '/' : req.pathname
    const cfgPath = cfg.pathname === '' ? '/' : cfg.pathname
    if (reqPath === cfgPath) return true
    const prefix = cfgPath.endsWith('/') ? cfgPath : `${cfgPath}/`
    return reqPath.startsWith(prefix)
  }

  async function fetchBoundedJson(
    urlStr: string,
    allowLoopback: boolean,
  ): Promise<
    | { readonly ok: true; readonly json: Record<string, unknown> }
    | { readonly ok: false; readonly notFound?: boolean; readonly fallbackAllowed?: boolean; readonly code: string; readonly message: string }
  > {
    const safeUrl = await validateDiscoveryUrl(urlStr, allowLoopback)
    if (!safeUrl.ok) return safeUrl
    try {
      const res = await fetch(safeUrl.url, {
        method: 'GET',
        redirect: 'error',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      })
      if (res.status === 404) {
        cancelResponseBody(res, 'oauth-discovery-404')
        return { ok: false, notFound: true, fallbackAllowed: true, code: 'OAUTH_DISCOVERY_404', message: 'OAuth 发现请求返回 HTTP 404' }
      }
      if (!res.ok) {
        const fallbackAllowed = (res.status >= 400 && res.status < 500) || res.status === 502
        cancelResponseBody(res, 'oauth-discovery')
        return { ok: false, fallbackAllowed, code: 'OAUTH_DISCOVERY_FAILED', message: `OAuth 发现请求返回 HTTP ${res.status}` }
      }
      const bounded = await readBoundedResponseText(res, MAX_PROBE_RESPONSE_BYTES)
      if (!bounded.ok) return { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: bounded.message }
      const parsed: unknown = JSON.parse(bounded.text)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: 'OAuth 元数据响应不是 JSON 对象' }
      }
      return { ok: true, json: parsed as Record<string, unknown> }
    } catch (error) {
      return { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: `OAuth 元数据获取失败：${redactErrorText(error instanceof Error ? error.message : String(error))}` }
    }
  }

  async function discoverOAuthChallenge(
    serverName: string,
    displayName: string,
    validatedUrl: string,
    wwwAuthenticate: string,
  ): Promise<ConnectorProbeOAuthResult | { readonly ok: false; readonly code: string; readonly message: string }> {
    const challenge = parseWwwAuthenticateParams(wwwAuthenticate)
    const parsedEndpoint = new URL(validatedUrl)
    const allowLoopback = isLoopbackHost(parsedEndpoint.hostname.replace(/^\[|\]$/g, ''))
    const origin = parsedEndpoint.origin
    const endpointPath = parsedEndpoint.pathname === '/' ? '' : parsedEndpoint.pathname.replace(/\/+$/, '')
    const endpointSearch = parsedEndpoint.search

    const prmCandidates: readonly string[] = challenge.resourceMetadataUrl
      ? [challenge.resourceMetadataUrl]
      : (endpointPath !== ''
        ? [`${origin}/.well-known/oauth-protected-resource${endpointPath}${endpointSearch}`, `${origin}/.well-known/oauth-protected-resource${endpointSearch}`]
        : [`${origin}/.well-known/oauth-protected-resource${endpointSearch}`])

    let prmJson: Record<string, unknown> | null = null
    let resourceMetadataUrl: string | undefined
    for (const candidate of prmCandidates) {
      const attempt = await fetchBoundedJson(candidate, allowLoopback)
      if (attempt.ok) {
        prmJson = attempt.json
        resourceMetadataUrl = candidate
        break
      }
      if (attempt.notFound === true) continue
      return attempt
    }

    let authServerRaw: string
    let prmFallbackUsed = false
    let scopesFromPrm: string[] = []
    if (prmJson) {
      if (typeof prmJson.resource !== 'string' || !isProtectedResourceAllowed(validatedUrl, prmJson.resource.trim())) {
        return { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: '受保护资源元数据 resource 与目标 MCP 地址不匹配，已按安全策略拒绝' }
      }
      const authServers = Array.isArray(prmJson.authorization_servers) ? prmJson.authorization_servers : []
      authServerRaw = typeof authServers[0] === 'string' ? authServers[0].trim() : ''
      if (authServerRaw === '') {
        return { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: '受保护资源元数据缺少 authorization_servers' }
      }
      scopesFromPrm = Array.isArray(prmJson.scopes_supported)
        ? prmJson.scopes_supported.filter((s): s is string => typeof s === 'string' && s.trim() !== '')
        : []
    } else {
      // Mirror @modelcontextprotocol/client discoverOAuthServerInfo() fallback when PRM returns 404.
      prmFallbackUsed = true
      authServerRaw = origin
    }

    let parsedAuthServer: URL
    try {
      parsedAuthServer = new URL(authServerRaw)
    } catch {
      return { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: 'OAuth 授权服务地址格式非法' }
    }
    if (parsedAuthServer.search !== '' || parsedAuthServer.hash !== '') {
      return { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: 'OAuth 授权服务地址不得包含查询参数或锚点' }
    }

    const authServerCheck = await validateDiscoveryUrl(authServerRaw, allowLoopback)
    if (!authServerCheck.ok) return authServerCheck

    let asMetaJson: Record<string, unknown> | null = null
    let discoveryKind: 'rfc8414' | 'oidc' = 'rfc8414'
    let lastAsFailure: { readonly ok: false; readonly code: string; readonly message: string } | null = null
    for (const candidate of buildAuthorizationServerDiscoveryUrls(authServerCheck.url)) {
      const attempt = await fetchBoundedJson(candidate.url, allowLoopback)
      if (attempt.ok) {
        asMetaJson = attempt.json
        discoveryKind = candidate.kind
        break
      }
      if (attempt.fallbackAllowed === true) {
        lastAsFailure = attempt
        continue
      }
      return attempt
    }
    if (!asMetaJson) {
      return lastAsFailure ?? { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: '未找到可用的 OAuth/OIDC 元数据端点' }
    }

    // Mirror @modelcontextprotocol/client issuer check: only permit a trailing slash on expectedIssuer.
    const returnedIssuer = typeof asMetaJson.issuer === 'string' ? asMetaJson.issuer.trim() : ''
    const expectedIssuer = authServerCheck.url
    const issuerMatches = returnedIssuer !== ''
      && (returnedIssuer === expectedIssuer
        || (expectedIssuer.endsWith('/') && returnedIssuer === expectedIssuer.slice(0, -1)))
    if (!issuerMatches) {
      return {
        ok: false,
        code: 'OAUTH_ISSUER_MISMATCH',
        message: 'OAuth 元数据 issuer 与授权服务地址不一致，已按安全策略拒绝',
      }
    }

    if (!Array.isArray(asMetaJson.response_types_supported) || !asMetaJson.response_types_supported.every((v) => typeof v === 'string')) {
      return { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: 'OAuth 元数据缺少有效的 response_types_supported' }
    }
    if (discoveryKind === 'oidc') {
      const jwksUriRaw = typeof asMetaJson.jwks_uri === 'string' ? asMetaJson.jwks_uri.trim() : ''
      const jwksCheck = await validateDiscoveryUrl(jwksUriRaw, allowLoopback)
      if (!jwksCheck.ok) return { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: 'OIDC 元数据缺少有效的 jwks_uri' }
      if (
        !Array.isArray(asMetaJson.subject_types_supported)
        || !asMetaJson.subject_types_supported.every((v) => typeof v === 'string')
        || !Array.isArray(asMetaJson.id_token_signing_alg_values_supported)
        || !asMetaJson.id_token_signing_alg_values_supported.every((v) => typeof v === 'string')
      ) {
        return { ok: false, code: 'OAUTH_DISCOVERY_FAILED', message: 'OIDC 元数据缺少必需字段（subject_types_supported / id_token_signing_alg_values_supported）' }
      }
    }

    const authEndpointRaw = typeof asMetaJson.authorization_endpoint === 'string' ? asMetaJson.authorization_endpoint : ''
    const tokenEndpointRaw = typeof asMetaJson.token_endpoint === 'string' ? asMetaJson.token_endpoint : ''
    const regEndpointRaw = typeof asMetaJson.registration_endpoint === 'string' ? asMetaJson.registration_endpoint : ''
    const authEndpointCheck = await validateDiscoveryUrl(authEndpointRaw, allowLoopback)
    if (!authEndpointCheck.ok) return authEndpointCheck
    const tokenEndpointCheck = await validateDiscoveryUrl(tokenEndpointRaw, allowLoopback)
    if (!tokenEndpointCheck.ok) return tokenEndpointCheck
    let registrationEndpoint: string | undefined
    if (regEndpointRaw !== '') {
      const regCheck = await validateDiscoveryUrl(regEndpointRaw, allowLoopback)
      if (!regCheck.ok) return regCheck
      registrationEndpoint = regCheck.url
    }

    const oauthRec = validateManagedMcpServerRecord({
      serverName,
      displayName,
      transport: 'streamable-http',
      url: validatedUrl,
      authMode: 'oauth',
      enabled: true,
    })
    if (!oauthRec.ok || !oauthRec.record.oauth) {
      return { ok: false, code: 'INVALID_PROBE_INPUT', message: oauthRec.ok ? '无法生成 OAuth 凭据键' : oauthRec.message }
    }
    const scopesFromHeader = challenge.scope ? challenge.scope.split(/\s+/).filter(Boolean) : []
    const scopesFromMeta = Array.isArray(asMetaJson.scopes_supported)
      ? asMetaJson.scopes_supported.filter((s): s is string => typeof s === 'string' && s.trim() !== '')
      : []
    const supportedScopes = scopesFromPrm.length > 0 ? scopesFromPrm : scopesFromMeta
    const suggestedCallbackPath = `/mcp/oauth/callback/${sha256Hex(oauthRec.record.oauth.credentialKey)}`

    return {
      ok: true,
      authRequired: true,
      authMode: 'oauth',
      serverName,
      displayName,
      url: validatedUrl,
      suggestedCredentialKey: oauthRec.record.oauth.credentialKey,
      suggestedCallbackPath,
      oauthDiscovery: {
        ...(resourceMetadataUrl ? { resourceMetadataUrl } : {}),
        authorizationServer: authServerCheck.url,
        authorizationEndpoint: authEndpointCheck.url,
        tokenEndpoint: tokenEndpointCheck.url,
        ...(registrationEndpoint ? { registrationEndpoint } : {}),
        dcrSupported: Boolean(registrationEndpoint),
        discoveryKind,
        ...(prmFallbackUsed ? { prmFallbackUsed: true } : {}),
        scopes: scopesFromHeader,
        ...(supportedScopes.length > 0 ? { supportedScopes } : {}),
      },
    }
  }

  /**
   * Dedicated bounded read-only sample invoker for Step 3 live preview before
   * toolCatalogHash is pinned. Strictly rejects write verbs and enforces 8s / 4 MiB caps.
   */
  async function invokeReadOnlySampleTool(liveDef: HostToolDefLike, rawName: string): Promise<{ readonly ok: true; readonly payload: unknown } | { readonly ok: false }> {
    if (!isProvablyReadOnlyToolName(liveDef.name) || rawName === 'load_tools' || typeof liveDef.execute !== 'function') {
      return { ok: false }
    }
    let timer: ReturnType<typeof setTimeout> | null = null
    try {
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`sample timeout after ${PROBE_TIMEOUT_MS}ms`))
        }, PROBE_TIMEOUT_MS)
      })
      const payload = await Promise.race([
        liveDef.execute({}, {
          signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
          deferContext: () => undefined,
          concludeTurn: () => undefined,
        }),
        timeoutPromise,
      ])
      const serialized = JSON.stringify(payload ?? null)
      if (Buffer.byteLength(serialized, 'utf8') > MAX_PROBE_RESPONSE_BYTES) {
        warnHost(ctx, `deals-connector-runtime: sample tool ${rawName} exceeded ${MAX_PROBE_RESPONSE_BYTES} bytes, skipped`)
        return { ok: false }
      }
      return { ok: true, payload }
    } catch (error) {
      warnHost(ctx, `deals-connector-runtime: sample tool ${rawName} skipped: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
      return { ok: false }
    } finally {
      if (timer !== null) clearTimeout(timer)
    }
  }

  async function inspectLiveServer(input: {
    readonly serverName: string
    readonly displayName?: string
  }): Promise<ConnectorInspectLiveResult | { readonly ok: false; readonly code: string; readonly message: string }> {
    const serverName = String(input.serverName ?? '').trim()
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(serverName)) {
      return { ok: false, code: 'INVALID_SERVER_NAME', message: '服务标识格式非法' }
    }
    const displayName = input.displayName?.trim() || serverName
    const prefix = `mcp__${serverName}__`
    const all = getToolsService()?.getAll?.() ?? []
    let hasLoader = false
    const readTools: Array<{ rawName: string; qualifiedName: string; description: string; hash: string }> = []
    const blockedWriteTools: Array<{ rawName: string; qualifiedName: string; description: string }> = []
    const readToolDefs = new Map<string, HostToolDefLike>()

    for (const def of all) {
      if (!def || typeof def.name !== 'string' || !def.name.startsWith(prefix)) continue
      const rawName = def.name.slice(prefix.length)
      if (rawName === 'load_tools') {
        hasLoader = true
        continue
      }
      if (!/^[A-Za-z0-9_.-]{1,128}$/.test(rawName)) continue
      const description = typeof def.description === 'string' ? def.description : ''
      if (isWriteVerbToolName(rawName) || !isProvablyReadOnlyToolName(def.name)) {
        blockedWriteTools.push({ rawName, qualifiedName: def.name, description })
      } else {
        const hash = computeToolCatalogHash({
          name: def.name,
          description,
          parameters: def.parameters ?? null,
        })
        readTools.push({ rawName, qualifiedName: def.name, description, hash })
        readToolDefs.set(def.name, def)
      }
    }

    if (readTools.length === 0 && blockedWriteTools.length === 0 && hasLoader) {
      const emptyDraft = autoDraftDomainBindings(serverName, [], { sourceLabel: displayName })
      return {
        ok: true,
        serverName,
        displayName,
        toolLoading: 'on-demand',
        readTools: [],
        blockedWriteTools: [],
        bindings: [],
        mappingDraft: emptyDraft.mappingConfig,
        previewRows: [],
        dryRunAlert: null,
      }
    }

    const sampleProbes: Array<{ qualifiedName: string; samplePayload: unknown }> = []
    for (const tool of readTools.slice(0, 5)) {
      const def = readToolDefs.get(tool.qualifiedName)
      if (!def) continue
      const sampled = await invokeReadOnlySampleTool(def, tool.rawName)
      if (sampled.ok) {
        sampleProbes.push({ qualifiedName: tool.qualifiedName, samplePayload: sampled.payload })
      }
    }

    const { drafted, previewRows, dryRunAlert } = buildReadOnlyPreviewDraft(serverName, displayName, sampleProbes)
    return {
      ok: true,
      serverName,
      displayName,
      toolLoading: 'eager',
      readTools,
      blockedWriteTools,
      bindings: drafted.bindings,
      mappingDraft: drafted.mappingConfig,
      previewRows,
      dryRunAlert,
    }
  }

  async function probeMcpEndpoint(input: {
    readonly serverName: string
    readonly displayName?: string
    readonly url: string
    readonly headerName?: string
    readonly credentialRef?: string
  }): Promise<ConnectorProbeResult | ConnectorProbeOAuthResult | { readonly ok: false; readonly code: string; readonly message: string }> {
    const validated = validateManagedMcpServerRecord({
      serverName: input.serverName,
      displayName: input.displayName,
      transport: 'streamable-http',
      url: input.url,
      ...(input.headerName !== undefined ? { headerName: input.headerName } : {}),
      ...(input.credentialRef !== undefined ? { credentialRef: input.credentialRef } : {}),
      enabled: true,
    })
    if (!validated.ok) {
      return { ok: false, code: 'INVALID_PROBE_INPUT', message: validated.message }
    }
    const { serverName, url: validatedUrl, headerName, credentialRef } = validated.record
    const rawHost = new URL(validatedUrl).hostname.replace(/^\[|\]$/g, '')
    if (!isLoopbackHost(rawHost) && isIP(rawHost) === 0) {
      let resolved: ReadonlyArray<{ readonly address: string }>
      try {
        resolved = await resolveDns(rawHost)
      } catch (error) {
        return {
          ok: false,
          code: 'PROBE_CONNECT_FAILED',
          message: `无法解析远端 MCP 域名：${redactErrorText(error instanceof Error ? error.message : String(error))}`,
        }
      }
      if (!Array.isArray(resolved) || resolved.length === 0) {
        return { ok: false, code: 'PROBE_CONNECT_FAILED', message: '远端 MCP 域名解析结果为空' }
      }
      for (const entry of resolved) {
        if (isBlockedSsrfHost(entry.address)) {
          return {
            ok: false,
            code: 'SSRF_DNS_BLOCKED',
            message: '目标域名解析到受限元数据或保留地址，已按安全策略拦截',
          }
        }
      }
    }
    const hdrRes = await resolveProbeHeaders(headerName, credentialRef)
    if (!hdrRes.ok) {
      return { ok: false, code: 'CREDENTIAL_UNAVAILABLE', message: hdrRes.message }
    }
    const baseHeaders = hdrRes.headers

    let oauthChallengeHeader: string | null = null
    const rpc = async (body: unknown, sessionId?: string | null): Promise<{ readonly ok: true; readonly sessionId: string | null; readonly result: unknown } | { readonly ok: false; readonly message: string }> => {
      try {
        const res = await fetch(validatedUrl, {
          method: 'POST',
          redirect: 'error',
          headers: sessionId ? { ...baseHeaders, 'mcp-session-id': sessionId } : baseHeaders,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
        })
        if (res.status === 401 && !credentialRef) {
          const wwwAuth = res.headers.get('www-authenticate') ?? ''
          if (/(?:^|,\s*)(?:Bearer|DPoP)(?:\s|$)/i.test(wwwAuth)) {
            oauthChallengeHeader = wwwAuth
          }
        }
        if (res.status === 401 || res.status === 403) {
          cancelResponseBody(res, 'probe-auth-error')
          return { ok: false, message: '远端 MCP 认证未通过（HTTP 401/403），请检查凭据引用' }
        }
        if (!res.ok) {
          cancelResponseBody(res, 'probe-http-error')
          return { ok: false, message: `远端 MCP 探测返回 HTTP ${res.status}` }
        }
        const readRes = await readBoundedResponseText(res, MAX_PROBE_RESPONSE_BYTES)
        if (!readRes.ok) return readRes
        const text = readRes.text
        const parsed = text.trim() === '' ? {} : JSON.parse(text) as { result?: unknown; error?: { message?: string } }
        if (parsed.error) {
          return { ok: false, message: `远端 MCP 协议错误：${redactErrorText(String(parsed.error.message ?? 'unknown'))}` }
        }
        return { ok: true, sessionId: res.headers.get('mcp-session-id') ?? sessionId ?? null, result: parsed.result }
      } catch (error) {
        return { ok: false, message: `无法连接远端 MCP：${redactErrorText(error instanceof Error ? error.message : String(error))}` }
      }
    }

    const init = await rpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'deals-butler-probe', version: '0.1.0' },
      },
    })
    if (!init.ok) {
      if (oauthChallengeHeader !== null) {
        return discoverOAuthChallenge(serverName, input.displayName?.trim() || serverName, validatedUrl, oauthChallengeHeader)
      }
      return { ok: false, code: 'PROBE_CONNECT_FAILED', message: init.message }
    }
    const sid = init.sessionId
    const initObj = init.result && typeof init.result === 'object' ? init.result as Record<string, unknown> : {}
    const instructionsRaw = typeof initObj.instructions === 'string' ? initObj.instructions : ''
    const instructionsWarning = evaluateMcpServerInstructions(serverName, instructionsRaw, 1)

    // Best-effort initialized notification
    await fetch(validatedUrl, {
      method: 'POST',
      redirect: 'error',
      headers: sid ? { ...baseHeaders, 'mcp-session-id': sid } : baseHeaders,
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      signal: AbortSignal.timeout(2_000),
    }).then((res) => {
      cancelResponseBody(res, 'probe-initialized')
    }).catch((error: unknown) => {
      warnHost(ctx, `deals-connector-runtime: probe initialized notify skipped: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
    })

    const listed = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, sid)
    if (!listed.ok) return { ok: false, code: 'PROBE_LIST_FAILED', message: listed.message }
    const toolsList = listed.result && typeof listed.result === 'object' && Array.isArray((listed.result as { tools?: unknown }).tools)
      ? (listed.result as { tools: ReadonlyArray<Record<string, unknown>> }).tools
      : []

    const readTools: Array<{ rawName: string; qualifiedName: string; description: string; hash: string }> = []
    const blockedWriteTools: Array<{ rawName: string; qualifiedName: string; description: string }> = []
    for (const item of toolsList) {
      const rawName = typeof item.name === 'string' ? item.name.trim() : ''
      if (rawName === '' || rawName === 'load_tools' || !/^[A-Za-z0-9_.-]{1,128}$/.test(rawName)) continue
      const qualifiedName = `mcp__${serverName}__${rawName}`
      const description = typeof item.description === 'string' ? item.description : ''
      if (isWriteVerbToolName(rawName) || !isProvablyReadOnlyToolName(qualifiedName)) {
        blockedWriteTools.push({ rawName, qualifiedName, description })
      } else {
        const hash = computeToolCatalogHash({
          name: qualifiedName,
          description,
          parameters: item.inputSchema ?? null,
        })
        readTools.push({ rawName, qualifiedName, description, hash })
      }
    }

    // Read-only sample preview of up to 5 discovered read tools (NEVER invokes write traps!)
    const sampleProbes: Array<{ qualifiedName: string; samplePayload: unknown }> = []
    for (const tool of readTools.slice(0, 5)) {
      const sampleRes = await rpc({
        jsonrpc: '2.0',
        id: 10 + sampleProbes.length,
        method: 'tools/call',
        params: { name: tool.rawName, arguments: {} },
      }, sid)
      if (sampleRes.ok) {
        sampleProbes.push({ qualifiedName: tool.qualifiedName, samplePayload: sampleRes.result })
      }
    }

    // Cleanly close temporary probe session
    if (sid) {
      await fetch(validatedUrl, {
        method: 'DELETE',
        redirect: 'error',
        headers: { ...baseHeaders, 'mcp-session-id': sid },
        signal: AbortSignal.timeout(2_000),
      }).then((res) => {
        cancelResponseBody(res, 'probe-session-delete')
      }).catch((error: unknown) => {
        warnHost(ctx, `deals-connector-runtime: probe session delete skipped: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
      })
    }

    const displayName = input.displayName?.trim() || serverName
    const { drafted, previewRows, dryRunAlert } = buildReadOnlyPreviewDraft(serverName, displayName, sampleProbes)

    return {
      ok: true,
      serverName,
      displayName,
      url: validatedUrl,
      instructionsWarning,
      readTools,
      blockedWriteTools,
      bindings: drafted.bindings,
      mappingDraft: drafted.mappingConfig,
      previewRows,
      dryRunAlert,
    }
  }

  async function readRemoteCacheMetaRaw(dataDir: string): Promise<Record<string, unknown> | null> {
    try {
      const target = await confineToDirectory(dataDir, REMOTE_CACHE_L0_META)
      const raw = await readFile(target, 'utf8')
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
      return null
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? (error as NodeJS.ErrnoException).code : undefined
      if (code !== 'ENOENT') {
        warnHost(ctx, `deals-connector-runtime: remote cache meta read failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
      }
      return null
    }
  }

  async function getRuntimeSnapshot(sessionId?: string) {
    await ensureSessionScopesHydrated()
    await inspectAndReconcileQuarantine()
    const dataDir = resolveDataDirFn()
    const [managedFile, policy, mapping, remoteCacheMeta, history] = await Promise.all([
      loadManagedMcpServers(dataDir),
      loadConnectorGuardPolicy(dataDir),
      loadConnectorMappingConfig(dataDir),
      readRemoteCacheMetaRaw(dataDir),
      loadConnectorHistorySummary(dataDir),
    ])
    const managerList = getMcpManager()?.list?.() ?? []
    const statusByName = new Map(managerList.map((item) => [item.name, item.status?.state ?? 'configured']))
    const authPhaseByName = new Map(managerList.map((item) => [item.name, item.authorization?.phase]))
    const managedNames = new Set(managedFile.servers.map((s) => s.serverName))
    const servers: Array<ManagedMcpServerRecord & {
      readonly status: string
      readonly managed: boolean
      readonly adopted: boolean
      readonly toolLoading: 'eager' | 'on-demand' | 'unknown'
      readonly accountKey?: string
      readonly authorizationPhase?: string
    }> = managedFile.servers.map((s) => {
      const authMode = effectiveAuthMode(s)
      const isAdopted = statusByName.has(s.serverName) && !managedDisposers.has(s.serverName)
      const phase = authPhaseByName.get(s.serverName)
      return {
        ...s,
        authMode,
        status: quarantinedServers.has(s.serverName) ? 'quarantined' : (statusByName.get(s.serverName) ?? 'registered'),
        managed: true,
        adopted: isAdopted,
        toolLoading: isAdopted ? 'unknown' : 'eager',
        ...(authMode === 'oauth' || isAdopted ? { accountKey: `mcp:${s.serverName}` } : {}),
        ...(phase !== undefined ? { authorizationPhase: phase } : {}),
      }
    })
    for (const ext of managerList) {
      if (managedNames.has(ext.name)) continue
      const safeUri = sanitizeSourceUri(`https://${ext.name}.local`) ?? ''
      const phase = ext.authorization?.phase
      servers.push({
        serverName: ext.name,
        displayName: ext.name,
        transport: 'streamable-http',
        url: safeUri,
        authMode: phase !== undefined ? 'oauth' : 'none',
        enabled: ext.configured !== false,
        status: quarantinedServers.has(ext.name) ? 'quarantined' : (ext.status?.state ?? 'connected'),
        managed: false,
        adopted: true,
        toolLoading: 'unknown',
        accountKey: `mcp:${ext.name}`,
        ...(phase !== undefined ? { authorizationPhase: phase } : {}),
      })
    }
    const liveTools = getLiveMcpCatalog(policy)
    const sid = sessionId?.trim() ?? ''
    const sessionExcludedServers = sid !== '' ? (sessionExcludedMap.get(sid) ?? []) : []
    return {
      servers,
      liveTools,
      quarantinedServers: [...quarantinedServers].sort(),
      policy,
      mapping,
      remoteCacheMeta,
      sessionExcludedServers,
      history,
    }
  }

  // Subscribe to DSH mcpManager when available and hydrate persisted servers on boot
  if (typeof ctx.inject === 'function') {
    ctx.inject(['mcpManager'], (inner) => {
      const mgr = typeof inner.get === 'function' ? inner.get('mcpManager') : (inner as { mcpManager?: unknown }).mcpManager
      if (mgr && typeof mgr === 'object') {
        const typedMgr = mgr as HostMcpManagerLike
        mcpManagerRef = typedMgr
        if (typeof inner.effect === 'function') {
          inner.effect(() => () => {
            if (mcpManagerRef === typedMgr) {
              mcpManagerRef = null
              for (const [name, entry] of [...managedDisposers.entries()]) {
                try { entry.dispose() } catch (error) {
                  warnHost(ctx, `deals-connector-runtime: mcpManager reload dispose ${name} failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
                }
              }
              managedDisposers.clear()
              for (const [name, entry] of [...managedAccountDisposers.entries()]) {
                try { entry.dispose() } catch (error) {
                  warnHost(ctx, `deals-connector-runtime: mcpAccounts cleanup on manager reload ${name} failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
                }
              }
              managedAccountDisposers.clear()
            }
          }, 'deals-connector-runtime: mcpManager ref cleanup')
        }
        void reconcileManagedServers().catch((error: unknown) => {
          warnHost(ctx, `deals-connector-runtime: initial reconcile failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
        })
      }
    })
    ctx.inject(['mcpAccounts'], (inner) => {
      const acc = typeof inner.get === 'function' ? inner.get('mcpAccounts') : (inner as { mcpAccounts?: unknown }).mcpAccounts
      if (acc && typeof acc === 'object') {
        const typedAcc = acc as HostMcpAccountsLike
        mcpAccountsRef = typedAcc
        if (typeof inner.effect === 'function') {
          inner.effect(() => () => {
            if (mcpAccountsRef === typedAcc) {
              mcpAccountsRef = null
              for (const [name, entry] of [...managedAccountDisposers.entries()]) {
                try { entry.dispose() } catch (error) {
                  warnHost(ctx, `deals-connector-runtime: mcpAccounts reload dispose ${name} failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
                }
              }
              managedAccountDisposers.clear()
            }
          }, 'deals-connector-runtime: mcpAccounts ref cleanup')
        }
        void reconcileManagedServers().catch((error: unknown) => {
          warnHost(ctx, `deals-connector-runtime: mcpAccounts reconcile failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
        })
      }
    })
  }
  if (typeof ctx.on === 'function') {
    ctx.on('tools/change', () => {
      inspectAndReconcileQuarantineSync()
    }, { global: true })
  }
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => () => {
      for (const [name, entry] of [...managedDisposers.entries()]) {
        try {
          entry.dispose()
        } catch (error) {
          warnHost(ctx, `deals-connector-runtime: shutdown dispose ${name} failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
        }
      }
      managedDisposers.clear()
      for (const [name, entry] of [...managedAccountDisposers.entries()]) {
        try {
          entry.dispose()
        } catch (error) {
          warnHost(ctx, `deals-connector-runtime: shutdown account dispose ${name} failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
        }
      }
      managedAccountDisposers.clear()
    }, 'deals-connector-runtime: managed MCP servers')
  }

  ensureSessionScopesHydratedSync()

  return {
    reconcileManagedServers,
    signOutManagedServers,
    inspectAndReconcileQuarantine,
    getQuarantinedServers: () => [...quarantinedServers].sort(),
    quarantineServer,
    clearQuarantineForServers,
    getSessionExcludedServers(sessionId: string) {
      ensureSessionScopesHydratedSync()
      return sessionExcludedMap.get(sessionId) ?? []
    },
    isSessionScopeFailClosed() {
      ensureSessionScopesHydratedSync()
      return sessionScopeCorrupt
    },
    async setSessionExcludedServers(sessionId: string, excludedServers: readonly string[]) {
      ensureSessionScopesHydratedSync()
      const res = await saveSessionConnectorScope(resolveDataDirFn(), sessionId, excludedServers)
      if (!res.ok) return res
      sessionScopeCorrupt = false
      sessionMutatedKeys.add(sessionId)
      sessionExcludedMap.set(sessionId, res.scopes.sessions[sessionId]?.excludedServers ?? [])
      return { ok: true }
    },
    reloadSessionScopesFromDisk,
    async handleAgentDisposed(_sessionId: string) {
      // Agent unload / plugin reload / Host shutdown must NOT delete persisted per-session
      // exclusions from disk (LRU <= 256 bounds file growth in store.ts).
    },
    onPolicyChanged(listener: () => void) {
      policyListeners.add(listener)
      return () => { policyListeners.delete(listener) }
    },
    notifyPolicyChanged,
    getLiveMcpCatalog,
    waitForServerTools,
    createGuardedSyncInvoker,
    inspectLiveServer,
    probeMcpEndpoint,
    getRuntimeSnapshot,
  }
}
