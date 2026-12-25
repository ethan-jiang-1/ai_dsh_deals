---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-331：dryRunMultiRoleWorkflow 不在首个 clarify/block 波次停，estimatedLlmCalls 仍报 2 而真实 runner 0 次派生

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane A：空 {} 输入调 dryRunMultiRoleWorkflow 与 runMultiRoleWorkflow 对照 predictedAction/estimatedLlmCalls 与实际 startActivation

## 症状

`dryRunMultiRoleWorkflow` 不在首个 clarify/block 波次停：空 `{}` 输入时报 `predictedAction block, estimatedLlmCalls 2`，而真实 runner 在 wave0 clarify 就 0 次派生。dryRun 的 `estimatedLlmCalls` 对 entry block/clarify 的流程仍按后续所有 llm step 计数（与 runner 实际顺序不符）。

## 分诊与授权

- 严重级：P2 — 预演估算过报（只影响工具展示/估算，不改账本与真实执行）。
- 表面 / 边界：`engine/workflow-gate-core.ts` dryRunMultiRoleWorkflow / ② 行为
- DSH 不变量：同源（dry-run 应预言 runner 真实行为）
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-a/a-dryrun-estimate.ts`
边界：`dryRunMultiRoleWorkflow`（`workflow-gate-core.ts:1912-2020`）对 entry gate 只设 predictedAction，不中断 estimatedLlmCalls 累加 — 实际输出：

```text
{} 输入: predictedAction block, estimatedLlmCalls 2
```

（真实 runner 在 wave0 clarify 0 次派生。）

## 根因（假设 → 已证）

dryRun 逐 step 统计 `estimatedLlmCalls` 时未按 entry gate 首次 block/clarify 的波次提前截止，与 runner 的 early return 顺序不一致。

## 牵出的失败类

预演与实际执行的分支顺序不一致（dry-run optimistic estimate）｜处置：本轮修复（dryrun-optimistic-estimate）。

## 修法

`dryRunMultiRoleWorkflow` 按波次聚合：只有整波既无 block 也无 clarify 才把该波 willRun 的 llm step 计入 `estimatedLlmCalls`（同波后续 step 不再虚计）；block 后同波后续 step 不再评估；approval-required 不计数（waves 仍列出）；遇到首个 block/clarify 波次后停止后续波。对照 runner 的逐 step entry 循环与波前 return。

## 修复判据

`{}` 输入 `predictedAction !== 'ready'` 且 `estimatedLlmCalls === 0`；其它既有 dryRun 估计测试保持绿。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-a（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch A（首轮 1 P1 同波 block 计数已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "tests/engine/workflow-gate-core.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-331' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-331 新回归测试在修复前失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-331' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "dryrun-optimistic-estimate",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态校验/行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
