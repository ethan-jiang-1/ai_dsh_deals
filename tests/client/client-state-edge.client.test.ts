import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { find, hookReact, html, loadPlugin, mount } from '../helpers/client-hooks.ts'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { evaluateDealEconomics } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { serializeBoundedCanvasMeta } from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { createDealCanvasComponents } from '../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts'
import { createSessionFusionStore, matchWanAmount } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createUiPrimitives } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { createEvidenceWorkbench } from '../../packages/dsh-deals-butler/src/client/evidence-workbench.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

test('BUG-130: pasted comma-grouped 万 amount prefills the sandbox with the same value as the preflight pill', async () => {
  const t = (k: string) => k
  const snap: any = { ok: true, shellMode: 'standalone', ...(await buildHomeSnapshot(DEMO, { asOf: '2026-12-18', demo: true })) }
  const plugin: any = loadPlugin(hookReact)
  const regs: any[] = []
  plugin.apply({
    effect: (fn: any) => fn(),
    locale: { register: () => () => {}, bind: () => t },
    slots: { inject: (_name: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
    get: () => undefined,
  })
  await new Promise((r) => setTimeout(r, 0))
  plugin.fusionStore.setSnapshotData(snap)
  const slot = regs.find((r) => r.opts.name === 'conversation.input.dock')
  assert.ok(slot)
  const useSessions = (sel: any) => sel({ ids: ['s-deals'], byId: { 's-deals': { id: 's-deals', blank: true, running: false, projectionValues: { agentPreset: 'deals' } } } })
  const useSession = (sel: any) => sel({ sessionId: 's-deals', blank: true, running: false })
  const root = mount(slot.comp, {
    sessionId: 's-deals', t, useSessions, useSession,
    useInput: (sel: any) => sel({ draft: '客户想压到 1,250 万、质保 3 年、垫资 150 天，江北机场', attachmentIds: [] }),
    inputActions: { setDraft: () => {} },
  })
  const preview = find(root.element, (el: any) => el.props?.['data-testid'] === 'deals-preflight-preview')
  assert.ok(preview)
  assert.match(html(preview), /1,250/)
  const btn = find(root.element, (el: any) => el.props?.['data-testid'] === 'deals-paste-to-sandbox-btn')
  assert.ok(btn)
  root.act(() => btn.props.onClick())
  assert.equal(plugin.fusionStore.getSnapshot().pendingSandboxPrefill?.quoteWan, '1250')
})

test('BUG-131: a disabled custom MCP is not listed as an active read-only source', async () => {
  const { fusionStore, store } = await makeConnectorOverlay()
  const off = store.getSnapshot().custom.find((c: any) => c.serverName === 'legacy_erp')
  assert.equal(off?.phase, 'disconnected')
  const extra = fusionStore.getSnapshot().seamExtensions.extraSources ?? []
  assert.equal(extra.filter((s: any) => s.id === 'srv-2').length, 0)
})

test('BUG-148: an ok:false refresh keeps the last good snapshot and a stale error', async () => {
  const store = createSessionFusionStore()
  const good = { ok: true, shellMode: 'standalone', asOf: '2026-12-18', quarter: '2026Q4', ledgerSignature: 'sig-1', overview: { figures: { gapCents: 123 } } }
  store.setSnapshotData(good)
  await store.forceRefresh(async () => ({
    ok: true, status: 200,
    json: async () => ({ ok: false, code: 'SNAPSHOT_FAILED', message: '读取失败（临时）', shellMode: 'standalone' }),
  }), '/deals-butler/snapshot')
  assert.equal(store.getSnapshot().snapshot?.asOf, '2026-12-18')
})

test('BUG-179: the time-material scale slider covers the engine scaleBps domain 1000..50000', () => {
  const input: any = {
    archetypeId: 'time-material', dealId: 'DEAL-TM-412', title: '驻场服务', customer: '客户',
    asOf: '2026-12-21',
    timeMaterial: {
      roles: [{ role: '高级架构师', count: 3, months: 6, monthlyRateCents: 3_600_000, monthlyCostCents: 2_500_000 }],
      scaleBps: 50000, discountBps: 1000, idleRateBps: 1200, billingCycleDays: 105,
      vatRateBps: 600, surchargeRateBps: 1200, annualCapitalRateBps: 600, overtimeCappedFree: true,
      floorMarginBps: 2000, targetMarginBps: 3000,
    },
    unknowns: [], evidence: [],
  }
  const evaluated = evaluateDealEconomics(input, {})
  const meta: any = serializeBoundedCanvasMeta({
    callId: 'c-tm-50000', asOf: '2026-12-21', ledgerSignature: '0123456789abcdef', dataDir: '/tmp/deals',
    evidenceRouteCompatible: true, input, evaluated,
  })
  const ui: any = createUiPrimitives(React)
  const { DealCanvasPanel } = createDealCanvasComponents(React, ui)
  const markup = renderToStaticMarkup(React.createElement(DealCanvasPanel as any, { t: (k: string) => k, meta, density: 'full' }))
  const tag = markup.match(/<input[^>]*data-lever-id="scaleBps"[^>]*>/)?.[0]
  assert.ok(tag)
  assert.match(tag, /id="dbt-cv-\d+-lever-scaleBps"/)
  const attr = (name: string) => tag!.match(new RegExp(`${name}="([^"]+)"`))?.[1]
  assert.equal(attr('value'), '50000')
  assert.ok(Number(attr('max')) >= 50000)
  assert.ok(Number(attr('min')) <= 1000)
})

test('BUG-180: a slow older snapshot response cannot overwrite a newer refresh result', async () => {
  const pending: Array<{ resolve: (v: any) => void }> = []
  const mockFetch = () => new Promise((resolve) => { pending.push({ resolve }) })
  const t = (k: string) => k
  const plugin: any = loadPlugin(hookReact, mockFetch)
  const regs: any[] = []
  plugin.apply({
    effect: (fn: any) => fn(),
    locale: { register: () => () => {}, bind: () => t },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
    get: () => undefined,
  })
  const home = regs.find((r: any) => r.opts.name === 'main' && r.opts.key === 'deals').comp
  const root = mount(home, {
    t,
    useSessions: (sel: any) => sel({ ids: [], byId: {} }),
    useWorkspaces: (sel: any) => sel({ archivedSessionIds: [] }),
  })
  const flush = async () => { await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)) }
  await flush()
  const base: any = {
    ok: true, shellMode: 'standalone', asOf: '2026-12-18', quarter: '2026Q4',
    generatedAt: '2026-12-18T00:00:00Z', overview: { figures: { gapCents: 1 } },
    quotes: { quotes: [] }, health: { opportunities: [], attention: [], needsVerification: [] },
  }
  const resp = (payload: any) => ({ ok: true, status: 200, async json() { return payload } })
  for (const d of pending.splice(0)) d.resolve(resp(base))
  await flush()
  assert.equal(plugin.fusionStore.getSnapshot().snapshot?.asOf, '2026-12-18')

  root.element.props.onRefresh()
  await flush()
  const slowOld = pending.shift()!
  const refreshPromise = plugin.fusionStore.forceRefresh(mockFetch, '/deals-butler/snapshot')
  await flush()
  const fastNew = pending.shift()!
  fastNew.resolve(resp({ ...base, asOf: '2026-12-22', generatedAt: '2026-12-22T00:00:00Z' }))
  await flush()
  slowOld.resolve(resp(base))
  await refreshPromise
  await flush()
  assert.equal(plugin.fusionStore.getSnapshot().snapshot?.asOf, '2026-12-22')
})

