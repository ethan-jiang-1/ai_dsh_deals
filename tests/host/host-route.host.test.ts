import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import { apply, resolveDataDir, EVIDENCE_PATH, OVERRIDE_SAVE_PATH, OVERRIDE_RESET_PATH } from '../../packages/dsh-deals-butler/src/host/index.ts'
import { DEALS_ACTION_CARD_VERBS } from '../../packages/dsh-deals-butler/src/engine/action-card-contract.ts'
import { registerTools } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function captureRoutes(config = {}) {
  const routes = new Map()
  const ctx = {
    effect(fn: any) {
      fn()
    },
    webServer: {
      register(value: any) {
        routes.set(value.path, value)
        return () => {}
      },
    },
  }
  apply(ctx, config)
  return routes
}

function captureRoute(config = {}) {
  return captureRoutes(config).get('/deals-butler/snapshot')
}

function collectEvidence(value: any, found: any[] = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectEvidence(item, found)
    return found
  }
  if (value === null || typeof value !== 'object') return found
  if (typeof value.kind === 'string' && typeof value.file === 'string'
    && typeof value.excerpt === 'string' && typeof value.verified === 'boolean') {
    found.push((value as any))
  }
  for (const child of Object.values(value)) collectEvidence(child, found)
  return found
}

function evidenceOfKind(payload: any, kind: any) {
  return collectEvidence(payload).find((item) => (item as any).kind === kind && !(item as any).excerpt.endsWith('…'))
}

test('Host route is an owner-only exact read-only resource that returns the three-question snapshot', async () => {
  const route = captureRoute({ dataDir: DEMO })
  assert.equal(route.kind, 'exact')
  assert.equal(route.path, '/deals-butler/snapshot')
  assert.equal(route.auth, 'required')
  assert.equal(typeof route.resource, 'function')

  const owner = { principal: { kind: 'owner' } }
  const response = await route.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /application\/json/)
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(payload.overview.figures.gapCents, 850000000)
  assert.equal(payload.health.attention.length, 4)
  assert.equal(payload.quotes.quotes[0].verdict, '不能接')

  const forbidden = await route.resource(new Request('http://localhost/deals-butler/snapshot'), { principal: { kind: 'user' } })
  assert.equal(forbidden.status, 403)

  const badDate = await route.resource(new Request('http://localhost/deals-butler/snapshot?asOf=not-a-date'), owner)
  assert.equal(badDate.status, 400)
  assert.equal((await badDate.json()).code, 'INVALID_AS_OF')
})

test('Host route reports a missing configured data directory without crashing', async () => {
  const route = captureRoute({ dataDir: fileURLToPath(new URL('./does-not-exist/', import.meta.url)) })
  const response = await route.resource(new Request('http://localhost/deals-butler/snapshot'), { principal: { kind: 'owner' } })
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.equal(payload.ok, false)
  assert.equal(payload.code, 'DATA_DIR_NOT_FOUND')
})

test('resolveDataDir honors an explicit config path before the demo fallback', () => {
  assert.equal(resolveDataDir({ dataDir: DEMO }), DEMO.replace(/\/$/, ''))
})

test('Host route exposes demo only from an explicit config or environment fact', async () => {
  const owner = { principal: { kind: 'owner' } }
  const previous = process.env.DEALS_DEMO
  try {
    delete process.env.DEALS_DEMO
    const withoutFact = captureRoute({ dataDir: DEMO })
    const plain = await (await withoutFact.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)).json()
    assert.equal(plain.demo, false)

    const withConfig = captureRoute({ dataDir: DEMO, demo: true })
    const configured = await (await withConfig.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)).json()
    assert.equal(configured.demo, true)

    process.env.DEALS_DEMO = '1'
    const withEnv = captureRoute({ dataDir: DEMO })
    const fromEnv = await (await withEnv.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)).json()
    assert.equal(fromEnv.demo, true)
  } finally {
    if (previous === undefined) delete process.env.DEALS_DEMO
    else process.env.DEALS_DEMO = previous
  }
})

