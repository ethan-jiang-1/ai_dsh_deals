---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-250：composite静默丢弃milestone-mfg与general-fallback子包融资成本

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A（RE-31 Ch.03 400-seed PBT 内部核算守恒检测）

## 症状
PBT 中 92/400 `milestone-mfg` 子包、59/400 `general-fallback` 子包在 `composite.subPackages[i].financingCents` 中被静默置为 `0n`，即使子包独立核算存在大额融资成本。

## 分诊与授权
- 严重级：P1 — 组合单子包融资摘要静默归零
- 表面 / 边界：数据合同/引擎（`deal-economics-core.ts`） / ② 行为
- DSH 不变量：不适用（算账守恒硬约束 1）
- 触及面：公共行为 / 内部核算
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts`
边界：`packages/dsh-deals-butler/src/engine/deal-economics-core.ts:1653-1658` — 实际输出：
```text
BUG-D composite drops mfg & general-fallback financingCents:
mfg: taxAndFin=322985 estSurch=138100 summary.financingCents=0
gf: standaloneFin=123288 summary.financingCents=0
```

## 根因（假设 → 已证）
`evalComposite` 仅读取 `tradeEpc`、`recurringSaas`、`timeMaterial`、`fixedDelivery` 四类子包的融资字段，其余回退 `0n`；`milestoneMfg` 未在结果对象暴露独立 `totalFinancingCents`，`generalFallback.financingCents` 被漏读。

## 牵出的失败类
多形态分发遗漏导致静默归零｜处置：本轮仅建卡。

## 修法

Added readonly totalFinancingCents to milestoneMfg result (preserving existing fields) and read both milestoneMfg.totalFinancingCents and generalFallback.financingCents in evalComposite.

## 修复判据

- milestoneMfg exposes totalFinancingCents
- composite propagates financingCents for all 6 leaf archetypes without silent zeroing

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
    "output": "composite propagates financingCents across all 6 child archetypes (BUG-250): composite child milestone-mfg financingCents must be > 0, got 0"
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
    "output": "composite propagates financingCents across all 6 child archetypes (BUG-250): composite child milestone-mfg financingCents must be > 0, got 0"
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
