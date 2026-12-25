---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-338：capacityOf 返回 avail=0 被 if(avail>=1) 忽略，仍按并发 spawn 触发 ACTIVATION_LIMIT_REACHED

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane E：fake subagents 共享 pool 模拟 capacity 6/6 与 5/6，runMultiRoleWorkflow 仍并发 startActivation 3 次，全波 degraded

## 症状

`capacityOf` 返回 `avail === 0` 时被忽略：`const avail = cap.limit - cap.running; if (Number.isFinite(avail) && avail >= 1) maxConcurrency = Math.min(maxConcurrency, avail)`。注释说「Keep workflow limit when capacityOf is unavailable on mock parent agents」，但 `avail===0` 也被同一条件放过 → 不收敛，仍按 `maxConcurrentAgents` 并发 spawn；真实 DSH `ActivationPool.reserve` 在满员时同步抛 `ACTIVATION_LIMIT_REACHED`，每步被 catch 记 error → degraded。

## 分诊与授权

- 严重级：P2 — 后果是 degraded 而非错误结论；需父 agent 已满员。
- 表面 / 边界：`tools/workflow-runner.ts` capacity 收敛 / ② 行为
- DSH 不变量：容量不足应等待/退避，不应把「无容量」当「capacityOf 不可用」
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-e/e7-capacity-zero.ts`
边界：`workflow-runner.ts:916-925`（`avail >= 1`）、`:927-929` — 实际输出：

```text
[E7] capacity 6/6: startActivation calls=3 maxConcurrentAttempts=2 status=degraded verdict=不能接
[E7] capacity 5/6: startActivation calls=3 maxConcurrentAttempts=1 status=degraded verdict=不能接
```

期望：`avail===0` 时不 spawn 或等容量释放；现在满员时一次并发打满后整波 error。

## 根因（假设 → 已证）

`avail >= 1` 把「满员（0）」与「capacityOf 不可用（非有限）」合并处理，不收敛 maxConcurrency。

## 牵出的失败类

可用容量为 0 被当作服务不可用（capacity zero treated as unknown）｜处置：本轮仅建卡。
