/**
 * Repro: HomeView.load() 与 store.forceRefresh() 是两条完全独立的 fetch 链，没有共享 epoch。
 * 先点顶栏「重新读取」（HomeView.load，index.ts:1184-1216）→ 再点侧栏账本 dock 的快刷
 * （store.forceRefresh，cockpit-dock.ts:277-280），让后发起的 dock 请求先返回新快照，
 * 再让更早的顶栏请求返回旧快照：旧响应把 fusion store 的新快照覆盖回旧值。
 *
 * 证据面：用 effect-capable 的最小 hook runtime 挂载真实 Home 组件，deferred fetch 控制
 * 两次 HTTP 响应顺序；没有改产品代码。注意 effect-hooks.ts 是 tests helper 的修正副本
 * （原 helper 的 mount() 初始 effect 根本不运行，见 repro-client-hooks-initial-effect.ts）。
 * 缺陷在时 exit 1（AssertionError）。
 */
import assert from 'node:assert/strict'
import { hookReact, mount } from './effect-hooks.ts'

type Deferred = { promise: Promise<any>; resolve: (v: any) => void; reject: (e: any) => void }
function deferred(): Deferred {
  let resolve: any, reject: any
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}
const pending: any[] = []
;(globalThis as any).fetch = () => {
  const d = deferred()
  pending.push(d)
  return d.promise
}
let def: any
;(globalThis as any).window = { __ModuleLoader__: { load(v: any) { def = v } }, innerWidth: 1440, innerHeight: 900 }
await import('../../../../packages/dsh-deals-butler/src/client/index.ts')
const plugin = def.factory((name: any) => { if (name === 'react') return hookReact; throw new Error('unexpected ' + name) })

const t = (k: string) => k
const regs: any[] = []
const ctx: any = {
  effect: (fn: any) => fn(),
  locale: { register: () => () => {}, bind: () => t },
  slots: { inject: (_n: string, fn: any) => fn(), register: (opts: any, comp: any) => { regs.push({ opts, comp }); return () => {} } },
  layout: { panelInfo: { getSnapshot: () => ({ activePanelId: 'deals' }) }, selectPanel: () => {} },
  get: () => undefined,
}
plugin.apply(ctx)
await Promise.resolve(); await Promise.resolve()
const home = regs.find((r: any) => r.opts.name === 'main' && r.opts.key === 'deals').comp
const root = mount(home, {
  t,
  useSessions: (sel: any) => sel({ ids: [], byId: {} }),
  useWorkspaces: (sel: any) => sel({ archivedSessionIds: [] }),
})
await Promise.resolve(); await Promise.resolve()
assert.equal(pending.length, 2, 'fixture: apply ensureLoaded + Home mount load are both in-flight')

const base: any = {
  ok: true, shellMode: 'standalone', asOf: '2026-12-18', quarter: '2026Q4',
  generatedAt: '2026-12-18T00:00:00Z', overview: { figures: { gapCents: 1 } },
  quotes: { quotes: [] }, health: { opportunities: [], attention: [], needsVerification: [] },
}
const resp = (payload: any) => ({ ok: true, status: 200, async json() { return payload } })
const flush = async () => { await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)) }

pending[1].resolve(resp(base)) // HomeView.load first (mount)
await flush()
pending[0].resolve(resp(base)) // apply's ensureLoaded
await flush()
assert.equal(plugin.fusionStore.getSnapshot().snapshot?.asOf, '2026-12-18')
assert.equal(root.element.props.data?.asOf, '2026-12-18')

// 1) 顶栏「重新读取」-> HomeView.load()
root.element.props.onRefresh()
await flush()
assert.equal(pending.length, 3, 'fixture: topbar load fetch is in flight')

// 2) 侧栏 dock「重新读取」-> store.forceRefresh()（另一条链；inflight 为 null）
const refreshPromise = plugin.fusionStore.forceRefresh((globalThis as any).fetch, '/deals-butler/snapshot')
await flush()
assert.equal(pending.length, 4, 'fixture: dock forceRefresh fetch is in flight')

// 3) 后发起的 dock 请求先返回新快照
const newer = { ...base, asOf: '2026-12-22', generatedAt: '2026-12-22T00:00:00Z' }
pending[3].resolve(resp(newer))
await flush()
assert.equal(plugin.fusionStore.getSnapshot().snapshot?.asOf, '2026-12-22', 'fixture: later dock refresh got new snapshot')

// 4) 更早的顶栏 load 慢响应随后返回旧快照
pending[2].resolve(resp(base))
await refreshPromise
await flush()
assert.equal(plugin.fusionStore.getSnapshot().snapshot?.asOf, '2026-12-22',
  `slow older HomeView.load response overwrote the newer snapshot: store=${plugin.fusionStore.getSnapshot().snapshot?.asOf}, homeData=${root.element.props.data?.asOf}`)
console.log('OK: out-of-order refresh responses do not overwrite the newer snapshot')
