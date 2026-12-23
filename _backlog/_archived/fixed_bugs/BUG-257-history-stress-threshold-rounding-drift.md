---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-257：quote-core与session-matter-core历史人天偏差压力触发口径分裂

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A & Lane E（RE-31 Ch.02 跨模块差分对拍）

## 症状
当历史人天精确偏差为 `-14.996%`（`personDaysHundredths=85004`，中位数 `100000`，`thresholdBps=1500`）时，`quote-core.ts` 舍入到 `-1500n` 并触发 `historyStress`，而 `previewPastedQuote` 用未舍入交叉乘法判断返回 `stressLow: false`（同一业务在粘贴预演与沙盒中给出相反结论）。

## 分诊与授权
- 严重级：P1 — 双模块对同一反自欺压力阈值给出相反结果
- 表面 / 边界：数据合同/引擎（`quote-core.ts:642` vs `session-matter-core.ts:452`） / ② 行为
- DSH 不变量：不适用（算账单一事实源）
- 触及面：公共行为 / 内部核算
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts` 及 `node /tmp/round4-lane-e/repro-1.ts`
边界：`packages/dsh-deals-butler/src/engine/quote-core.ts:642` vs `session-matter-core.ts:452` — 实际输出：
```text
BUG-K differential quote-core vs session-matter-core historyStress:
quote-core triggered=true devBps=-1500 | previewPastedQuote stressLow=false
```

## 根因（假设 → 已证）
`quote-core.ts` 用舍入后的 `devBps <= -thresholdBps` 判定；`session-matter-core.ts` 另写了一套 JS `Number` 未舍入交叉乘法（邻接 BUG-119）。

## 牵出的失败类
双事实源阈值判定漂移｜处置：本轮仅建卡。

## 修法

Extracted shared evaluateHistoryDeviationBps helper in quote-core.ts using exact BigInt half-away-from-zero rounded devBps <= -thresholdBps and reused it in both evaluateQuoteSandbox and previewPastedQuote.

## 修复判据

- single source of truth helper evaluateHistoryDeviationBps shared by quote-core.ts and session-matter-core.ts
-14.996% deviation with thresholdBps=1500 triggers both quote-core historyStress and previewPastedQuote stressLow

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-257: previewPastedQuote stressLow matches quote-core evaluateQuoteSandbox rounding: false !== true"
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
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-257: previewPastedQuote stressLow matches quote-core evaluateQuoteSandbox rounding: false !== true"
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
