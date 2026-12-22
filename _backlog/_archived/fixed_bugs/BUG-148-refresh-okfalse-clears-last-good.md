---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-148：刷新收到 HTTP 200 的 ok:false 响应时清空上一次成功快照，失去 stale 展示

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

client-hooks 状态机：先设成功快照再让 forceRefresh 收到 ok:false，看 snapshot 是否保留。

## 症状

刷新收到 HTTP 200 但 `payload.ok === false` 的响应时，`forceRefresh/ensureLoaded` 走 setSnapshotError（把 snapshot 置 null）而不是 setRefreshError（保留旧快照）→ 上一次成功快照被清空、整页落到 EmptyState，没有 stale 提示；同函数 HTTP 非 2xx 分支却正确保留旧快照。

## 分诊与授权

- 严重级：P2 — 刷新失败后旧结果/状态丢失且无 stale 提示（VERIFICATION 的 stale 条款主要针对断网，ok:false 属权威空态，解释有边界）。
- 表面 / 边界：client（session-fusion / HomeView load）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/client-state/repro-refresh-okfalse-clears-last-good.ts`（exit 1 = 缺陷复现）。

依据：docs/verification/VERIFICATION.md 首页浏览器检查单 #7「刷新失败…仍显示上次结果…保留旧结果与时间」（现第 160 行）。

## 根因（假设 → 已证）

已证 — session-fusion.ts:139-142 的 HTTP 非 2xx 走 setRefreshError 保留旧快照，:145 的 payload.ok===false 走 setSnapshotError（:94-98 把 snapshot 置 null）。

## 修法

ok:false 在已有 snapshot 时走 setRefreshError（保留 last-good + stale 错误）；first-load ok:false 仍 setSnapshotError；两路并入共享 request handler。

## 牵出的失败类

同「刷新失败两条错误路径行为不一致」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（ok:false 后 snapshot 仍为上一份成功快照且有错误提示）；修前 exit 1。
- 负控/邻接：首次加载失败仍显示错误与重试；正常刷新不变。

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
    "command": "node tests/helpers/hunt2/client-state/repro-refresh-okfalse-clears-last-good.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/client-state/repro-refresh-okfalse-clears-last-good.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/client-state-edge.client.test.ts"
  }
}
```