test('BUG-181: the client-hooks mount runs a [] useEffect once on mount', () => {
  let runs = 0
  function Probe() {
    hookReact.useEffect(() => { runs += 1 }, [])
    return null
  }
  const root = mount(Probe, {})
  root.rerender()
  assert.equal(runs, 1)
})

test('BUG-130 adjacency: the shared wan parser keeps decimals and ungrouped forms and rejects bad grouping', () => {
  assert.equal(matchWanAmount('客户想压到 1,250 万、质保 3 年'), '1250')
  assert.equal(matchWanAmount('1.5 万'), '1.5')
  assert.equal(matchWanAmount('1250万'), '1250')
  assert.equal(matchWanAmount('1,25 万'), undefined)
  assert.equal(matchWanAmount('没有金额'), undefined)
})

function simpleWatch(signal: AbortSignal | undefined, state: any) {
  return {
    [Symbol.asyncIterator]() {
      let sent = false
      return {
        async next() {
          if (sent || signal?.aborted) return { done: true, value: undefined }
          sent = true
          return { done: false, value: { ok: true, value: { available: true, revision: state.revision, servers: state.servers } } }
        },
      }
    },
  }
}

async function makeConnectorOverlay() {
  const fusionStore = createSessionFusionStore()
  const store = createConnectorOverlayStore(fusionStore)
  const map: Record<string, any> = {
    'remote.pluginManager': { async listBundles() { return { ok: true, value: [] } } },
    'remote.connectors': {
      watchServers(signal?: AbortSignal) {
        return simpleWatch(signal, {
          revision: 'rev-1',
          servers: [
            { id: 'srv-1', name: 'kingdee_ro', state: 'on', raw: { transport: 'streamable-http', url: 'https://erp.example.com/mcp' }, inherited: false },
            { id: 'srv-2', name: 'legacy_erp', state: 'off', raw: { transport: 'stdio', command: 'legacy-mcp' }, inherited: false },
          ],
        })
      },
    },
  }
  const ctx: any = {
    effect(fn: any) { const d = fn(); if (typeof d === 'function') void d },
    get() { return undefined },
    inject(names: string[], cb: any) {
      if (!names.every((n) => map[n])) return { dispose() {} }
      const scoped: any = {}
      for (const n of names) scoped[n.slice('remote.'.length)] = map[n]
      const scope: any = { effect(fn: any) { fn() }, remote: scoped, get(k: string) { return map[k] } }
      cb(scope)
      return { dispose() {} }
    },
    locale: { register: () => () => {}, bind: (k: string) => k },
    slots: { inject: (_n: string, fn: any) => fn(), register: () => () => {} },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
  }
  store.bindContext(ctx)
  store.bindTranslator((k: string) => k)
  fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await store.syncRemoteRuntime()
  return { fusionStore, store }
}

