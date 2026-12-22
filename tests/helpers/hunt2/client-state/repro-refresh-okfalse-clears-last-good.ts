/**
 * Repro: 已有可用快照时，刷新拿到 HTTP 200 的 {ok:false} 响应 → 旧快照被清空（snapshot=null）。
 * 合同：docs/verification/VERIFICATION.md:175「刷新失败 … 顶部出现『本次读取失败，仍显示上次结果』的 stale 提示，保留旧结果与时间」；
 *       session-fusion.ts:139-142 同一 forceRefresh 的 HTTP 非 2xx 分支用 setRefreshError 保留旧快照；
 *       但 session-fusion.ts:145 的 payload.ok===false 分支走 setSnapshotError，把 snapshot 置 null（:94-98）。
 * 缺陷存在时 exit 1（AssertionError）。
 */
import assert from 'node:assert/strict'
import { createSessionFusionStore } from '../../../../packages/dsh-deals-butler/src/client/session-fusion.ts'

const store = createSessionFusionStore()
const good = { ok: true, shellMode: 'standalone', asOf: '2026-12-18', quarter: '2026Q4', ledgerSignature: 'sig-1', overview: { figures: { gapCents: 123 } } }
store.setSnapshotData(good)
assert.equal(store.getSnapshot().snapshot?.ok, true, 'fixture: last good snapshot loaded')

const failingFetch = async () => ({
  ok: true,
  status: 200,
  async json() { return { ok: false, code: 'SNAPSHOT_FAILED', message: '读取失败（临时）', shellMode: 'standalone' } },
})
await store.forceRefresh(failingFetch, '/deals-butler/snapshot')
const after = store.getSnapshot()
assert.ok(after.snapshot, `refresh failure cleared the last good snapshot (snapshot=${JSON.stringify(after.snapshot)}, error=${JSON.stringify(after.snapshotError)})`)
assert.equal(after.snapshot.asOf, '2026-12-18')
console.log('OK: last good snapshot is preserved with snapshotError on an ok:false refresh')
