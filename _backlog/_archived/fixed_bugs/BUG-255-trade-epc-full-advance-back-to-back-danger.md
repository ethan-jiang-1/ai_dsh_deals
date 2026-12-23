---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-255：trade-epc客户100%预付零垫资仍触发backToBackTerms danger降级

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A（RE-31 Ch.03 400-seed PBT 极值经济暴露检测）

## 症状
在 `customerAdvanceBps: 10000`、`supplierPayDays: 0`、`customerPayDays: 90` 时，`peakCashOutCents === 0n` 且 `financingCents === 0n`（完全零垫资），引擎仍触发 `trade.backToBackTerms`（`severity: 'danger'`），把 `verdict` 从「能接」降级为「有条件接」。

## 分诊与授权
- 严重级：P1 — 100% 预付零垫资单被误报高危背靠背账期风险并降级
- 表面 / 边界：数据合同/引擎（`deal-economics-core.ts:626, 646-647`） / ② 行为
- DSH 不变量：不适用（算账口径硬约束 1）
- 触及面：公共行为 / 内部核算
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts`
边界：`packages/dsh-deals-butler/src/engine/deal-economics-core.ts:626, 646-647` — 实际输出：
```text
BUG-I trade-epc 100% advance still triggers backToBackTerms danger:
peak=0 financing=0 cashTrapDays=90 verdict=有条件接 clauses=trade.backToBackTerms(danger)
```

## 根因（假设 → 已证）
`cashTrapDays = Math.max(0, customerPayDays - supplierPayDays)` 未判断 `peakCashOut > 0n` 或 `customerAdvanceBps < 10000`，在 BUG-166 生效后直接把 danger 条款传导为 verdict 降级。

## 牵出的失败类
条款触发忽略真实经济暴露｜处置：本轮仅建卡。

## 修法

Guarded the cashTrapDays > 30 trigger for trade.backToBackTerms with peakCashOut > 0n && base.customerAdvanceBps < 10000 while keeping peakCashOut > peakCashCapCents active.

## 修复判据

- 100% customer advance with zero peak cash does not emit trade.backToBackTerms danger
- actual cash-trap exposure still triggers trade.backToBackTerms danger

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
    "output": "BUG-255 trade-epc 100% customer advance with zero peak cash does not trigger backToBackTerms danger: true !== false"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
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
    "output": "BUG-255 trade-epc 100% customer advance with zero peak cash does not trigger backToBackTerms danger: true !== false"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
