---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-330：accounting-conserved 用 evaluation 自报 archetypeId 当 expected，单型错配/缺失时仍 pass

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane A：构造 deal=trade-epc 但 evaluation.archetypeId=general-fallback（或缺失）的 stepOutput，调 evaluateExitGate 的 accounting-conserved，得到 action='pass'

## 症状

`accounting-conserved` 出口门禁用 `stepOutput.evaluation.archetypeId` 当 expected 去调 `assertValidEvaluationResult(expected, evaluation)`，没有绑定本次 `dealInput.archetypeId` / 工作流声明的单型：deal 是 `trade-epc` 但 evaluation 报 `general-fallback`（或完全缺 `archetypeId`）时 `action='pass'`。因此一个单型错配/伪造的 evaluation 能通过会计守恒门禁（结合自报的 archetypeId 做自证）。

## 分诊与授权

- 严重级：P1 — 出口关门禁不校验 evaluation 与单型绑定，`accounting-conserved` 对错型 evaluation 直接 pass（自证式 expected）。
- 表面 / 边界：`engine/workflow-gate-core.ts` 的 accounting-conserved 检查 / ② 行为
- DSH 不变量：fail-loud；expected 不能来自被检对象自身
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-a/a-accounting-archetype.ts`
边界：`workflow-gate-core.ts:1339-1350` — 实际输出：

```text
wrong archetype for deal -> action pass detail
missing archetypeId -> action pass detail
```

期望：evaluation.archetypeId 必须等于本次 dealInput.archetypeId / 工作流 declared archetype；不等或缺失时 fail（block/downgrade），不能 pass。

## 根因（假设 → 已证）

`evaluateExitGate` 的 accounting-conserved 分支把 `stepOutput.evaluation.archetypeId` 作为 `assertValidEvaluationResult` 的 expectedArchetypeId 传入（`:1339-1350`），没有单独拿 deal input 的 archetype 对比。

## 牵出的失败类

门禁 expected 取自被检对象自身（self-certifying expected）｜处置：本轮修复（self-certifying-expected）。

## 修法

`accounting-conserved` 先校验 `evaluation.archetypeId` 属于 `DEAL_ARCHETYPE_IDS`，并在 `dealInput.archetypeId` 存在时强制相等；否则 fail，不再拿 evaluation 自报值为 expected 自证。

## 修复判据

deal=trade-epc + evaluation.archetypeId=general-fallback 时 `comp-judge-conservation` check `passed===false`；同型 evaluation 仍 pass（负控）。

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
    "command": "node --test --test-name-pattern='BUG-330' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-330 新回归测试在修复前失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-330' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "self-certifying-expected",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态校验/行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
