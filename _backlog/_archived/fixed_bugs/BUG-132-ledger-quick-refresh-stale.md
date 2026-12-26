---
status: 已修
severity: P1
opened: 2026-12-22
source: e2e
---

# BUG-132：侧栏账本 dock 的「重新读取」只刷新 fusion store，不刷新首页三问：点了仍显示旧快照且无 stale 提示

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

真实隔离 harness + Chrome 页面：改盘上商机名后点侧栏 data-testid=deals-ledger-quick-refresh，读 .dbt-page 文本；与同页顶栏「重新读取」对拍。

## 症状

首页加载后把 `销售/商机表.csv` 的商机名改成「快刷新哨兵-名」，点左侧账本 dock 的「重新读取」按钮（`data-testid=deals-ledger-quick-refresh`，aria-label 与顶栏按钮同为「重新读取」）→ 1.5s 后 `.dbt-page` 仍显示旧名「江北机场智慧运维一期」，无新名字，也无任何 stale/失败提示。再点顶栏「重新读取」才出现新名。

点击后只有 fusion store 的 snapshot 更新（dock 计数等），首页三问仍是旧快照；两个同名按钮的行为分叉。

## 分诊与授权

- 严重级：P1 — 同一语义的「重新读取」两个出口分叉：点侧栏那个后仍看到旧金额/旧结论且无 stale 提示（5 次跑 4 次复现，收窄到 .dbt-page 后 3/3），用户可能据旧数字拍板。
- 表面 / 边界：e2e（真实 harness + Chrome 页面）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定（4/5，收窄断言后 3/3） — `node probes/ledger-quick-refresh.ts`（exit 1 = 缺陷复现）。

合同依据：docs/verification/VERIFICATION.md:158（首页浏览器检查单 #7）「刷新失败…保留旧结果与时间」；`locales.ts:712` 的 `refresh: '重新读取'` 同时用于顶栏与侧栏 dock。独立 oracle：同页顶栏「重新读取」点击会换到新数据。

## 根因（假设 → 已证）

已证 — HomeView 的快照存在 `makeHomeComponent` 的本地 useState（src/client/index.ts:1121），由 load()（1176-1210）写入；侧栏 dock 的 `handleRefresh`（src/client/cockpit-dock.ts:275-281）只调用 `store.forceRefresh`（session-fusion.ts:130-155），只写 fusionStore.snapshot；HomeView 只读 fusionState.shellMode，不消费 fusionState.snapshot，也没有回灌 HomeView state 的桥。

## 修法

Home 的 data/error 以 fusionStore snapshot 为共享源（订阅 snapshot/snapshotError 触发重渲染并清 loading），dock forceRefresh 后 .dbt-page 立即更新。

## 牵出的失败类

同「同一按钮语义两套 state 源、无共用刷新通道」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（点 dock 重新读取后 `.dbt-page` 出现新名字，与顶栏按钮一致）；修前 exit 1。
- 负控/邻接：顶栏按钮原行为不变；失败时 stale 提示不回归。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts"
  ],
  "red": {
    "command": "node probes/ledger-quick-refresh.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node probes/ledger-quick-refresh.ts",
    "exit": 0
  },
  "guard": {
    "path": "probes/browser/ledger-quick-refresh.ts"
  }
}
```
