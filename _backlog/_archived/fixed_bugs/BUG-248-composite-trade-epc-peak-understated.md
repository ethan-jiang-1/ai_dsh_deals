---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-248：composite含trade-epc子包时峰值小于自身cashflow最低点与-netProfit

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A（RE-31 Ch.03 400-seed PBT 内部核算守恒检测）

## 症状
PBT 21/400 `composite` 样本违反 `peakCashOutCents >= -min(cf)` 且 `peakCashOutCents >= -netProfitCents`。

## 分诊与授权
- 严重级：P1 — 组合单峰值垫资低于自身现金流最低点与净亏损
- 表面 / 边界：数据合同/引擎（`deal-economics-core.ts`） / ② 行为
- DSH 不变量：不适用（算账守恒硬约束 1）
- 触及面：公共行为 / 内部核算
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/pbt.ts`（种子 `20261223`，N=400）
边界：`packages/dsh-deals-butler/src/engine/deal-economics-core.ts:1712-1721` — 实际输出：
```text
[composite:peak-lt-cf-trough] count=21
  sample: comp#61: peakCashOut=201000000006635 < -min(cf)=236451334423558 (diff=35451334416923)
[composite:peak-lt-neg-profit] count=21
  sample: comp#61: peakCashOut=201000000006635 < -netProfit=236451334423558
```

## 根因（假设 → 已证）
`evalComposite` 直接累加 `childEval.peakCashOutCents`，未兜底覆盖 `-min(cf)` 与 `-effectiveProfit`，当子包为 `trade-epc` 且其峰值漏算融资时直接向上传播失真。

## 牵出的失败类
组合单峰值传播失真（邻接 BUG-194）｜处置：本轮仅建卡。

## 修法

Computed composite peakCashOut as max(0n, basePeakCash, stagePeakCash, -effectiveStage0Delta, -effectiveProfit) on the effective (locked/all per BUG-194) basis.

## 修复判据

- composite peakCashOutCents >= max(0n, -min(0n, ...cashflow))
- composite peakCashOutCents >= max(0n, -effectiveProfit)
- BUG-194 locked basis preserved when unlocked sub-packages exist

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-248\" tests/engine/deal-economics-edge.contract.test.ts",
    "exit": 1,
    "output": "BUG-248 composite peak covers trade-epc financing-induced trough and negative effectiveProfit: peakCashOut=101000000 < -trough=197397260"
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
    "command": "node --test --test-name-pattern=\"BUG-248\" tests/engine/deal-economics-edge.contract.test.ts",
    "exit": 1,
    "output": "BUG-248 composite peak covers trade-epc financing-induced trough and negative effectiveProfit: peakCashOut=101000000 < -trough=197397260"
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
