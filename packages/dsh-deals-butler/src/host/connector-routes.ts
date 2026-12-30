/**
 * Owner-only same-origin CSRF-hardened Host HTTP routes for managed MCP
 * connectors, read-only guard policy, mapping, sync, session scopes, and undo.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  commitConnectorWizardBundle,
  loadConnectorGuardPolicy,
  loadConnectorHistorySummary,
  loadConnectorMappingConfig,
  loadManagedMcpServers,
  saveConnectorGuardPolicy,
  saveConnectorMappingConfig,
  saveManagedMcpServers,
  syncConnectorDomains,
  undoConnectorTransaction,
  validateDomainBindings,
  validateManagedMcpServerRecord,
  type DomainSyncBinding,
  type ManagedMcpServerRecord,
} from '../engine/connectors/index.ts'
import { normalizeGuardPolicy, type ReadonlyGuardPolicy } from '../engine/guard-policy.ts'
import { normalizeAsOf } from '../engine/dates.ts'
import { statDirectoryIfExists } from '../engine/safe-path.ts'
import { redactErrorText } from '../engine/schema-boundary.ts'
import type { DealsConnectorRuntimeApi } from './connector-runtime.ts'

function oauthConfigEqual(
  left: ManagedMcpServerRecord['oauth'],
  right: ManagedMcpServerRecord['oauth'],
): boolean {
  if (!left && !right) return true
  if (!left || !right) return false
  return (
    left.credentialKey === right.credentialKey
    && (left.clientId ?? '') === (right.clientId ?? '')
    && (left.scope ?? '') === (right.scope ?? '')
  )
}

export const CONNECTOR_ROUTES = Object.freeze({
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

export const CONNECTOR_INTENTS = Object.freeze({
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

const MAX_CONNECTOR_REQUEST_BYTES = 65_536

interface PeerLike {
  readonly principal?: { readonly kind?: string }
}

interface RouteRegistrationDeps {
  readonly registerEffect: (fn: () => unknown, label: string) => void
  readonly registerRoute: (route:
    | {
      readonly kind: 'exact'
      readonly path: string
      readonly auth: 'required'
      readonly resource: (request: Request, peer: PeerLike | undefined) => Promise<Response>
    }
    | {
      readonly kind: 'exact'
      readonly path: string
      readonly auth: 'required'
      readonly handler: (req: IncomingMessage, res: ServerResponse, peer: PeerLike | undefined) => Promise<void>
    }) => () => void
  readonly resolveDataDir: () => string
  readonly computeSignature: (dataDir: string, asOf: string) => string
  readonly checkSameOriginPost: (req: IncomingMessage, expectedIntent: string) => { readonly ok: true } | { readonly ok: false; readonly status: number; readonly code: string; readonly message: string; readonly allow?: string }
  readonly readBoundedJsonBody: (req: IncomingMessage, maxBytes: number) => Promise<{ readonly ok: true; readonly data: unknown } | { readonly ok: false; readonly status: number; readonly code: string; readonly message: string }>
  readonly jsonResponse: (payload: unknown, status?: number) => Response
  readonly sendNodeJson: (res: ServerResponse, payload: unknown, status?: number, extraHeaders?: Record<string, string>) => void
  readonly reportWarning: (message: string) => void
  readonly runtime: DealsConnectorRuntimeApi
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function serverNamesFromPolicy(policy: ReadonlyGuardPolicy): string[] {
  const names = new Set<string>(policy.allowedMcpResourceServers ?? [])
  for (const tool of policy.allowedMcpTools ?? []) {
    const m = /^mcp__([A-Za-z0-9_-]{1,32})__/.exec(tool)
    if (m) names.add(m[1]!)
  }
  return [...names]
}

export function registerConnectorRoutes(deps: RouteRegistrationDeps): void {
  const {
    registerEffect,
    registerRoute,
    resolveDataDir,
    computeSignature,
    checkSameOriginPost,
    readBoundedJsonBody,
    jsonResponse,
    sendNodeJson,
    reportWarning,
    runtime,
  } = deps

  // GET /deals-butler/connector-runtime
  registerEffect(() => registerRoute({
    kind: 'exact',
    path: CONNECTOR_ROUTES.runtime,
    auth: 'required',
    resource: async (request: Request, peer: PeerLike | undefined) => {
      if (peer?.principal?.kind !== 'owner') {
        return jsonResponse({ ok: false, code: 'FORBIDDEN', message: '只有老板（owner）可以查看连接器运行状态。' }, 403)
      }
      const dataDir = resolveDataDir()
      const dirInfo = await statDirectoryIfExists(dataDir)
      if (!dirInfo.exists || !dirInfo.isDirectory) {
        return jsonResponse({ ok: false, code: 'DATA_DIR_NOT_FOUND', message: '数据目录不存在或不是文件夹。' }, 404)
      }
      try {
        const url = new URL(request.url)
        const sessionId = url.searchParams.get('sessionId') ?? undefined
        const asOf = normalizeAsOf(url.searchParams.get('asOf') ?? undefined)
        const snapshot = await runtime.getRuntimeSnapshot(sessionId)
        const ledgerSignature = computeSignature(dataDir, asOf)
        return jsonResponse({ ok: true, ledgerSignature, ...snapshot })
      } catch (error) {
        return jsonResponse({
          ok: false,
          code: 'RUNTIME_READ_FAILED',
          message: redactErrorText(error instanceof Error ? error.message : String(error)),
        }, 500)
      }
    },
  }), `deals-butler: GET ${CONNECTOR_ROUTES.runtime}`)

  const registerPost = (
    path: string,
    expectedIntent: string,
    handler: (dataDir: string, body: Record<string, unknown>) => Promise<{ readonly status: number; readonly payload: unknown }>,
  ) => {
    registerEffect(() => registerRoute({
      kind: 'exact',
      path,
      auth: 'required',
      handler: async (req: IncomingMessage, res: ServerResponse, peer: PeerLike | undefined) => {
        if (peer?.principal?.kind !== 'owner') {
          sendNodeJson(res, { ok: false, code: 'FORBIDDEN', message: '只有老板（owner）可以操作数据源连接。' }, 403)
          return
        }
        const gate = checkSameOriginPost(req, expectedIntent)
        if (!gate.ok) {
          sendNodeJson(res, { ok: false, code: gate.code, message: gate.message }, gate.status, gate.allow ? { allow: gate.allow } : undefined)
          return
        }
        const parsed = await readBoundedJsonBody(req, MAX_CONNECTOR_REQUEST_BYTES)
        if (!parsed.ok) {
          sendNodeJson(res, { ok: false, code: parsed.code, message: parsed.message }, parsed.status)
          return
        }
        const bodyRec = asRecord(parsed.data)
        if (bodyRec === null) {
          sendNodeJson(res, { ok: false, code: 'INVALID_PAYLOAD', message: '请求体必须是 JSON 对象。' }, 400)
          return
        }
        const dataDir = resolveDataDir()
        const dirInfo = await statDirectoryIfExists(dataDir)
        if (!dirInfo.exists || !dirInfo.isDirectory) {
          sendNodeJson(res, { ok: false, code: 'DATA_DIR_NOT_FOUND', message: '数据目录不存在或不是文件夹。' }, 404)
          return
        }
        try {
          const outcome = await handler(dataDir, bodyRec)
          sendNodeJson(res, outcome.payload, outcome.status)
        } catch (error) {
          const safeMsg = redactErrorText(error instanceof Error ? error.message : String(error))
          reportWarning(`deals-butler: connector route ${path} failed: ${safeMsg}`)
          sendNodeJson(res, { ok: false, code: 'CONNECTOR_ROUTE_FAILED', message: '连接器操作执行失败，未改动本地原表。' }, 500)
        }
      },
    }), `deals-butler: POST ${path}`)
  }

  // POST /deals-butler/connector-probe
  registerPost(CONNECTOR_ROUTES.probe, CONNECTOR_INTENTS.probe, async (_dataDir, body) => {
    const res = await runtime.probeMcpEndpoint({
      serverName: typeof body.serverName === 'string' ? body.serverName : '',
      displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
      url: typeof body.url === 'string' ? body.url : '',
      headerName: typeof body.headerName === 'string' ? body.headerName : undefined,
      credentialRef: typeof body.credentialRef === 'string' ? body.credentialRef : undefined,
    })
    return { status: res.ok ? 200 : 400, payload: res }
  })

  // POST /deals-butler/connector-oauth-stage (Step 1: persist OAuth server, keep guard policy fail-closed)
  registerPost(CONNECTOR_ROUTES.oauthStage, CONNECTOR_INTENTS.oauthStage, async (dataDir, body) => {
    const rawOAuth = {
      ...(typeof body.credentialKey === 'string' && body.credentialKey.trim() !== '' ? { credentialKey: body.credentialKey.trim() } : {}),
      ...(typeof body.clientId === 'string' && body.clientId.trim() !== '' ? { clientId: body.clientId.trim() } : {}),
      ...(typeof body.scope === 'string' && body.scope.trim() !== '' ? { scope: body.scope.trim() } : {}),
    }
    const validated = validateManagedMcpServerRecord({
      serverName: typeof body.serverName === 'string' ? body.serverName : '',
      displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
      transport: 'streamable-http',
      url: typeof body.url === 'string' ? body.url : '',
      authMode: 'oauth',
      oauth: rawOAuth,
      enabled: true,
    })
    if (!validated.ok) {
      return { status: 400, payload: { ok: false, code: 'INVALID_OAUTH_STAGE', message: validated.message } }
    }
    const existingServers = (await loadManagedMcpServers(dataDir)).servers
    const nextServers = [
      ...existingServers.filter((s) => s.serverName !== validated.record.serverName),
      validated.record,
    ]
    const saved = await saveManagedMcpServers(dataDir, nextServers, { recordHistory: true })
    if (!saved.ok) {
      return { status: 400, payload: { ok: false, code: 'STAGE_SERVERS_FAILED', message: saved.message } }
    }
    const existingPolicy = await loadConnectorGuardPolicy(dataDir)
    const serverPrefix = `mcp__${validated.record.serverName}__`
    const hadStaleApprovals = (existingPolicy.allowedMcpTools ?? []).some((t) => t.startsWith(serverPrefix))
      || (existingPolicy.allowedMcpResourceServers ?? []).includes(validated.record.serverName)
      || Object.keys(existingPolicy.toolCatalogHashes ?? {}).some((k) => k.startsWith(serverPrefix))
    if (hadStaleApprovals) {
      const cleanedHashes: Record<string, string> = createCleanHashes(existingPolicy.toolCatalogHashes, serverPrefix)
      let policyRes: { readonly ok: boolean; readonly message?: string }
      try {
        policyRes = await saveConnectorGuardPolicy(dataDir, {
          ...existingPolicy,
          allowedMcpTools: (existingPolicy.allowedMcpTools ?? []).filter((t) => !t.startsWith(serverPrefix)),
          allowedMcpResourceServers: (existingPolicy.allowedMcpResourceServers ?? []).filter((s) => s !== validated.record.serverName),
          toolCatalogHashes: cleanedHashes,
          requireToolCatalogHash: true,
        }, { requireHashes: true, recordHistory: false })
      } catch (error) {
        policyRes = {
          ok: false,
          message: redactErrorText(error instanceof Error ? error.message : String(error)),
        }
      }
      if (!policyRes.ok) {
        await undoConnectorTransaction(dataDir)
        await runtime.reconcileManagedServers()
        runtime.notifyPolicyChanged()
        return {
          status: 500,
          payload: { ok: false, code: 'STAGE_POLICY_CLEANUP_FAILED', message: policyRes.message ?? 'policy cleanup failed' },
        }
      }
    }
    await runtime.reconcileManagedServers()
    runtime.notifyPolicyChanged()
    const snapshot = await runtime.getRuntimeSnapshot()
    return {
      status: 200,
      payload: {
        ok: true,
        server: validated.record,
        accountKey: `mcp:${validated.record.serverName}`,
        ledgerSignature: computeSignature(dataDir, normalizeAsOf(undefined)),
        runtime: snapshot,
      },
    }
  })

  // POST /deals-butler/connector-inspect-live (Step 3: bounded read-only sampling on live ctx.tools)
  registerPost(CONNECTOR_ROUTES.inspectLive, CONNECTOR_INTENTS.inspectLive, async (_dataDir, body) => {
    const res = await runtime.inspectLiveServer({
      serverName: typeof body.serverName === 'string' ? body.serverName : '',
      displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
    })
    return { status: res.ok ? 200 : 400, payload: res }
  })

  // POST /deals-butler/connector-servers
  registerPost(CONNECTOR_ROUTES.servers, CONNECTOR_INTENTS.servers, async (dataDir, body) => {
    const servers = Array.isArray(body.servers) ? body.servers : null
    if (servers === null) {
      return { status: 400, payload: { ok: false, code: 'INVALID_PAYLOAD', message: '缺少 servers 数组。' } }
    }
    const saved = await saveManagedMcpServers(dataDir, servers)
    if (!saved.ok) return { status: 400, payload: { ok: false, code: 'SAVE_SERVERS_FAILED', message: saved.message } }
    await runtime.reconcileManagedServers()
    runtime.notifyPolicyChanged()
    const snapshot = await runtime.getRuntimeSnapshot()
    return {
      status: 200,
      payload: {
        ok: true,
        message: '已保存托管连接列表',
        ledgerSignature: computeSignature(dataDir, normalizeAsOf(undefined)),
        runtime: snapshot,
      },
    }
  })

  // POST /deals-butler/connector-policy
  registerPost(CONNECTOR_ROUTES.policy, CONNECTOR_INTENTS.policy, async (dataDir, body) => {
    const rawPolicy = asRecord(body.policy) ?? body
    const normalized = normalizeGuardPolicy(rawPolicy)
    // Auto-fill live 64-hex hashes from live DSH tools if requested and missing
    const hashes: Record<string, string> = Object.assign(Object.create(null), normalized.toolCatalogHashes ?? {})
    const liveCatalog = runtime.getLiveMcpCatalog(normalized)
    for (const toolName of normalized.allowedMcpTools ?? []) {
      if (!Object.hasOwn(hashes, toolName)) {
        const live = liveCatalog.find((t) => t.qualifiedName === toolName)
        if (live) hashes[toolName] = live.liveHash
      }
    }
    const saved = await saveConnectorGuardPolicy(dataDir, { ...normalized, toolCatalogHashes: hashes, requireToolCatalogHash: true }, { requireHashes: true })
    if (!saved.ok) return { status: 400, payload: { ok: false, code: 'SAVE_POLICY_FAILED', message: saved.message } }
    runtime.clearQuarantineForServers(serverNamesFromPolicy(saved.policy))
    runtime.notifyPolicyChanged()
    const snapshot = await runtime.getRuntimeSnapshot()
    return {
      status: 200,
      payload: {
        ok: true,
        message: '已锁定只读权限与签名指纹并立即生效',
        ledgerSignature: computeSignature(dataDir, normalizeAsOf(undefined)),
        runtime: snapshot,
      },
    }
  })

  // POST /deals-butler/connector-mapping
  registerPost(CONNECTOR_ROUTES.mapping, CONNECTOR_INTENTS.mapping, async (dataDir, body) => {
    const rawMapping = asRecord(body.mapping) ?? body
    const saved = await saveConnectorMappingConfig(dataDir, rawMapping)
    if (!saved.ok) return { status: 400, payload: { ok: false, code: 'SAVE_MAPPING_FAILED', message: saved.message } }
    runtime.notifyPolicyChanged()
    const snapshot = await runtime.getRuntimeSnapshot()
    return {
      status: 200,
      payload: {
        ok: true,
        message: '已保存字段映射与冲突口径配置',
        ledgerSignature: computeSignature(dataDir, normalizeAsOf(undefined)),
        runtime: snapshot,
      },
    }
  })

  // POST /deals-butler/connector-commit (single-bundle wizard save + eager register + guarded sync)
  registerPost(CONNECTOR_ROUTES.commit, CONNECTOR_INTENTS.commit, async (dataDir, body) => {
    const existingServers = (await loadManagedMcpServers(dataDir)).servers
    let nextServers: readonly unknown[] | undefined
    const singleServer = asRecord(body.server)
    if (Array.isArray(body.servers)) {
      nextServers = body.servers
    } else if (singleServer) {
      const serverName = typeof singleServer.serverName === 'string' ? singleServer.serverName.trim() : ''
      nextServers = [
        ...existingServers.filter((s) => s.serverName !== serverName),
        singleServer,
      ]
    }
    const rawPolicy = asRecord(body.policy)
    const rawMapping = asRecord(body.mapping)
    const runSync = body.runSync !== false

    const rollbackCommittedBundle = async (dir: string): Promise<void> => {
      try {
        await undoConnectorTransaction(dir)
      } catch (err) {
        reportWarning(`deals-butler: connector rollback undo failed: ${redactErrorText(err instanceof Error ? err.message : String(err))}`)
      }
      try {
        runtime.reloadSessionScopesFromDisk()
      } catch (err) {
        reportWarning(`deals-butler: connector rollback scope reload failed: ${redactErrorText(err instanceof Error ? err.message : String(err))}`)
      }
      try {
        await runtime.reconcileManagedServers()
      } catch (err) {
        reportWarning(`deals-butler: connector rollback reconcile failed: ${redactErrorText(err instanceof Error ? err.message : String(err))}`)
      }
      try {
        runtime.notifyPolicyChanged()
      } catch (err) {
        reportWarning(`deals-butler: connector rollback notify failed: ${redactErrorText(err instanceof Error ? err.message : String(err))}`)
      }
    }

    // Step 1: Commit config bundle atomically (optionally reusing Step 1 OAuth stage snapshot)
    const committed = await commitConnectorWizardBundle(dataDir, {
      ...(nextServers ? { servers: nextServers } : {}),
      ...(rawPolicy ? { policy: normalizeGuardPolicy(rawPolicy) } : {}),
      ...(rawMapping ? { mapping: rawMapping } : {}),
    }, { runSync: false, reuseLatestHistory: body.reuseStagedHistory === true })
    if (!committed.ok) {
      return { status: 400, payload: committed }
    }

    // Step 2 & Step 3: Reconcile live DSH mcpManager registrations & execute live guarded sync.
    // Roll back disk config and live registrations on BOTH returned sync failure and thrown errors.
    let syncOutcome: unknown = null
    try {
      await runtime.reconcileManagedServers()
      if (rawPolicy) {
        runtime.clearQuarantineForServers(serverNamesFromPolicy(normalizeGuardPolicy(rawPolicy)))
      }
      runtime.notifyPolicyChanged()

      if (runSync) {
        const activePolicy = await loadConnectorGuardPolicy(dataDir)
        const activeMapping = await loadConnectorMappingConfig(dataDir)
        const targetServerName = singleServer && typeof singleServer.serverName === 'string'
          ? singleServer.serverName.trim()
          : (activeMapping?.sourceId ?? '')
        if (targetServerName !== '') {
          await runtime.waitForServerTools(targetServerName, 6_000)
        }
        const bindings: readonly DomainSyncBinding[] = activeMapping?.bindings ?? []
        if (bindings.length > 0) {
          const invoker = runtime.createGuardedSyncInvoker(activePolicy)
          syncOutcome = await syncConnectorDomains(dataDir, {
            sourceId: activeMapping?.sourceId ?? (targetServerName || 'remote-mcp'),
            providerLabel: activeMapping?.sourceLabel ?? '远端只读连接',
            sourceUri: singleServer && typeof singleServer.url === 'string' ? singleServer.url : undefined,
            readOnlyVerified: true,
            bindings,
            mapping: activeMapping ?? undefined,
            recordHistory: false,
          }, invoker)
          if (syncOutcome && typeof syncOutcome === 'object' && (syncOutcome as { ok?: boolean }).ok === false) {
            await rollbackCommittedBundle(dataDir)
            return { status: 400, payload: syncOutcome }
          }
        }
      }
    } catch (error) {
      await rollbackCommittedBundle(dataDir)
      throw error
    }

    const snapshot = await runtime.getRuntimeSnapshot()
    return {
      status: 200,
      payload: {
        ok: true,
        message: '连接配置已生效并完成只读同步',
        sync: syncOutcome,
        ledgerSignature: computeSignature(dataDir, normalizeAsOf(undefined)),
        runtime: snapshot,
      },
    }
  })

  // POST /deals-butler/connector-sync
  registerPost(CONNECTOR_ROUTES.sync, CONNECTOR_INTENTS.sync, async (dataDir, body) => {
    await runtime.inspectAndReconcileQuarantine()
    const policy = await loadConnectorGuardPolicy(dataDir)
    const mapping = await loadConnectorMappingConfig(dataDir)
    let bindings: readonly DomainSyncBinding[]
    if (body.bindings !== undefined) {
      const checked = validateDomainBindings(body.bindings)
      if (!checked.ok) {
        return { status: 400, payload: { ok: false, code: 'INVALID_BINDINGS', message: checked.message } }
      }
      bindings = checked.bindings
    } else {
      bindings = mapping?.bindings ?? []
    }
    if (bindings.length === 0) {
      return { status: 400, payload: { ok: false, code: 'NO_BINDINGS', message: '当前没有已配置的数据同步绑定，请先完成接入向导。' } }
    }
    const targetServer = typeof body.serverName === 'string' && body.serverName.trim() !== ''
      ? body.serverName.trim()
      : (mapping?.sourceId ?? '')
    if (targetServer !== '') {
      await runtime.waitForServerTools(targetServer, 5_000)
    }
    const invoker = runtime.createGuardedSyncInvoker(policy)
    const syncRes = await syncConnectorDomains(dataDir, {
      sourceId: mapping?.sourceId ?? (targetServer || 'remote-mcp'),
      providerLabel: mapping?.sourceLabel ?? '远端只读连接',
      readOnlyVerified: true,
      bindings,
      mapping: mapping ?? undefined,
      recordHistory: body.recordHistory === true,
    }, invoker)
    if (!syncRes.ok) {
      return { status: 400, payload: syncRes }
    }
    const snapshot = await runtime.getRuntimeSnapshot()
    return {
      status: 200,
      payload: {
        ...syncRes,
        ledgerSignature: computeSignature(dataDir, normalizeAsOf(undefined)),
        runtime: snapshot,
      },
    }
  })

  // POST /deals-butler/connector-session-scope
  registerPost(CONNECTOR_ROUTES.sessionScope, CONNECTOR_INTENTS.sessionScope, async (dataDir, body) => {
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
    const excludedServers = Array.isArray(body.excludedServers)
      ? body.excludedServers.filter((s): s is string => typeof s === 'string')
      : []
    const res = await runtime.setSessionExcludedServers(sessionId, excludedServers)
    if (!res.ok) {
      return { status: 400, payload: { ok: false, code: 'INVALID_SESSION_SCOPE', message: res.message } }
    }
    return {
      status: 200,
      payload: {
        ok: true,
        sessionId,
        excludedServers: runtime.getSessionExcludedServers(sessionId),
        ledgerSignature: computeSignature(dataDir, normalizeAsOf(undefined)),
      },
    }
  })

  // POST /deals-butler/connector-undo
  registerPost(CONNECTOR_ROUTES.undo, CONNECTOR_INTENTS.undo, async (dataDir, body) => {
    const historyBefore = await loadConnectorHistorySummary(dataDir)
    if (!historyBefore.canUndo) {
      return { status: 404, payload: { ok: false, code: 'NO_HISTORY', message: '没有可撤销的连接器历史记录' } }
    }
    const beforeServers = (await loadManagedMcpServers(dataDir)).servers
    const beforeSnapshot = await runtime.getRuntimeSnapshot()
    const adoptedBefore = new Set(
      beforeSnapshot.servers
        .filter((s) => s.adopted === true || s.managed === false)
        .map((s) => s.serverName),
    )
    // Always validate and restore the latest history snapshot BEFORE revoking any OAuth grant.
    const undone = await undoConnectorTransaction(dataDir)
    if (!undone.ok) {
      const status = undone.code === 'NO_HISTORY' ? 404 : 400
      return { status, payload: undone }
    }
    if (body.revokeOAuthGrant === true) {
      const afterByName = new Map(
        (await loadManagedMcpServers(dataDir)).servers.map((s) => [s.serverName, s]),
      )
      const toRevoke = beforeServers
        .filter((b) => (b.authMode === 'oauth' || b.oauth !== undefined) && !adoptedBefore.has(b.serverName))
        .filter((b) => {
          const after = afterByName.get(b.serverName)
          if (!after) return true
          if (b.enabled && !after.enabled) return true
          if (b.url !== after.url) return true
          if ((b.authMode ?? 'none') !== (after.authMode ?? 'none')) return true
          return !oauthConfigEqual(b.oauth, after.oauth)
        })
        .map((s) => s.serverName)
      if (toRevoke.length > 0) {
        // Sign out before reconcileManagedServers() disposes mcpManager instances.
        await runtime.signOutManagedServers(toRevoke)
      }
    }
    runtime.reloadSessionScopesFromDisk()
    await runtime.reconcileManagedServers()
    await runtime.inspectAndReconcileQuarantine()
    runtime.notifyPolicyChanged()
    const snapshot = await runtime.getRuntimeSnapshot()
    return {
      status: 200,
      payload: {
        ...undone,
        ledgerSignature: computeSignature(dataDir, normalizeAsOf(undefined)),
        runtime: snapshot,
      },
    }
  })
}

function createCleanHashes(
  existing: Readonly<Record<string, string>> | undefined,
  serverPrefix: string,
): Record<string, string> {
  const out: Record<string, string> = Object.create(null)
  if (!existing) return out
  for (const [k, v] of Object.entries(existing)) {
    if (!k.startsWith(serverPrefix)) out[k] = v
  }
  return out
}
