---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-313：validateMultiRoleWorkflowSpec 缺失/非数组 dependsOn 或非对象 step 直接抛 TypeError，拿不到结构化 ValidationIssue

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane A（RE-31 畸形输入 × 合同定向）：对 validateMultiRoleWorkflowSpec / computeWorkflowWaves / dryRun 喂缺失与类型错误的 dependsOn；确定性 TypeError 复现

## 症状

`validateMultiRoleWorkflowSpec(raw)` 的契约是返回 `{ ok, issues, waves }`（`workflow-gate-core.ts:784-786`），`dryRunMultiRoleWorkflow` 契约是返回 `{ valid:false, issues }`（`:1917-1929`）。但当 `step.dependsOn` 缺失/为数字、或 `step` 为 `null`/数字时，`validateMultiRoleWorkflowSpec` / `computeWorkflowWaves` / `dryRunMultiRoleWorkflow` 直接抛 `TypeError`（`step.dependsOn is not iterable` / `Cannot read properties of null (reading 'stepId')`），拿不到结构化 `ValidationIssue`。Layer 0/Layer 2 loader 只在外层 try/catch 把它降成一条泛化 warning，真实校验信息被掩盖。

## 分诊与授权

- 严重级：P1 — 校验器是 v2 工作流（Layer 2 自定义/伴生包）的 fail-loud 入口；合同要求非法 spec 以 `issues` + `jsonPath` + `fixHint` 拒绝，现为未捕获异常（`tests/engine/workflow-gate-core.contract.test.ts:114-167`）。
- 表面 / 边界：`engine/workflow-gate-core.ts` / ② 行为（spec 校验）
- DSH 不变量：fail-loud；错误要可结构化诊断
- 触及面：none（本轮只报不修）
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-a/a-validator-crash.ts`
边界：`workflow-gate-core.ts:648-655`（未判 `Array.isArray(step.dependsOn)` / step 是否对象）、`:870-873`（只 push dependsOn issue）、`:991`（校验失败后仍调用 `computeWorkflowWaves(raw.steps)`）— 实际输出：

```text
missing dependsOn THREW TypeError: step.dependsOn is not iterable
dependsOn string RETURNED ok= false issues= 17 [ 'steps[0].dependsOn:dependsOn must be an array of stepId strings', ... ]
dependsOn number THREW TypeError: step.dependsOn is not iterable
null step THREW TypeError: Cannot read properties of null (reading 'stepId')
step number THREW TypeError: step.dependsOn is not iterable
computeWorkflowWaves missing dependsOn THREW TypeError: step.dependsOn is not iterable
computeWorkflowWaves null step THREW TypeError: Cannot read properties of null (reading 'stepId')
dryRun missing dependsOn THREW TypeError: step.dependsOn is not iterable
```

期望：`validateMultiRoleWorkflowSpec` 返回 `ok:false` + issue（如 `steps[0].dependsOn: dependsOn must be an array of stepId strings`）；`dryRunMultiRoleWorkflow` 返回 `valid:false` 而非 throw；`computeWorkflowWaves` 返回 `ok:false`。

## 根因（假设 → 已证）

`computeWorkflowWaves` 的 `for (const depId of step.dependsOn)`（`:655`）与 `step.stepId` 读取（`:648-652`）没有先做 `Array.isArray` / 对象守卫；`validateMultiRoleWorkflowSpec` 在发现 `dependsOn must be an array` issue 后仍把未清洗的 `raw.steps` 传给 `computeWorkflowWaves`（`:991`）。`steps: 'nope'` 能返回 `ok:false`，说明缺的是逐 step 守卫。

## 牵出的失败类

畸形 spec 经校验器抛 TypeError 而非结构化 issue（validation-path crash）｜处置：本轮修复（validation-path-crash）。

## 修法

`computeWorkflowWaves` 在入图前守卫：非对象 step、空 stepId、非数组 dependsOn 或非字符串元素 → push `jsonPath` ValidationIssue 并 `ok:false`，不再读字段抛 TypeError；`validateMultiRoleWorkflowSpec` / `dryRunMultiRoleWorkflow` 沿用该结构化结果。

## 修复判据

`validateMultiRoleWorkflowSpec` 对缺失/number dependsOn、null step 返回 `ok:false` + dependsOn issue；`computeWorkflowWaves`、`dryRunMultiRoleWorkflow` 不再抛错；合法 6 条 v2 workflow 仍 `ok:true`（既有回归）。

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
    "command": "node --test --test-name-pattern='BUG-313' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-313 新回归测试在修复前失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-313' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "validation-path-crash",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态校验/行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