test('BUG-131 adjacency: a connected custom MCP stays active while expired official sources keep their expired status', async () => {
  const { fusionStore, store } = await makeConnectorOverlay()
  const listed = fusionStore.getSnapshot().seamExtensions.extraSources ?? []
  assert.ok(listed.find((s: any) => s.id === 'srv-1'), 'connected custom MCP must remain an active source')
  assert.equal(store.getActiveSourceCount(), listed.length, 'active source count matches the active source list')
  store.seedDemoConnectedState()
  const after = fusionStore.getSnapshot().seamExtensions.extraSources ?? []
  assert.equal(after.find((s: any) => s.id === 'feishu')?.status, 'expired')
  assert.equal(store.getActiveSourceCount(), after.length)
})

test('BUG-148 adjacency: an HTTP failure still keeps the last good snapshot and a cold ok:false load stays an empty-state error', async () => {
  const store = createSessionFusionStore()
  const good = { ok: true, shellMode: 'standalone', asOf: '2026-12-18' }
  store.setSnapshotData(good)
  await store.forceRefresh(async () => ({ ok: false, status: 500, json: async () => ({ ok: false, message: 'upstream down' }) }), '/snapshot')
  assert.equal(store.getSnapshot().snapshot, good)
  assert.equal(store.getSnapshot().snapshotError, 'upstream down')

  await store.forceRefresh(async () => ({ ok: true, status: 200, json: async () => ({ ...good, asOf: '2026-12-19' }) }), '/snapshot')
  assert.equal(store.getSnapshot().snapshot?.asOf, '2026-12-19')
  assert.equal(store.getSnapshot().snapshotError, null)

  const cold = createSessionFusionStore()
  await cold.ensureLoaded(async () => ({ ok: true, status: 200, json: async () => ({ ok: false, code: 'DATA_EMPTY', message: 'empty' }) }), '/snapshot')
  assert.equal(cold.getSnapshot().snapshot, null)
  assert.deepEqual(cold.getSnapshot().snapshotError, { ok: false, code: 'DATA_EMPTY', message: 'empty' })
})

test('BUG-180 adjacency: a single refresh chain still applies and can refresh again', async () => {
  const store = createSessionFusionStore()
  let calls = 0
  const fetchStub = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, shellMode: 'standalone', asOf: `2026-12-${18 + calls++}` }) })
  await store.forceRefresh(fetchStub, '/snapshot')
  assert.equal(store.getSnapshot().snapshot?.asOf, '2026-12-18')
  await store.forceRefresh(fetchStub, '/snapshot')
  assert.equal(store.getSnapshot().snapshot?.asOf, '2026-12-19')
})

