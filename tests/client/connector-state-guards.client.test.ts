import test from 'node:test'
import assert from 'node:assert/strict'
import { createConnectorOverlayStore, extractRealDryRunRows } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { hookReact, mount } from '../helpers/client-hooks.ts'

function makeEnv(remote: any = {}) {
  const fusionStore = createSessionFusionStore()
  const store = createConnectorOverlayStore(fusionStore)
  const disposers: Array<() => void> = []
  const map: Record<string, any> = {
    'remote.pluginManager': remote.pluginManager,
    'remote.connectors': remote.connectors,
    'remote.mcpManager': remote.mcpManager,
    'remote.connectorAccounts': remote.connectorAccounts,
  }
  const ctx: any = {
    effect(fn: any) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
    get() { return undefined },
    inject(names: string[], cb: any) {
      if (!Array.isArray(names) || !names.every((n) => map[n])) return { dispose() {} }
      const scoped: Record<string, any> = {}
      for (const n of names) scoped[n.slice('remote.'.length)] = map[n]
      const sub: Array<() => void> = []
      const scope: any = {
        effect(fn: any) { const d = fn(); if (typeof d === 'function') sub.push(d) },
        remote: scoped,
        get(k: string) { return map[k] },
      }
      const ret = cb(scope)
      if (typeof ret === 'function') sub.push(ret)
      return { dispose() { for (const d of sub.splice(0)) d() } }
    },
    locale: { register: () => () => {}, bind: (k: string) => k },
    slots: { inject: (_n: string, fn: any) => { fn() }, register: () => () => {} },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
  }
  store.bindContext(ctx)
  store.bindTranslator((k: string) => k)
  let syncing = false
  fusionStore.subscribe(() => { if (!syncing) { syncing = true; try { store.syncWithShell() } finally { syncing = false } } })
  return { store, fusionStore, dispose: () => { for (const d of disposers.splice(0)) d() } }
}

function bundle(name: string, availability: string, installed: boolean, enabled: boolean) {
  return { name, availability, installed, enabled, official: true, optional: true, removable: false, rows: [], overrides: [], meta: {} }
}

