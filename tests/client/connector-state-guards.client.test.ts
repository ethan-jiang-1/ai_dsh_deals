import test from 'node:test'
import assert from 'node:assert/strict'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'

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
  const IntakeView = createConnectorIntakeView(React, { h: React.createElement, Icon: () => null }, env.store)
  const tree: any = IntakeView({ t: (k: string) => k, state: env.store.getSnapshot(), inline: true })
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
  for (const name of ['srv_err', 'srv_fail', 'srv_disc', 'srv_off', 'srv_stop', 'srv_unk']) {
    assert.equal(byName.get(name)?.phase, 'disconnected', `${name} must fail closed to disconnected`)
    assert.equal(byName.get(name)?.enabledForTurn, false, `${name} must default disabled`)
  }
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
  const IntakeView = createConnectorIntakeView(React, { h: React.createElement, Icon: () => null }, env.store)
  const tree: any = IntakeView({ t: (k: string) => k, state: env.store.getSnapshot(), inline: true })
  const btn = findIntakeNode(tree, 'intake-toggle-tencent-docs')
  assert.ok(btn)
  assert.equal(btn.props.disabled, true, 'unknown bundleStatus must disable the connect button')
  assert.ok(btn.props.title && btn.props.title !== 'bayBundleMissing', 'unknown status needs a refresh hint')
  btn.props.onClick()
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
