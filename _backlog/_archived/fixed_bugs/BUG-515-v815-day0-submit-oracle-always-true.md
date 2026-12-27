---
status: 已修
severity: P1
opened: 2026-12-27
source: toolchain
---

# BUG-515：US-V8-15 Day0 提交 oracle 恒真：wait 命中固定状态节点，no-op 提交也 PASS

> 严重级别：P1｜发现：2026-12-27｜状态：已修

## 抓法

只读审计 runner.ts:1243-1281：wait 条件含恒渲染的 .dbt-v8-day0-status，day0Worked 只有否定断言；trace draftRemainingLen=34 仍 ok=true

## 症状

US-V8-15 的 Day0 提交 oracle 形同虚设：

- wait 条件 `Boolean(document.querySelector('[role="alert"]')) || Boolean(document.querySelector('.dbt-v8-day0-status'))` 里，`.dbt-v8-day0-status` 是 Day0ColdStart 恒渲染的 `<p>`（deal-board-view.ts:793），第一次轮询就为真，wait 立刻返回；
- `day0Worked = hasWorkspaceBinding && !/工作区|mismatch|不匹配/i.test(afterSubmit.alertText)` 只有否定条件，没有「会话已创建 / 草稿已清空 / 有成功提示」的正向要求；
- `draftRemainingLen` 只写进 summary，不参与 ok。

实跑 trace 的 `draftRemainingLen=34`（提交后输入框仍是原文），oracle 仍 `ok=true`；同一 run 的 `shots/01-day0-after-submit.png` 是稍后截的（占位符）。提交按钮若 no-op 或 disabled，alert 仍为空 → 照样 PASS。

## 分诊与授权

- 严重级：P1 — Day0 提交链路的 E2E 门恒真。
- 表面 / 边界：E2E 工具链 / ④ 真挂载
- DSH 不变量：fail-loud；no-op 提交必须 FAIL
- 触及面：none
- 授权：自授权（P1/P2 修理型）

## 复现

复现状态：稳定 — 修前 US-V8-15 trace `draftRemainingLen=34` 仍 ok=true

```sh
grep -o 'hasWorkspaceBinding[^}]*' runtime/e2e-runs/20261227-053305-us-v8-15/trace.jsonl | cut -c1-160
# hasWorkspaceBinding=true, alert="", draftRemainingLen=34, hostCodes={...}
```

## 预期合同及出处

US-V8-15 charter「Day 0 冷启动提交链路」：提交后应拉起会话且不无故清空草稿；用户可见 oracle 应验证提交成功状态。

## 根因

wait 命中恒存在的 `.dbt-v8-day0-status`；`day0Worked` 只有否定断言；`draftRemainingLen` 未入 ok。后来修正过程中还发现：草稿清空早于 `/api/session/create`，以及 `session/list` URL 被误认成 session create。

## 去重

已修 BUG-436（Day0 冷启动 workspace 不匹配/草稿被吞）与 BUG-454（冷启动吞 refresh error）；无活跃卡。

## 修法

`evaluateDay0SubmitOracle` / `isDay0SubmitWaitReady` / `isDay0SessionCreateRequest`：wait 等真实状态迁移；ok 要求 alert 为空、草稿清空或离开 Day0、且观察到 `/api/session/create` 成功或离开 Day0。

## 牵出的失败类

同机制第 1 次｜处置：类修。E2E wait/oracle 在无状态迁移时 fail-open。同组 BUG-514/517。

## 修复判据

- wait 等真实状态迁移（输入框清空 / 新会话行出现 / `POST /api/session/create` 200）；
- ok 要求 `alertText === ''` 且草稿已清空且会话创建（或页面离开 Day0）；
- 加「submit no-op 必须 FAIL」负控。

授权：自授权（P1/P2 修理型）

去向：none

## 修复落地（2026-12-27）

审查：通过 — review-e2e1, 2026-12-27, BUG-514/515/516/517/533 interrogate；lead 复跑 e2e-toolkit 24/24 与 BUG 过滤 7/7 退出 0，并核对 US-V8-15 20261227-120021 收据 passed。P2：missing status 的 session/create 仍可被当成成功，不阻塞本卡。

Day0 oracle 改为正向状态迁移。红：临时把 Day0 ok 改回只看 binding/alert 后，`node --test --test-name-pattern='BUG-51[4-7]|BUG-533' tests/probes/e2e-toolkit.unit.test.ts` exit 1，信号 `BUG-515 submit no-op with leftover draft must FAIL`。绿：恢复后同一文件 24/24；`runtime/e2e-runs/20261227-120021-us-v8-15` PASS，trace `draftRemainingLen=0, leftDay0=true, sessionStarted=true`。修前 hunt 的 US-V8-15 是 wash-green（draftRemainingLen=34 仍 ok=true），不能当 red.exit。未跑 `pnpm check`。

```json fix-evidence
{
  "changes": [
    "probes/e2e/session.ts",
    "probes/e2e/runner.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-51[4-7]|BUG-533' tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "injected fail-open: BUG-515 submit no-op with leftover draft must FAIL; true !== false"
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0,
    "output": "24/24 pass; US-V8-15 20261227-120021 PASS draftRemainingLen=0 leftDay0=true sessionStarted=true"
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 Day0 状态节点出现或 alert 为空就等于提交成功；实测 no-op 提交后草稿仍在且 oracle 恒真。"
}
```
