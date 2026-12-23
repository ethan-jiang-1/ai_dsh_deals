---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-204：顶栏「重新读取」在 epoch 丢弃 + identity 订阅下永久卡在 loading（按钮 disabled）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L4 状态机序列：成功快照 → 顶栏刷新 500（snapshotError=upstream down）→ 再点刷新 + store.forceRefresh 返回同字符串 500 抢跑 → 旧的 Home load 成功响应被 epoch 丢弃

## 症状

顶栏「重新读取」可永久卡在 loading：成功快照 → 顶栏 refresh 收到 500（snapshotError='upstream down'，loading=false）→ 再点顶栏 refresh（loading=true）→ 侧栏 store.forceRefresh 先返回同一个 500 → 更早的顶栏 load 成功响应被 epoch guard 丢弃。final loading=true，刷新按钮 disabled=true，直到下一次 store 状态变化（可能永不出现）。index.ts:1252 注释自称「必须不把顶栏留在 loading」；订阅只比较 snapshot/snapshotError 的 identity，同字符串错误不算变化。

## 分诊与授权

- 严重级：P1 — 顶栏主刷新入口进入永久 loading、无法重试（需刷新页面）。
- 表面 / 边界：client index HomeView / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l4-home-loading-stuck.ts（lead 复跑 exit 1）：

  final loading = true | refresh button disabled = true
  AssertionError: topbar refresh is stuck: newer store forceRefresh settled (same error string as last time)

期望：较新的 store 刷新落地后 loading 回 false（按钮恢复可点）。

## 根因（假设 → 已证）

index.ts:1242-1256 订阅只在 snapshot/snapshotError identity 变化时 setState({loading:false})；1187-1233 的 epoch guard 提前 return 不清 loading；967-973 disabled: loading。

## 牵出的失败类

刷新 loading 状态机，第 1 次｜BUG-180 邻接回归（修法引入）｜处置：待用户决定修复。


## 修法

fusionStore 在 setSnapshotData/setSnapshotError/setRefreshError 递增 snapshotSettledSeq；HomeView 订阅同时比较 snapshotSettledSeq，即使错误字符串相同也能解除 loading。

## 修复判据

顶栏刷新与 store forceRefresh 重叠且返回相同错误字符串时，loading 最终回到 false。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-204

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/l4-home-loading-stuck.ts",
    "exit": 1,
    "output": "AssertionError: topbar refresh is stuck: newer store forceRefresh settled (same error string)"
  },
  "green": {
    "command": "node /tmp/l4-home-loading-stuck.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-state-guards.client.test.ts"
  }
}
```
