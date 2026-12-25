---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-329：非 required-fields 入口 check 用 clarify 时 clarifyQuestions 为空，runner 仍照常派生子角色

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane A（RE-31 状态机）：predicate/unknowns-budget/required-sources + onFail clarify 走 evaluateEntryGate → runMultiRoleWorkflow，观察 clarifyQuestions=[] 仍 startActivation

## 症状

入口 check 用非 `required-fields`（`predicate` / `unknowns-budget` / `required-sources`）且 `onFail:'clarify'` 时，`evaluateEntryGate` 返回 `action:'clarify'` 但 `clarifyQuestions=[]`；runner 只因 `clarifiedQuestions.length>0` 才早退，于是该 step 仍在 activeSteps 被 `startActivation`。端到端：`evaluateEntryGate: action= clarify clarifyQuestions.length= 0` → `runMultiRoleWorkflow: status= completed ... askUserQuestions= 0 startActivation calls= 1`，steps `s1:clarified, s1:completed`。违反 DATA-CONTRACT:275「clarify 返回 askUserQuestions，0 次子角色派生」。3 种 kind 都复现；内置 workflow 只用 `required-fields` clarify，Layer 2 工作流 / Layer 1 手写 `extraEntryChecks`（`applyWorkflowOverride` 接受）可达。

## 分诊与授权

- 严重级：P1 — "先问清再派生"的入口门禁被绕过，clarify 却仍排子角色；违反 DATA-CONTRACT:275 的 0 次派生契约，可能让子角色在需求未澄清时直接做题。
- 表面 / 边界：`engine/workflow-gate-core.ts` evaluateEntryGate × `tools/workflow-runner.ts` / ② 行为
- DSH 不变量：fail-closed；clarify 必须在 clarifyQuestions 非空时才算清晰
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-a/a-clarify-no-questions.ts`（3 种 kind：`a-clarify-kinds.ts`）
边界：`workflow-gate-core.ts` evaluateEntryGate 的 clarify 分支 + `workflow-runner.ts` 的 `clarifiedQuestions.length>0` 早退 — 实际输出：

```text
evaluateEntryGate: action= clarify clarifyQuestions.length= 0
runMultiRoleWorkflow: status= completed verdict= 待核实 askUserQuestions= 0 startActivation calls= 1
step statuses: s1:clarified, s1:completed
```

期望：clarify 时应产出 `clarifyQuestions`（或 runner 对 `action==='clarify'` 必早退、不激活 step、`askUserQuestions` 非空）。

## 根因（假设 → 已证）

evaluateEntryGate 只给 `required-fields` 生成 clarifyQuestions；其余 kind 的 clarify 返回空数组。runner 的早退条件只看 `clarifiedQuestions.length > 0`，于是空数组时照常进入 activeSteps 并 startActivation。

## 牵出的失败类

clarify 回执缺少问题清单，runner 用数组长度而非 action 判定（clarify without questions）｜处置：本轮修复（clarify-without-questions-dispatches）。

## 修法

`evaluateEntryGate` 在 winningAction=clarify 而 clarifyQuestions 为空时，对失败且 onFail=clarify 的 check 生成 `{id, header, question, fieldPath}` 问题；`workflow-runner` 新增 `sawClarify` 标记，看到 `action==='clarify'` 即早退（即使 questions 为空也不派生）。

## 修复判据

predicate 等非 required-fields 的 clarify 回执 `clarifyQuestions.length > 0`；runner 不再进入 activeSteps startActivation。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-a（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch A（首轮 1 P1 同波 block 计数已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "tests/engine/workflow-gate-core.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-329' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-329 新回归测试在修复前失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-329' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "clarify-without-questions-dispatches",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态校验/行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
