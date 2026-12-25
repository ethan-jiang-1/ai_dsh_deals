---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-343：手写 enabled:false 的 workflowOverrides 经 prior 原样保留，studio 后续保存再落盘也不被拒

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane C：先手写 enabled:false → studio 无关保存 ok:true 且磁盘仍 enabled:false（disabledByOverride=true）；直接发 enabled:false 则被拒

## 症状

prior 不重校：手写 `enabled:false` 的 workflowOverrides 后，studio 任何无关保存（例如改 humanApprovalBeforeStart）→ `ok:true`，磁盘仍 `enabled:false`，loader 得 `disabledByOverride=true`；而直接发 `enabled:false` 会被拒（「不允许停用核心多角色核查流程」）。`:705-714` 对 prior workflowOverrides 只按 v2/归属过滤后直接赋值，不经 `validateAndMergeWorkflowEntry`；`applyWorkflowOverride` 对 `enabled:false` 不产生 warning。

## 分诊与授权

- 严重级：P2 — prior 绕过「拒停用核心 v2 流程」的规则（需先有手写文件）。
- 表面 / 边界：`engine/archetype-override-store.ts` 的 prior 合并 / ② 行为
- DSH 不变量：fail-loud（不可停用核心 v2）
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-c/c5-prior-enabled-false.ts`
边界：`archetype-override-store.ts:705-714` — 实际：直接发 `enabled:false` 被拒；prior 已有则后续无关保存 `ok:true` 且磁盘仍 `enabled:false`、`disabledByOverride=true`。与 owner Note:18 的「拒停用 v2 流程」冲突。

## 根因（假设 → 已证）

prior workflowOverrides 直接看不经 `validateAndMergeWorkflowEntry`；`applyWorkflowOverride` 对 `enabled:false` 不 warning。

## 牵出的失败类

prior 状态不复核绕过校验（prior bypasses validation）｜处置：本轮仅建卡。

## 修法

prior hand-written workflows.override.json 不再原样拷贝：经 validateAndMergeWorkflowEntry 走同一套校验（enabled:false、放宽 invariant 等硬拦）；即使本次 payload 只有 economics/experience，也先 revalidate 既有 workflows 文件。

## 修复判据

手写 enabled:false 的 prior 下任何 studio save 返回 ok:false；正常 prior 保存仍 ok（既有测试）。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B1（首轮 P1 反代 origin 回归已回退，P2 快照上限/修剪已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/archetype-override-store.ts",
    "tests/engine/archetype-override-store.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-343' tests/engine/archetype-override-store.contract.test.ts",
    "exit": 1,
    "output": "BUG-343 新回归断言在修复前失败（红；已在 e390b30 worktree 复跑）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-343' tests/engine/archetype-override-store.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/archetype-override-store.contract.test.ts"
  },
  "mistakeClass": "prior-override-revalidation-bypass",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态与安全信号校验；无编译期类型或集中门禁可直接捕获"
}
```