test('Host evidence route serves document, table and snapshot evidence by opaque id only', async () => {
  const routes = captureRoutes({ dataDir: DEMO })
  const snapshotRoute = routes.get('/deals-butler/snapshot')
  const evidenceRoute = routes.get('/deals-butler/evidence')
  assert.ok(evidenceRoute, 'missing /deals-butler/evidence')
  assert.equal(evidenceRoute.kind, 'exact')
  assert.equal(evidenceRoute.auth, 'required')
  const owner = { principal: { kind: 'owner' } }
  const snapshot = await (await snapshotRoute.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)).json()
  const document = evidenceOfKind(snapshot, 'document')
  const table = evidenceOfKind(snapshot, 'table')
  const snapshotEntry = evidenceOfKind(snapshot, 'snapshot')
  assert.ok((document as any)?.evidenceId, 'document evidence needs an opaque id')
  assert.ok((table as any)?.evidenceId, 'table evidence needs an opaque id')
  assert.ok((snapshotEntry as any)?.evidenceId, 'snapshot evidence needs an opaque id')

  const documentResponse = await evidenceRoute.resource(new Request(`http://localhost/deals-butler/evidence?id=${(document as any).evidenceId}&asOf=2026-12-17`), owner)
  assert.equal(documentResponse.status, 200)
  const documentPayload = await documentResponse.json()
  assert.equal(documentPayload.ok, true)
  assert.equal(documentPayload.kind, 'document')
  assert.match(documentPayload.text, new RegExp((document as any).excerpt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.ok(Number.isInteger(documentPayload.highlight?.start))
  assert.equal(documentPayload.text.slice(documentPayload.highlight.start, documentPayload.highlight.end), (document as any).excerpt)

  const tableResponse = await evidenceRoute.resource(new Request(`http://localhost/deals-butler/evidence?id=${(table as any).evidenceId}&asOf=2026-12-17`), owner)
  assert.equal(tableResponse.status, 200)
  const tablePayload = await tableResponse.json()
  assert.equal(tablePayload.ok, true)
  assert.equal(tablePayload.kind, 'table')
  assert.ok(tablePayload.row.headers.length > 0)
  assert.equal(tablePayload.row.values.length, tablePayload.row.headers.length)

  const snapshotResponse = await evidenceRoute.resource(new Request(`http://localhost/deals-butler/evidence?id=${(snapshotEntry as any).evidenceId}&asOf=2026-12-17`), owner)
  assert.equal(snapshotResponse.status, 200)
  const snapshotPayload = await snapshotResponse.json()
  assert.equal(snapshotPayload.ok, true)
  assert.equal(snapshotPayload.kind, 'snapshot')
  assert.match(snapshotPayload.text, /amountCents/)

  assert.equal((await evidenceRoute.resource(new Request(`http://localhost/deals-butler/evidence?id=${(document as any).evidenceId}&asOf=2026-12-17`), { principal: { kind: 'user' } })).status, 403)
  assert.equal((await evidenceRoute.resource(new Request('http://localhost/deals-butler/evidence'), owner)).status, 400)
  assert.equal((await evidenceRoute.resource(new Request('http://localhost/deals-butler/evidence?id=not-an-id'), owner)).status, 400)
  assert.equal((await evidenceRoute.resource(new Request('http://localhost/deals-butler/evidence?id=ev_00000000000000000000'), owner)).status, 404)
})

test('Host evidence route reports an unavailable source without pretending success', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-evidence-missing-'))
  const data = join(root, '生意管家')
  cpSync(DEMO, data, { recursive: true })
  try {
    const routes = captureRoutes({ dataDir: data })
    const owner = { principal: { kind: 'owner' } }
    const snapshot = await (await routes.get('/deals-butler/snapshot').resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)).json()
    const document = evidenceOfKind(snapshot, 'document')
    assert.ok((document as any)?.evidenceId)
    rmSync(join(data, (document as any).file))
    const response = await routes.get('/deals-butler/evidence').resource(new Request(`http://localhost/deals-butler/evidence?id=${(document as any).evidenceId}&asOf=2026-12-17`), owner)
    assert.equal(response.status, 404)
    const payload = await response.json()
    assert.equal(payload.ok, false)
    assert.equal(payload.code, 'EVIDENCE_SOURCE_UNAVAILABLE')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Host snapshot route reports hybridSources safely (valid, malformed JSON, and symlink escape)', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-hybrid-host-'))
  const outside = mkdtempSync(join(tmpdir(), 'deals-hybrid-out-'))
  const data = join(root, '生意管家')
  cpSync(DEMO, data, { recursive: true })
  const owner = { principal: { kind: 'owner' } }
  try {
    const { autoDraftColumnMapping, serializeMappingJson } = await import('../../packages/dsh-deals-butler/src/engine/connector-mapping.ts')
    const validMapping = serializeMappingJson(autoDraftColumnMapping(['项目编号', '金额（万元）'], { sourceId: 'crm', sourceLabel: 'CRM' }))
    writeFileSync(join(data, '数据源映射.json'), validMapping, 'utf8')
    writeFileSync(join(data, 'readonly-guard-policy.json'), JSON.stringify({ allowedMcpTools: ['mcp__crm__query_deals'] }), 'utf8')
    const route = captureRoute({ dataDir: data })
    const p1 = await (await route.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)).json()
    assert.equal(p1.hybridSources.configured, true)
    assert.equal(p1.hybridSources.hasMapping, true)
    assert.equal(p1.hybridSources.mappingUnit, 'wan')
    assert.equal(p1.hybridSources.hasGuardPolicy, true)
    assert.equal(p1.hybridSources.allowlistedMcpCount, 1)

    // Malformed or non-object JSON does not crash snapshot or report hasGuardPolicy=true
    writeFileSync(join(data, '数据源映射.json'), '{broken', 'utf8')
    writeFileSync(join(data, 'readonly-guard-policy.json'), '[]', 'utf8')
    const p2 = await (await route.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)).json()
    assert.equal(p2.ok, true)
    assert.equal(p2.hybridSources.hasMapping, false)
    assert.equal(p2.hybridSources.hasGuardPolicy, false)

    // Symlink escape is refused cleanly
    rmSync(join(data, 'readonly-guard-policy.json'))
    writeFileSync(join(outside, 'pol.json'), JSON.stringify({ allowedMcpTools: ['mcp__crm__query_deals', 'mcp__crm__get_stage'] }), 'utf8')
    symlinkSync(join(outside, 'pol.json'), join(data, 'readonly-guard-policy.json'))
    const p3 = await (await route.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)).json()
    assert.equal(p3.ok, true)
    assert.equal(p3.hybridSources.hasGuardPolicy, false)
    assert.equal(p3.hybridSources.allowlistedMcpCount, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

test('deals_analyze_deal verified evidence opens through the host evidence route (BUG-095)', async () => {
  const registered = new Map<string, any>()
  const workspace = fileURLToPath(new URL('../../deals-workspace/', import.meta.url))
  registerTools({
    workingDirectory: { get: () => workspace, ensure: async () => workspace },
    tools: { guard() {}, register(tool: any) { registered.set(tool.name, tool); return () => {} } },
  } as any, { dataDir: DEMO })
  const analyze = registered.get('deals_analyze_deal')
  const args = {
    asOf: '2026-12-21', dealId: 'DEAL-EV-ROUTE', title: '证据路由守卫', customer: '测试',
    archetypeId: 'general-fallback',
    generalFallback: {
      grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
      knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
      knownFundingDays: 30, annualCapitalRateBps: 600,
      floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
    },
    evidence: [{ file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 1 段', excerpt: '江北机场' }],
    unknowns: [],
  }
  const value = await analyze.execute(args, { agent: {}, callId: 'call_ev_route', signal: new AbortController().signal })
  const meta = analyze.output.presentationMeta(args, value)
  assert.equal(meta.evidenceRouteCompatible, true)
  assert.equal(meta.evidenceRefs.length, 1)
  assert.equal(meta.evidenceRefs[0].verified, true)
  const routes = captureRoutes({ dataDir: DEMO, demo: true })
  const route = routes.get(EVIDENCE_PATH)
  assert.ok(route)
  const resp = await route.resource(
    new Request(`http://localhost${EVIDENCE_PATH}?id=${meta.evidenceRefs[0].evidenceId}&asOf=2026-12-21`),
    { principal: { kind: 'owner' } },
  )
  assert.equal(resp.status, 200, `analyze evidence route returned ${resp.status}`)
  const body = await resp.json()
  assert.equal(body.ok, true)
  assert.match(String(body.text ?? ''), /江北机场/)
})

function makeFakePostReq(opts: {
  method?: string
  headers?: Record<string, string>
  body?: string
}) {
  const buf = Buffer.from(opts.body ?? '{}', 'utf8')
  const stream = Readable.from([buf]) as Readable & { method: string; headers: Record<string, string> }
  stream.method = opts.method ?? 'POST'
  stream.headers = {
    host: '127.0.0.1:4123',
    origin: 'http://127.0.0.1:4123',
    'sec-fetch-site': 'same-origin',
    'content-type': 'application/json',
    ...opts.headers,
  }
  return stream
}

function makeFakeRes() {
  let statusCode = 200
  let headers: Record<string, string> = {}
  let body = ''
  return {
    writeHead(status: number, hdrs: Record<string, string> = {}) {
      statusCode = status
      headers = hdrs
    },
    end(chunk = '') {
      body += String(chunk)
    },
    get status() { return statusCode },
    get headers() { return headers },
    json() { return JSON.parse(body) as Record<string, unknown> },
  }
}

test('Wave 2: owner-only same-origin POST override save/reset routes enforce auth, CSRF, size cap, invariant lock, and zero AI tool exposure', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-host-ov-'))
  const dataDir = join(root, '生意管家')
  cpSync(DEMO, dataDir, { recursive: true })
  try {
    const routes = captureRoutes({ dataDir })
    const saveRoute = routes.get(OVERRIDE_SAVE_PATH)
    const resetRoute = routes.get(OVERRIDE_RESET_PATH)
    assert.ok(saveRoute && typeof saveRoute.handler === 'function', 'POST save route must register as WebRoute handler')
    assert.ok(resetRoute && typeof resetRoute.handler === 'function', 'POST reset route must register as WebRoute handler')
    const owner = { principal: { kind: 'owner' } }

    // Non-owner forbidden
    const rUser = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({ headers: { 'x-deals-butler-intent': 'save-archetype-override' } }), rUser, { principal: { kind: 'user' } })
    assert.equal(rUser.status, 403)

    // Non-POST rejected
    const rGet = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({ method: 'GET', headers: { 'x-deals-butler-intent': 'save-archetype-override' } }), rGet, owner)
    assert.equal(rGet.status, 405)
    assert.equal(rGet.headers.allow, 'POST', 'BUG-473: RFC 9110 requires an Allow header on 405')

    const rResetGet = makeFakeRes()
    await resetRoute.handler(makeFakePostReq({ method: 'GET' }), rResetGet, owner)
    assert.equal(rResetGet.status, 405)
    assert.equal(rResetGet.headers.allow, 'POST', 'BUG-473: reset route must also return Allow on 405')

    // Missing CSRF intent rejected
    const rNoIntent = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({}), rNoIntent, owner)
    assert.equal(rNoIntent.status, 403)

    // Cross-site rejected
    const rCrossSite = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({ headers: { 'x-deals-butler-intent': 'save-archetype-override', 'sec-fetch-site': 'cross-site' } }), rCrossSite, owner)
    assert.equal(rCrossSite.status, 403)

    // Mismatched Origin rejected
    const rBadOrigin = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({ headers: { 'x-deals-butler-intent': 'save-archetype-override', origin: 'https://evil.example' } }), rBadOrigin, owner)
    assert.equal(rBadOrigin.status, 403)

    // Missing BOTH Origin and Sec-Fetch-Site rejected (P2-14)
    const rNoOrigin = makeFakeRes()
    const noOrigReq = makeFakePostReq({ headers: { 'x-deals-butler-intent': 'save-archetype-override' } })
    delete noOrigReq.headers.origin
    delete noOrigReq.headers['sec-fetch-site']
    await saveRoute.handler(noOrigReq, rNoOrigin, owner)
    assert.equal(rNoOrigin.status, 403)

    // Non-JSON content type rejected
    const rBadCt = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({ headers: { 'x-deals-butler-intent': 'save-archetype-override', 'content-type': 'text/plain' } }), rBadCt, owner)
    assert.equal(rBadCt.status, 415)

    // BUG-344: content-type must be application/json as the media type (not a substring of another type)
    const rSneakyCt = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({ headers: { 'x-deals-butler-intent': 'save-archetype-override', 'content-type': 'text/plain; x=application/json' } }), rSneakyCt, owner)
    assert.equal(rSneakyCt.status, 415)
    // BUG-344 复核: DSH supports HTTPS reverse proxies whose backend transport is http; same-authority
    // means host only, so an https Origin with the same host must NOT be rejected by the origin fence.
    const rHttpsOrigin = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({ headers: { 'x-deals-butler-intent': 'save-archetype-override', origin: 'https://127.0.0.1:4123' } }), rHttpsOrigin, owner)
    assert.equal(rHttpsOrigin.status, 400)
    assert.equal(rHttpsOrigin.json().code, 'UNKNOWN_ARCHETYPE')

    // Oversize body > 64 KiB rejected and closes keep-alive socket (P2-14)
    const rBig = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({ headers: { 'x-deals-butler-intent': 'save-archetype-override' }, body: 'x'.repeat(70_000) }), rBig, owner)
    assert.equal(rBig.status, 413)
    assert.equal(rBig.headers.connection, 'close')

    // Symlinked target file surfaces HTTP 403 SYMLINK_REJECTED, not 500 (P2-10)
    const symOutside = mkdtempSync(join(tmpdir(), 'deals-host-sym-'))
    try {
      const symTarget = join(symOutside, 'target.json')
      writeFileSync(symTarget, '{}')
      const tmOvDir = join(dataDir, '定制叠加', 'archetypes', '04-time-material')
      mkdirSync(tmOvDir, { recursive: true })
      symlinkSync(symTarget, join(tmOvDir, 'economics.override.json'))
      const rSym = makeFakeRes()
      await saveRoute.handler(makeFakePostReq({
        headers: { 'x-deals-butler-intent': 'save-archetype-override' },
        body: JSON.stringify({ archetypeId: 'time-material', economics: { thresholds: { floorMarginBps: 1500 } } }),
      }), rSym, owner)
      assert.equal(rSym.status, 403)
      assert.equal(rSym.json().code, 'SYMLINK_REJECTED')
    } finally {
      rmSync(symOutside, { recursive: true, force: true })
    }

    // Invariant lock relaxation rejected server-side
    const rInv = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({
      headers: { 'x-deals-butler-intent': 'save-archetype-override' },
      body: JSON.stringify({
        archetypeId: 'trade-epc',
        workflows: {
          workflowOverrides: {
            'wf-trade-compliance-cashflow-audit': {
              stepOverrides: {
                'evidence-collect': { checkOverrides: { 'epc-ev-exit-rebate-verified': { enabled: false } } },
              },
            },
          },
        },
      }),
    }), rInv, owner)
    assert.equal(rInv.status, 400)

    // Valid owner save succeeds and returns fresh archetypes projection
    const rOk = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({
      headers: { 'x-deals-butler-intent': 'save-archetype-override' },
      body: JSON.stringify({
        archetypeId: 'milestone-mfg',
        economics: { thresholds: { floorMarginBps: 1900 } },
      }),
    }), rOk, owner)
    assert.equal(rOk.status, 200)
    const okJson = rOk.json()
    assert.equal(okJson.ok, true)
    assert.match(String(okJson.ledgerSignature ?? ''), /^[0-9a-f]{16}$/)
    const archs = okJson.archetypes as { blueprints: Array<{ id: string; thresholds: Record<string, number>; overrideHistory?: { canUndo: boolean } }> }
    const mfg = archs.blueprints.find((b) => b.id === 'milestone-mfg')!
    assert.equal(mfg.thresholds.floorMarginBps, 1900)
    assert.equal(mfg.overrideHistory?.canUndo, true)

    // Valid owner reset succeeds
    const rReset = makeFakeRes()
    await resetRoute.handler(makeFakePostReq({
      headers: { 'x-deals-butler-intent': 'reset-archetype-override' },
      body: JSON.stringify({ archetypeId: 'milestone-mfg', mode: 'reset' }),
    }), rReset, owner)
    assert.equal(rReset.status, 200)
    const resetArchs = rReset.json().archetypes as { blueprints: Array<{ id: string; thresholds: Record<string, number> }> }
    assert.equal(resetArchs.blueprints.find((b) => b.id === 'milestone-mfg')!.thresholds.floorMarginBps, 1500)

    // Verify AI/LLM deals-tools still exposes ZERO override-write tools
    const toolNames: string[] = []
    registerTools({
      workingDirectory: { get: () => root, ensure: async () => root },
      tools: { guard() {}, register(tool: { name: string }) { toolNames.push(tool.name); return () => {} } },
    } as any, { dataDir })
    assert.equal(toolNames.some((n) => /override|save_rule|write_rule|charter/i.test(n)), false, `unexpected AI write tool: ${toolNames.join(',')}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})


test('BUG-471: GET snapshot and evidence reject ambiguous duplicate query parameters instead of first-value-wins', async () => {
  const routes = captureRoutes({ dataDir: DEMO })
  const owner = { principal: { kind: 'owner' } }
  const snapshot = routes.get('/deals-butler/snapshot')!
  const evidence = routes.get(EVIDENCE_PATH)!
  for (const query of ['asOf=2026-12-17&asOf=bogus', 'quarter=2026Q4&quarter=2026Q3']) {
    const res = await snapshot.resource(new Request(`http://localhost/deals-butler/snapshot?${query}`), owner)
    assert.equal(res.status, 400, `duplicate snapshot query must be 400: ${query}`)
    assert.equal((await res.json()).code, 'DUPLICATE_QUERY_PARAM')
  }
  for (const query of [
    'id=ev_aaaaaaaaaaaaaaaaaaaa&id=ev_bbbbbbbbbbbbbbbbbbbb&asOf=2026-12-17',
    'id=ev_aaaaaaaaaaaaaaaaaaaa&asOf=2026-12-17&asOf=bogus',
    'id=ev_aaaaaaaaaaaaaaaaaaaa&asOf=2026-12-17&scope=session&scope=junk',
  ]) {
    const res = await evidence.resource(new Request(`http://localhost/deals-butler/evidence?${query}`), owner)
    assert.equal(res.status, 400, `duplicate evidence query must be 400: ${query}`)
    assert.equal((await res.json()).code, 'DUPLICATE_QUERY_PARAM')
  }
  const ok = await snapshot.resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), owner)
  assert.equal(ok.status, 200)
})

