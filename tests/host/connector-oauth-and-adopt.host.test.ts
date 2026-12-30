import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { Readable } from 'node:stream'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply as applyHost } from '../../packages/dsh-deals-butler/src/host/index.ts'
import { createDealsConnectorRuntime } from '../../packages/dsh-deals-butler/src/host/connector-runtime.ts'
import { loadConnectorGuardPolicy, loadConnectorHistorySummary, loadManagedMcpServers, saveManagedMcpServers } from '../../packages/dsh-deals-butler/src/engine/connectors/index.ts'
import { isBlockedSsrfHost, isLoopbackHost } from '../../packages/dsh-deals-butler/src/engine/remote-cache-core.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function makeNodeReq(method: string, url: string, headers: Record<string, string>, body?: unknown) {
  const raw = body === undefined ? '' : (typeof body === 'string' ? body : JSON.stringify(body))
  const stream = Readable.from(raw === '' ? [] : [Buffer.from(raw, 'utf8')]) as Readable & {
    method: string
    url: string
    headers: Record<string, string>
  }
  stream.method = method
  stream.url = url
  stream.headers = headers
  return stream
}

function makeNodeRes() {
  const state = { status: 200, headers: {} as Record<string, string>, body: '' }
  const res = {
    writeHead(status: number, headers?: Record<string, string>) {
      state.status = status
      if (headers) state.headers = { ...headers }
    },
    end(chunk?: string | Buffer) {
      if (chunk !== undefined) state.body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk)
    },
  }
  return { res, state }
}

function setupHost(dataDir: string, options: {
  mcpManager?: Record<string, unknown>
  mcpAccounts?: Record<string, unknown>
  tools?: Record<string, unknown>
}) {
  const routes = new Map<string, { resource?: Function; handler?: Function }>()
  const services = new Map<string, unknown>()
  if (options.mcpManager) services.set('mcpManager', options.mcpManager)
  if (options.mcpAccounts) services.set('mcpAccounts', options.mcpAccounts)
  if (options.tools) services.set('tools', options.tools)
  const warnings: string[] = []
  const ctx = {
    logger: { warn: (m: string) => warnings.push(m) },
    effect(fn: () => unknown) { fn() },
    provide(key: string, val: unknown) { services.set(key, val) },
    get(key: string) { return services.get(key) },
    inject(names: string[], cb: (inner: unknown) => void) {
      if (names.every((n) => services.has(n))) {
        cb({
          ...ctx,
          mcpManager: services.get('mcpManager'),
          mcpAccounts: services.get('mcpAccounts'),
          tools: services.get('tools'),
        })
      }
    },
    on() { return () => {} },
    webServer: {
      register(route: { path: string; resource?: Function; handler?: Function }) {
        routes.set(route.path, route)
        return () => { routes.delete(route.path) }
      },
    },
  }
  applyHost(ctx as never, { dataDir, demo: false })
  return { routes, services, warnings }
}

async function startOAuthDiscoveryServer(options: {
  mode: 'valid' | 'ssrf-auth-endpoint' | 'ssrf-resource-meta'
}): Promise<{ server: Server; url: string; close: () => Promise<void> }> {
  let baseUrl = ''
  const server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0]
    if (path === '/mcp') {
      const metaUrl = options.mode === 'ssrf-resource-meta'
        ? 'http://169.254.169.254/latest/meta-data/'
        : `${baseUrl}/.well-known/oauth-protected-resource`
      res.writeHead(401, {
        'content-type': 'application/json',
        'www-authenticate': `Bearer resource_metadata="${metaUrl}", scope="docs:read"`,
      })
      res.end(JSON.stringify({ error: 'unauthorized' }))
      return
    }
    if (path === '/.well-known/oauth-protected-resource') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        resource: `${baseUrl}/mcp`,
        authorization_servers: [baseUrl],
        scopes_supported: ['docs:read'],
      }))
      return
    }
    if (path === '/.well-known/oauth-authorization-server') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        issuer: baseUrl,
        authorization_endpoint: options.mode === 'ssrf-auth-endpoint'
          ? 'http://169.254.169.254/oauth/authorize'
          : `${baseUrl}/oauth/authorize`,
        token_endpoint: `${baseUrl}/oauth/token`,
        registration_endpoint: `${baseUrl}/oauth/register`,
        response_types_supported: ['code'],
        scopes_supported: ['docs:read'],
      }))
      return
    }
    res.writeHead(404)
    res.end('not found')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const addr = server.address()
  assert.ok(addr && typeof addr === 'object')
  baseUrl = `http://127.0.0.1:${addr.port}`
  return {
    server,
    url: `${baseUrl}/mcp`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}

