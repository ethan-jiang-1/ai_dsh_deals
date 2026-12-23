---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-254：milestone-mfg存在未覆盖NRE固定亏损时仍返回breakEvenQty=0

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A（RE-31 Ch.03 400-seed PBT 盈亏平衡点边界校验）

## 症状
PBT 41/400 `milestone-mfg` 样本在 `unrecoveredNreCents > 0n`（0 件时净亏损）的情况下仍返回 `breakEvenQty: 0n`，并生成条款 `mfg.bindMoq`（`盈亏平衡须 ≥0 件`）。

## 分诊与授权
- 严重级：P1 — 盈亏平衡 MOQ 差 1 件（0 件实为亏损）
- 表面 / 边界：数据合同/引擎（`deal-economics-core.ts:1215-1216`） / ② 行为
- DSH 不变量：不适用（算账口径硬约束 1）
- 触及面：公共行为 / 内部核算
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts`
边界：`packages/dsh-deals-butler/src/engine/deal-economics-core.ts:1215-1216` — 实际输出：
```text
BUG-H milestone-mfg breakEvenQty=0 with unrecoveredNre>0:
unrecoveredNre=10000 breakEvenQty=0 clause={"key":"mfg.bindMoq","severity":"danger","params":{"orderQty":10,"breakEvenQty":0}}
```

## 根因（假设 → 已证）
`if (profitAtQty(1n) >= 0n) breakEvenQty = 0n` 未检查 `profitAtQty(0n) >= 0n`。当 `unrecoveredNre + nreSurcharge > 0n` 且 1 件即盈利时，正确平衡点应为 `1n`。

## 牵出的失败类
盈亏平衡点 off-by-one（邻接 BUG-125）｜处置：本轮仅建卡。

## 修法

Checked profitAtQty(0n) >= 0n before returning 0n, and returned 1n when profitAtQty(0n) < 0n && profitAtQty(1n) >= 0n.

## 修复判据

- breakEvenQty returns 0n only when profitAtQty(0n) >= 0n
- returns 1n when profitAtQty(0n) < 0n and profitAtQty(1n) >= 0n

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
    "output": "BUG-254 milestone-mfg with unrecovered NRE returns breakEvenQty=1n, not 0n: 0n !== 1n"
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
    "output": "BUG-254 milestone-mfg with unrecovered NRE returns breakEvenQty=1n, not 0n: 0n !== 1n"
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
