---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-334：limits.maxTotalAgents 只数声明 step 不数实际 activation，重试让总 agent 数超上限

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane E：maxTotalAgents=1 + 1 step + maxRetries=1 的 workflow 验证通过后实跑，scope 被 spawn 2 次

## 症状

`limits.maxTotalAgents` 只数「声明的 llm step 数」（验证器 `workflow-gate-core.ts:838,983-989`），不数实际 activation：1 个 llm step + `maxRetriesPerStep:1` + `maxTotalAgents:1` 通过验证，却实际 spawn 2 个。出货 6 条 workflow 的 `maxTotalAgents`（01–05 为 4 = 2 step×2 次，06a 为 6 = 3 step×2 次）恰好等于「step 数×(1+重试)」，说明该字段本应按实际派生数计。重试可让上限翻倍（最多 6 step×2=12）。

## 分诊与授权

- 严重级：P2 — 「硬限 maxTotalAgents ≤ 6」的实际总 agent 数可被重试翻倍（预算口径）。
- 表面 / 边界：`engine/workflow-gate-core.ts` 验证 × `tools/workflow-runner.ts` 运行 / ② 行为
- DSH 不变量：硬限必须按实际派生数执行
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-e/e3-e4-limits.ts`（第二条）
边界：`workflow-gate-core.ts:838,901-902,983-989`、`workflow-runner.ts:529,547,916-930` — 实际输出：

```text
[E4 maxTotalAgents=1 + retry] limits= {"maxTotalAgents":1,"maxConcurrentAgents":3,"maxRetriesPerStep":1} validate.ok= true []
[E4 maxTotalAgents=1 + retry] scope calls=2 totalCalls=2 status=degraded
```

期望：`maxTotalAgents=1` 时最多 1 次 activation；或验证期把「step 数×(1+maxRetries)」计入上限。

## 根因（假设 → 已证）

验证器只 `llmStepCount > maxAgents` 计数（`workflow-gate-core.ts:983-989`），runner 全程无 spawn 计数，仅限并发（`workflow-runner.ts:916-930`）。

## 牵出的失败类

硬限只按声明 step 数不按实际派生（budget counted at declaration）｜处置：本轮仅建卡。