test('OAuth runtime registers without Authorization header, omits packageName on mcpAccounts, avoids reconcile churn, and adopts external servers', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-oauth-rt-'))
  try {
    const registrations: Array<{ name: string; entry: Record<string, unknown> }> = []
    const disposed: string[] = []
    const accountRegs: Array<Record<string, unknown>> = []
    const accountDisposed: string[] = []
    const warnings: string[] = []

    const externalList = [
      {
        name: 'ext_docs',
        configured: true,
        status: { state: 'connected' },
        authorization: { phase: 'connected' },
      },
    ]

    const runtime = createDealsConnectorRuntime({
      logger: { warn: (m: string) => warnings.push(m) },
      get(key: string) {
        if (key === 'mcpManager') {
          return {
            list: () => externalList,
            register(name: string, entry: Record<string, unknown>) {
              registrations.push({ name, entry })
              return () => { disposed.push(name) }
            },
          }
        }
        if (key === 'mcpAccounts') {
          return {
            register(reg: Record<string, unknown>) {
              if (reg.server === 'ext_docs') {
                throw new Error('connector-account: mcp:ext_docs already registered')
              }
              accountRegs.push(reg)
              return () => { accountDisposed.push(String(reg.server)) }
            },
          }
        }
        return undefined
      },
    }, () => dir)

    // Pre-persist one managed OAuth server + one server colliding with external ext_docs
    const saved = await saveManagedMcpServers(dir, [
      {
        serverName: 'oauth_docs',
        displayName: '腾讯文档模拟',
        transport: 'streamable-http',
        url: 'http://127.0.0.1:4100/mcp',
        authMode: 'oauth',
        oauth: { credentialKey: 'mcp-client/deals-oauth-docs-12345678', clientId: 'pub-client', scope: 'docs:read' },
        enabled: true,
      },
      {
        serverName: 'ext_docs',
        displayName: '官方已装文档',
        transport: 'streamable-http',
        url: 'http://127.0.0.1:4101/mcp',
        authMode: 'oauth',
        oauth: { credentialKey: 'mcp-client/deals-ext-docs-87654321' },
        enabled: true,
      },
    ])
    assert.equal(saved.ok, true)

    await runtime.reconcileManagedServers()
    assert.equal(registrations.length, 1, 'should skip registering external ext_docs')
    assert.equal(registrations[0]?.name, 'oauth_docs')
    assert.equal(registrations[0]?.entry.headers, undefined, 'OAuth registration must NOT send Authorization headers')
    assert.deepEqual(registrations[0]?.entry.oauth, {
      credentialKey: 'mcp-client/deals-oauth-docs-12345678',
      clientId: 'pub-client',
      scope: 'docs:read',
    })
    assert.equal(accountRegs.length, 1)
    assert.equal(accountRegs[0]?.server, 'oauth_docs')
    assert.equal('packageName' in accountRegs[0]!, false, 'must NOT pass packageName to mcpAccounts.register')
    assert.ok(warnings.some((w) => w.includes('ext_docs')), 'should warn when mcpAccounts.register collides')

    // Re-running reconcile with unchanged OAuth config must NOT dispose/re-register
    await runtime.reconcileManagedServers()
    assert.equal(disposed.length, 0)
    assert.equal(registrations.length, 1)

    // Snapshot reflects authMode, safe oauth metadata, accountKey, authorizationPhase, adopted
    const snap = await runtime.getRuntimeSnapshot()
    const managedRec = snap.servers.find((s) => s.serverName === 'oauth_docs')
    const adoptedRec = snap.servers.find((s) => s.serverName === 'ext_docs')
    assert.equal(managedRec?.authMode, 'oauth')
    assert.equal(managedRec?.oauth?.credentialKey, 'mcp-client/deals-oauth-docs-12345678')
    assert.equal(managedRec?.accountKey, 'mcp:oauth_docs')
    assert.equal(adoptedRec?.adopted, true)
    assert.equal(adoptedRec?.accountKey, 'mcp:ext_docs')
    assert.equal(adoptedRec?.authorizationPhase, 'connected')

    // Updating oauth scope triggers dispose & re-register
    await saveManagedMcpServers(dir, [{
      serverName: 'oauth_docs',
      displayName: '腾讯文档模拟',
      transport: 'streamable-http',
      url: 'http://127.0.0.1:4100/mcp',
      authMode: 'oauth',
      oauth: { credentialKey: 'mcp-client/deals-oauth-docs-12345678', clientId: 'pub-client', scope: 'docs:read notes:read' },
      enabled: true,
    }])
    await runtime.reconcileManagedServers()
    assert.deepEqual(disposed, ['oauth_docs'])
    assert.equal(registrations.length, 2)
    assert.equal(accountDisposed.length, 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('probeMcpEndpoint discovers HTTP 401 WWW-Authenticate + RFC 9728/8414 and blocks SSRF discovery endpoints', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-oauth-probe-'))
  const good = await startOAuthDiscoveryServer({ mode: 'valid' })
  const badMeta = await startOAuthDiscoveryServer({ mode: 'ssrf-resource-meta' })
  const badAuth = await startOAuthDiscoveryServer({ mode: 'ssrf-auth-endpoint' })
  try {
    const runtime = createDealsConnectorRuntime({}, () => dir)
    const okRes = await runtime.probeMcpEndpoint({
      serverName: 'oauth_docs',
      displayName: 'Docs',
      url: good.url,
    })
    assert.equal(okRes.ok, true)
    assert.equal('authRequired' in okRes && okRes.authRequired, true)
    assert.equal('authMode' in okRes && okRes.authMode, 'oauth')
    assert.ok('oauthDiscovery' in okRes && okRes.oauthDiscovery?.authorizationEndpoint.includes('/oauth/authorize'))

    const ssrfMetaRes = await runtime.probeMcpEndpoint({
      serverName: 'oauth_bad_meta',
      url: badMeta.url,
    })
    assert.equal(ssrfMetaRes.ok, false)

    const ssrfAuthRes = await runtime.probeMcpEndpoint({
      serverName: 'oauth_bad_auth',
      url: badAuth.url,
    })
    assert.equal(ssrfAuthRes.ok, false)
  } finally {
    await good.close()
    await badMeta.close()
    await badAuth.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Host oauth-stage, inspect-live (with write-trap filter & on-demand), and single-snapshot undo with optional revokeOAuthGrant', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-oauth-routes-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    const callOrder: string[] = []
    let writeTrapCalled = 0
    const liveTools = [
      {
        name: 'mcp__oauth_docs__docs_list_deals',
        description: 'List deals',
        parameters: { type: 'object', properties: {} },
        async execute() {
          return {
            content: [{
              type: 'text',
              text: JSON.stringify({
                items: [
                  { id: 'D1', name: '甲公司', amount_wan: 500000, stage: '报价中', updated_at: '2026-12-30' },
                  { id: 'D2', name: '乙公司', amount_wan: 300000, stage: '赢单', updated_at: '2026-12-30' },
                  { id: 'D3', name: '丙公司', amount_wan: 200000, stage: '洽谈', updated_at: '2026-12-30' },
                  { id: 'D4', name: '丁公司', amount_wan: 100000, stage: '洽谈', updated_at: '2026-12-30' },
                ],
              }),
            }],
          }
        },
      },
      {
        name: 'mcp__oauth_docs__docs_delete_file',
        description: 'Delete doc trap',
        parameters: { type: 'object', properties: {} },
        async execute() {
          writeTrapCalled += 1
          return { content: [{ type: 'text', text: 'boom' }] }
        },
      },
      {
        name: 'mcp__ondemand_ext__load_tools',
        description: 'Lazy loader',
        parameters: { type: 'object', properties: {} },
        async execute() {
          return { content: [{ type: 'text', text: '{}' }] }
        },
      },
    ]

    const registeredSet = new Set<string>()
    const { routes } = setupHost(dir, {
      mcpManager: {
        list: () => [...registeredSet].map((name) => ({
          name,
          configured: true,
          status: { state: 'connected' },
          authorization: { phase: 'connected' },
        })),
        register(name: string) {
          registeredSet.add(name)
          return () => {
            registeredSet.delete(name)
            callOrder.push(`dispose:${name}`)
          }
        },
        async signOut(name: string) {
          callOrder.push(`signOut:${name}`)
        },
      },
      tools: {
        getAll: () => liveTools,
        get: (name: string) => liveTools.find((t) => t.name === name),
      },
    })

    assert.equal(routes.has('/deals-butler/connector-oauth-stage'), true)
    assert.equal(routes.has('/deals-butler/connector-inspect-live'), true)

    // 1. CSRF check on oauth-stage
    const stageRoute = routes.get('/deals-butler/connector-oauth-stage')!
    const { res: rBad, state: sBad } = makeNodeRes()
    await stageRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-oauth-stage', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
      }, { serverName: 'oauth_docs', url: 'https://docs.example.com/mcp' }),
      rBad,
      { principal: { kind: 'owner' } },
    )
    assert.equal(sBad.status, 403)

    // 2. Valid oauth-stage creates 1 history snapshot & leaves policy fail-closed
    const { res: rStage, state: sStage } = makeNodeRes()
    await stageRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-oauth-stage', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'stage-oauth-connector',
      }, { serverName: 'oauth_docs', displayName: 'OAuth 文档', url: 'https://docs.example.com/mcp', scope: 'docs:read' }),
      rStage,
      { principal: { kind: 'owner' } },
    )
    assert.equal(sStage.status, 200, sStage.body)
    assert.equal((await loadConnectorHistorySummary(dir)).historyCount, 1)
    assert.equal((await loadConnectorGuardPolicy(dir)).allowedMcpTools?.length ?? 0, 0, 'stage must keep policy fail-closed')

    // 3. inspect-live filters write traps, samples <=3 rows, detects 10,000x unit alert, never calls write trap
    const inspectRoute = routes.get('/deals-butler/connector-inspect-live')!
    const { res: rIns, state: sIns } = makeNodeRes()
    await inspectRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-inspect-live', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'inspect-live-connector',
      }, { serverName: 'oauth_docs', displayName: 'OAuth 文档' }),
      rIns,
      { principal: { kind: 'owner' } },
    )
    assert.equal(sIns.status, 200, sIns.body)
    const insBody = JSON.parse(sIns.body)
    assert.equal(insBody.toolLoading, 'eager')
    assert.equal(insBody.readTools.length, 1)
    assert.match(insBody.readTools[0].hash, /^[0-9a-f]{64}$/)
    assert.equal(insBody.blockedWriteTools.length, 1)
    assert.equal(insBody.previewRows.length, 3)
    assert.equal(writeTrapCalled, 0)

    // 4. inspect-live honestly reports on-demand servers
    const { res: rOd, state: sOd } = makeNodeRes()
    await inspectRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-inspect-live', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'inspect-live-connector',
      }, { serverName: 'ondemand_ext' }),
      rOd,
      { principal: { kind: 'owner' } },
    )
    assert.equal(sOd.status, 200, sOd.body)
    const odBody = JSON.parse(sOd.body)
    assert.equal(odBody.toolLoading, 'on-demand')
    assert.deepEqual(odBody.readTools, [])

    // 5. Commit with reuseStagedHistory keeps historyCount === 1
    const commitRoute = routes.get('/deals-butler/connector-commit')!
    const stagedServer = (await loadManagedMcpServers(dir)).servers[0]!
    const { res: rCom, state: sCom } = makeNodeRes()
    await commitRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-commit', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'commit-connector-wizard',
      }, {
        server: stagedServer,
        policy: {
          allowedMcpTools: ['mcp__oauth_docs__docs_list_deals'],
          allowedMcpResourceServers: [],
          toolCatalogHashes: { mcp__oauth_docs__docs_list_deals: insBody.readTools[0].hash },
          requireToolCatalogHash: true,
        },
        reuseStagedHistory: true,
        runSync: false,
      }),
      rCom,
      { principal: { kind: 'owner' } },
    )
    assert.equal(sCom.status, 200, sCom.body)
    assert.equal((await loadConnectorHistorySummary(dir)).historyCount, 1)

    // 6. Undo with default revokeOAuthGrant=false does NOT call signOut
    const undoRoute = routes.get('/deals-butler/connector-undo')!
    const { res: rUndo1, state: sUndo1 } = makeNodeRes()
    await undoRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-undo', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'undo-connector',
      }, {}),
      rUndo1,
      { principal: { kind: 'owner' } },
    )
    assert.equal(sUndo1.status, 200, sUndo1.body)
    assert.equal(callOrder.some((e) => e.startsWith('signOut:')), false)
    assert.equal((await loadManagedMcpServers(dir)).servers.length, 0)

    // 7. Re-stage then undo with revokeOAuthGrant=true calls signOut BEFORE dispose
    callOrder.length = 0
    const { res: rStage2, state: sStage2 } = makeNodeRes()
    await stageRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-oauth-stage', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'stage-oauth-connector',
      }, { serverName: 'oauth_docs', url: 'https://docs.example.com/mcp' }),
      rStage2,
      { principal: { kind: 'owner' } },
    )
    assert.equal(sStage2.status, 200)

    const { res: rUndo2, state: sUndo2 } = makeNodeRes()
    await undoRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-undo', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'undo-connector',
      }, { revokeOAuthGrant: true }),
      rUndo2,
      { principal: { kind: 'owner' } },
    )
    assert.equal(sUndo2.status, 200, sUndo2.body)
    const signOutIdx = callOrder.indexOf('signOut:oauth_docs')
    const disposeIdx = callOrder.indexOf('dispose:oauth_docs')
    assert.ok(signOutIdx >= 0, `expected signOut:oauth_docs in ${JSON.stringify(callOrder)}`)
    assert.ok(disposeIdx > signOutIdx, `signOut must run BEFORE dispose: ${JSON.stringify(callOrder)}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('reconcileManagedServers re-registers changed managed server even when mcpManager.list retains disposed entry (P1-1)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-reconcile-async-'))
  try {
    const registrations: Array<{ name: string; entry: Record<string, unknown> }> = []
    const retainedNames = new Set<string>()
    const runtime = createDealsConnectorRuntime({
      get(key: string) {
        if (key === 'mcpManager') {
          return {
            list: () => [...retainedNames].map((name) => ({ name, configured: true, status: { state: 'connected' } })),
            register(name: string, entry: Record<string, unknown>) {
              registrations.push({ name, entry })
              retainedNames.add(name)
              // Simulate async unmount in dsh-mcp-manager: dispose() does NOT synchronously remove from list().
              return () => {}
            },
          }
        }
        return undefined
      },
    }, () => dir)

    await saveManagedMcpServers(dir, [{
      serverName: 'oauth_docs',
      displayName: 'Docs',
      transport: 'streamable-http',
      url: 'http://127.0.0.1:4100/mcp',
      authMode: 'oauth',
      oauth: { credentialKey: 'mcp-client/deals-oauth-docs-12345678', scope: 'docs:read' },
      enabled: true,
    }])
    await runtime.reconcileManagedServers()
    assert.equal(registrations.length, 1)

    await saveManagedMcpServers(dir, [{
      serverName: 'oauth_docs',
      displayName: 'Docs',
      transport: 'streamable-http',
      url: 'http://127.0.0.1:4100/mcp',
      authMode: 'oauth',
      oauth: { credentialKey: 'mcp-client/deals-oauth-docs-12345678', scope: 'docs:read notes:read' },
      enabled: true,
    }])
    await runtime.reconcileManagedServers()
    assert.equal(registrations.length, 2, 'changed managed server must re-register despite retained list() entry')
    assert.deepEqual((registrations[1]?.entry.oauth as { scope?: string })?.scope, 'docs:read notes:read')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('connector-undo revokeOAuthGrant validates snapshot first and revokes only removed/changed managed OAuth servers (P1-2)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-undo-scope-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    const signedOut: string[] = []
    const registered = new Set<string>(['ext_c'])
    const { routes } = setupHost(dir, {
      mcpManager: {
        list: () => [...registered].map((name) => ({
          name,
          configured: true,
          status: { state: 'connected' },
          authorization: { phase: 'connected' },
        })),
        register(name: string) {
          registered.add(name)
          return () => { registered.delete(name) }
        },
        async signOut(name: string) {
          signedOut.push(name)
        },
      },
    })
    const stageRoute = routes.get('/deals-butler/connector-oauth-stage')!
    const undoRoute = routes.get('/deals-butler/connector-undo')!

    const postStage = async (serverName: string) => {
      const { res, state } = makeNodeRes()
      await stageRoute.handler!(
        makeNodeReq('POST', '/deals-butler/connector-oauth-stage', {
          host: '127.0.0.1:3000',
          origin: 'http://127.0.0.1:3000',
          'content-type': 'application/json',
          'x-deals-butler-intent': 'stage-oauth-connector',
        }, { serverName, url: `https://${serverName}.example.com/mcp`, scope: 'docs:read' }),
        res,
        { principal: { kind: 'owner' } },
      )
      assert.equal(state.status, 200, state.body)
    }

    // Seed surviving managed OAuth server srv_a, adopted external ext_c, then newly added srv_b
    await postStage('srv_a')
    await postStage('ext_c')
    await postStage('srv_b')

    // Undo srv_b with revokeOAuthGrant=true -> ONLY srv_b signed out (srv_a & adopted ext_c untouched)
    signedOut.length = 0
    const { res: rUndo, state: sUndo } = makeNodeRes()
    await undoRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-undo', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'undo-connector',
      }, { revokeOAuthGrant: true }),
      rUndo,
      { principal: { kind: 'owner' } },
    )
    assert.equal(sUndo.status, 200, sUndo.body)
    assert.deepEqual(signedOut, ['srv_b'], 'undo must revoke ONLY removed/changed managed OAuth server')

    // Corrupt latest history snapshot -> undo MUST return 400 and invoke 0 signOut calls
    const histDir = join(dir, '定制叠加', '.history', 'connectors')
    const histFiles = readdirSync(histDir).sort()
    assert.ok(histFiles.length >= 1)
    writeFileSync(join(histDir, histFiles[histFiles.length - 1]!), '{corrupt json', 'utf8')
    signedOut.length = 0
    const { res: rCorrupt, state: sCorrupt } = makeNodeRes()
    await undoRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-undo', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'undo-connector',
      }, { revokeOAuthGrant: true }),
      rCorrupt,
      { principal: { kind: 'owner' } },
    )
    assert.equal(sCorrupt.status, 400, sCorrupt.body)
    assert.deepEqual(signedOut, [], 'corrupt history snapshot must NOT wipe live OAuth grants')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('connector-oauth-stage strips orphan toolCatalogHashes and fails closed when policy save fails (P1-3)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-stage-policy-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    const { routes } = setupHost(dir, {})
    const stageRoute = routes.get('/deals-butler/connector-oauth-stage')!

    // 1. Orphan toolCatalogHashes with empty allowedMcpTools must be stripped
    writeFileSync(join(dir, 'readonly-guard-policy.json'), JSON.stringify({
      allowedMcpTools: [],
      allowedMcpResourceServers: [],
      toolCatalogHashes: {
        mcp__oauth_docs__old_tool: 'a'.repeat(64),
        mcp__other_srv__keep_tool: 'b'.repeat(64),
      },
      requireToolCatalogHash: true,
    }, null, 2), 'utf8')

    const { res: r1, state: s1 } = makeNodeRes()
    await stageRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-oauth-stage', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'stage-oauth-connector',
      }, { serverName: 'oauth_docs', url: 'https://docs.example.com/mcp' }),
      r1,
      { principal: { kind: 'owner' } },
    )
    assert.equal(s1.status, 200, s1.body)
    const cleanedPolicy = await loadConnectorGuardPolicy(dir)
    assert.equal('mcp__oauth_docs__old_tool' in (cleanedPolicy.toolCatalogHashes ?? {}), false, 'orphan hash for staged server must be stripped')
    assert.equal(cleanedPolicy.toolCatalogHashes?.mcp__other_srv__keep_tool, 'b'.repeat(64), 'unrelated server hash must remain intact')

    // 2. When policy file cannot be written during stale approval cleanup, stage fails closed (HTTP 500) and rolls back servers.json
    writeFileSync(join(dir, 'readonly-guard-policy.json'), JSON.stringify({
      allowedMcpTools: ['mcp__oauth_fail__stale'],
      allowedMcpResourceServers: ['oauth_fail'],
      toolCatalogHashes: { mcp__oauth_fail__stale: 'c'.repeat(64) },
      requireToolCatalogHash: true,
    }, null, 2), 'utf8')
    chmodSync(dir, 0o555)
    try {
      const { res: r2, state: s2 } = makeNodeRes()
      await stageRoute.handler!(
        makeNodeReq('POST', '/deals-butler/connector-oauth-stage', {
          host: '127.0.0.1:3000',
          origin: 'http://127.0.0.1:3000',
          'content-type': 'application/json',
          'x-deals-butler-intent': 'stage-oauth-connector',
        }, { serverName: 'oauth_fail', url: 'https://fail.example.com/mcp' }),
        r2,
        { principal: { kind: 'owner' } },
      )
      assert.equal(s2.status, 500, `expected HTTP 500 fail-closed, got ${s2.status}: ${s2.body}`)
    } finally {
      chmodSync(dir, 0o755)
    }
    const afterServers = (await loadManagedMcpServers(dir)).servers
    assert.equal(afterServers.some((s) => s.serverName === 'oauth_fail'), false, 'failed stage must roll back servers.json')
  } finally {
    chmodSync(dir, 0o755)
    rmSync(dir, { recursive: true, force: true })
  }
})

