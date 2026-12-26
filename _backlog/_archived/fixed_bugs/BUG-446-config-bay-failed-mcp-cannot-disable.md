---
status: 已修
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-446：ConfigBayView 无法停用已启用但连接失败或连接中的自定义 MCP 服务（按钮仍发送 enabled: true）

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 恢复配置态 enabled 与运行态 phase 的解耦语义。

## 抓法

读 connector-model.ts 与 config-bay-view.ts 后渲染失败态 MCP 服务并验证 onClick 参数

## 症状

当一个在配置中已启用（`enabled: true`）的自定义 MCP 服务处于 `failed`（如 `ECONNREFUSED`）或 `connecting` 状态时，IT 控制台系统页的操作按钮仍显示「启用」（`bayEnableBtn`），点击后向 Host 发送 `setCustomMcpEnabledLive('s1', true)` 而非 `false`；若该服务是 `inherited: true`（无删除按钮），用户在界面上完全无法将其关闭。

## 复现

1. 构造自定义服务行 `{ id: 's1', serverName: 'broken_srv', url: 'https://x.local/mcp', phase: 'failed', error: 'ECONNREFUSED', inherited: true, tools: [] }`。
2. 渲染 `ConfigBayView`（`configPerspective: 'it', configTab: 'systems'`）并读取 `mcp-toggle-broken_srv` 按钮文本与点击参数。
3. 实测输出：`label=bayEnableBtn, onClickArgs=["s1",true]`（预期按钮应允许停用并传 `["s1", false]`）。

## 根因定位

- `packages/dsh-deals-butler/src/client/connector-model.ts:118-131, 1545-1573` 的 `CustomMcpItem` 丢弃了配置态 `enabled` 布尔值，只保留运行时 `phase`。
- `packages/dsh-deals-butler/src/client/config-bay-view.ts:320, 348-352` 用 `const isOn = srv.phase === 'connected'` 判断开关状态，`failed`/`connecting` 都被当成已停用。

## 预期合同

开关按钮的动作方向应由配置态 `configuredEnabled`（`srv.enabled !== false`）决定，而不是仅看运行态是否 `connected`。（注意修复时勿破坏 `BUG-407` 单测：状态徽标应使用独立文案而非混用 `bayDisableBtn`。）

## 根因

同上（已证）。

## 修法

在 `connector-model.ts` 为 `CustomMcpItem` 增加显式 `enabled: boolean`（`srv?.enabled !== false`）并贯穿全部在线/离线映射与 CRUD 助手；`config-bay-view.ts` 状态徽章使用 `bayBundleFailed/Connecting/Enabled/Disabled`，启停按钮按 `srv.enabled !== false` 反转，并诚实收窄 `BUG-407` 徽章断言。

授权：用户 2026-12-26 /goal 授权（Wave 2 W2-D）

## 牵出的失败类
mistakeClass: connector-state-projection-mismatch

把「运行时连接态（connected/failed/connecting）」与「配置启用态（enabled/disabled）」压扁进单个 `phase` 字段，导致错误状态丢失控制能力。

## 证据面与未验证边界

- 已证：`ConfigBayView` 组件树渲染与 `onClick` 参数实测复现。
- 未证：未挂载真实故障 MCP 服务器做 RPC 往返。

## 修复判据

1. `CustomMcpItem` 显式保留 `enabled: boolean`，`ConfigBayView` 按 `srv.enabled` 显示停用/启用并发送 `!srv.enabled`。
2. 补 `BUG-407` 兼容的 `failed + enabled` 单测。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W2-D/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：在 `connector-model.ts` 为 `CustomMcpItem` 增加显式 `enabled: boolean`（`srv?.enabled !== false`）并贯穿全部在线/离线映射与 CRUD 助手；`config-bay-view.ts` 状态徽章使用 `bayBundleFailed/Connecting/Enabled/Disabled`，启停按钮按 `srv.enabled !== false` 反转，并诚实收窄 `BUG-407` 徽章断言。
- 未验证边界：真实第三方失败 MCP 服务端到端停用未连接实测；离线/在线状态机矩阵与单测全绿。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "tests/client/connector-state-guards.client.test.ts",
    "tests/client/wave2-configbay-and-command.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/connector-state-guards.client.test.ts tests/client/phase2-dsh-native.client.test.ts tests/client/wave2-configbay-and-command.client.test.ts",
    "exit": 1,
    "output": "BUG-446: CustomMcpItem keeps configured enabled separate from runtime phase ... AssertionError: undefined !== true"
  },
  "green": {
    "command": "node --test tests/client/connector-state-guards.client.test.ts tests/client/phase2-dsh-native.client.test.ts tests/client/wave2-configbay-and-command.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-configbay-and-command.client.test.ts"
  },
  "mistakeClass": "connector-state-projection-mismatch",
  "leverageLayer": "L1"
}
```
