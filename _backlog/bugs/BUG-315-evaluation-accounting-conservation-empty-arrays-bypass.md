---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-315：assertValidEvaluationResult 在 rev=0 且 breakdown/cashflow 为空时放过伪造净利，4/4 会计守恒与 accounting-conserved 假通过

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane A（RE-51 双投影 × RE-31 属性）：构造 rev=0/空 breakdown/空 cashflow 的伪造 evaluation 直接喂 assertValidEvaluationResult 与 accounting-conserved exit gate

## 症状

`assertValidEvaluationResult()` 接受这样一份伪造 evaluation：`archetypeId:'trade-epc'`, `verdict:'能接'`, `confidence:'已证实'`, `revExVatCents: 0n`, `netProfitCents: 999_999_999_999n`, `peakCashOutCents: 0n`, `breakdown: []`, `cashflow: []`, `clauses: []`——既没有抛错，带 `kind:'accounting-conserved'` 的出口门禁也 `action: 'pass'`。`finalizeDealEvaluation()` 只在 `cashflow.length > 0` 时查 `cashflow[last].cumulativeCents === netProfitCents` / 峰值垫资，`revExVatCents === 0n` 的 leaf 又允许 `breakdown` 为空，于是**空 breakdown + 空 cashflow + rev=0** 就绕过了全部 4/4 会计守恒，可让自定义 kernel（Layer 2 注册期/运行期）或自定义工作流的 accounting-conserved invariant 门禁放行假结论。

## 分诊与授权

- 严重级：P1 — DATA-CONTRACT:267 明确"自定义纯 BigInt 算子（注册期与运行期共用 `assertValidEvaluationResult()`，校验…与 4/4 会计守恒，失败拒载或回退默认核并显式告警）"；这是对"4/4 会计守恒"硬不变量的假通过，可放行任意净利。
- 表面 / 边界：`engine/declarative-eval.ts` × `engine/deal-economics-core.ts` × `engine/workflow-gate-core.ts` / ② 行为（Layer 2 内核校验 + exit gate）
- DSH 不变量：fail-loud（不守恒的 evaluation 必须拒）
- 触及面：none（本轮只报不修）
- 授权：本轮只报不修（用户 2026-12-25 直派）；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-a/a-accounting-bypass.ts`
边界：`deal-economics-core.ts:790`（`if (cashflow.length > 0)` 才查 2/3 条守恒）、`deal-economics-core.ts:801`（`revExVatCents !== 0n` 才要求 breakdown 非空）、`declarative-eval.ts:752-840`、`workflow-gate-core.ts:1339-1350` — 实际输出：

```text
assertValidEvaluationResult ACCEPTED forged: 能接 999999999999n breakdown 0 cashflow 0
control rev!=0 rejected: kernel breakdown must not be empty
accounting-conserved exit action: pass []
```

期望：`assertValidEvaluationResult` 拒绝（或 `accounting-conserved` fail）；至少 rev=0 空 breakdown 也要有 netProfit/primaryMetric 一致性或 cashflow 必需检查。

## 根因（假设 → 已证）

`finalizeDealEvaluation` 的守恒检查以"cashflow 非空"为前置：cashflow=[] 时 `cashflow end === netProfit` 与 `peakCashOut >= -minCum` 全跳过（`deal-economics-core.ts:790-803`）；空 breakdown 只在 rev!=0 或 composite 时才拒（`:801`）；`assertValidEvaluationResult` 其余只做形状/枚举检查。`cashflow=[]` + `breakdown=[]` + `rev=0n` 合法组合把 `netProfitCents` 留成任意值。

## 牵出的失败类

会计守恒守卫的空数组短路绕过（accounting guard short-circuit）｜处置：本轮仅建卡。
