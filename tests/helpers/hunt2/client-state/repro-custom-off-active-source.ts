/**
 * Repro: 被关闭（state:'off'）的自定义 MCP 仍被当成「可用来源」塞进 seamExtensions.extraSources。
 * 合同：connector-model.ts:599-600 官方连接器只把 phase connected/expired 列入 activeExtraSources；
 *       getActiveSourceCount() (connector-model.ts:1422-1425) 也只数 connected。
 *       cockpit-seams.ts:286/341 把 extraSources 原样拼进「账本来源」；dock 用它显示来源数。
 * 缺陷存在时 exit 1（AssertionError）。
 */
import assert from 'node:assert/strict'
import { createSessionFusionStore } from '../../../../packages/dsh-deals-butler/src/client/session-fusion.ts'
import { createConnectorOverlayStore } from '../../../../packages/dsh-deals-butler/src/client/connector-model.ts'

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
let syncing = false
fusionStore.subscribe(() => { if (!syncing) { syncing = true; try { store.syncWithShell() } finally { syncing = false } } })
fusionStore.setSnapshotData({ ok: true, shellMode: 'standalone', snapshot: null })

await store.syncRemoteRuntime()
const snap = store.getSnapshot()
const off = snap.custom.find((c: any) => c.serverName === 'legacy_erp')
assert.equal(off?.phase, 'disconnected', 'fixture: legacy_erp is switched off')
assert.equal(store.getActiveSourceCount(), 1, 'fixture: only the on server counts as an active source')

const extra = fusionStore.getSnapshot().seamExtensions.extraSources ?? []
const listed = extra.filter((s: any) => s.id === 'srv-2')
assert.equal(
  listed.length,
  0,
  `disabled custom MCP (phase=disconnected) is still listed as an active read-only source: ${JSON.stringify(listed)}`,
)
console.log('OK: disabled custom MCP is not listed as an active source')
