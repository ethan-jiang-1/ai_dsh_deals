---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-249：trade-epc breakdown把已锁返点记为正数，合计=revExVat+2×返点

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A（RE-31 Ch.03 400-seed PBT 内部核算守恒检测）

## 症状
PBT 90/400 `trade-epc` 样本违反 `sum(breakdown) === revExVatCents`：`vendorRebate` 以正数 `+countedRebate` 放入成本拆分项，导致 `sum(breakdown)` 比 `revExVatCents` 多出恰好 `2 × countedRebate`；`deal-canvas-view.ts:537` 也无符号展示为正条形/正金额。

## 分诊与授权
- 严重级：P1 — 成本拆分不守恒，误导利润结构展示
- 表面 / 边界：数据合同/引擎 + client 面板（`deal-economics-core.ts:665`、`deal-canvas-view.ts:537`） / ② 行为
- DSH 不变量：不适用（算账守恒硬约束 1）
- 触及面：公共行为 / 内部核算
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts`
边界：`packages/dsh-deals-butler/src/engine/deal-economics-core.ts:665` — 实际输出：
```text
BUG-C trade-epc breakdown rebate sign:
revExVat=8849558 rebate=619469 sumBreakdown=10088496 items=bomCost:6194690,logisticsCost:0,financingCost:0,taxSurcharge:41416,vendorRebate:619469,netProfit:3232921
```
（`10088496 - 8849558 = 1238938 = 2 × 619469`。）

## 根因（假设 → 已证）
`evalTradeEpc` 在计算 `netProfit` 时将返点作为加项，但在构造 `breakdown` 时仍填入正数 `amountCents: countedRebate`。

## 牵出的失败类
Breakdown 守恒/符号契约不一致（BUG-208 同族）｜处置：本轮仅建卡，建议全 7 形态加 `sum(breakdown) === revExVat` 永久不变量。

## 修法

Emitted trade-epc vendorRebate breakdown item as -countedRebate (0n when unlocked) with matching shareBps so sum(breakdown) === revExVatCents.

## 修复判据

- vendorRebate amountCents === -countedRebate (negative offset when locked, 0n when unlocked)
- sum(breakdown) === revExVatCents across all 6 leaf archetypes

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-249 trade-epc breakdown emits locked vendorRebate as negative credit offset conserving revExVat: expected negative rebate offset, got 619469"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-invariants.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-249 trade-epc breakdown emits locked vendorRebate as negative credit offset conserving revExVat: expected negative rebate offset, got 619469"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-invariants.contract.test.ts"
  }
}
```
