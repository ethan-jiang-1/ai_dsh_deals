---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-330：accounting-conserved 用 evaluation 自报 archetypeId 当 expected，单型错配/缺失时仍 pass

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane A：构造 deal=trade-epc 但 evaluation.archetypeId=general-fallback（或缺失）的 stepOutput，调 evaluateExitGate 的 accounting-conserved，得到 action='pass'

## 症状

`accounting-conserved` 出口门禁用 `stepOutput.evaluation.archetypeId` 当 expected 去调 `assertValidEvaluationResult(expected, evaluation)`，没有绑定本次 `dealInput.archetypeId` / 工作流声明的单型：deal 是 `trade-epc` 但 evaluation 报 `general-fallback`（或完全缺 `archetypeId`）时 `action='pass'`。因此一个单型错配/伪造的 evaluation 能通过会计守恒门禁（结合自报的 archetypeId 做自证）。

## 分诊与授权

- 严重级：P1 — 出口关门禁不校验 evaluation 与单型绑定，`accounting-conserved` 对错型 evaluation 直接 pass（自证式 expected）。
- 表面 / 边界：`engine/workflow-gate-core.ts` 的 accounting-conserved 检查 / ② 行为
- DSH 不变量：fail-loud；expected 不能来自被检对象自身
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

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

门禁 expected 取自被检对象自身（self-certifying expected）｜处置：本轮仅建卡。