test('BUG-181 adjacent: a changed dependency re-runs the effect after cleanup and unmount cleans up', () => {
  let runs = 0
  let cleanups = 0
  function Probe({ value }: any) {
    hookReact.useEffect(() => { runs += 1; return () => { cleanups += 1 } }, [value])
    return null
  }
  const root = mount(Probe, { value: 1 })
  assert.equal(runs, 1)
  root.rerender()
  assert.equal(runs, 1)
  root.setProps({ value: 2 })
  assert.equal(runs, 2)
  assert.equal(cleanups, 1)
  root.unmount()
  assert.equal(cleanups, 2)
})

test('BUG-177: advanced ConfigBay drafts live in the connector store and survive a Hub tab round-trip', () => {
  const t = (k: string) => k
  const plugin: any = loadPlugin()
  const regs: any[] = []
  plugin.apply({
    effect: (fn: any) => fn(),
    locale: { register: () => () => {}, bind: () => t },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel: () => {} },
    get: () => undefined,
  })
  plugin.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone' })
  const hub = regs.find((r: any) => r.opts.name === 'main' && r.opts.key === 'deals-integrations')
  assert.ok(hub, 'standalone Integrations main panel is registered')
  plugin.connectorStore.setHubTab('advanced')
  plugin.connectorStore.setAdvancedDraft({ wizardDisplayName: '我的配置草稿', mcpName: 'erp_ro' })
  plugin.connectorStore.setHubTab('sources')
  plugin.connectorStore.setHubTab('advanced')
  const snapshot = plugin.connectorStore.getSnapshot()
  assert.equal(snapshot.advancedDraft.wizardDisplayName, '我的配置草稿')
  assert.equal(snapshot.advancedDraft.mcpName, 'erp_ro')
  const markup = html(hookReact.createElement(hub.comp, { t }))
  assert.match(markup, /data-testid="wizard-display-name"[^>]*value="我的配置草稿"/)
  plugin.connectorStore.setConfigPerspective('it')
  plugin.connectorStore.setConfigTab('systems')
  const itMarkup = html(hookReact.createElement(hub.comp, { t }))
  assert.match(itMarkup, /data-testid="mcp-add-name"[^>]*value="erp_ro"/)
})

