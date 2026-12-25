---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-356：编程式 Layer 2 v2 workflow 注册跳过 validateMultiRoleWorkflowSpec 且不重建 v2Summary，带环也被接受

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane D：registry.register 一个带环 v2 workflow，v2 present 但 v2Summary=false、0 warning；对照目录加载路径会校验

## 症状

编程式 Layer 2 v2 workflow 注册不调 `validateMultiRoleWorkflowSpec`、不重建 `v2Summary`（目录路径会）：H07 实测 `v2` present 但 `v2Summary=false`；带环的 v2 也被接受且 0 warning；`/deal` 与投影把它当 v1 轻流程。`archetype-registry.ts:778-810` vs `:425-431/499`。

## 分诊与授权

- 严重级：P2 — 编程式 Layer 2 的 v2 校验缺失（环也被接受），且投影认作 v1。
- 表面 / 边界：`engine/archetype-registry.ts` 注册校验 × `blueprint-loader.ts` v2Summary / ③ 注册
- DSH 不变量：fail-loud；注册期校验与目录路径同源
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/H07-v2-programmatic.ts`（见 lane D report D7）：v2 present 但 v2Summary=false，带环 v2 被接受、0 warning。

## 根因（假设 → 已证）

registry 的 workflow 注册分支不调 `validateMultiRoleWorkflowSpec`、不生成 `v2Summary`，只有目录加载路径有。

## 牵出的失败类

两个注册入口的校验不对称（programmatic vs directory validation gap）｜处置：本轮仅建卡。

## 修法

编程式 Layer 2 workflow 注册时若带 v2，就走 `validateMultiRoleWorkflowSpec` 校验（非法/环 → warning 忽略），合法则写入 v2 与 `buildWorkflowSummaryProjection(v2)` 的 v2Summary；与目录加载路径对齐。

## 修复判据

带环 v2 注册被拒并 warning；合法 v2 注册后 stored.v2Summary.stepCount=steps.length。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b2（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B2（首轮 5 P2 已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/archetype-registry.ts",
    "tests/engine/workflow-gate-core.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-356' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-356 新回归断言在 7ca0e82 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-356' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "programmatic-v2-validation-gap",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时校验/加载顺序与 CLI 行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
