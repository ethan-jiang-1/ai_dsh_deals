---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-253：fixed-delivery在scopeDefined为null时仍返回confidence=已证实

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A（RE-31 Ch.03 400-seed PBT 置信度降级校验）

## 症状
PBT 131/400 `fixed-delivery` 样本在 `quoteInput.scopeDefined === null`（关键字段缺失）、`unknowns: []` 且有已核验引用时，返回 `confidence: '已证实'`，同时条款 `fixed.scope` 却写明「材料没有说明范围边界」。直接影响 `evaluateDealEconomics` 调用方、`composite` 子包及客户端重算。

## 分诊与授权
- 严重级：P1 — 关键字段缺失仍标「已证实」，违背硬约束 3
- 表面 / 边界：数据合同/引擎（`deal-economics-core.ts:484`） / ② 行为
- DSH 不变量：不适用（证据与降级硬约束 3）
- 触及面：公共行为 / 置信度口径
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts`
边界：`packages/dsh-deals-butler/src/engine/deal-economics-core.ts:484` — 实际输出：
```text
BUG-G fixed-delivery scopeDefined=null gives confidence=已证实:
scopeDefined=null confidence=已证实 verdict=有条件接 clauses=fixed.scope
```

## 根因（假设 → 已证）
`evalFixedDelivery` 调用 `deriveConfidence(unknowns, evidence)` 时未将 `q.scopeDefined === null` 纳入降级条件（邻接 BUG-207 仅在工具层补了 `unknowns`）。

## 牵出的失败类
引擎层缺失字段未降级置信度｜处置：本轮仅建卡。

## 修法

Degraded fixed-delivery confidence from 已证实 to 推断 when quoteInput.scopeDefined === null.

## 修复判据

- scopeDefined === null never emits confidence='已证实'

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
    "output": "BUG-253 fixed-delivery scopeDefined=null degrades confidence from 已证实 to 推断: '已证实' !== '推断'"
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
    "output": "BUG-253 fixed-delivery scopeDefined=null degrades confidence from 已证实 to 推断: '已证实' !== '推断'"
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
