---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-284：mapRemoteServerRows把error/connecting/disconnected远端MCP全标connected

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.04 连接器远端状态投影枚举测试）

## 症状
远端 MCP 服务器状态为 `'error'`、`'connecting'` 或 `'disconnected'` 时，`mapRemoteServerRows` 全部投影成 `phase: 'connected'`，让 UI 把故障或断连源算作活跃已连接数据源。

## 分诊与授权
- 严重级：P1 — 状态投影 fail-open，错误/连接中/断连源被误报为已连接（BUG-131 残留面）
- 表面 / 边界：client 面板（`connector-model.ts:1000`） / ② 行为
- DSH 不变量：fail-closed / 证据与降级硬约束 3
- 触及面：公共行为 / 连接器状态展示
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-2.ts`（CHECK 7c）
边界：`packages/dsh-deals-butler/src/client/connector-model.ts:1000` — 实际输出：
```text
7c. Remote server phases: [
  { name: 'erp_err', phase: 'connected' },
  { name: 'erp_conn', phase: 'connected' },
  { name: 'erp_disc', phase: 'connected' }
]
```

## 根因（假设 → 已证）
`const isOff = srv?.state === 'off' || srv?.state === 'failed' || srv?.enabled === false` 使用黑名单而非显式就绪态白名单，其余未知/错误态默认落入 `'connected'`。

## 牵出的失败类
黑名单默认 connected 造成 fail-open（BUG-131 同族）｜处置：本轮仅建卡。

## 修法

Switched mapRemoteServerRows to explicit ready whitelist READY_REMOTE_SERVER_STATES = Set(['ready', 'connected', 'running', 'on', 'ok', 'active']); 'connecting' maps to 'connecting'; enabled===false and all other/error/failed/disconnected/off/stopped/unknown states fail closed to 'disconnected' with enabledForTurn defaulting to false.

## 修复判据

- Only explicit ready whitelist states project phase='connected'; 'connecting' projects 'connecting'; error/failed/disconnected/off/stopped/unknown project 'disconnected'.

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
    "output": "FAIL: blacklist mapping projected error/connecting/disconnected/unknown as connected (and test fixed to return sync AsyncIterable)"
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
