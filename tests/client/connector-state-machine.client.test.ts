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

async function simpleWatch(signal: AbortSignal | undefined) {
  return {
    [Symbol.asyncIterator]() {
      let sent = false
      return {
        async next() {
          if (sent || signal?.aborted) return { done: true, value: undefined }
          sent = true
          return { done: false, value: { ok: true, value: { available: true, revision: 'rev-1', servers: [] } } }
        },
      }
    },
  }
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
