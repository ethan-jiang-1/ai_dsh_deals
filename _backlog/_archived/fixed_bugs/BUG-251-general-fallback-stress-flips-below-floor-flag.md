---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-251：general-fallback压力预留滑块把belowFloorEvenBeforeUnknowns翻真并判不能接

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A（RE-31 Ch.03 400-seed PBT 反自欺语义校验）

## 症状
PBT 115/400 `general-fallback` 样本在原态 `verdict='待核实'`、`belowFloorEvenBeforeUnknowns=false` 时，仅拖动假设性的 `stressReserveCents` 滑块即翻转为 `belowFloorEvenBeforeUnknowns=true` 与 `verdict='不能接'`。

## 分诊与授权
- 严重级：P1 — 假设推演滑块污染「未计未知项前已破底线」事实标志并翻转结论
- 表面 / 边界：数据合同/引擎（`deal-economics-core.ts`） / ② 行为
- DSH 不变量：不适用（证据与降级硬约束 3）
- 触及面：公共行为 / 内部核算
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts`
边界：`packages/dsh-deals-butler/src/engine/deal-economics-core.ts:1369-1379` — 实际输出：
```text
BUG-E general-fallback stressReserve flips belowFloorEvenBeforeUnknowns:
base: verdict=待核实 margin=6732 belowFloorEvenBeforeUnknowns=false
stress(6M): verdict=不能接 margin=372 belowFloorEvenBeforeUnknowns=true
```

## 根因（假设 → 已证）
`upperBoundProfit` 先扣除了假设性 `stressReserveCents`，随后 `belowFloorEvenBeforeUnknowns` 直接用该压测后利润判定。

## 牵出的失败类
反自欺标志混入假设滑块（邻接 BUG-168/191）｜处置：本轮仅建卡。

## 修法

Computed belowFloorEvenBeforeUnknowns from preStressProfit/preStressMarginBps before subtracting hypothetical stressReserveCents, while keeping verdict 待核实 when hasEconomicUnknown is true and checking upperBoundMarginBps < floorMarginBps only after the unknown guard.

## 修复判据

- belowFloorEvenBeforeUnknowns excludes hypothetical stressReserveCents
- stressReserveCents alone never flips 待核实 into 不能接 or belowFloorEvenBeforeUnknowns=true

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
    "output": "BUG-251 general-fallback stressReserveCents slider does not flip belowFloorEvenBeforeUnknowns or verdict from 待核实: true !== false"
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
    "output": "BUG-251 general-fallback stressReserveCents slider does not flip belowFloorEvenBeforeUnknowns or verdict from 待核实: true !== false"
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
