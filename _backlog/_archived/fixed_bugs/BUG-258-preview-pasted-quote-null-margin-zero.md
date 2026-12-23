---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-258：previewPastedQuote把null毛利率静默强转为0

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A & Lane E（RE-31 Ch.03 null/未知边界差分）

## 症状
合法 0 元报价（`grossMarginBps === null`）下，`previewPastedQuote` 输出文本 `baseMargin: '—'`，但数值字段 `baseMarginBps`、`simMarginBps`、`stressMarginBps` 全被强转为 `0`。

## 分诊与授权
- 严重级：P1 — 未知/缺失值被静默强转为确定数字 `0`（BUG-242 同类）
- 表面 / 边界：数据合同/引擎（`session-matter-core.ts:460,466,469`） / ② 行为
- DSH 不变量：不适用（证据与降级硬约束 3）
- 触及面：公共行为 / 内部核算
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts`
边界：`packages/dsh-deals-butler/src/engine/session-matter-core.ts:460, 466, 469` — 实际输出：
```text
BUG-L session-matter-core previewPastedQuote null margin -> 0:
baseMargin=— baseMarginBps=0 simMargin=— simMarginBps=0 stressMarginBps=0
```

## 根因（假设 → 已证）
三处均写成 `grossMarginBps === null ? 0 : Number(...)`，未保留 `number | null`。

## 牵出的失败类
null 强转 0（BUG-242 兄弟）｜处置：本轮仅建卡。

## 修法

Changed PreflightQuotePreview baseMarginBps/simMarginBps/stressMarginBps to number | null and preserved null grossMarginBps in previewPastedQuote.

## 修复判据

- 0-yuan quote preserves null in baseMarginBps, simMarginBps, and stressMarginBps

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-258: previewPastedQuote preserves null margin bps instead of coercing to 0: 0 !== null"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/session-matter.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-258: previewPastedQuote preserves null margin bps instead of coercing to 0: 0 !== null"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/session-matter.contract.test.ts"
  }
}
```
