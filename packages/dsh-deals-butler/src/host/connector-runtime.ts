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
  isWriteVerbToolName,
  normalizeGuardPolicy,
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
  }>
  readonly register?: (name: string, entry: Record<string, unknown>) => () => void
  readonly restart?: (name: string) => Promise<void>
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

export interface DealsConnectorRuntimeApi {
  readonly reconcileManagedServers: () => Promise<void>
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
  readonly probeMcpEndpoint: (input: {
    readonly serverName: string
    readonly displayName?: string
    readonly url: string
    readonly headerName?: string
    readonly credentialRef?: string
  }) => Promise<ConnectorProbeResult | { readonly ok: false; readonly code: string; readonly message: string }>
  readonly getRuntimeSnapshot: (sessionId?: string) => Promise<{
    readonly servers: ReadonlyArray<ManagedMcpServerRecord & { readonly status: string; readonly managed: boolean; readonly toolLoading: 'eager' | 'on-demand' | 'unknown' }>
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
  const quarantinedServers = new Set<string>()
  const sessionExcludedMap = new Map<string, readonly string[]>()
  const sessionMutatedKeys = new Set<string>()
  const policyListeners = new Set<() => void>()
  let mcpManagerRef: HostMcpManagerLike | null = null
  let sessionHydrated = false
  let sessionScopeCorrupt = false
  let reconcileQueue: Promise<void> = Promise.resolve()

  function getMcpManager(): HostMcpManagerLike | null {
    if (mcpManagerRef) return mcpManagerRef
    const svc = typeof ctx.get === 'function' ? ctx.get('mcpManager') : undefined
    if (svc && typeof svc === 'object') return svc as HostMcpManagerLike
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

  function serverRegistrationSignature(server: ManagedMcpServerRecord): string {
    return JSON.stringify([server.serverName, server.url, server.headerName ?? '', server.credentialRef ?? '', server.enabled])
  }

  function buildRegistrationEntry(server: ManagedMcpServerRecord): Record<string, unknown> {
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
    const loaded = await loadManagedMcpServers(resolveDataDirFn())
    const desired = new Map<string, ManagedMcpServerRecord>()
    for (const s of loaded.servers) {
      if (s.enabled) desired.set(s.serverName, s)
    }

    // Dispose removed or changed registrations first
    for (const [name, current] of [...managedDisposers.entries()]) {
      const next = desired.get(name)
      if (!next || serverRegistrationSignature(next) !== current.signature) {
        try {
          current.dispose()
        } catch (error) {
          warnHost(ctx, `deals-connector-runtime: dispose server ${name} failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
        }
        managedDisposers.delete(name)
      }
    }

    // Register newly added or updated servers
    for (const [name, server] of desired.entries()) {
      if (managedDisposers.has(name)) continue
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
      const readOnly = !isWriteVerbToolName(rawName)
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

  async function probeMcpEndpoint(input: {
    readonly serverName: string
    readonly displayName?: string
    readonly url: string
    readonly headerName?: string
    readonly credentialRef?: string
  }): Promise<ConnectorProbeResult | { readonly ok: false; readonly code: string; readonly message: string }> {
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

    const rpc = async (body: unknown, sessionId?: string | null): Promise<{ readonly ok: true; readonly sessionId: string | null; readonly result: unknown } | { readonly ok: false; readonly message: string }> => {
      try {
        const res = await fetch(validatedUrl, {
          method: 'POST',
          redirect: 'error',
          headers: sessionId ? { ...baseHeaders, 'mcp-session-id': sessionId } : baseHeaders,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
        })
        if (res.status === 401 || res.status === 403) {
          return { ok: false, message: '远端 MCP 认证未通过（HTTP 401/403），请检查凭据引用' }
        }
        if (!res.ok) {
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
    if (!init.ok) return { ok: false, code: 'PROBE_CONNECT_FAILED', message: init.message }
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
      if (isWriteVerbToolName(rawName)) {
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
      }).catch((error: unknown) => {
        warnHost(ctx, `deals-connector-runtime: probe session delete skipped: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
      })
    }

    const displayName = input.displayName?.trim() || serverName
    const drafted = autoDraftDomainBindings(serverName, sampleProbes, { sourceLabel: displayName })

    // Build first-3-row preview & dry-run unit guard check for opportunities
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
    const managedNames = new Set(managedFile.servers.map((s) => s.serverName))
    const servers: Array<ManagedMcpServerRecord & { readonly status: string; readonly managed: boolean; readonly toolLoading: 'eager' | 'on-demand' | 'unknown' }> = managedFile.servers.map((s) => ({
      ...s,
      status: quarantinedServers.has(s.serverName) ? 'quarantined' : (statusByName.get(s.serverName) ?? 'registered'),
      managed: true,
      toolLoading: 'eager',
    }))
    for (const ext of managerList) {
      if (managedNames.has(ext.name)) continue
      const safeUri = sanitizeSourceUri(`https://${ext.name}.local`) ?? ''
      servers.push({
        serverName: ext.name,
        displayName: ext.name,
        transport: 'streamable-http',
        url: safeUri,
        enabled: ext.configured !== false,
        status: quarantinedServers.has(ext.name) ? 'quarantined' : (ext.status?.state ?? 'connected'),
        managed: false,
        toolLoading: 'unknown',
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
            }
          }, 'deals-connector-runtime: mcpManager ref cleanup')
        }
        void reconcileManagedServers().catch((error: unknown) => {
          warnHost(ctx, `deals-connector-runtime: initial reconcile failed: ${redactErrorText(error instanceof Error ? error.message : String(error))}`)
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
    }, 'deals-connector-runtime: managed MCP servers')
  }

  ensureSessionScopesHydratedSync()

  return {
    reconcileManagedServers,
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
    probeMcpEndpoint,
    getRuntimeSnapshot,
  }
}