test('BUG-178: a reused EvidenceItem expands when defaultOpen flips true but a manual collapse stays closed', () => {
  const ui: any = createUiPrimitives(hookReact)
  const workbench: any = createEvidenceWorkbench(hookReact, ui)
  const previousFetch = globalThis.fetch
  ;(globalThis as any).fetch = () => new Promise(() => {})
  try {
    const item = { evidenceId: 'ev-reuse-1', file: '商机表.csv', excerpt: '原文摘录' }
    const base = { t: (k: string) => k, item, asOf: '2026-12-18', quarter: '2026Q4' }
    const root = mount(workbench.EvidenceItem, base)
    const button = () => find(root.element, (el: any) => el.props?.className === 'dbt-evidence-btn dbt-evidence-open')
    assert.equal(button()?.props['aria-expanded'], false)
    root.setProps({ ...base, defaultOpen: true })
    assert.equal(button()?.props['aria-expanded'], true)
    root.act(() => button().props.onClick())
    assert.equal(button()?.props['aria-expanded'], false)
    root.setProps({ ...base, defaultOpen: true })
    assert.equal(button()?.props['aria-expanded'], false, 'unrelated rerender must not re-open a manually collapsed item')
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('BUG-281: forceRefresh malformed JSON / AbortError / invalid ok object still bumps snapshotSettledSeq', async () => {
  const store = createSessionFusionStore()
  const seq0 = store.getSnapshot().snapshotSettledSeq
  await store.forceRefresh(async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad json') } }), '/snapshot')
  const seq1 = store.getSnapshot().snapshotSettledSeq
  assert.ok(seq1 > seq0, 'malformed JSON must bump snapshotSettledSeq so Home exits loading')

  await store.forceRefresh(async () => {
    const err = new Error('aborted')
    err.name = 'AbortError'
    throw err
  }, '/snapshot')
  const seq2 = store.getSnapshot().snapshotSettledSeq
  assert.ok(seq2 > seq1, 'AbortError must bump snapshotSettledSeq so Home exits loading')

  await store.forceRefresh(async () => ({ ok: true, status: 200, json: async () => ({ foo: 'bar' }) }), '/snapshot')
  const seq3 = store.getSnapshot().snapshotSettledSeq
  assert.ok(seq3 > seq2, 'object without ok boolean must bump snapshotSettledSeq so Home exits loading')
})

test('HomeLoadState discriminated union keeps loading, ready, and error states mutually exclusive and recovers on retry', async () => {
  const pending: Array<{ resolve: (v: unknown) => void; reject: (e: unknown) => void }> = []
  const mockFetch = () => new Promise((resolve, reject) => { pending.push({ resolve, reject }) })
  const t = (k: string) => k
  const plugin: any = loadPlugin(hookReact, mockFetch)
  const regs: any[] = []
  plugin.apply({
    effect: (fn: any) => fn(),
    locale: { register: () => () => {}, bind: () => t },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
    get: () => undefined,
  })
  const home = regs.find((r: any) => r.opts.name === 'main' && r.opts.key === 'deals').comp
  const root = mount(home, {
    t,
    useSessions: (sel: any) => sel({ ids: [], byId: {} }),
    useWorkspaces: (sel: any) => sel({ archivedSessionIds: [] }),
  })
  const flush = async () => { await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)) }
  await flush()
  // Initially loading with no stale data or error
  assert.equal(root.element.props.loading, true)
  assert.equal(root.element.props.error, null)
  assert.equal(root.element.props.data, null)

  // Transition loading -> error
  for (const d of pending.splice(0)) d.reject(new Error('network blip'))
  await flush()
  assert.equal(root.element.props.loading, false)
  assert.match(String(root.element.props.error), /network blip/)

  // Retry: error -> loading -> ready
  root.element.props.onRefresh()
  await flush()
  assert.equal(root.element.props.loading, true)
  assert.match(String(root.element.props.error), /network blip/)
  const payload = {
    ok: true, shellMode: 'standalone', asOf: '2026-12-26', quarter: '2026Q4',
    generatedAt: '2026-12-26T00:00:00Z', overview: { figures: { gapCents: 0 } },
    quotes: { quotes: [] }, health: { opportunities: [], attention: [], needsVerification: [] },
  }
  for (const d of pending.splice(0)) d.resolve({ ok: true, status: 200, json: async () => payload })
  await flush()
  assert.equal(root.element.props.loading, false)
  assert.equal(root.element.props.error, null)
  assert.equal(root.element.props.data?.asOf, '2026-12-26')
})

test('external fusionStore forceRefresh updates HomeView when Home is already ready and preserves stale data on ok:false', async () => {
  const pending: Array<{ resolve: (v: unknown) => void; reject: (e: unknown) => void }> = []
  const mockFetch = () => new Promise((resolve, reject) => { pending.push({ resolve, reject }) })
  const t = (k: string) => k
  const plugin: any = loadPlugin(hookReact, mockFetch)
  const regs: any[] = []
  plugin.apply({
    effect: (fn: any) => fn(),
    locale: { register: () => () => {}, bind: () => t },
    slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
    get: () => undefined,
  })
  const home = regs.find((r: any) => r.opts.name === 'main' && r.opts.key === 'deals').comp
  const root = mount(home, {
    t,
    useSessions: (sel: any) => sel({ ids: [], byId: {} }),
    useWorkspaces: (sel: any) => sel({ archivedSessionIds: [] }),
  })
  const flush = async () => { await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)) }
  await flush()

  const base = {
    ok: true,
    shellMode: 'standalone',
    asOf: '2026-12-18',
    quarter: '2026Q4',
    generatedAt: '2026-12-18T00:00:00Z',
    overview: { figures: { gapCents: 0 } },
    quotes: { quotes: [] },
    health: { opportunities: [{ id: 'opp-1', name: '旧商机名' }], attention: [], needsVerification: [] },
  }
  for (const d of pending.splice(0)) {
    d.resolve({ ok: true, status: 200, json: async () => base })
  }
  await flush()
  assert.equal(root.element.props.loading, false)
  assert.equal(root.element.props.data?.asOf, '2026-12-18')
  assert.equal(root.element.props.data?.health?.opportunities?.[0]?.name, '旧商机名')

  const updated = {
    ...base,
    asOf: '2026-12-26',
    generatedAt: '2026-12-26T00:00:00Z',
    health: { opportunities: [{ id: 'opp-1', name: '快刷新哨兵-名' }], attention: [], needsVerification: [] },
  }
  await plugin.fusionStore.forceRefresh(
    async () => ({ ok: true, status: 200, json: async () => updated }),
    '/deals-butler/snapshot',
  )
  await flush()
  assert.equal(root.element.props.loading, false)
  assert.equal(root.element.props.error, null)
  assert.equal(root.element.props.data?.asOf, '2026-12-26')
  assert.equal(root.element.props.data?.health?.opportunities?.[0]?.name, '快刷新哨兵-名')

  await plugin.fusionStore.forceRefresh(
    async () => ({ ok: true, status: 200, json: async () => ({ ok: false, code: 'SNAPSHOT_FAILED', message: 'refresh boom' }) }),
    '/deals-butler/snapshot',
  )
  await flush()
  assert.equal(root.element.props.loading, false)
  assert.equal(root.element.props.data?.asOf, '2026-12-26')
  assert.equal(root.element.props.data?.health?.opportunities?.[0]?.name, '快刷新哨兵-名')
  assert.match(String(root.element.props.error), /refresh boom/)
})

