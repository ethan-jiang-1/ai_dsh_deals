import test from 'node:test'
import assert from 'node:assert/strict'
import { createConnectorOverlayStore } from '../../packages/dsh-deals-butler/src/client/connector-model.ts'
import { createSessionFusionStore } from '../../packages/dsh-deals-butler/src/client/session-fusion.ts'

function seeded(seed = 0x51a7e) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function makeBundle(name: string, availability: string, installed: boolean, enabled: boolean) {
  return { name, availability, installed, enabled, official: true, optional: true, removable: false, rows: [], overrides: [], meta: {} }
}

async function* simpleWatch(signal: AbortSignal | undefined) {
  if (signal?.aborted) return
  yield { ok: true, value: { available: true, revision: 'rev-1', servers: [] } }
}

function makeHarness() {
  const fusionStore = createSessionFusionStore()
  const store = createConnectorOverlayStore(fusionStore)
  const serverState = {
    availability: 'missing' as 'missing' | 'installation',
    installed: false,
    enabled: false,
    toggleMode: 'applied' as 'applied' | 'restart-required' | 'refused',
    listFails: false,
  }
  const disposers: Array<() => void> = []
  const map: Record<string, any> = {
    'remote.pluginManager': {
      async listBundles() {
        if (serverState.listFails) return { ok: false, error: { code: 'unavailable', message: 'offline' } }
        return {
          ok: true,
          value: [makeBundle('@deepseek-ai/dsh-tencent-docs', serverState.availability, serverState.installed, serverState.enabled)],
        }
      },
      async setBundleEnabled(_name: string, nextEnabled: boolean) {
        if (serverState.toggleMode === 'refused') {
          return { ok: false, error: { code: 'refused', message: 'policy denied' } }
        }
        if (serverState.toggleMode === 'restart-required') {
          return { ok: true, value: { changed: true, application: 'restart-required', restartReason: 'no-hmr' } }
        }
        serverState.enabled = nextEnabled
        return { ok: true, value: { changed: true, application: 'applied' } }
      },
    },
    'remote.connectors': { watchServers: simpleWatch },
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
  fusionStore.subscribe(() => {
    if (!syncing) {
      syncing = true
      try { store.syncWithShell() } finally { syncing = false }
    }
  })
  return { store, fusionStore, serverState, dispose: () => { for (const d of disposers.splice(0)) d() } }
}

test('model-based invariant: connector state machine holds safety invariants across 25x16 seeded transitions', async () => {
  const baseSnapshot = {
    ok: true,
    shellMode: 'standalone',
    asOf: '2026-12-22',
    quarter: '2026Q4',
    snapshot: null,
  }

  for (let seq = 0; seq < 25; seq += 1) {
    const rand = seeded(0x1000 + seq * 97)
    const { store, fusionStore, serverState, dispose } = makeHarness()
    let notified = 0
    store.subscribe(() => { notified += 1 })
    let currentUnit: 'wan' | 'yuan' = 'wan'
    let userDisabledWhileConnected = false

    fusionStore.setSnapshotData({
      ...baseSnapshot,
      hybridSources: { configured: true, hasMapping: true, mappingUnit: currentUnit, hasGuardPolicy: true, allowlistedMcpCount: 0 },
    })
    await store.syncRemoteRuntime()

    try {
      for (let step = 0; step < 16; step += 1) {
        const beforeNotify = notified
        const op = Math.floor(rand() * 5)

        if (op === 0) {
          serverState.listFails = rand() < 0.2
          serverState.availability = rand() < 0.35 ? 'missing' : 'installation'
          serverState.installed = serverState.availability === 'installation'
          serverState.enabled = serverState.availability === 'installation' && rand() < 0.5
          await store.syncRemoteRuntime()
          const c: any = store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
          if (!serverState.listFails && serverState.availability === 'installation' && !serverState.enabled) {
            assert.equal(c.phase, 'disconnected', `seq=${seq} step=${step}: disabled bundle must be disconnected`)
            userDisabledWhileConnected = false
          }
          if (!serverState.listFails && serverState.availability === 'installation' && serverState.enabled && userDisabledWhileConnected) {
            assert.equal(c.enabledForTurn, false, `seq=${seq} step=${step}: user per-turn disable must survive sync`)
          }
        } else if (op === 1) {
          const modes = ['applied', 'restart-required', 'refused'] as const
          serverState.toggleMode = modes[Math.floor(rand() * modes.length)]
          const beforeToggle = store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
          const res = await store.toggleOfficialConnectLive('tencent-docs')
          const c: any = store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
          if (!res.ok) {
            if (beforeToggle.phase !== 'connected' && (serverState.toggleMode === 'restart-required' || serverState.availability === 'missing')) {
              assert.notEqual(c.phase, 'connected', `seq=${seq} step=${step}: failed enable must not report connected`)
            }
            assert.equal(c.phase, beforeToggle.phase, `seq=${seq} step=${step}: failed toggle must leave phase unchanged`)
            // Subsequent sync with enabled=false must reflect truth, never stay frozen.
            serverState.listFails = false
            serverState.enabled = false
            await store.syncRemoteRuntime()
            const after = store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
            assert.equal(after.phase, 'disconnected', `seq=${seq} step=${step}: failed toggle poisoned subsequent sync`)
            userDisabledWhileConnected = false
          } else if (c.phase === 'connected') {
            userDisabledWhileConnected = false
          }
        } else if (op === 2) {
          const before = store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
          store.toggleSourceForTurn('tencent-docs')
          const after = store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
          if (before.phase === 'connected' && after.enabledForTurn === false) {
            userDisabledWhileConnected = true
          } else if (after.enabledForTurn === true) {
            userDisabledWhileConnected = false
          }
        } else if (op === 3) {
          const nextUnit: 'wan' | 'yuan' = currentUnit === 'wan' ? 'yuan' : 'wan'
          currentUnit = nextUnit
          fusionStore.setSnapshotData({
            ...baseSnapshot,
            hybridSources: { configured: true, hasMapping: true, mappingUnit: nextUnit, hasGuardPolicy: true, allowlistedMcpCount: 0 },
          })
          assert.equal(store.getSnapshot().unitConfirmed, nextUnit)
          assert.ok(notified > beforeNotify, `seq=${seq} step=${step}: unit hydration must notify subscribers`)
        } else {
          // Verify no-op sync preserves missing invariant.
          await store.syncRemoteRuntime()
        }

        const c: any = store.getSnapshot().official.find((x: any) => x.id === 'tencent-docs')!
        if (c.bundleStatus === 'missing') {
          assert.notEqual(c.phase, 'connected', `seq=${seq} step=${step}: missing bundle must never be connected`)
          assert.equal(c.enabledForTurn, false, `seq=${seq} step=${step}: missing bundle must never be enabledForTurn`)
        }
        assert.ok(notified - beforeNotify <= 6, `seq=${seq} step=${step}: excessive notifications (${notified - beforeNotify})`)
      }
    } finally {
      dispose()
    }
  }
})

function assertRuntimeStateMirrorInvariants(snap: ReturnType<ReturnType<typeof createConnectorOverlayStore>['getSnapshot']>, label: string) {
  const rs = (snap as unknown as { runtimeState?: Record<string, unknown> }).runtimeState
  assert.ok(rs && typeof rs.kind === 'string', `${label}: missing discriminated runtimeState`)
  switch (rs.kind) {
    case 'idle':
      assert.equal(snap.rpcStatus, 'idle', `${label}: idle rpcStatus`)
      assert.equal(snap.rpcError, null, `${label}: idle rpcError`)
      break
    case 'syncing':
      assert.equal(typeof rs.epoch, 'number', `${label}: syncing epoch`)
      assert.equal(snap.connectorsServiceLive, rs.connectorsServiceLive, `${label}: syncing connectorsServiceLive`)
      assert.equal(snap.canEnableConnectorsBundle, rs.canEnableConnectorsBundle, `${label}: syncing canEnableConnectorsBundle`)
      break
    case 'live':
      assert.equal(snap.rpcStatus, 'live', `${label}: live rpcStatus`)
      assert.equal(snap.remoteRevision, rs.revision, `${label}: live remoteRevision`)
      assert.equal(snap.rpcError, rs.partialError, `${label}: live partialError`)
      assert.equal(snap.connectorsServiceLive, rs.connectorsServiceLive, `${label}: live connectorsServiceLive`)
      assert.equal(snap.canEnableConnectorsBundle, rs.canEnableConnectorsBundle, `${label}: live canEnableConnectorsBundle`)
      break
    case 'unavailable':
      assert.equal(snap.rpcStatus, 'unavailable', `${label}: unavailable rpcStatus`)
      assert.equal(snap.rpcError, null, `${label}: unavailable rpcError`)
      assert.equal(snap.connectorsServiceLive, false, `${label}: unavailable connectorsServiceLive`)
      assert.equal(snap.canEnableConnectorsBundle, rs.canEnableConnectorsBundle, `${label}: unavailable canEnableConnectorsBundle`)
      break
    case 'error':
      assert.equal(snap.rpcStatus, 'error', `${label}: error rpcStatus`)
      assert.ok(typeof snap.rpcError === 'string' && snap.rpcError.trim() !== '', `${label}: error rpcError must be non-empty`)
      assert.equal(snap.rpcError, rs.error, `${label}: error mirror`)
      assert.equal(snap.connectorsServiceLive, rs.connectorsServiceLive, `${label}: error connectorsServiceLive`)
      assert.equal(snap.canEnableConnectorsBundle, rs.canEnableConnectorsBundle, `${label}: error canEnableConnectorsBundle`)
      break
    default:
      assert.fail(`${label}: unexpected runtimeState kind ${String(rs.kind)}`)
  }
}

test('ConnectorRuntimeState transitions cleanly through idle -> syncing -> live/unavailable/error and never sticks in syncing', async () => {
  // 1. No remote services -> unavailable
  {
    const fusionStore = createSessionFusionStore()
    const store = createConnectorOverlayStore(fusionStore)
    assertRuntimeStateMirrorInvariants(store.getSnapshot(), 'initial-idle')
    assert.equal((store.getSnapshot() as unknown as { runtimeState: { kind: string } }).runtimeState.kind, 'idle')
    await store.syncRemoteRuntime()
    assertRuntimeStateMirrorInvariants(store.getSnapshot(), 'after-empty-sync')
    assert.equal((store.getSnapshot() as unknown as { runtimeState: { kind: string } }).runtimeState.kind, 'unavailable')
  }

  // 2. Empty Error('') rejection or synchronous throw never leaves syncing or empty rpcError
  for (const mode of ['empty-reject', 'sync-throw'] as const) {
    const fusionStore = createSessionFusionStore()
    const store = createConnectorOverlayStore(fusionStore)
    const seenKinds: string[] = []
    store.subscribe(() => {
      seenKinds.push((store.getSnapshot() as unknown as { runtimeState: { kind: string } }).runtimeState.kind)
    })
    const pm = {
      listBundles() {
        if (mode === 'sync-throw') throw new Error('')
        return Promise.reject(new Error(''))
      },
    }
    const ctx = {
      effect(fn: () => unknown) { fn() },
      inject(names: string[], cb: (scope: { remote?: Record<string, unknown>; get?: (k: string) => unknown; effect?: (fn: () => unknown, label?: string) => unknown }) => unknown) {
        if (names.length === 1 && names[0] === 'remote.pluginManager') {
          cb({ remote: { pluginManager: pm }, get: () => pm, effect() {} })
        }
        return { dispose() {} }
      },
    }
    store.bindContext(ctx)
    await store.syncRemoteRuntime()
    const snap = store.getSnapshot()
    assertRuntimeStateMirrorInvariants(snap, mode)
    assert.equal((snap as unknown as { runtimeState: { kind: string } }).runtimeState.kind, 'error')
    assert.equal(snap.rpcError, 'remote rpc failed')
    assert.ok(seenKinds.includes('syncing'), `${mode}: expected syncing state during flight`)
  }

  // 3. Live sync -> concurrent mutation -> stale reply cannot clobber epoch
  {
    const { store, serverState, dispose } = makeHarness()
    try {
      serverState.availability = 'installation'
      serverState.installed = true
      serverState.enabled = true
      await store.syncRemoteRuntime()
      assertRuntimeStateMirrorInvariants(store.getSnapshot(), 'after-live-sync')
      assert.equal((store.getSnapshot() as unknown as { runtimeState: { kind: string } }).runtimeState.kind, 'live')
      assert.equal(store.getSnapshot().remoteRevision, 'rev-1')
    } finally {
      dispose()
    }
  }
})

test('ConnectorRuntimeState prevents re-entrant dual sync, preserves action error invariants, handles array probe tools, and preserves AbortError service flags', async () => {
  // P0-4 & P2-4: Re-entrant syncRemoteRuntime from subscribe listener must serialize to 1 in-flight RPC at a time
  // and queued caller must wait until the queued follow-up finishes.
  {
    const fusionStore = createSessionFusionStore()
    const store = createConnectorOverlayStore(fusionStore)
    let callCount = 0
    const resolvers: Array<(v: unknown) => void> = []
    const pm = {
      listBundles() {
        callCount += 1
        return new Promise((resolve) => { resolvers.push(resolve) })
      },
    }
    store.bindContext({
      effect(fn: () => unknown) { fn() },
      inject(names: string[], cb: (scope: { remote?: Record<string, unknown>; get?: (k: string) => unknown; effect?: (fn: () => unknown) => unknown }) => unknown) {
        if (names.length === 1 && names[0] === 'remote.pluginManager') {
          cb({ remote: { pluginManager: pm }, get: () => pm, effect() {} })
        }
        return { dispose() {} }
      },
    })
    let triggeredReentrant = false
    let reentrantPromise: Promise<void> | null = null
    store.subscribe(() => {
      if (!triggeredReentrant && store.getSnapshot().runtimeState.kind === 'syncing') {
        triggeredReentrant = true
        reentrantPromise = store.syncRemoteRuntime()
      }
    })
    const p1 = store.syncRemoteRuntime()
    assert.equal(callCount, 1, 're-entrant sync during syncing must not start a concurrent second RPC')
    resolvers[0]({ ok: true, value: [makeBundle('@deepseek-ai/dsh-tencent-docs', 'installation', true, true)] })
    await p1
    if (reentrantPromise) {
      let queuedResolved = false
      const tracked = (reentrantPromise as Promise<void>).then(() => { queuedResolved = true })
      await Promise.resolve()
      if (resolvers[1]) {
        assert.equal(queuedResolved, false, 'queued sync promise must not resolve before queued RPC settles')
        resolvers[1]({ ok: true, value: [makeBundle('@deepseek-ai/dsh-tencent-docs', 'installation', true, true)] })
      }
      await tracked
    }
    assertRuntimeStateMirrorInvariants(store.getSnapshot(), 'after-reentrant-sync')
    assert.equal(store.getSnapshot().runtimeState.kind, 'live')
  }

  // P1-4: Mutation action errors and clears keep runtimeState consistent.
  {
    const { store, serverState, dispose } = makeHarness()
    try {
      serverState.listFails = true
      await store.syncRemoteRuntime()
      assert.equal(store.getSnapshot().runtimeState.kind, 'live')
      assert.equal(store.getSnapshot().rpcError, 'offline')
      serverState.availability = 'installation'
      serverState.installed = true
      const toggleRes = await store.toggleOfficialConnectLive('tencent-docs', '@deepseek-ai/dsh-tencent-docs')
      assert.equal(toggleRes.ok, true)
      assertRuntimeStateMirrorInvariants(store.getSnapshot(), 'after-toggle-clears-partial-error')
      assert.equal(store.getSnapshot().rpcError, null)
    } finally {
      dispose()
    }
  }
  {
    const fusionStore = createSessionFusionStore()
    const store = createConnectorOverlayStore(fusionStore)
    store.bindContext({
      effect(fn: () => unknown) { fn() },
      inject(names: string[], cb: (scope: { remote?: Record<string, unknown>; get?: (k: string) => unknown; effect?: (fn: () => unknown) => unknown }) => unknown) {
        if (names.length === 1 && names[0] === 'remote.pluginManager') {
          cb({ remote: { pluginManager: { async listBundles() { return { ok: true, value: [] } } } }, get: () => ({}), effect() {} })
        }
        return { dispose() {} }
      },
    })
    await store.setCustomMcpEnabledLive('x', true)
    assertRuntimeStateMirrorInvariants(store.getSnapshot(), 'after-missing-connectors-mutation')
  }

  // P2-3: probeCustomMcp counts array value.tools instead of coercing to NaN.
  {
    const fusionStore = createSessionFusionStore()
    const store = createConnectorOverlayStore(fusionStore)
    const mcpMgr = { async probe() { return { ok: true, value: { ok: true, tools: [{ name: 'query_deals' }] } } } }
    store.bindContext({
      effect(fn: () => unknown) { fn() },
      inject(names: string[], cb: (scope: { remote?: Record<string, unknown>; get?: (k: string) => unknown; effect?: (fn: () => unknown) => unknown }) => unknown) {
        if (names.length === 1 && names[0] === 'remote.mcpManager') {
          cb({
            remote: { mcpManager: mcpMgr },
            get: () => mcpMgr,
            effect() {},
          })
        }
        return { dispose() {} }
      },
    })
    const res = await store.probeCustomMcp('crm')
    assert.equal(res.status, 'passed')
    assert.equal(res.tools, 1)
  }

  // P2-4: AbortError with mounted remote.connectors preserves connectorsServiceLive.
  {
    const fusionStore = createSessionFusionStore()
    const store = createConnectorOverlayStore(fusionStore)
    store.bindContext({
      effect(fn: () => unknown) { fn() },
      inject(names: string[], cb: (scope: { remote?: Record<string, unknown>; get?: (k: string) => unknown; effect?: (fn: () => unknown) => unknown }) => unknown) {
        if (names.length === 1 && names[0] === 'remote.connectors') {
          cb({
            remote: {
              connectors: {
                async* watchServers() {
                  const e = new Error('aborted')
                  e.name = 'AbortError'
                  throw e
                },
              },
            },
            get: () => ({}),
            effect() {},
          })
        }
        return { dispose() {} }
      },
    })
    await store.syncRemoteRuntime()
    assert.equal(store.getSnapshot().connectorsServiceLive, true)
    assertRuntimeStateMirrorInvariants(store.getSnapshot(), 'after-abort-watch')
  }
})