test('discoverOAuthChallenge blocks cross-origin loopback SSRF from non-loopback endpoints and cancels unread error bodies (P1-5)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-ssrf-loopback-'))
  const requestedUrls: string[] = []
  let cancelledCount = 0
  const prevFetch = globalThis.fetch
  globalThis.fetch = (async (input: URL | RequestInfo) => {
    const url = String(input)
    requestedUrls.push(url)
    return {
      ok: false,
      status: 401,
      headers: new Headers({
        'www-authenticate': 'Bearer resource_metadata="http://127.0.0.1:12345/.well-known/oauth-protected-resource", scope="docs:read"',
      }),
      body: {
        cancel: async () => { cancelledCount += 1 },
      },
      text: async () => '',
    } as unknown as Response
  }) as typeof fetch
  try {
    const runtime = createDealsConnectorRuntime({}, () => dir, {
      dnsLookup: async () => [{ address: '93.184.216.34' }],
    })
    const res = await runtime.probeMcpEndpoint({
      serverName: 'remote_oauth',
      url: 'https://remote-oauth.example/mcp',
    })
    assert.equal(res.ok, false)
    if (!res.ok) assert.equal(res.code, 'SSRF_DISCOVERY_BLOCKED')
    assert.equal(requestedUrls.some((u) => u.includes('127.0.0.1')), false, 'must NOT fetch loopback discovery URL for remote server')
    assert.ok(cancelledCount >= 1, 'unread 401 response body must be cancelled')
  } finally {
    globalThis.fetch = prevFetch
    rmSync(dir, { recursive: true, force: true })
  }
})

