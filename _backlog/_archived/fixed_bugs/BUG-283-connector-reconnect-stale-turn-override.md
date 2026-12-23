---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-283：官方连接器重连不清理sourceToggleOverrides，下次同步静默翻回禁用

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.04 连接器开关→断连→重连→同步序列）

## 症状
将官方连接器本轮开关置为关闭（`toggleSourceForTurn(false)`），再执行断连并重新连接（立即显示 `true`），一旦触发下一次 `syncRemoteRuntime()`，会被旧的 `sourceToggleOverrides` 静默翻回 `false`（禁用）。

## 分诊与授权
- 严重级：P1 — 用户明确重连后被后台同步静默禁用（BUG-109/110 邻接状态机错）
- 表面 / 边界：client 面板（`connector-model.ts:979, 1157, 1598`） / ② 行为
- DSH 不变量：不适用（状态机一致性）
- 触及面：公共行为 / 连接器状态机
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-2.ts`（CHECK 7b）
边界：`packages/dsh-deals-butler/src/client/connector-model.ts:979, 1157, 1598` — 实际输出：
```text
7b. After toggleSourceForTurn(false): false
7b. After disconnect+reconnect: { rightAfterReconnect: true, afterSync: false }
```

## 根因（假设 → 已证）
`toggleOfficialConnectLive` 更新 `enabledForTurn` 时未调用 `sourceToggleOverrides.delete(id)`。

## 牵出的失败类
覆盖 Map 在显式状态跃迁后未清理（邻接 BUG-109/110）｜处置：本轮仅建卡。

## 修法

Cleared sourceToggleOverrides.delete(id) on explicit connect/disconnect transitions in toggleOfficialConnectLive, toggleOfficialConnect, and setCustomMcpEnabledLive (both RPC-applied and local fallback paths).

## 修复判据

- After toggleSourceForTurn(false) -> disconnect -> reconnect -> syncRemoteRuntime(), enabledForTurn remains true.

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "tests/client/connector-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/connector-state-guards.client.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: actual false !== expected true"
  },
  "green": {
    "command": "node --test tests/client/connector-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  }
}
```
