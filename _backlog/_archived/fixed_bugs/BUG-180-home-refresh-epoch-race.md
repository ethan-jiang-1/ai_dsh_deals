---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-180：HomeView.load() 与 store.forceRefresh() 两条刷新链无共享 epoch：慢的旧响应覆盖后发起的较新快照

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

client 真 Home 组件 + 受控 deferred fetch：forceRefresh 新快照后，更早的 load 旧响应返回覆盖 store 与 data。

## 症状

HomeView.load() 与 store.forceRefresh() 两条刷新链无共享 epoch：先点顶栏重新读取（load 旧请求）再点 dock 重新读取（forceRefresh 新快照 2026-12-22 先返回），随后更早的 load 旧响应 2026-12-18 返回，store.snapshot.asOf 被覆盖回 2026-12-18，Home 的 data 也是 2026-12-18。

## 分诊与授权

- 严重级：P2 — 需要两条入口的刷新重叠才触发；与 BUG-132 根因不同（即便修了 132，该 epoch 竞态仍在）。
- 表面 / 边界：client（HomeView load / session-fusion forceRefresh）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/client-followup/repro-home-refresh-epoch-race.ts`（exit 1 = 缺陷复现）。

依据：同页同 URL 两个「重新读取」入口（顶栏 onRefresh→HomeView.load，index.ts:1176-1216；侧栏 dock→store.forceRefresh，cockpit-dock.ts:277-280）应只有最新一次请求的结果生效。

## 根因（假设 → 已证）

已证 — 两条链各自 fetch、各自 setSnapshotData；forceRefresh 只看自己的 inflight，HomeView.load 完全不看；没有 request epoch / 共享 inflight。

## 修法

新增共享 snapshot epoch（beginSnapshotRequest/isSnapshotRequestCurrent），store 与 HomeView.load 都领 epoch，旧响应丢弃。

## 牵出的失败类

同「双刷新链无 epoch」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（旧响应被丢弃，store.asOf 保持新值）；修前 exit 1。
- 负控/邻接：单条链的正常刷新不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/client-state-edge.client.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/client-followup/repro-home-refresh-epoch-race.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/client-followup/repro-home-refresh-epoch-race.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/client-state-edge.client.test.ts"
  }
}
```