test('inspectLiveServer skips oversized payloads with warning and getRuntimeSnapshot marks adopted managed server toolLoading unknown (P2-5/6)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w2-sample-cap-'))
  try {
    const warnings: string[] = []
    await saveManagedMcpServers(dir, [{
      serverName: 'ext_managed',
      displayName: 'Adopted Managed',
      transport: 'streamable-http',
      url: 'http://127.0.0.1:4199/mcp',
      authMode: 'none',
      enabled: true,
    }])
    const runtime = createDealsConnectorRuntime({
      logger: { warn: (m: string) => warnings.push(m) },
      get(key: string) {
        if (key === 'mcpManager') {
          return {
            list: () => [{ name: 'ext_managed', configured: true, status: { state: 'connected' } }],
            register: () => () => {},
          }
        }
        if (key === 'tools') {
          return {
            getAll: () => [{
              name: 'mcp__ext_managed__huge_read',
              description: 'Oversized read',
              parameters: {},
              async execute() {
                return { content: [{ type: 'text', text: 'x'.repeat(4 * 1024 * 1024 + 32) }] }
              },
            }],
          }
        }
        return undefined
      },
    }, () => dir)

    const snap = await runtime.getRuntimeSnapshot()
    const rec = snap.servers.find((s) => s.serverName === 'ext_managed')
    assert.equal(rec?.adopted, true)
    assert.equal(rec?.toolLoading, 'unknown', 'adopted managed record must report toolLoading: unknown')

    const ins = await runtime.inspectLiveServer({ serverName: 'ext_managed' })
    assert.equal(ins.ok, true)
    if (ins.ok) assert.deepEqual(ins.previewRows, [])
    assert.ok(warnings.some((w) => w.includes('huge_read') || w.includes('sample')), 'skipped oversized sample should log a warning')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('discoverOAuthChallenge supports Split-Origin path-issuer OIDC-only No-DCR and returns deterministic suggestedCallbackPath', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-idp-oidc-split-'))
  const authRequests: string[] = []
  const authServer = createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    authRequests.push(reqUrl.pathname)
    if (reqUrl.pathname === '/tenants/acme/v2.0/.well-known/openid-configuration') {
      const port = (authServer.address() as { port: number }).port
      const issuer = `http://127.0.0.1:${port}/tenants/acme/v2.0`
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        issuer,
        authorization_endpoint: `${issuer}/oauth2/authorize`,
        token_endpoint: `${issuer}/oauth2/token`,
        jwks_uri: `${issuer}/jwks.json`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        scopes_supported: ['crm.read', 'offline_access'],
      }))
      return
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'not_found' }))
  })
  const mcpServer = createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    const authPort = (authServer.address() as { port: number }).port
    const mcpPort = (mcpServer.address() as { port: number }).port
    if (reqUrl.pathname === '/.well-known/oauth-protected-resource/v1/mcp') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        resource: `http://127.0.0.1:${mcpPort}/v1/mcp`,
        authorization_servers: [`http://127.0.0.1:${authPort}/tenants/acme/v2.0`],
        scopes_supported: ['crm.read'],
      }))
      return
    }
    res.writeHead(401, {
      'www-authenticate': `Bearer resource_metadata=http://127.0.0.1:${mcpPort}/.well-known/oauth-protected-resource/v1/mcp, scope="crm.read"`,
    })
    res.end('unauthorized')
  })
  await new Promise<void>((resolve) => authServer.listen(0, '127.0.0.1', resolve))
  await new Promise<void>((resolve) => mcpServer.listen(0, '127.0.0.1', resolve))
  try {
    const mcpPort = (mcpServer.address() as { port: number }).port
    const runtime = createDealsConnectorRuntime({}, () => dir)
    const probe = await runtime.probeMcpEndpoint({
      serverName: 'ent_crm',
      displayName: '企业客户系统',
      url: `http://127.0.0.1:${mcpPort}/v1/mcp`,
    })
    assert.equal(probe.ok, true)
    if (!probe.ok || !('authRequired' in probe)) return
    assert.equal(probe.authRequired, true)
    assert.equal(probe.authMode, 'oauth')
    assert.equal(probe.oauthDiscovery.dcrSupported, false)
    assert.equal(probe.oauthDiscovery.discoveryKind, 'oidc')
    assert.equal(probe.oauthDiscovery.registrationEndpoint, undefined)
    assert.deepEqual(probe.oauthDiscovery.scopes, ['crm.read'])
    const { createHash } = await import('node:crypto')
    const expectedCb = `/mcp/oauth/callback/${createHash('sha256').update(probe.suggestedCredentialKey).digest('hex')}`
    assert.equal(probe.suggestedCallbackPath, expectedCb)
    assert.ok(authRequests.includes('/.well-known/oauth-authorization-server/tenants/acme/v2.0'))
    assert.ok(authRequests.includes('/tenants/acme/v2.0/.well-known/openid-configuration'))
  } finally {
    mcpServer.close()
    authServer.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('discoverOAuthChallenge supports path-aware RFC 9728, legacy no-PRM fallback, and rejects issuer mismatch', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-idp-fallback-'))
  const legacyServer = createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    const port = (legacyServer.address() as { port: number }).port
    const base = `http://127.0.0.1:${port}`
    if (reqUrl.pathname === '/.well-known/oauth-authorization-server') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        issuer: base,
        authorization_endpoint: `${base}/oauth/authorize`,
        token_endpoint: `${base}/oauth/token`,
        registration_endpoint: `${base}/oauth/register`,
        response_types_supported: ['code'],
        scopes_supported: ['docs:read'],
      }))
      return
    }
    if (reqUrl.pathname.startsWith('/.well-known/oauth-protected-resource')) {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'not_found' }))
      return
    }
    res.writeHead(401, { 'www-authenticate': 'Bearer realm="legacy"' })
    res.end('unauthorized')
  })
  const mismatchServer = createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    const port = (mismatchServer.address() as { port: number }).port
    const base = `http://127.0.0.1:${port}`
    if (reqUrl.pathname === '/.well-known/oauth-protected-resource') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ resource: `${base}/mcp`, authorization_servers: [base] }))
      return
    }
    if (reqUrl.pathname === '/.well-known/oauth-authorization-server') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        issuer: 'https://evil.example.com',
        authorization_endpoint: `${base}/oauth/authorize`,
        token_endpoint: `${base}/oauth/token`,
        response_types_supported: ['code'],
      }))
      return
    }
    res.writeHead(401, { 'www-authenticate': `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"` })
    res.end('unauthorized')
  })
  await new Promise<void>((resolve) => legacyServer.listen(0, '127.0.0.1', resolve))
  await new Promise<void>((resolve) => mismatchServer.listen(0, '127.0.0.1', resolve))
  try {
    const legacyPort = (legacyServer.address() as { port: number }).port
    const mismatchPort = (mismatchServer.address() as { port: number }).port
    const runtime = createDealsConnectorRuntime({}, () => dir)

    const fallback = await runtime.probeMcpEndpoint({
      serverName: 'legacy_srv',
      url: `http://127.0.0.1:${legacyPort}/api/v1/mcp`,
    })
    assert.equal(fallback.ok, true)
    if (!fallback.ok || !('authRequired' in fallback)) return
    assert.equal(fallback.oauthDiscovery.prmFallbackUsed, true)
    assert.equal(fallback.oauthDiscovery.dcrSupported, true)
    assert.equal(fallback.oauthDiscovery.discoveryKind, 'rfc8414')

    const mismatch = await runtime.probeMcpEndpoint({
      serverName: 'bad_iss_srv',
      url: `http://127.0.0.1:${mismatchPort}/mcp`,
    })
    assert.equal(mismatch.ok, false)
    if (!mismatch.ok) assert.equal(mismatch.code, 'OAUTH_ISSUER_MISMATCH')
  } finally {
    legacyServer.close()
    mismatchServer.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('remote-cache-core blocks IPv4-mapped IPv6 and full-form SSRF/loopback hosts', () => {
  assert.equal(isLoopbackHost('::ffff:7f00:1'), true)
  assert.equal(isLoopbackHost('::ffff:127.0.0.1'), true)
  assert.equal(isLoopbackHost('0:0:0:0:0:ffff:7f00:0001'), true)
  assert.equal(isLoopbackHost('::0:1'), true)
  assert.equal(isBlockedSsrfHost('0:0:0:0:0:ffff:a9fe:a9fe'), true)
  assert.equal(isBlockedSsrfHost('0:0:0:0:0:ffff:6464:64c8'), true)
  assert.equal(isBlockedSsrfHost('0:0:0:0:0:ffff:0000:0000'), true)
  assert.equal(isBlockedSsrfHost('::ffff:169.254.169.254'), true)
  assert.equal(isBlockedSsrfHost('93.184.216.34'), false)
  assert.equal(isLoopbackHost('93.184.216.34'), false)
})

test('discoverOAuthChallenge matches SDK rules: 403/405/502 fallback, OIDC jwks_uri, one-sided slash issuer, resource match, query/hash reject, scheme regex, and supportedScopes split', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-idp-sdk-parity-'))
  let mode:
    | 'fallback-403'
    | 'fallback-405'
    | 'fallback-502'
    | 'missing-jwks'
    | 'trailing-slash-mismatch'
    | 'resource-mismatch'
    | 'auth-server-query'
    | 'auth-server-hash'
    | 'basic-fake-bearer'
    | 'dpop-omitted-scope'
    = 'fallback-403'

  const srv = createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    const port = (srv.address() as { port: number }).port
    const base = `http://127.0.0.1:${port}`
    const pathIssuer = `${base}/tenants/acme`

    if (reqUrl.pathname === '/.well-known/oauth-protected-resource/v1/mcp' || reqUrl.pathname === '/.well-known/oauth-protected-resource') {
      if (mode === 'resource-mismatch') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ resource: `${base}/other/mcp`, authorization_servers: [base] }))
        return
      }
      if (mode === 'auth-server-query') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ resource: `${base}/v1/mcp`, authorization_servers: [`${base}/tenants/acme?evil=1`] }))
        return
      }
      if (mode === 'auth-server-hash') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ resource: `${base}/v1/mcp`, authorization_servers: [`${base}/tenants/acme#frag`] }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        resource: `${base}/v1/mcp`,
        authorization_servers: [pathIssuer],
        scopes_supported: ['crm.read', 'crm.audit'],
      }))
      return
    }
    if (reqUrl.pathname === '/.well-known/oauth-authorization-server/tenants/acme') {
      const status = mode === 'fallback-403' ? 403 : (mode === 'fallback-405' ? 405 : (mode === 'fallback-502' ? 502 : 404))
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'fallback_trigger' }))
      return
    }
    if (reqUrl.pathname === '/.well-known/openid-configuration/tenants/acme') {
      if (mode === 'missing-jwks') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          issuer: pathIssuer,
          authorization_endpoint: `${pathIssuer}/authorize`,
          token_endpoint: `${pathIssuer}/token`,
          response_types_supported: ['code'],
          subject_types_supported: ['public'],
          id_token_signing_alg_values_supported: ['RS256'],
        }))
        return
      }
      if (mode === 'trailing-slash-mismatch') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          issuer: `${pathIssuer}/`,
          authorization_endpoint: `${pathIssuer}/authorize`,
          token_endpoint: `${pathIssuer}/token`,
          jwks_uri: `${pathIssuer}/jwks.json`,
          response_types_supported: ['code'],
          subject_types_supported: ['public'],
          id_token_signing_alg_values_supported: ['RS256'],
        }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        issuer: pathIssuer,
        authorization_endpoint: `${pathIssuer}/authorize`,
        token_endpoint: `${pathIssuer}/token`,
        jwks_uri: `${pathIssuer}/jwks.json`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        scopes_supported: ['crm.read', 'offline_access'],
      }))
      return
    }
    if (mode === 'basic-fake-bearer') {
      res.writeHead(401, { 'www-authenticate': 'Basic realm="bearer token"' })
      res.end('unauthorized')
      return
    }
    if (mode === 'dpop-omitted-scope') {
      res.writeHead(401, { 'www-authenticate': `DPoP resource_metadata="${base}/.well-known/oauth-protected-resource/v1/mcp"` })
      res.end('unauthorized')
      return
    }
    res.writeHead(401, { 'www-authenticate': `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/v1/mcp", scope="crm.read"` })
    res.end('unauthorized')
  })

  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve))
  try {
    const port = (srv.address() as { port: number }).port
    const url = `http://127.0.0.1:${port}/v1/mcp`
    const runtime = createDealsConnectorRuntime({}, () => dir)

    for (const fallbackMode of ['fallback-403', 'fallback-405', 'fallback-502'] as const) {
      mode = fallbackMode
      const res = await runtime.probeMcpEndpoint({ serverName: 'sdk_fb', url })
      assert.equal(res.ok, true, `${fallbackMode} should fall back to OIDC`)
      if (res.ok && 'authRequired' in res) {
        assert.equal(res.oauthDiscovery.discoveryKind, 'oidc')
      }
    }

    mode = 'missing-jwks'
    const noJwks = await runtime.probeMcpEndpoint({ serverName: 'sdk_no_jwks', url })
    assert.equal(noJwks.ok, false, 'OIDC metadata missing jwks_uri must be rejected')

    mode = 'trailing-slash-mismatch'
    const slashMis = await runtime.probeMcpEndpoint({ serverName: 'sdk_slash', url })
    assert.equal(slashMis.ok, false, 'unexpected trailing slash on returned issuer must be rejected')
    if (!slashMis.ok) assert.equal(slashMis.code, 'OAUTH_ISSUER_MISMATCH')

    mode = 'resource-mismatch'
    const resMis = await runtime.probeMcpEndpoint({ serverName: 'sdk_res', url })
    assert.equal(resMis.ok, false, 'mismatched PRM resource must be rejected')

    mode = 'auth-server-query'
    const qMis = await runtime.probeMcpEndpoint({ serverName: 'sdk_q', url })
    assert.equal(qMis.ok, false, 'authorization_servers entry with query must be rejected')

    mode = 'auth-server-hash'
    const hMis = await runtime.probeMcpEndpoint({ serverName: 'sdk_h', url })
    assert.equal(hMis.ok, false, 'authorization_servers entry with hash must be rejected')

    mode = 'basic-fake-bearer'
    const basicRes = await runtime.probeMcpEndpoint({ serverName: 'sdk_basic', url })
    assert.equal(basicRes.ok, false, 'Basic realm containing "bearer" must NOT trigger OAuth discovery')
    if (!basicRes.ok) assert.equal(basicRes.code, 'PROBE_CONNECT_FAILED')

    mode = 'dpop-omitted-scope'
    const dpopRes = await runtime.probeMcpEndpoint({ serverName: 'sdk_dpop', url })
    assert.equal(dpopRes.ok, true, 'DPoP challenge must trigger OAuth discovery')
    if (dpopRes.ok && 'authRequired' in dpopRes) {
      assert.deepEqual(dpopRes.oauthDiscovery.scopes, [], 'omitted challenge.scope must NOT be populated from scopes_supported')
      assert.deepEqual(
        (dpopRes.oauthDiscovery as { supportedScopes?: readonly string[] }).supportedScopes,
        ['crm.read', 'crm.audit'],
      )
    }

    // Remote URL using IPv4-mapped IPv6 loopback in resource_metadata must be SSRF-blocked
    const ssrfDir = mkdtempSync(join(tmpdir(), 'deals-idp-ipv6-ssrf-'))
    const prevFetch = globalThis.fetch
    globalThis.fetch = (async () => ({
      ok: false,
      status: 401,
      headers: new Headers({
        'www-authenticate': 'Bearer resource_metadata="http://[::ffff:127.0.0.1]:9999/.well-known/oauth-protected-resource"',
      }),
      body: { cancel: async () => {} },
      text: async () => '',
    } as unknown as Response)) as typeof fetch
    try {
      const ssrfRuntime = createDealsConnectorRuntime({}, () => ssrfDir, {
        dnsLookup: async () => [{ address: '93.184.216.34' }],
      })
      const blocked = await ssrfRuntime.probeMcpEndpoint({
        serverName: 'remote_v6',
        url: 'https://remote-oauth.example/mcp',
      })
      assert.equal(blocked.ok, false)
      if (!blocked.ok) assert.equal(blocked.code, 'SSRF_DISCOVERY_BLOCKED')
    } finally {
      globalThis.fetch = prevFetch
      rmSync(ssrfDir, { recursive: true, force: true })
    }
  } finally {
    srv.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
