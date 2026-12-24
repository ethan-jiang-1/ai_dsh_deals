# 宿主确定性算账裁判（host-economics-gate）

## 职责
作为多角色审查流的唯一确定性收口角色，由 Host TypeScript 代码执行纯 BigInt 算账、实锁归约、4/4 会计守恒与 `能接 ⇒ 无必谈条款` 校验。

## 输入
- 已过 Entry Gate 的规范化单据输入（`dealInput`）
- 上游所有 `llm-subagent` 角色的结构化输出与 `GateReceipt`（含降级标记）

## 必核
1. 上游任一锁约或返点审校出现 `downgrade-unverified` 或缺失逐字 `verified` 原文时，强制把对应锁约位翻为 `false` 并注入阻塞 `unknown`。
2. 调用单一算账内核 `evaluateDealWithBlueprint()` / `runMoqStressSweep()` / `aggregate-audit-verdict`。
3. 强过 `finalizeDealEvaluation()` 4/4 会计守恒与 `能接 ⇒ 无必谈条款`。

## 禁令
- 严禁模型代算金额、毛利率、回本周期或覆盖判定。
- 严禁忽略上游降级结果把 `待核实` 洗白为 `能接`。

## 输出
确定性输出最终 `verdict`、精确 `netProfitCents`/`primaryValueBps`/`peakCashOutCents`、`clauses[]`、`unknowns[]`、`GateReceipt` 与可点击证据清单。
