---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-333：workflow.limits.maxRetriesPerStep 从未被 runner 读取：声明 0 次重试仍会重试

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane E：limits.maxRetriesPerStep=0 + step exitGate.maxRetries=1 的合法 workflow 实跑 runMultiRoleWorkflow，观察 scope 被 spawn 2 次

## 症状

`workflow.limits.maxRetriesPerStep` 从未被 runner 读取：`const maxRetries = Math.min(MAX_WORKFLOW_RETRIES, Math.max(0, step.exitGate.maxRetries ?? 0))`（`workflow-runner.ts:529`）只读 step 级 `exitGate.maxRetries`。当 `limits.maxRetriesPerStep:0` 而 step 的 exitGate maxRetries=1 时，验证 `ok:true`、实际 spawn 2 次（scope-lock-audit 重试）；合同硬限 `maxRetriesPerStep ≤ 1` 的流程级上限对运行期无效。

## 分诊与授权

- 严重级：P2 — 流程级 limits 声明被忽略（预算/声明口径），与 E3 同族。
- 表面 / 边界：`tools/workflow-runner.ts` 重试预算 / ② 行为；`workflow-gate-core.ts:969-978,822-824` 验证器只查 step 级 0..1 与 limits 0..1，不交叉。
- DSH 不变量：声明 = 生效
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-e/e3-e4-limits.ts`（第一条）
边界：`workflow-runner.ts:529` — 实际输出：

```text
[E3 maxRetriesPerStep=0] limits= {"maxTotalAgents":6,"maxConcurrentAgents":3,"maxRetriesPerStep":0} validate.ok= true []
[E3 maxRetriesPerStep=0] scope calls=2 totalCalls=4 status=degraded
```

期望：`validate.ok=true` 的流程在 `maxRetriesPerStep=0` 时不该重试（scope-lock-audit 只 spawn 1 次）。

## 根因（假设 → 已证）

runner 只读 `step.exitGate.maxRetries`（`workflow-runner.ts:529`），完全不读 `workflow.limits.maxRetriesPerStep`；验证器也未做交叉校验。

## 牵出的失败类

workflow limits 只在验证期当上限、运行期不执行｜处置：本轮仅建卡。