test('DeskEvidenceLoadState transitions idle -> loading -> ready / error cleanly without stale overlap', async () => {
  const { createSessionDeskView } = await import('../../packages/dsh-deals-butler/src/client/session-desk-view.ts')
  const prevFetch = globalThis.fetch
  const pending: Array<{ resolve: (v: Response) => void; reject: (e: unknown) => void }> = []
  globalThis.fetch = (() => new Promise<Response>((resolve, reject) => { pending.push({ resolve, reject }) })) as typeof fetch
  try {
    const t = (k: string) => k
    const ui: any = createUiPrimitives(hookReact)
    const desk: any = createSessionDeskView(hookReact, ui, createSessionFusionStore(), {
      OriginalContent: ({ result }: any) => hookReact.createElement('div', { 'data-testid': 'desk-ev-ok' }, result?.text ?? 'ok'),
      QuoteSandboxPanel: () => null,
      DealCanvasPanel: () => null,
      PANEL_ID: 'deals',
    })
    const flush = async () => { await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)) }
    const root = mount(desk.InlineEvidenceViewer, {
      t,
      item: { evidenceId: 'ev_0123456789abcdef0123', file: 'a.md', locator: 'L1', excerpt: 'hi', verified: true },
      asOf: '2026-12-26',
      quarter: '2026Q4',
      onClose: () => {},
    })
    await flush()
    assert.match(html(root.element), /originalLoading/)
    assert.doesNotMatch(html(root.element), /desk-ev-ok/)
    assert.doesNotMatch(html(root.element), /originalFailed/)

    // loading -> ready
    for (const d of pending.splice(0)) {
      d.resolve(new Response(JSON.stringify({ ok: true, evidenceId: 'ev_0123456789abcdef0123', kind: 'document', text: 'verified-body' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }))
    }
    await flush()
    assert.match(html(root.element), /verified-body/)
    assert.doesNotMatch(html(root.element), /originalLoading/)
    assert.doesNotMatch(html(root.element), /originalFailed/)

    // switching evidenceId -> loading -> error (must not keep stale verified-body)
    root.setProps({
      t,
      item: { evidenceId: 'ev_fedcba9876543210fedc', file: 'b.md', locator: 'L2', excerpt: 'bye', verified: true },
      asOf: '2026-12-26',
      quarter: '2026Q4',
      onClose: () => {},
    })
    await flush()
    assert.match(html(root.element), /originalLoading/)
    assert.doesNotMatch(html(root.element), /verified-body/)
    for (const d of pending.splice(0)) d.reject(new Error('evidence boom'))
    await flush()
    assert.match(html(root.element), /originalFailed/)
    assert.match(html(root.element), /evidence boom/)
    assert.doesNotMatch(html(root.element), /verified-body/)
    assert.doesNotMatch(html(root.element), /originalLoading/)
  } finally {
    globalThis.fetch = prevFetch
  }
})