test('Wave 1B: scope=session evidence resolves O(1) from RAM without buildHomeSnapshot; checkSameOriginPost normalizes case and default ports', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-host-fast-ev-'))
  const dataDir = join(root, '生意管家')
  cpSync(DEMO, dataDir, { recursive: true })
  const workspace = root
  const owner = { principal: { kind: 'owner' } }
  try {
    // Seed a session-scoped evidence entry using deals_analyze_deal
    type RegisteredTool = {
      name: string
      execute: (args: Record<string, unknown>, ctx: Record<string, unknown>) => Promise<Record<string, unknown>>
      output?: { presentationMeta?: (args: Record<string, unknown>, val: Record<string, unknown>) => Record<string, unknown> }
    }
    const registered = new Map<string, RegisteredTool>()
    registerTools({
      workingDirectory: { get: () => workspace, ensure: async () => workspace },
      tools: { guard() {}, register(tool) { registered.set(tool.name, tool); return () => {} } },
    }, { dataDir })
    const analyze = registered.get('deals_analyze_deal')!
    const args: Record<string, unknown> = {
      asOf: '2026-12-21', dealId: 'DEAL-FAST-EV', title: '内存直达', customer: '测试',
      archetypeId: 'general-fallback',
      generalFallback: {
        grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
        knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
        knownFundingDays: 30, annualCapitalRateBps: 600,
        floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
      },
      evidence: [{ file: '原始资料/2026-12-12-江北机场-标前沟通.md', locator: '第 1 段', excerpt: '江北机场' }],
      unknowns: [],
    }
    const value = await analyze.execute(args, { agent: {}, callId: 'call_fast_ev', signal: new AbortController().signal })
    const meta = analyze.output!.presentationMeta!(args, value) as { evidenceRefs: Array<{ evidenceId: string }> }
    const evId = meta.evidenceRefs[0]!.evidenceId

    // Corrupt an unrelated CSV directory (remove 销售/ and replace with unreadable file) so buildHomeSnapshot fails/throws if called.
    rmSync(join(dataDir, '销售'), { recursive: true, force: true })
    writeFileSync(join(dataDir, '销售'), 'not-a-directory', 'utf8')
    const routes = captureRoutes({ dataDir })
    const evidenceRoute = routes.get(EVIDENCE_PATH)!
    const fastRes = await evidenceRoute.resource(
      new Request(`http://localhost${EVIDENCE_PATH}?id=${evId}&scope=session&asOf=2026-12-21`),
      owner,
    )
    assert.equal(fastRes.status, 200, 'scope=session evidence must hit RAM directly without failing on unrelated CSV corruption')
    assert.equal((await fastRes.json()).ok, true)

    // Restore valid dir for override Origin tests
    rmSync(join(dataDir, '销售'))
    cpSync(join(DEMO, '销售'), join(dataDir, '销售'), { recursive: true })
    const saveRoute = routes.get(OVERRIDE_SAVE_PATH)!
    const validBody = JSON.stringify({ archetypeId: 'milestone-mfg', economics: { thresholds: { floorMarginBps: 1800 } } })
    const okUpperHttp = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({
      headers: {
        'x-deals-butler-intent': 'save-archetype-override',
        host: 'LOCALHOST',
        origin: 'http://localhost:80',
      },
      body: validBody,
    }), okUpperHttp, owner)
    assert.equal(okUpperHttp.status, 200, 'http://localhost:80 vs LOCALHOST must be normalized as same-origin')

    const okUpperHttps = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({
      headers: {
        'x-deals-butler-intent': 'save-archetype-override',
        host: 'Example.COM',
        origin: 'https://example.com:443',
      },
      body: validBody,
    }), okUpperHttps, owner)
    assert.equal(okUpperHttps.status, 200, 'https://example.com:443 vs Example.COM must be normalized as same-origin')

    const badPort = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({
      headers: {
        'x-deals-butler-intent': 'save-archetype-override',
        host: 'localhost:80',
        origin: 'http://localhost:8080',
      },
      body: validBody,
    }), badPort, owner)
    assert.equal(badPort.status, 403)
    assert.equal(badPort.json().code, 'ORIGIN_MISMATCH')

    const noOriginNone = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({
      headers: {
        'x-deals-butler-intent': 'save-archetype-override',
        origin: '',
        'sec-fetch-site': 'none',
      },
      body: validBody,
    }), noOriginNone, owner)
    assert.equal(noOriginNone.status, 403)
    assert.equal(noOriginNone.json().code, 'ORIGIN_REQUIRED')

    // Missing Origin must fail closed even when Sec-Fetch-Site claims same-origin.
    const noOriginSameOrigin = makeFakeRes()
    await saveRoute.handler(makeFakePostReq({
      headers: {
        'x-deals-butler-intent': 'save-archetype-override',
        origin: '',
        'sec-fetch-site': 'same-origin',
      },
      body: validBody,
    }), noOriginSameOrigin, owner)
    assert.equal(noOriginSameOrigin.status, 403)
    assert.equal(noOriginSameOrigin.json().code, 'ORIGIN_REQUIRED')

    // Malformed Origin (userinfo/path/query/hash) and malicious Host authority must be rejected.
    for (const badOrigin of [
      'http://user:pass@localhost',
      'http://localhost/evil',
      'http://localhost?x=1',
      'http://localhost#frag',
    ]) {
      const r = makeFakeRes()
      await saveRoute.handler(makeFakePostReq({
        headers: { 'x-deals-butler-intent': 'save-archetype-override', host: 'localhost', origin: badOrigin },
        body: validBody,
      }), r, owner)
      assert.equal(r.status, 403, `expected 403 for bad Origin ${badOrigin}`)
      assert.equal(r.json().code, 'ORIGIN_INVALID')
    }
    for (const badHost of ['user@localhost', 'localhost/path', 'localhost?q=1', 'localhost#h', 'local host']) {
      const r = makeFakeRes()
      await saveRoute.handler(makeFakePostReq({
        headers: { 'x-deals-butler-intent': 'save-archetype-override', host: badHost, origin: 'http://localhost' },
        body: validBody,
      }), r, owner)
      assert.equal(r.status, 403, `expected 403 for bad Host ${badHost}`)
      assert.equal(r.json().code, 'ORIGIN_MISMATCH')
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Wave 2 teeth: actionCards refuses non-deals preset, evidence PDF returns 422, NO_HISTORY is 404, INVALID_QUARTER is 400', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-host-teeth-'))
  const dataDir = join(root, '生意管家')
  cpSync(DEMO, dataDir, { recursive: true })
  const owner = { principal: { kind: 'owner' } }
  try {
    type HostCtx = Parameters<typeof apply>[0]
    type RegisteredRoute = Parameters<HostCtx['webServer']['register']>[0]
    type ActionCardService = NonNullable<HostCtx['actionCards']>
    type ActionCardSpec = Parameters<ActionCardService['register']>[0]
    type ActionCardAgent = Parameters<ActionCardSpec['act']>[0]
    type ActionCardProposal = Parameters<ActionCardSpec['act']>[1]
    let capturedCard: ActionCardSpec | undefined
    const recorded: Array<Parameters<ActionCardService['record']>[1]> = []
    const routes = new Map<string, RegisteredRoute>()
    const webServer: HostCtx['webServer'] = {
      register(value) { routes.set(value.path, value); return () => {} },
    }
    const hostCtx: HostCtx = {
      effect(fn) { fn() },
      webServer,
      inject(deps, cb) {
        if (deps.includes('actionCards')) {
          cb({
            effect(fn) { fn() },
            webServer,
            actionCards: {
              register(spec) { capturedCard = spec as ActionCardSpec; return () => {} },
              view() { return { decisions: {} } },
              record(_agent, entry) { recorded.push(entry) },
            },
          })
        }
      },
    }
    apply(hostCtx, { dataDir })
    assert.ok(capturedCard, 'host must register actionCards handler')
    const proposal = {
      cardId: 'card-1',
      details: { kind: 'collect-missing-evidence', archetypeId: 'fixed-delivery', missingItems: ['缺授权书'] },
    } as ActionCardProposal
    const refused = await capturedCard.act(
      { session: { id: 's-other', header: { agentPreset: 'other' } } } as ActionCardAgent,
      proposal,
      DEALS_ACTION_CARD_VERBS.ackChecklist,
    )
    assert.deepEqual(refused, { status: 'refused', reason: 'unavailable' })
    const accepted = await capturedCard.act(
      { session: { id: 's-deals', header: { agentPreset: 'deals' } } } as ActionCardAgent,
      proposal,
      DEALS_ACTION_CARD_VERBS.ackChecklist,
    )
    assert.equal(accepted.status, 'accepted')
    assert.equal(recorded.length, 1)

    // Write a PDF file under 原始资料/ and seed session evidence to hit BOTH fastResult (L646) and result (L683) 422 paths.
    writeFileSync(join(dataDir, '原始资料', 'sample.pdf'), '%PDF-1.4\n', 'utf8')
    type RegisteredTool = {
      name: string
      execute: (args: Record<string, unknown>, ctx: Record<string, unknown>) => Promise<Record<string, unknown>>
      output?: { presentationMeta?: (args: Record<string, unknown>, val: Record<string, unknown>) => Record<string, unknown> }
    }
    const registered = new Map<string, RegisteredTool>()
    registerTools({
      workingDirectory: { get: () => root, ensure: async () => root },
      tools: { guard() {}, register(tool) { registered.set(tool.name, tool); return () => {} } },
    }, { dataDir })
    const analyze = registered.get('deals_analyze_deal')!
    const args: Record<string, unknown> = {
      asOf: '2026-12-21', dealId: 'DEAL-PDF-422', title: 'PDF 证据', customer: '测试',
      archetypeId: 'general-fallback',
      generalFallback: {
        grossRevenueCents: 200_000_000, vatRateBps: 600, surchargeRateBps: 1200,
        knownCosts: [{ label: '基础成本', amountCents: 50_000_000, verified: true }],
        knownFundingDays: 30, annualCapitalRateBps: 600,
        floorMarginBps: 1000, targetMarginBps: 2000, hasCriticalCostUnknown: false,
      },
      evidence: [{ file: '原始资料/sample.pdf', locator: 'p.1', excerpt: 'x' }],
      unknowns: [],
    }
    const value = await analyze.execute(args, { agent: {}, callId: 'call_pdf_422', signal: new AbortController().signal })
    const meta = analyze.output!.presentationMeta!(args, value) as { evidenceRefs: Array<{ evidenceId: string }> }
    const evId = meta.evidenceRefs[0]!.evidenceId
    const evidenceRoute = routes.get(EVIDENCE_PATH)!
    assert.ok('resource' in evidenceRoute, 'evidence route must expose resource')

    const fastRes = await evidenceRoute.resource(
      new Request(`http://localhost${EVIDENCE_PATH}?id=${evId}&scope=session&asOf=2026-12-21`),
      owner,
    )
    assert.equal(fastRes.status, 422, 'session fast-path PDF evidence must return 422')
    assert.equal((await fastRes.json()).code, 'EVIDENCE_KIND_UNSUPPORTED')

    const fullRes = await evidenceRoute.resource(
      new Request(`http://localhost${EVIDENCE_PATH}?id=${evId}&asOf=2026-12-21`),
      owner,
    )
    assert.equal(fullRes.status, 422, 'full snapshot PDF evidence fallback must return 422')
    assert.equal((await fullRes.json()).code, 'EVIDENCE_KIND_UNSUPPORTED')

    // Clean directory rollback returns 404 NO_HISTORY.
    const resetRoute = routes.get(OVERRIDE_RESET_PATH)!
    assert.ok('handler' in resetRoute, 'reset route must expose handler')
    const noHistoryRes = makeFakeRes()
    await resetRoute.handler(
      makeFakePostReq({
        headers: { 'x-deals-butler-intent': 'reset-archetype-override' },
        body: JSON.stringify({ archetypeId: 'milestone-mfg', mode: 'undo' }),
      }) as unknown as Parameters<typeof resetRoute.handler>[0],
      noHistoryRes as unknown as Parameters<typeof resetRoute.handler>[1],
      owner,
    )
    assert.equal(noHistoryRes.status, 404)
    assert.equal(noHistoryRes.json().code, 'NO_HISTORY')

    // Invalid quarter returns 400 INVALID_QUARTER.
    const snapRoute = routes.get('/deals-butler/snapshot')!
    assert.ok('resource' in snapRoute, 'snapshot route must expose resource')
    const badQuarter = await snapRoute.resource(
      new Request('http://localhost/deals-butler/snapshot?quarter=not-a-quarter'),
      owner,
    )
    assert.equal(badQuarter.status, 400)
    assert.equal((await badQuarter.json()).code, 'INVALID_QUARTER')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
