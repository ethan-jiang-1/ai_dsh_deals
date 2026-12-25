---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-338：capacityOf 返回 avail=0 被 if(avail>=1) 忽略，仍按并发 spawn 触发 ACTIVATION_LIMIT_REACHED

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane E：fake subagents 共享 pool 模拟 capacity 6/6 与 5/6，runMultiRoleWorkflow 仍并发 startActivation 3 次，全波 degraded

## 症状

`capacityOf` 返回 `avail === 0` 时被忽略：`const avail = cap.limit - cap.running; if (Number.isFinite(avail) && avail >= 1) maxConcurrency = Math.min(maxConcurrency, avail)`。注释说「Keep workflow limit when capacityOf is unavailable on mock parent agents」，但 `avail===0` 也被同一条件放过 → 不收敛，仍按 `maxConcurrentAgents` 并发 spawn；真实 DSH `ActivationPool.reserve` 在满员时同步抛 `ACTIVATION_LIMIT_REACHED`，每步被 catch 记 error → degraded。

## 分诊与授权

- 严重级：P2 — 后果是 degraded 而非错误结论；需父 agent 已满员。
- 表面 / 边界：`tools/workflow-runner.ts` capacity 收敛 / ② 行为
- DSH 不变量：容量不足应等待/退避，不应把「无容量」当「capacityOf 不可用」
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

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

## 修法

capacityOf avail=0 不再 spawn，步骤记 error/degraded 而非 ACTIVATION_LIMIT_REACHED。

## 修复判据

回归测试 `tests/tools/multi-role-workflow-runner.tooling.test.ts`（含 BUG-338）通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/engine/workflow-audit-core.ts",
    "tools/workflow-cli.ts",
    "checks/verify.ts",
    "tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "tests/engine/workflow-gate-core.contract.test.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-338' tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "exit": 1,
    "output": "BUG-338 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-338' tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/multi-role-workflow-runner.tooling.test.ts"
  },
  "mistakeClass": "zero-capacity-treated-unknown",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
