---
status: 排查中
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-436：Day 0 冷启动提交与起手样例因 DATA_EMPTY 缺失 workspaceBinding 必报 WORKSPACE_MISMATCH 且同步清空草稿

> 严重级别：P1｜发现：2026-12-26｜状态：排查中

## 抓法

隔离 harness 实测 pnpm e2e:run --scenario US-V8-15 + Host 快照单元验证

## 症状

在空数据目录（`DATA_EMPTY`）打开首屏 Day 0 冷启动卡片（`Day0ColdStart`）后，输入报价描述点击提交或点击任意 1 条起手样例，均无法打开新会话，而是弹出红色警告「当前数据目录尚未绑定为工作区；已阻止跳转到错误目录的会话。」（`WORKSPACE_MISMATCH`），且输入框内已粘贴的文本被立即清空。

## 复现

1. 运行 `pnpm e2e:run --scenario US-V8-15`（隔离空目录 `v8-empty`）。
2. 或直接调用 Host `GET /deals-butler/snapshot`（空目录）：实测返回 `ok: false, code: "DATA_EMPTY"` 且 `workspaceBinding === undefined`。
3. 在页面 `.dbt-v8-day0-input` 输入报价文本并点击提交：实测 `hasWorkspaceBinding=false`，弹出 `WORKSPACE_MISMATCH` 警告，`draftRemainingLen=0`。

## 根因定位

- `packages/dsh-deals-butler/src/host/index.ts:382-434` 仅在 `ok: true` 分支返回 `workspaceBinding`，`DATA_EMPTY` / `DATA_DIR_NOT_FOUND` / `DATA_DIR_NOT_DIRECTORY` 分支均漏发。
- `packages/dsh-deals-butler/src/client/index.ts:1028-1035, 1162-1197` 将 `data?.workspaceBinding` 传给 `launchDealsSession`，缺失时必返 `WORKSPACE_MISMATCH`。
- `packages/dsh-deals-butler/src/client/deal-board-view.ts:575-587` 的 `submit()` 在 `onLaunchPrompt` 结果返回前同步执行 `setDraft('')`，失败时直接吞掉用户输入。

## 预期合同

V8 Day 0 零表冷启动应允许用户在无业务表时直接提交一段话进入 `deals` 会话；且任何提交失败不得静默清空用户草稿。

## 牵出的失败类

mistakeClass: v8-cross-module-seam-drift

Host 异常分支与 V8 冷启动 UI 的 `workspaceBinding` 契约脱节，且前端乐观清空草稿未等待异步结果。

## 证据面与未验证边界

- 已证：隔离 harness + 真实浏览器 `US-V8-15` 端到端失败复现 + Host handler 单元复现。
- 未证：真实模型回合与多工作区切换场景。

## 修复判据

1. `DATA_EMPTY` / 可恢复空目录响应包含合法 `workspaceBinding`（或前端对无绑定态走安全降级启动）。
2. `Day0ColdStart.submit()` 仅在 `onLaunchPrompt` 成功返回 `ok: true` 后清空草稿。