async function simpleWatch(signal: AbortSignal | undefined, state: any) {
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

test('missing connector bundle cannot be fake-connected from the intake card (BUG-108)', async () => {
  const { createConnectorIntakeView } = await import('../../packages/dsh-deals-butler/src/client/connector-intake-view.ts')
  const { createRequire } = await import('node:module')
  const React = createRequire(import.meta.url)('react')
  const names = [
    '@deepseek-ai/dsh-tencent-docs', '@deepseek-ai/dsh-wecom', '@deepseek-ai/dsh-feishu',
    '@deepseek-ai/dsh-dingtalk', '@deepseek-ai/dsh-tencent-meeting', '@deepseek-ai/dsh-notion', '@deepseek-ai/dsh-linear',
  ]
  const env = makeEnv({
    pluginManager: { async listBundles() { return { ok: true, value: names.map((n) => bundle(n, 'missing', false, false)) } } },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  let c = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
  assert.equal(c.bundleStatus, 'missing')
  const IntakeView = createConnectorIntakeView(hookReact as never, { h: hookReact.createElement, Icon: () => null }, env.store)
  const mounted = mount(IntakeView, { t: (k: string) => k, state: env.store.getSnapshot(), inline: true })
  const tree: any = mounted.element
  try {
    function find(node: any, testid: string): any {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) { for (const n of node) { const r = find(n, testid); if (r) return r }; return null }
      if (node.props?.['data-testid'] === testid) return node
      return find(node.props?.children, testid)
    }
    const btn = find(tree, 'intake-toggle-tencent-docs')
    assert.ok(btn)
    btn.props.onClick()
    c = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
    assert.notEqual(c.phase, 'connected')
    assert.equal(c.enabledForTurn, false)
  } finally {
    mounted.unmount()
  }
})

test('a failed official connector toggle does not poison later listBundles truth (BUG-109)', async () => {
  let truth = { enabled: true }
  const env = makeEnv({
    pluginManager: {
      async listBundles() { return { ok: true, value: [bundle('@deepseek-ai/dsh-tencent-docs', 'installation', false, truth.enabled)] } },
      async setBundleEnabled() { return { ok: false, error: { code: 'refused', message: 'policy denied' } } },
    },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  let c = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
  assert.equal(c.phase, 'connected')
  const res = await env.store.toggleOfficialConnectLive('tencent-docs')
  assert.equal(res.ok, false)
  truth.enabled = false
  await env.store.syncRemoteRuntime()
  c = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
  assert.equal(c.phase, 'disconnected')
  assert.equal(c.enabledForTurn, false)
})

test('a per-question source toggle survives the next remote sync (BUG-110)', async () => {
  const env = makeEnv({
    pluginManager: {
      async listBundles() { return { ok: true, value: [bundle('@deepseek-ai/dsh-tencent-docs', 'installation', false, true)] } },
      async setBundleEnabled() { return { ok: true, value: { application: 'applied', changed: true } } },
    },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  assert.equal(env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!.enabledForTurn, true)
  env.store.toggleSourceForTurn('tencent-docs')
  assert.equal(env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!.enabledForTurn, false)
  await env.store.syncRemoteRuntime()
  assert.equal(env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!.enabledForTurn, false)
})

test('DSH restart-required is not reported as an applied connector change (BUG-117)', async () => {
  const env = makeEnv({
    pluginManager: {
      async listBundles() { return { ok: true, value: [bundle('@deepseek-ai/dsh-tencent-docs', 'installation', false, false)] } },
      async setBundleEnabled() {
        return { ok: true, value: { changed: true, application: 'restart-required', restartReason: 'no-hmr' } }
      },
    },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  const res = await env.store.toggleOfficialConnectLive('tencent-docs')
  const c = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
  assert.equal(res.ok, false)
  assert.notEqual(c.phase, 'connected')
  assert.equal(c.enabledForTurn, false)
})

test('host hybridSources hydration notifies subscribers when the unit changes (BUG-118)', async () => {
  const env = makeEnv({})
  const hs1 = { configured: true, hasMapping: true, mappingUnit: 'wan', hasGuardPolicy: true, allowlistedMcpCount: 0 }
  const base: any = { ok: true, shellMode: 'standalone', asOf: '2026-12-21', quarter: '2026Q4', snapshot: null }
  env.fusionStore.setSnapshotData({ ...base, hybridSources: hs1 })
  assert.equal(env.store.getSnapshot().unitConfirmed, 'wan')
  let notified = 0
  env.store.subscribe(() => { notified += 1 })
  env.fusionStore.setSnapshotData({ ...base, hybridSources: { ...hs1, mappingUnit: 'yuan' } })
  assert.equal(env.store.getSnapshot().unitConfirmed, 'yuan')
  assert.ok(notified > 0, 'subscribers must be notified after hydrate changes state')
})

test('config bay policy does not ship fake toolCatalogHashes that deny its own allowlist (BUG-113)', async () => {
  const { buildFirewallEvaluation } = await import('../../packages/dsh-deals-butler/src/client/connector-model.ts')
  const { computeToolCatalogHash, evaluateGuardDecision } = await import('../../packages/dsh-deals-butler/src/engine/guard-policy.ts')
  const fw = buildFirewallEvaluation({ custom: [] } as any)
  const policy = JSON.parse(fw.policyJson)
  const tool = 'mcp__crm_ro__query_deals'
  assert.ok(policy.allowedMcpTools.includes(tool))
  assert.deepEqual(policy.toolCatalogHashes, {}, 'must not ship placeholder hashes computed from parameters:{}')
  const liveHash = computeToolCatalogHash({
    name: tool, description: 'Read open opportunities',
    parameters: { type: 'object', properties: { limit: { type: 'number' } }, required: [] },
  })
  assert.equal(evaluateGuardDecision(tool, {}, policy, { liveToolHash: liveHash }), null)
})

test('offline mode keeps cloud sources in the + menu but disables them with a cache note', async () => {
  const env = makeEnv({
    pluginManager: { async listBundles() { return { ok: true, value: [bundle('@deepseek-ai/dsh-tencent-docs', 'installation', true, true)] } } },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  env.store.setOfflineMode(true)
  const section: any = env.fusionStore.getSnapshot().seamExtensions?.inputMenuSourcesSection
  assert.ok(section && section.items.length > 0, 'offline source section must still list the cloud source')
  assert.equal(section.items[0].disabled, true)
  assert.match(String(section.items[0].description), /offlineCachePaused|断网|Offline/)
})

test('BUG-282: setMappingUnit resets unitConfirmed to pending when unit changes', () => {
  const env = makeEnv({})
  env.store.confirmUnit('wan')
  assert.equal(env.store.getSnapshot().unitConfirmed, 'wan')
  assert.equal(env.store.getSnapshot().mapping.amountMultiplierToCents, 1_000_000)
  // Idempotent same-unit call keeps confirmation
  env.store.setMappingUnit('wan')
  assert.equal(env.store.getSnapshot().unitConfirmed, 'wan')
  // Switching unit invalidates old confirmation
  env.store.setMappingUnit('yuan')
  assert.equal(env.store.getSnapshot().mapping.unit, 'yuan')
  assert.equal(env.store.getSnapshot().mapping.amountMultiplierToCents, 100)
  assert.equal(env.store.getSnapshot().unitConfirmed, 'pending')
})

test('BUG-283: reconnect clears stale sourceToggleOverrides so next syncRemoteRuntime keeps enabledForTurn=true', async () => {
  let truth = { enabled: true }
  const env = makeEnv({
    pluginManager: {
      async listBundles() { return { ok: true, value: [bundle('@deepseek-ai/dsh-tencent-docs', 'installation', false, truth.enabled)] } },
      async setBundleEnabled(_pkg: string, next: boolean) {
        truth.enabled = next
        return { ok: true, value: { application: 'applied', changed: true } }
      },
    },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  env.store.toggleSourceForTurn('tencent-docs')
  assert.equal(env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!.enabledForTurn, false)
  // Disconnect then reconnect explicitly
  await env.store.toggleOfficialConnectLive('tencent-docs')
  await env.store.toggleOfficialConnectLive('tencent-docs')
  assert.equal(env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!.enabledForTurn, true)
  await env.store.syncRemoteRuntime()
  assert.equal(env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!.enabledForTurn, true)
})

test('BUG-284: mapRemoteServerRows uses explicit ready whitelist (fail-closed on error/connecting/disconnected/unknown)', async () => {
  const servers = [
    { id: 's-ready', name: 'srv_ready', state: 'ready', raw: { transport: 'streamable-http' } },
    { id: 's-conn', name: 'srv_connected', state: 'connected', raw: { transport: 'streamable-http' } },
    { id: 's-run', name: 'srv_running', state: 'running', raw: { transport: 'streamable-http' } },
    { id: 's-on', name: 'srv_on', state: 'on', raw: { transport: 'streamable-http' } },
    { id: 's-ok', name: 'srv_ok', state: 'ok', raw: { transport: 'streamable-http' } },
    { id: 's-act', name: 'srv_active', state: 'active', raw: { transport: 'streamable-http' } },
    { id: 's-err', name: 'srv_err', state: 'error', raw: { transport: 'streamable-http' } },
    { id: 's-fail', name: 'srv_fail', state: 'failed', raw: { transport: 'streamable-http' } },
    { id: 's-ing', name: 'srv_ing', state: 'connecting', raw: { transport: 'streamable-http' } },
    { id: 's-disc', name: 'srv_disc', state: 'disconnected', raw: { transport: 'streamable-http' } },
    { id: 's-off', name: 'srv_off', state: 'off', raw: { transport: 'streamable-http' } },
    { id: 's-stop', name: 'srv_stop', state: 'stopped', raw: { transport: 'streamable-http' } },
    { id: 's-unk', name: 'srv_unk', state: 'mystery', raw: { transport: 'streamable-http' } },
  ]
  const env = makeEnv({
    pluginManager: { async listBundles() { return { ok: true, value: [] } } },
    connectors: {
      watchServers(signal?: AbortSignal) {
        return {
          [Symbol.asyncIterator]() {
            let sent = false
            return {
              async next() {
                if (sent || signal?.aborted) return { done: true, value: undefined }
                sent = true
                return { done: false, value: { ok: true, value: { available: true, revision: 'rev-1', servers } } }
              },
            }
          },
        }
      },
    },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  const byName = new Map(env.store.getSnapshot().custom.map((c: any) => [c.serverName, c]))
  for (const name of ['srv_ready', 'srv_connected', 'srv_running', 'srv_on', 'srv_ok', 'srv_active']) {
    assert.equal(byName.get(name)?.phase, 'connected', `${name} must be connected`)
    assert.equal(byName.get(name)?.enabledForTurn, true, `${name} must default enabled`)
  }
  assert.equal(byName.get('srv_ing')?.phase, 'connecting')
  assert.equal(byName.get('srv_ing')?.enabledForTurn, false)
  for (const name of ['srv_err', 'srv_disc', 'srv_off', 'srv_stop', 'srv_unk']) {
    assert.equal(byName.get(name)?.phase, 'disconnected', `${name} must fail closed to disconnected`)
    assert.equal(byName.get(name)?.enabledForTurn, false, `${name} must default disabled`)
  }
  // BUG-407: a DSH failed row is its own non-connected state (not a disabled/disconnected label).
  assert.equal(byName.get('srv_fail')?.phase, 'failed')
  assert.equal(byName.get('srv_fail')?.enabledForTurn, false)
})


function findIntakeNode(node: any, testid: string): any {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const n of node) { const r = findIntakeNode(n, testid); if (r) return r }
    return null
  }
  if (node.props?.['data-testid'] === testid) return node
  return findIntakeNode(node.props?.children, testid)
}

test('BUG-370: a failed listBundles leaves the intake connect button fail-closed (no fake memory connect)', async () => {
  const { createConnectorIntakeView } = await import('../../packages/dsh-deals-butler/src/client/connector-intake-view.ts')
  const { createRequire } = await import('node:module')
  const React = createRequire(import.meta.url)('react')
  const env = makeEnv({
    pluginManager: { async listBundles() { return { ok: false, error: { message: 'offline' } } } },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  let c = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
  assert.equal(c.bundleStatus, undefined)
  const IntakeView = createConnectorIntakeView(hookReact as never, { h: hookReact.createElement, Icon: () => null }, env.store)
  const mounted = mount(IntakeView, { t: (k: string) => k, state: env.store.getSnapshot(), inline: true })
  try {
    const btn = findIntakeNode(mounted.element, 'intake-toggle-tencent-docs')
    assert.ok(btn)
    assert.equal(btn.props.disabled, true, 'unknown bundleStatus must disable the connect button')
    assert.ok(btn.props.title && btn.props.title !== 'bayBundleMissing', 'unknown status needs a refresh hint')
    btn.props.onClick()
  } finally {
    mounted.unmount()
  }
  c = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
  assert.notEqual(c.phase, 'connected')
  assert.equal(c.enabledForTurn, false)
  const res = await env.store.toggleOfficialConnectLive('tencent-docs')
  assert.equal(res.ok, false)
  assert.notEqual(env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!.phase, 'connected')
  assert.equal(env.store.getActiveSourceCount(), 0)
})

test('BUG-371: in-flight listBundles truth is not dropped by an early memory toggle (unknown state fails closed)', async () => {
  for (const finalBundle of [
    bundle('@deepseek-ai/dsh-tencent-docs', 'missing', false, false),
    bundle('@deepseek-ai/dsh-tencent-docs', 'installation', true, false),
    bundle('@deepseek-ai/dsh-tencent-docs', 'installation', true, true),
  ]) {
    let resolveList: ((v: unknown) => void) | undefined
    const env = makeEnv({
      pluginManager: { listBundles() { return new Promise((res) => { resolveList = res }) } },
      connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
    })
    env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
    const p = env.store.syncRemoteRuntime()
    await Promise.resolve()
    env.store.toggleOfficialConnect('tencent-docs')
    let c = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
    assert.notEqual(c.phase, 'connected', 'unknown status must not become connected before listBundles returns')
    assert.equal(c.enabledForTurn, false)
    resolveList!({ ok: true, value: [finalBundle] })
    await p
    c = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
    assert.ok(c.bundleStatus !== undefined, 'in-flight listBundles truth must still be applied')
    if (c.bundleStatus === 'enabled') {
      assert.equal(c.phase, 'connected')
      assert.equal(c.enabledForTurn, true)
    } else {
      assert.equal(c.phase, 'disconnected')
      assert.equal(c.enabledForTurn, false)
    }
  }
})

function dynamicWatch(getServers: () => readonly any[]) {
  return (signal?: AbortSignal) => ({
    [Symbol.asyncIterator]() {
      let sent = false
      return {
        async next() {
          if (sent || signal?.aborted) return { done: true, value: undefined }
          sent = true
          return { done: false, value: { ok: true, value: { available: true, revision: 'rev-1', servers: getServers() } } }
        },
      }
    },
  })
}

async function flushMicrotasks(turns = 20): Promise<void> {
  for (let i = 0; i < turns; i += 1) await Promise.resolve()
}

test('BUG-402: a mutation error raised during an in-flight sync survives the sync settling live', async () => {
  let resolveList: ((value: unknown) => void) | undefined
  const env = makeEnv({
    pluginManager: {
      listBundles() { return new Promise((resolve) => { resolveList = resolve }) },
      async setBundleEnabled() { return { ok: false, error: { code: 'refused', message: 'policy denied switch' } } },
    },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  const sync = env.store.syncRemoteRuntime()
  await Promise.resolve()
  const res = await env.store.toggleOfficialConnectLive('tencent-docs', '@deepseek-ai/dsh-tencent-docs')
  assert.equal(res.ok, false)
  assert.equal(env.store.getSnapshot().runtimeState.kind, 'syncing')
  assert.equal(env.store.getSnapshot().rpcError, 'policy denied switch')
  resolveList!({ ok: true, value: [bundle('@deepseek-ai/dsh-tencent-docs', 'installation', true, true)] })
  await sync
  const snap = env.store.getSnapshot()
  assert.equal(snap.runtimeState.kind, 'live')
  assert.equal(snap.rpcStatus, 'live')
  assert.equal(snap.rpcError, 'policy denied switch')
  assert.equal((snap.runtimeState as { partialError?: string | null }).partialError, 'policy denied switch')
})

test('BUG-403: dry-run rows keep an unknown outstanding amount unknown instead of ¥0 / 正常账期', () => {
  const rows = extractRealDryRunRows({
    overview: {
      collections: {
        items: [
          { contractId: 'HT-1', customer: 'A', dueDate: '2026-12-31' },
          { contractId: 'HT-2', customer: 'B', dueDate: '2026-12-31', outstandingCents: null, overdue: false },
          { contractId: 'HT-3', customer: 'C', dueDate: '2026-12-31', outstandingCents: '12345' },
          { contractId: 'HT-4', customer: 'D', dueDate: '2026-12-31', outstandingCents: 12.5 },
        ],
      },
    },
  })
  for (const row of rows) {
    assert.equal(row.outstandingYuan, '待核实')
    assert.doesNotMatch(row.note, /正常账期/)
  }
  const known = extractRealDryRunRows({
    overview: {
      collections: {
        items: [{ contractId: 'HT-5', customer: 'E', dueDate: '2026-12-31', outstandingCents: 123456, overdue: false }],
      },
    },
  })
  assert.equal(known[0].outstandingYuan, '¥1,234.56')
  assert.equal(known[0].note, '正常账期')
})

test('BUG-404: removing a custom MCP clears its per-turn toggle override before a same-name re-add', async () => {
  let servers: any[] = [{ id: 'mcp-server-foo', name: 'foo', state: 'on', inherited: false, raw: { transport: 'streamable-http', url: 'https://foo.example/mcp' } }]
  const env = makeEnv({
    pluginManager: { async listBundles() { return { ok: true, value: [] } } },
    connectors: {
      watchServers: dynamicWatch(() => servers),
      async saveServer(draft: any) {
        servers = [{ id: `mcp-server-${draft.name}`, name: draft.name, state: 'on', inherited: false, raw: { transport: 'streamable-http', url: draft.url } }]
        return { ok: true, value: undefined }
      },
      async removeServer(id: string) { servers = servers.filter((s) => s.id !== id); return { ok: true, value: undefined } },
    },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  assert.equal(env.store.getSnapshot().custom[0]?.enabledForTurn, true)
  env.store.toggleSourceForTurn('mcp-server-foo')
  assert.equal(env.store.getSnapshot().custom[0]?.enabledForTurn, false)
  const removed = await env.store.removeCustomMcpLive('mcp-server-foo')
  assert.equal(removed.ok, true)
  assert.equal(env.store.getSnapshot().custom.length, 0)
  const saved = await env.store.saveCustomMcpLive({ serverName: 'foo', url: 'https://foo.example/mcp' })
  assert.equal(saved.ok, true)
  const readded = env.store.getSnapshot().custom.find((c: any) => c.serverName === 'foo')!
  assert.equal(readded.phase, 'connected')
  assert.equal(readded.enabledForTurn, true)
})

test('BUG-405: removing a custom MCP clears its probe state and an in-flight probe cannot write back', async () => {
  let servers: any[] = [{ id: 'mcp-server-bar', name: 'bar', state: 'on', inherited: false, raw: { transport: 'streamable-http', url: 'https://bar.example/mcp' } }]
  const env = makeEnv({
    pluginManager: { async listBundles() { return { ok: true, value: [] } } },
    connectors: {
      watchServers: dynamicWatch(() => servers),
      async removeServer(id: string) { servers = servers.filter((s) => s.id !== id); return { ok: true, value: undefined } },
      async saveServer(draft: any) {
        servers = [{ id: `mcp-server-${draft.name}`, name: draft.name, state: 'on', inherited: false, raw: { transport: 'streamable-http', url: draft.url } }]
        return { ok: true, value: undefined }
      },
    },
    mcpManager: { async probe() { return { ok: true, value: { ok: true, toolNames: ['a', 'b'] } } } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  await env.store.probeCustomMcp('bar')
  assert.equal(env.store.getSnapshot().probeStates.bar?.status, 'passed')
  await env.store.removeCustomMcpLive('mcp-server-bar')
  assert.equal(Object.prototype.hasOwnProperty.call(env.store.getSnapshot().probeStates, 'bar'), false)
  await env.store.saveCustomMcpLive({ serverName: 'bar', url: 'https://bar.example/mcp' })
  assert.equal(env.store.getSnapshot().probeStates.bar, undefined)

  let lateServers: any[] = [{ id: 'mcp-server-baz', name: 'baz', state: 'on', inherited: false, raw: { transport: 'streamable-http', url: 'https://baz.example/mcp' } }]
  let resolveProbe: ((value: unknown) => void) | undefined
  const late = makeEnv({
    pluginManager: { async listBundles() { return { ok: true, value: [] } } },
    connectors: {
      watchServers: dynamicWatch(() => lateServers),
      async removeServer(id: string) { lateServers = lateServers.filter((s) => s.id !== id); return { ok: true, value: undefined } },
    },
    mcpManager: { probe() { return new Promise((resolve) => { resolveProbe = resolve }) } },
  })
  late.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await late.store.syncRemoteRuntime()
  const probing = late.store.probeCustomMcp('baz')
  await late.store.removeCustomMcpLive('mcp-server-baz')
  resolveProbe!({ ok: true, value: { ok: true, toolNames: ['tool1'] } })
  await probing
  assert.equal(late.store.getSnapshot().custom.length, 0)
  assert.equal(Object.prototype.hasOwnProperty.call(late.store.getSnapshot().probeStates, 'baz'), false)
})

test('BUG-406: watchServers available:false settles unavailable, not a fake stream-aborted error', async () => {
  const env = makeEnv({
    connectors: {
      async *watchServers() {
        yield { ok: true, value: { available: false } }
      },
    },
  })
  await env.store.syncRemoteRuntime()
  const snap = env.store.getSnapshot()
  assert.equal(snap.runtimeState.kind, 'unavailable')
  assert.equal(snap.rpcStatus, 'unavailable')
  assert.equal(snap.rpcError, null)
})

test('BUG-407: a DSH failed server keeps its error text and is shown as failed, not disabled', async () => {
  const servers = [
    { id: 's1', name: 'broken_srv', state: 'failed', error: 'spawn ENOENT /bad', inherited: false, raw: { transport: 'stdio' } },
  ]
  const env = makeEnv({
    pluginManager: { async listBundles() { return { ok: true, value: [] } } },
    connectors: { watchServers: dynamicWatch(() => servers) },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  const item: any = env.store.getSnapshot().custom.find((c: any) => c.serverName === 'broken_srv')!
  assert.equal(item.phase, 'failed')
  assert.equal(item.error, 'spawn ENOENT /bad')
  assert.equal(item.enabledForTurn, false)

  const { createConfigBayView } = await import('../../packages/dsh-deals-butler/src/client/config-bay-view.ts')
  const { createRequire } = await import('node:module')
  const React = createRequire(import.meta.url)('react')
  const { renderToStaticMarkup } = createRequire(import.meta.url)('react-dom/server')
  env.store.openConfigBay('it')
  env.store.setConfigTab('systems')
  const Bay = createConfigBayView(React, {
    h: React.createElement,
    Badge: (p: any) => React.createElement('span', null, p.children),
  }, env.store)
  const html = renderToStaticMarkup(React.createElement(Bay, { t: (k: string) => k, state: env.store.getSnapshot(), snapshot: null }))
  assert.match(html, /spawn ENOENT \/bad/)
  assert.match(html, /<span>bayBundleFailed<\/span>/)
  assert.equal(html.includes('<span>bayBundleDisabled</span>'), false, 'a failed server badge must not be labelled disabled')
  assert.equal(html.includes('<span>bayDisableBtn</span>'), false, 'a failed server badge must not reuse bayDisableBtn')
})

test('BUG-446: CustomMcpItem keeps configured enabled separate from runtime phase so failed/connecting inherited servers can be disabled', async () => {
  const servers = [
    { id: 's1', name: 'broken_srv', state: 'failed', error: 'ECONNREFUSED', enabled: true, inherited: true, raw: { transport: 'streamable-http', url: 'https://x.local/mcp' } },
    { id: 's2', name: 'pending_srv', state: 'connecting', enabled: true, inherited: true, raw: { transport: 'streamable-http', url: 'https://y.local/mcp' } },
    { id: 's3', name: 'paused_srv', state: 'disconnected', enabled: false, inherited: false, raw: { transport: 'streamable-http', url: 'https://z.local/mcp' } },
    { id: 's4', name: 'ok_srv', state: 'connected', enabled: true, inherited: false, raw: { transport: 'streamable-http', url: 'https://w.local/mcp' } },
  ]
  const toggleCalls: Array<{ id: string; enabled: boolean; rev: string }> = []
  const env = makeEnv({
    pluginManager: { async listBundles() { return { ok: true, value: [] } } },
    connectors: {
      watchServers: dynamicWatch(() => servers),
      async setServerEnabled(id: string, enabled: boolean, rev: string) {
        toggleCalls.push({ id, enabled, rev })
        return { ok: true, value: undefined }
      },
    },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()

  const byName = new Map(env.store.getSnapshot().custom.map((c: any) => [c.serverName, c]))
  assert.equal(byName.get('broken_srv')?.enabled, true)
  assert.equal(byName.get('broken_srv')?.phase, 'failed')
  assert.equal(byName.get('broken_srv')?.enabledForTurn, false)
  assert.equal(byName.get('pending_srv')?.enabled, true)
  assert.equal(byName.get('pending_srv')?.phase, 'connecting')
  assert.equal(byName.get('pending_srv')?.enabledForTurn, false)
  assert.equal(byName.get('paused_srv')?.enabled, false)
  assert.equal(byName.get('paused_srv')?.phase, 'disconnected')
  assert.equal(byName.get('paused_srv')?.enabledForTurn, false)
  assert.equal(byName.get('ok_srv')?.enabled, true)
  assert.equal(byName.get('ok_srv')?.phase, 'connected')
  assert.equal(byName.get('ok_srv')?.enabledForTurn, true)

  const { createConfigBayView } = await import('../../packages/dsh-deals-butler/src/client/config-bay-view.ts')
  const { createRequire } = await import('node:module')
  const React = createRequire(import.meta.url)('react')
  const { renderToStaticMarkup } = createRequire(import.meta.url)('react-dom/server')
  env.store.openConfigBay('it')
  env.store.setConfigTab('systems')

  const liveCalls: Array<[string, boolean]> = []
  const spyStore = {
    ...env.store,
    setCustomMcpEnabledLive(id: string, enabled: boolean) {
      liveCalls.push([id, enabled])
      return env.store.setCustomMcpEnabledLive(id, enabled)
    },
  }
  const reactStub = {
    ...React,
    useState: (init: any) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
  }
  const BayTree = createConfigBayView(reactStub, {
    h: React.createElement,
    Badge: (p: any) => React.createElement('span', { className: `badge-${p.tone}` }, p.children),
  }, spyStore)

  const tree: any = BayTree({ t: (k: string) => k, state: env.store.getSnapshot(), snapshot: null })
  const findByTestId = (node: any, testid: string): any => {
    if (!node || typeof node !== 'object') return null
    if (Array.isArray(node)) {
      for (const n of node) { const r = findByTestId(n, testid); if (r) return r }
      return null
    }
    if (node.props?.['data-testid'] === testid) return node
    return findByTestId(node.props?.children, testid)
  }

  const brokenBtn = findByTestId(tree, 'mcp-toggle-broken_srv')
  assert.ok(brokenBtn)
  assert.equal(brokenBtn.props.children, 'bayDisableBtn')
  brokenBtn.props.onClick()
  assert.equal(findByTestId(tree, 'mcp-remove-broken_srv'), null, 'inherited server stays non-removable')

  const pendingBtn = findByTestId(tree, 'mcp-toggle-pending_srv')
  assert.ok(pendingBtn)
  assert.equal(pendingBtn.props.children, 'bayDisableBtn')
  pendingBtn.props.onClick()

  const pausedBtn = findByTestId(tree, 'mcp-toggle-paused_srv')
  assert.ok(pausedBtn)
  assert.equal(pausedBtn.props.children, 'bayEnableBtn')
  pausedBtn.props.onClick()

  const okBtn = findByTestId(tree, 'mcp-toggle-ok_srv')
  assert.ok(okBtn)
  assert.equal(okBtn.props.children, 'bayDisableBtn')
  okBtn.props.onClick()

  assert.deepEqual(liveCalls, [
    ['s1', false],
    ['s2', false],
    ['s3', true],
    ['s4', false],
  ])

  const Bay = createConfigBayView(React, {
    h: React.createElement,
    Badge: (p: any) => React.createElement('span', { className: `badge-${p.tone}` }, p.children),
  }, spyStore)
  const html = renderToStaticMarkup(React.createElement(Bay, { t: (k: string) => k, state: env.store.getSnapshot(), snapshot: null }))
  assert.match(html, /<span class="badge-danger">bayBundleFailed<\/span>/)
  assert.match(html, /<span class="badge-warn">bayBundleConnecting<\/span>/)
  assert.match(html, /<span class="badge-neutral">bayBundleDisabled<\/span>/)
  assert.match(html, /<span class="badge-success">bayBundleEnabled<\/span>/)
  assert.equal(html.includes('>bayDisableBtn</span>'), false, 'status badge must never reuse bayDisableBtn')
})

test('BUG-408: two concurrent official toggles serialize and the second reads the new phase', async () => {
  const resolvers: Array<(value: unknown) => void> = []
  const calls: boolean[] = []
  const env = makeEnv({
    pluginManager: {
      async listBundles() { return { ok: true, value: [bundle('@deepseek-ai/dsh-tencent-docs', 'installation', true, false)] } },
      setBundleEnabled(_pkg: string, next: boolean) {
        calls.push(next)
        return new Promise((resolve) => { resolvers.push(resolve) })
      },
    },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  const p1 = env.store.toggleOfficialConnectLive('tencent-docs')
  const p2 = env.store.toggleOfficialConnectLive('tencent-docs')
  await flushMicrotasks()
  assert.deepEqual(calls, [true], 'the second click must wait for the first toggle to settle')
  resolvers[0]({ ok: true, value: { application: 'applied' } })
  await flushMicrotasks()
  assert.deepEqual(calls, [true, false], 'the second click reads the fresh connected phase and disables')
  resolvers[1]({ ok: true, value: { application: 'applied' } })
  const [r1, r2] = await Promise.all([p1, p2])
  assert.equal(r1.ok, true)
  assert.equal(r2.ok, true)
  assert.equal(env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!.phase, 'disconnected')
})

test('BUG-409: host hybrid hydration does not overwrite a user-confirmed unit', () => {
  const env = makeEnv({})
  const base: any = { ok: true, shellMode: 'standalone', snapshot: null }
  const hs = { configured: true, hasMapping: true, mappingUnit: 'wan', hasGuardPolicy: true, allowlistedMcpCount: 0 }
  env.fusionStore.setSnapshotData({ ...base, hybridSources: hs })
  assert.equal(env.store.getSnapshot().unitConfirmed, 'wan')
  env.store.confirmUnit('yuan')
  assert.equal(env.store.getSnapshot().unitConfirmed, 'yuan')
  env.fusionStore.setSnapshotData({ ...base, hybridSources: { ...hs, allowlistedMcpCount: 1 } })
  const snap = env.store.getSnapshot()
  assert.equal(snap.unitConfirmed, 'yuan')
  assert.equal(snap.mapping.unit, 'yuan')
  assert.equal(snap.mapping.amountMultiplierToCents, 100)
})

test('BUG-410: host mappingUnit turning null drops the old host-derived unit confirmation', () => {
  const env = makeEnv({})
  const base: any = { ok: true, shellMode: 'standalone', snapshot: null }
  env.fusionStore.setSnapshotData({
    ...base,
    hybridSources: { configured: true, hasMapping: true, mappingUnit: 'wan', hasGuardPolicy: true, allowlistedMcpCount: 0 },
  })
  assert.equal(env.store.getSnapshot().unitConfirmed, 'wan')
  env.fusionStore.setSnapshotData({
    ...base,
    hybridSources: { configured: true, hasMapping: false, mappingUnit: null, hasGuardPolicy: true, allowlistedMcpCount: 0 },
  })
  assert.equal(env.store.getSnapshot().unitConfirmed, 'pending')
  assert.equal(env.store.getSnapshot().hybridSources?.mappingUnit, null)
})

test('BUG-411: the same hybridSources value with reordered keys does not re-trigger hydration', () => {
  const env = makeEnv({})
  const base: any = { ok: true, shellMode: 'standalone', snapshot: null }
  env.fusionStore.setSnapshotData({
    ...base,
    hybridSources: { configured: true, hasMapping: true, mappingUnit: 'wan', hasGuardPolicy: true, allowlistedMcpCount: 0 },
  })
  env.store.confirmUnit('yuan')
  let notified = 0
  env.store.subscribe(() => { notified += 1 })
  env.fusionStore.setSnapshotData({
    ...base,
    hybridSources: { allowlistedMcpCount: 0, hasGuardPolicy: true, mappingUnit: 'wan', hasMapping: true, configured: true },
  })
  assert.equal(notified, 0, 'reordered keys are the same value; no re-hydrate notification')
  assert.equal(env.store.getSnapshot().unitConfirmed, 'yuan')
  assert.equal(env.store.getSnapshot().mapping.unit, 'yuan')
})

test('BUG-412: hybridSources summary is cleared when the snapshot errors or stops carrying it', () => {
  const env = makeEnv({})
  const base: any = { ok: true, shellMode: 'standalone', snapshot: null }
  const hs = { configured: true, hasMapping: true, mappingUnit: 'wan', hasGuardPolicy: true, allowlistedMcpCount: 2 }
  env.fusionStore.setSnapshotData({ ...base, hybridSources: hs })
  assert.ok(env.store.getSnapshot().hybridSources)
  env.fusionStore.setSnapshotError({ ok: false, code: 'HTTP_500', message: 'x' })
  assert.equal(env.store.getSnapshot().hybridSources, null)
  env.fusionStore.setSnapshotData({ ...base, hybridSources: hs })
  assert.ok(env.store.getSnapshot().hybridSources)
  env.fusionStore.setSnapshotData({ ...base, snapshot: null })
  assert.equal(env.store.getSnapshot().hybridSources, null)
})

test('BUG-413: listBundles ok with a non-array value surfaces an rpc error instead of silent unavailable', async () => {
  const env = makeEnv({
    pluginManager: { async listBundles() { return { ok: true, value: { unexpected: true } } } },
  })
  await env.store.syncRemoteRuntime()
  const snap = env.store.getSnapshot()
  assert.equal(snap.runtimeState.kind, 'error')
  assert.match(String(snap.rpcError ?? ''), /listBundles/i)
})

test('BUG-414: toggleSourceForTurn refuses a disconnected official source', async () => {
  const env = makeEnv({
    pluginManager: {
      async listBundles() { return { ok: true, value: [bundle('@deepseek-ai/dsh-tencent-docs', 'installation', true, false)] } },
    },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  const before = env.store.getSnapshot().official.find((c: any) => c.id === 'tencent-docs')!
  assert.equal(before.phase, 'disconnected')
  env.store.toggleSourceForTurn('tencent-docs')
  const after = env.store.getSnapshot().official.find((c: any) => c.id === 'tencent-docs')!
  assert.equal(after.enabledForTurn, false)
  assert.equal(env.store.getActiveSourceCount(), 0)
})

test('BUG-415: a host-disabled bundle cannot stay enabledForTurn via a stale per-turn override', async () => {
  let enabled = true
  const env = makeEnv({
    pluginManager: {
      async listBundles() { return { ok: true, value: [bundle('@deepseek-ai/dsh-tencent-docs', 'installation', true, enabled)] } },
    },
    connectors: { watchServers(signal?: AbortSignal) { return simpleWatch(signal, { revision: 'rev-1', servers: [] }) } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  env.store.toggleSourceForTurn('tencent-docs')
  env.store.toggleSourceForTurn('tencent-docs')
  let c: any = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
  assert.equal(c.enabledForTurn, true)
  enabled = false
  await env.store.syncRemoteRuntime()
  c = env.store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
  assert.equal(c.phase, 'disconnected')
  assert.equal(c.enabledForTurn, false)
})

test('BUG-415: same-name remote server rows do not share a reused tools array', async () => {
  let servers: any[] = [{ id: 'a', name: 'dup', state: 'on', inherited: false, raw: { transport: 'streamable-http', url: 'https://a.example/mcp' } }]
  const env = makeEnv({
    pluginManager: { async listBundles() { return { ok: true, value: [] } } },
    connectors: { watchServers: dynamicWatch(() => servers) },
    mcpManager: { async probe() { return { ok: true, value: { ok: true, toolNames: ['tool_a'] } } } },
  })
  env.fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })
  await env.store.syncRemoteRuntime()
  await env.store.probeCustomMcp('dup')
  servers = [
    { id: 'a', name: 'dup', state: 'on', inherited: false, raw: { transport: 'streamable-http', url: 'https://a.example/mcp' } },
    { id: 'b', name: 'dup', state: 'on', inherited: false, raw: { transport: 'streamable-http', url: 'https://b.example/mcp' } },
  ]
  await env.store.syncRemoteRuntime()
  const rows = env.store.getSnapshot().custom
  const a = rows.find((c: any) => c.id === 'a')!
  const b = rows.find((c: any) => c.id === 'b')!
  assert.notEqual(a.tools, b.tools, 'same-name rows must not share one tools array')
  assert.deepEqual(a.tools.map((t: any) => t.name), ['tool_a'])
  assert.deepEqual(b.tools, [])
})
