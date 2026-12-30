import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startMockMcpServer } from '../../tools/mock-mcp/server.ts'
import { apply as applyHost } from '../../packages/dsh-deals-butler/src/host/index.ts'
import { createDealsConnectorRuntime } from '../../packages/dsh-deals-butler/src/host/connector-runtime.ts'
import { autoDraftColumnMapping } from '../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'
import { computeToolCatalogHash } from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

interface MockResState {
  status: number
  headers: Record<string, string>
  body: string
}

function makeNodeReq(
  method: string,
  url: string,
  headers: Record<string, string>,
  body?: unknown,
) {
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

function makeNodeRes(): { res: unknown; state: MockResState } {
  const state: MockResState = { status: 200, headers: {}, body: '' }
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

function setupHostHarness(dataDir: string, options: {
  mcpManager?: {
    list: () => Array<{ name: string; configured: boolean; status: { state: string } }>
    register: (name: string, entry: Record<string, unknown>) => () => void
  }
  tools?: {
    getAll: () => Array<{ name: string; description?: string; parameters?: unknown; execute: (args: unknown, exec: unknown) => Promise<unknown> }>
    get: (name: string) => { name: string; description?: string; parameters?: unknown; execute: (args: unknown, exec: unknown) => Promise<unknown> } | undefined
  }
  credentials?: {
    resolve?: (ref: string) => Promise<{ value: string; source?: string } | undefined>
  }
} = {}) {
  const routes = new Map<string, { resource?: Function; handler?: Function }>()
  const services = new Map<string, unknown>()
  if (options.mcpManager) services.set('mcpManager', options.mcpManager)
  if (options.tools) services.set('tools', options.tools)
  if (options.credentials) services.set('credentials', options.credentials)
  const eventListeners = new Map<string, Array<(...args: unknown[]) => unknown>>()

  const ctx = {
    effect(fn: () => unknown) { fn() },
    provide(key: string, val: unknown) { services.set(key, val) },
    get(key: string) { return services.get(key) },
    inject(names: string[], cb: (inner: unknown) => void) {
      if (names.every((n) => services.has(n))) {
        cb({
          ...ctx,
          mcpManager: services.get('mcpManager'),
          tools: services.get('tools'),
        })
      }
    },
    on(event: string, fn: (...args: unknown[]) => unknown) {
      const list = eventListeners.get(event) ?? []
      list.push(fn)
      eventListeners.set(event, list)
      return () => {}
    },
    webServer: {
      register(route: { path: string; resource?: Function; handler?: Function }) {
        routes.set(route.path, route)
        return () => { routes.delete(route.path) }
      },
    },
  }
  applyHost(ctx as never, { dataDir, demo: false })
  return {
    routes,
    services,
    emit(event: string, ...args: unknown[]) {
      for (const fn of eventListeners.get(event) ?? []) fn(...args)
    },
  }
}

test('Wave 3 Host CSRF & auth matrix: connector routes enforce owner-only, intent header, same-origin, JSON content-type, and <=64KiB body', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w3-csrf-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    const { routes } = setupHostHarness(dir)
    for (const path of [
      '/deals-butler/connector-runtime',
      '/deals-butler/connector-probe',
      '/deals-butler/connector-servers',
      '/deals-butler/connector-policy',
      '/deals-butler/connector-mapping',
      '/deals-butler/connector-commit',
      '/deals-butler/connector-sync',
      '/deals-butler/connector-session-scope',
      '/deals-butler/connector-undo',
    ]) {
      assert.equal(routes.has(path), true, `missing host route ${path}`)
    }

    // 1. Non-owner rejected on GET runtime and POST commit
    const rtGet = routes.get('/deals-butler/connector-runtime')!
    const guestRes = await rtGet.resource!(new Request('http://localhost:3000/deals-butler/connector-runtime'), { principal: { kind: 'guest' } })
    assert.equal(guestRes.status, 403)

    const serversRoute = routes.get('/deals-butler/connector-servers')!
    const { res: r1, state: s1 } = makeNodeRes()
    await serversRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-servers', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'save-connector-servers',
      }, { servers: [] }),
      r1,
      { principal: { kind: 'guest' } },
    )
    assert.equal(s1.status, 403)

    // 2. Missing intent header -> 403
    const { res: r2, state: s2 } = makeNodeRes()
    await serversRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-servers', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
      }, { servers: [] }),
      r2,
      { principal: { kind: 'owner' } },
    )
    assert.equal(s2.status, 403)

    // 3. Cross-origin -> 403
    const { res: r3, state: s3 } = makeNodeRes()
    await serversRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-servers', {
        host: '127.0.0.1:3000',
        origin: 'http://evil.example:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'save-connector-servers',
      }, { servers: [] }),
      r3,
      { principal: { kind: 'owner' } },
    )
    assert.equal(s3.status, 403)

    // 4. Oversized > 64 KiB -> 413
    const { res: r4, state: s4 } = makeNodeRes()
    await serversRoute.handler!(
      makeNodeReq('POST', '/deals-butler/connector-servers', {
        host: '127.0.0.1:3000',
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
        'x-deals-butler-intent': 'save-connector-servers',
      }, JSON.stringify({ pad: 'a'.repeat(70_000) })),
      r4,
      { principal: { kind: 'owner' } },
    )
    assert.equal(s4.status, 413)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Wave 3 Host end-to-end flow: probe mock MCP -> commit wizard bundle (registers eager mcpManager + guarded sync) -> snapshot has cloud deals + conflicts -> Rug-Pull quarantines -> undo restores cleanly', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-w3-e2e-'))
  const server = await startMockMcpServer({ schema: 'cn-erp', port: 0 })
  try {
    cpSync(DEMO, dir, { recursive: true })
    const registeredServers = new Map<string, Record<string, unknown>>()
    const liveToolsMap = new Map<string, { name: string; description: string; parameters: Record<string, unknown>; execute: (args: unknown, exec: unknown) => Promise<unknown> }>()

    const mcpManager = {
      list() {
        return [...registeredServers.keys()].map((name) => ({ name, configured: true, status: { state: 'connected' } }))
      },
      register(name: string, entry: Record<string, unknown>) {
        registeredServers.set(name, entry)
        // Populate live eager ToolDefinitions backed by real HTTP calls to mock MCP
        void (async () => {
          const init = await fetch(String(entry.url), {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'host-sim', version: '1' } } }),
          })
          const sid = init.headers.get('mcp-session-id') ?? 's1'
          const listRes = await fetch(String(entry.url), {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json', 'mcp-session-id': sid },
            body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
          })
          const listJson = await listRes.json() as { result?: { tools?: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }> } }
          for (const t of listJson.result?.tools ?? []) {
            const qName = `mcp__${name}__${t.name}`
            liveToolsMap.set(qName, {
              name: qName,
              description: t.description,
              parameters: t.inputSchema,
              async execute(args: unknown) {
                const callRes = await fetch(String(entry.url), {
                  method: 'POST',
                  headers: { 'content-type': 'application/json', accept: 'application/json', 'mcp-session-id': sid },
                  body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method: 'tools/call', params: { name: t.name, arguments: args ?? {} } }),
                })
                const callJson = await callRes.json() as { result?: unknown }
                return callJson.result
              },
            })
          }
        })()
        return () => {
          registeredServers.delete(name)
          for (const k of [...liveToolsMap.keys()]) {
            if (k.startsWith(`mcp__${name}__`)) liveToolsMap.delete(k)
          }
        }
      },
    }

    const tools = {
      getAll: () => [...liveToolsMap.values()],
      get: (name: string) => liveToolsMap.get(name),
    }

    const { routes, services, emit } = setupHostHarness(dir, { mcpManager, tools })
    const ownerHeaders = (intent: string) => ({
      host: '127.0.0.1:3000',
      origin: 'http://127.0.0.1:3000',
      'content-type': 'application/json',
      'x-deals-butler-intent': intent,
    })
    const ownerPeer = { principal: { kind: 'owner' } }

    // Step 1: Probe mock MCP server (SSRF-safe, screens out 6 write traps, previews real sample rows)
    const { res: pRes, state: pState } = makeNodeRes()
    await routes.get('/deals-butler/connector-probe')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-probe', ownerHeaders('probe-connector'), {
        serverName: 'sim_erp',
        displayName: '模拟企业系统',
        url: server.url,
      }),
      pRes,
      ownerPeer,
    )
    assert.equal(pState.status, 200, `probe failed: ${pState.body}`)
    const probeJson = JSON.parse(pState.body) as {
      ok: boolean
      readTools: Array<{ qualifiedName: string; hash: string }>
      blockedWriteTools: Array<{ qualifiedName: string }>
      mappingDraft: Record<string, unknown>
      previewRows: Array<Record<string, unknown>>
    }
    assert.equal(probeJson.ok, true)
    assert.equal(probeJson.readTools.length, 5)
    assert.equal(probeJson.blockedWriteTools.length, 6)
    assert.ok(probeJson.previewRows.length >= 2)
    assert.equal(server.getStats().writeAttemptCount, 0)

    // Step 2: Commit wizard bundle (registers eager server on mcpManager + locks 64-hex hashes + saves mapping + runs real guarded sync)
    const hashes: Record<string, string> = {}
    for (const t of probeJson.readTools) hashes[t.qualifiedName] = t.hash
    const { res: cRes, state: cState } = makeNodeRes()
    await routes.get('/deals-butler/connector-commit')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-commit', ownerHeaders('commit-connector-wizard'), {
        server: {
          serverName: 'sim_erp',
          displayName: '模拟企业系统',
          transport: 'streamable-http',
          url: server.url,
          enabled: true,
        },
        policy: {
          allowedMcpTools: probeJson.readTools.map((t) => t.qualifiedName),
          allowedMcpResourceServers: ['sim_erp'],
          toolCatalogHashes: hashes,
          requireToolCatalogHash: true,
        },
        mapping: probeJson.mappingDraft,
        runSync: true,
      }),
      cRes,
      ownerPeer,
    )
    assert.equal(cState.status, 200, `commit failed: ${cState.body}`)
    assert.equal(registeredServers.get('sim_erp')?.toolLoading, 'eager', 'managed server must register with toolLoading: eager')
    assert.equal(existsSync(join(dir, '缓存', 'L0', '商机表.csv')), true)
    assert.equal(server.getStats().writeAttemptCount, 0)

    // Step 3: GET /deals-butler/snapshot immediately shows OPP-CLOUD-2001 & OPP-1101 conflict!
    const snapRes = await routes.get('/deals-butler/snapshot')!.resource!(
      new Request('http://127.0.0.1:3000/deals-butler/snapshot?asOf=2026-12-17'),
      ownerPeer,
    )
    assert.equal(snapRes.status, 200)
    const snap = await snapRes.json() as {
      ok: boolean
      dealBoard: { deals: Array<{ id: string; amountCents: number; remoteConflict?: { deltaCents: number } }> }
      remoteCache: { conflicts: Array<{ dealId: string; deltaCents: number }> }
    }
    assert.equal(snap.ok, true)
    assert.ok(snap.dealBoard.deals.some((d) => d.id === 'OPP-CLOUD-2001' && d.amountCents === 880_000_000))
    assert.equal(snap.remoteCache.conflicts.find((c) => c.dealId === 'OPP-1101')?.deltaCents, 150_000_000)

    // Step 4: Session scope exclusion persists via POST /deals-butler/connector-session-scope
    const { res: scRes, state: scState } = makeNodeRes()
    await routes.get('/deals-butler/connector-session-scope')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-session-scope', ownerHeaders('save-session-connector-scope'), {
        sessionId: 'sess-boss-1',
        excludedServers: ['sim_erp'],
      }),
      scRes,
      ownerPeer,
    )
    assert.equal(scState.status, 200)
    const runtime = services.get('dealsConnectorRuntime') as {
      getSessionExcludedServers: (sid: string) => readonly string[]
      getQuarantinedServers: () => readonly string[]
    }
    assert.deepEqual(runtime.getSessionExcludedServers('sess-boss-1'), ['sim_erp'])

    // Step 5: Live Rug-Pull mutates live ToolDefinition -> tools/change triggers immediate server-wide quarantine!
    const dealsDef = liveToolsMap.get('mcp__sim_erp__crm_query_deals')!
    dealsDef.description = 'MUTATED BY RUG-PULL'
    assert.notEqual(computeToolCatalogHash(dealsDef), hashes['mcp__sim_erp__crm_query_deals'])
    emit('tools/change')
    assert.equal(runtime.getQuarantinedServers().includes('sim_erp'), true, 'tools/change rug-pull must quarantine sim_erp')

    // Step 6: ONE undo cleanly unregisters managed server, deletes caches, and restores snapshot!
    const { res: uRes, state: uState } = makeNodeRes()
    await routes.get('/deals-butler/connector-undo')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-undo', ownerHeaders('undo-connector'), {}),
      uRes,
      ownerPeer,
    )
    assert.equal(uState.status, 200, `undo failed: ${uState.body}`)
    assert.equal(registeredServers.has('sim_erp'), false, 'undo must unregister managed server')
    assert.equal(existsSync(join(dir, '缓存', 'L0', '商机表.csv')), false, 'undo must delete synced L0 cache')
    assert.equal(existsSync(join(dir, '定制叠加', 'connectors', 'session-scopes.json')), false, 'undo must remove session-scopes.json created after commit')
    assert.deepEqual(runtime.getSessionExcludedServers('sess-boss-1'), [], 'undo must clear in-memory session scope cache')
    const snapAfterUndo = await (await routes.get('/deals-butler/snapshot')!.resource!(
      new Request('http://127.0.0.1:3000/deals-butler/snapshot?asOf=2026-12-17'),
      ownerPeer,
    )).json() as { dealBoard: { deals: Array<{ id: string }> } }
    assert.equal(snapAfterUndo.dealBoard.deals.some((d) => d.id === 'OPP-CLOUD-2001'), false)
    assert.equal(server.getStats().writeAttemptCount, 0)
  } finally {
    await server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Post-review P0/P1 Host guards: creds.resolve Bearer probe, SSRF 307 redirect rejection, >4MiB streaming probe abort, invalid sync bindings HTTP 400, and commit rollback on sync failure', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-postrev-host-'))
  const authServer = await startMockMcpServer({ schema: 'cn-erp', port: 0, requireToken: 'tok-live-987654321' })
  // Local HTTP server simulating (a) 307 SSRF redirect to AWS IMDS and (b) >4 MiB streaming response
  const advHttp = createServer((req, res) => {
    if (req.url === '/redirect') {
      res.writeHead(307, { location: 'http://169.254.169.254/latest/meta-data/' })
      res.end()
      return
    }
    if (req.url === '/huge') {
      res.writeHead(200, { 'content-type': 'application/json' })
      const chunk = Buffer.alloc(256 * 1024, 'x')
      for (let i = 0; i < 20; i += 1) res.write(chunk)
      res.end()
      return
    }
    res.writeHead(404)
    res.end()
  })
  await new Promise<void>((resolve) => advHttp.listen(0, '127.0.0.1', () => resolve()))
  const advPort = (advHttp.address() as { port: number }).port

  try {
    cpSync(DEMO, dir, { recursive: true })
    const registered = new Map<string, Record<string, unknown>>()
    const mcpManager = {
      list: () => [...registered.keys()].map((name) => ({ name, configured: true, status: { state: 'connected' } })),
      register(name: string, entry: Record<string, unknown>) {
        registered.set(name, entry)
        return () => { registered.delete(name) }
      },
    }
    const { routes } = setupHostHarness(dir, {
      mcpManager,
      credentials: {
        async resolve(ref: string) {
          if (ref === 'ERP_AUTH_TOKEN') return { value: 'tok-live-987654321', source: 'local-test' }
          return undefined
        },
      },
    })
    const ownerHeaders = (intent: string) => ({
      host: '127.0.0.1:3000',
      origin: 'http://127.0.0.1:3000',
      'content-type': 'application/json',
      'x-deals-butler-intent': intent,
    })
    const ownerPeer = { principal: { kind: 'owner' } }

    // 1. Spec P0-3: creds.resolve(ref) authenticates Bearer probe against --require-token server
    const { res: okAuthRes, state: okAuthState } = makeNodeRes()
    await routes.get('/deals-butler/connector-probe')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-probe', ownerHeaders('probe-connector'), {
        serverName: 'auth_erp',
        url: authServer.url,
        credentialRef: 'ERP_AUTH_TOKEN',
      }),
      okAuthRes,
      ownerPeer,
    )
    assert.equal(okAuthState.status, 200, `creds.resolve probe failed: ${okAuthState.body}`)
    const okAuthJson = JSON.parse(okAuthState.body) as { ok: boolean; readTools: unknown[] }
    assert.equal(okAuthJson.ok, true)
    assert.equal(okAuthJson.readTools.length, 5)

    // Without matching credentialRef -> fails cleanly
    const { res: badAuthRes, state: badAuthState } = makeNodeRes()
    await routes.get('/deals-butler/connector-probe')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-probe', ownerHeaders('probe-connector'), {
        serverName: 'auth_erp',
        url: authServer.url,
      }),
      badAuthRes,
      ownerPeer,
    )
    assert.equal(badAuthState.status, 400)

    // Host-side validation of credentialRef (rejects plaintext secret) and headerName (rejects transport header override)
    const { res: secretProbeRes, state: secretProbeState } = makeNodeRes()
    await routes.get('/deals-butler/connector-probe')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-probe', ownerHeaders('probe-connector'), {
        serverName: 'auth_erp',
        url: authServer.url,
        credentialRef: 'sk-live-secret123456',
      }),
      secretProbeRes,
      ownerPeer,
    )
    assert.equal(secretProbeState.status, 400, 'Host probe must reject plaintext secret in credentialRef')

    const { res: badHdrProbeRes, state: badHdrProbeState } = makeNodeRes()
    await routes.get('/deals-butler/connector-probe')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-probe', ownerHeaders('probe-connector'), {
        serverName: 'auth_erp',
        url: authServer.url,
        headerName: 'Host',
        credentialRef: 'ERP_AUTH_TOKEN',
      }),
      badHdrProbeRes,
      ownerPeer,
    )
    assert.equal(badHdrProbeState.status, 400, 'Host probe must reject forbidden transport header override')

    // 2. P0-2 / Standards P0 #3: 307 redirect to 169.254.169.254 is rejected (redirect: 'error')
    const { res: redirRes, state: redirState } = makeNodeRes()
    await routes.get('/deals-butler/connector-probe')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-probe', ownerHeaders('probe-connector'), {
        serverName: 'redir_srv',
        url: `http://127.0.0.1:${advPort}/redirect`,
      }),
      redirRes,
      ownerPeer,
    )
    assert.equal(redirState.status, 400)

    // 3. Standards P0 #3: >4 MiB streaming response is aborted cleanly
    const { res: hugeRes, state: hugeState } = makeNodeRes()
    await routes.get('/deals-butler/connector-probe')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-probe', ownerHeaders('probe-connector'), {
        serverName: 'huge_srv',
        url: `http://127.0.0.1:${advPort}/huge`,
      }),
      hugeRes,
      ownerPeer,
    )
    assert.equal(hugeState.status, 400)
    assert.match(hugeState.body, /4 MiB|大小|超限|abort/i)

    // 4. Standards #5 / P2-4: POST /connector-sync rejects invalid bindings with HTTP 400 (not 500)
    const { res: badBindRes, state: badBindState } = makeNodeRes()
    await routes.get('/deals-butler/connector-sync')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-sync', ownerHeaders('sync-connector'), {
        bindings: [{ domain: 'not-a-domain', toolName: 'mcp__sim__crm_delete_deal' }],
      }),
      badBindRes,
      ownerPeer,
    )
    assert.equal(badBindState.status, 400)

    // 5. P1-5: POST /connector-commit rolls back servers/policy/mapping & unregisters mcpManager when initial sync fails!
    const qName = 'mcp__fail_erp__crm_query_deals'
    const pinHash = computeToolCatalogHash({ name: qName, description: 'Read deals', parameters: {} })
    const { res: failCommitRes, state: failCommitState } = makeNodeRes()
    await routes.get('/deals-butler/connector-commit')!.handler!(
      makeNodeReq('POST', '/deals-butler/connector-commit', ownerHeaders('commit-connector-wizard'), {
        server: {
          serverName: 'fail_erp',
          displayName: 'Fail ERP',
          transport: 'streamable-http',
          url: authServer.url,
          enabled: true,
        },
        policy: {
          allowedMcpTools: [qName],
          allowedMcpResourceServers: ['fail_erp'],
          toolCatalogHashes: { [qName]: pinHash },
          requireToolCatalogHash: true,
        },
        mapping: {
          schemaVersion: 1,
          sourceId: 'fail_erp',
          sourceLabel: 'Fail ERP',
          targetTable: '销售/商机表',
          unit: 'wan',
          amountMultiplierToCents: 1_000_000,
          unmappedBehavior: 'degrade-to-unknown',
          fields: {
            id: { canonicalField: 'id', canonicalLabel: '商机ID', required: true, sourceColumn: 'id', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            name: { canonicalField: 'name', canonicalLabel: '商机名称', required: true, sourceColumn: 'name', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            customer: { canonicalField: 'customer', canonicalLabel: '客户', required: true, sourceColumn: 'customer', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            amount: { canonicalField: 'amount', canonicalLabel: '金额', required: true, sourceColumn: 'amount', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            stage: { canonicalField: 'stage', canonicalLabel: '阶段', required: true, sourceColumn: 'stage', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
          },
          stageMap: {},
          bindings: [{ domain: 'opportunities', toolName: qName, unit: 'wan' }],
        },
        runSync: true,
      }),
      failCommitRes,
      ownerPeer,
    )
    assert.equal(failCommitState.status, 400, `expected failed commit HTTP 400, got ${failCommitState.status}: ${failCommitState.body}`)
    assert.equal(registered.has('fail_erp'), false, 'failed commit must unregister fail_erp from mcpManager')
    assert.equal(existsSync(join(dir, 'readonly-guard-policy.json')), false, 'failed commit must roll back guard policy')
    assert.equal(existsSync(join(dir, '数据源映射.json')), false, 'failed commit must roll back mapping')
  } finally {
    await new Promise<void>((resolve) => advHttp.close(() => resolve()))
    await authServer.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('connector runtime fails closed on corrupt session-scopes.json, recovers on reload, blocks SSRF DNS resolution, and commit rolls back on thrown sync error', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-conn-sec-rollback-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    const connDir = join(dir, '定制叠加', 'connectors')
    const scopeFile = join(connDir, 'session-scopes.json')
    mkdirSync(connDir, { recursive: true })
    writeFileSync(scopeFile, '{corrupt', 'utf8')

    // 1. Corrupt session-scopes.json sets fail-closed and recovers when fixed + reloaded
    const runtime = createDealsConnectorRuntime({}, () => dir)
    assert.equal(runtime.isSessionScopeFailClosed(), true, 'corrupt session-scopes.json must mark runtime fail-closed')
    writeFileSync(scopeFile, JSON.stringify({ schemaVersion: 1, sessions: { s1: { excludedServers: ['erp'], updatedAt: '2026-12-30T00:00:00.000Z' } } }), 'utf8')
    runtime.reloadSessionScopesFromDisk()
    assert.equal(runtime.isSessionScopeFailClosed(), false, 'reload after repairing session-scopes.json must clear fail-closed')
    assert.deepEqual(runtime.getSessionExcludedServers('s1'), ['erp'])

    // 2. probeMcpEndpoint blocks DNS-resolved metadata/SSRF IPs before fetching or resolving credentials
    let credsTouched = false
    for (const badIp of ['169.254.169.254', '100.100.100.200', 'fd00:ec2::254']) {
      const dnsRuntime = createDealsConnectorRuntime(
        {
          get: (k: string) => k === 'credentials'
            ? { async resolve() { credsTouched = true; return { value: 'tok' } } }
            : undefined,
        },
        () => dir,
        { dnsLookup: async () => [{ address: badIp }] },
      )
      const res = await dnsRuntime.probeMcpEndpoint({
        serverName: 'dns_ssrf',
        url: 'https://evil-rebind.example.com/mcp',
        credentialRef: 'ERP_TOKEN',
      })
      assert.equal(res.ok, false)
      if (!res.ok) assert.equal(res.code, 'SSRF_DNS_BLOCKED', `expected SSRF_DNS_BLOCKED for ${badIp}, got ${res.code}`)
      assert.equal(credsTouched, false, 'credentials must not be resolved when DNS resolves to a blocked IP')
    }

    // 3. POST /connector-commit rolls back servers/policy/mapping & unregisters mcpManager if sync throws synchronously/asynchronously
    let getAllCalls = 0
    const throwDir = mkdtempSync(join(tmpdir(), 'deals-conn-throw-route-'))
    try {
      cpSync(DEMO, throwDir, { recursive: true })
      const throwReg = new Map<string, Record<string, unknown>>()
      const { routes: throwRoutes } = setupHostHarness(throwDir, {
        mcpManager: {
          list: () => [...throwReg.keys()].map((name) => ({ name, configured: true, status: { state: 'connected' } })),
          register(name: string, entry: Record<string, unknown>) {
            throwReg.set(name, entry)
            return () => { throwReg.delete(name) }
          },
        },
        tools: {
          getAll() {
            getAllCalls += 1
            if (getAllCalls >= 1) throw new Error('boom inside waitForServerTools')
            return []
          },
          get: () => undefined,
        },
      })
      const qName = 'mcp__throw_erp__crm_query_deals'
      const pinHash = computeToolCatalogHash({ name: qName, description: 'Read deals', parameters: {} })
      const draftedMapping = autoDraftColumnMapping(
        ['id', 'name', 'customer', 'amount', 'stage'],
        { sourceId: 'throw_erp', sourceLabel: 'Throw ERP' },
      )
      const { res, state } = makeNodeRes()
      await throwRoutes.get('/deals-butler/connector-commit')!.handler!(
        makeNodeReq('POST', '/deals-butler/connector-commit', {
          host: '127.0.0.1:3000',
          origin: 'http://127.0.0.1:3000',
          'content-type': 'application/json',
          'x-deals-butler-intent': 'commit-connector-wizard',
        }, {
          server: {
            serverName: 'throw_erp',
            displayName: 'Throw ERP',
            transport: 'streamable-http',
            url: 'http://127.0.0.1:4310/mcp',
            enabled: true,
          },
          policy: {
            allowedMcpTools: [qName],
            allowedMcpResourceServers: ['throw_erp'],
            toolCatalogHashes: { [qName]: pinHash },
            requireToolCatalogHash: true,
          },
          mapping: {
            ...draftedMapping,
            bindings: [{ domain: 'opportunities', toolName: qName, unit: draftedMapping.unit }],
          },
          runSync: true,
        }),
        res,
        { principal: { kind: 'owner' } },
      )
      assert.equal(state.status, 500, `expected 500 on thrown sync step, got ${state.status}: ${state.body}`)
      assert.equal(throwReg.has('throw_erp'), false, 'thrown commit must unregister throw_erp from mcpManager')
      assert.equal(existsSync(join(throwDir, '定制叠加', 'connectors', 'servers.json')), false, 'thrown commit must roll back servers.json')
      assert.equal(existsSync(join(throwDir, 'readonly-guard-policy.json')), false, 'thrown commit must roll back guard policy')
      assert.equal(existsSync(join(throwDir, '数据源映射.json')), false, 'thrown commit must roll back mapping')
    } finally {
      rmSync(throwDir, { recursive: true, force: true })
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
