import test from 'node:test'
import assert from 'node:assert/strict'
import { expectReproFixed } from '../helpers/hunt2/repro-runner.ts'
import { find, hookReact, html, loadPlugin, mount } from '../helpers/client-hooks.ts'
import { createSessionFusionStore, matchWanAmount } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createUiPrimitives } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { createEvidenceWorkbench } from '../../packages/dsh-deals-butler/src/client/evidence-workbench.ts'

test('BUG-130: pasted comma-grouped 万 amount prefills the sandbox with the same value as the preflight pill', () => expectReproFixed('client-state/repro-preflight-comma-prefill.ts'))
test('BUG-131: a disabled custom MCP is not listed as an active read-only source', () => expectReproFixed('client-state/repro-custom-off-active-source.ts'))
test('BUG-148: an ok:false refresh keeps the last good snapshot and a stale error', () => expectReproFixed('client-state/repro-refresh-okfalse-clears-last-good.ts'))
test('BUG-179: the time-material scale slider covers the engine scaleBps domain 1000..50000', () => expectReproFixed('client-followup/repro-time-material-scale-slider-clamp.ts'))
test('BUG-180: a slow older snapshot response cannot overwrite a newer refresh result', () => expectReproFixed('client-followup/repro-home-refresh-epoch-race.ts'))
test('BUG-181: the client-hooks mount runs a [] useEffect once on mount', () => expectReproFixed('client-followup/repro-client-hooks-initial-effect.ts'))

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
  const hub = regs.find((r: any) => r.opts.name === 'main' && r.opts.key === 'deals-config-hub')
  assert.ok(hub, 'standalone Config Hub main panel is registered')
  plugin.connectorStore.setHubTab('advanced')
  plugin.connectorStore.setAdvancedDraft({ aiInput: '我的配置草稿', mcpName: 'erp_ro' })
  plugin.connectorStore.setHubTab('sources')
  plugin.connectorStore.setHubTab('advanced')
  const snapshot = plugin.connectorStore.getSnapshot()
  assert.equal(snapshot.advancedDraft.aiInput, '我的配置草稿')
  assert.equal(snapshot.advancedDraft.mcpName, 'erp_ro')
  const markup = html(hookReact.createElement(hub.comp, { t }))
  assert.match(markup, /data-testid="ai-concierge-input"[^>]*value="我的配置草稿"/)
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
