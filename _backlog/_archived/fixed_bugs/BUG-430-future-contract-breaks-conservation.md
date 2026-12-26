---
status: 已修
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-430：未来季度签约合同被 deal-board.ts 静默漏出 quarterSignedCents 与 priorActiveContractsCents

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 用户 2026-12-26 /goal 授权增量补齐 `cashSummary.futureSignedContractsCents`，同步至 `DATA-CONTRACT.md`（Wave 2 收口统一更新）。

## 抓法

US-V8-08 真实页面 E2E（adversarial-accounting-invariants 步骤）复现

## 症状

`销售/合同.csv` 中若存在签约日位于当前季度之后的合同（如当前 `2026Q4`，合同 `HT-FUTURE-01` 签约日 `2027-02-10`、金额 `¥400万`），`snapshot.dealBoard.cashSummary` 出现不守恒：`activeContractTotalCents = 700000000`（¥700万），但 `quarterSignedCents = 100000000`（¥100万）且 `priorActiveContractsCents = 200000000`（¥200万），两者之和仅 `¥300万`，`¥400万` 无处交代且 `unknowns` 无提示。

## 分诊与授权

- 严重级：P1 — 违反跨季度合同总额守恒不变量，造成钱袋子子项之和与在手总额静默对不上
- 表面 / 边界：数据合同/引擎 / ② 行为与真实页面 `US-V8-08`
- DSH 不变量：fail-loud
- 触及面：none
- 授权：用户 2026-12-26 /goal 授权（Wave 1 W1-A，放行增量字段 `futureSignedContractsCents`）

## 复现

复现状态：稳定 — `pnpm e2e:run --scenario US-V8-08`

边界：真实页面 `US-V8-08` 实测输出：`contractConserved=false(total=700000000,q+prior=300000000)`。

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts` 第 819-826 行只划分了 `isInQuarter(contract.signedMs, quarterInfo)`（本季）与 `contract.signedMs < quarterInfo.startMs`（前期），遗漏 `contract.signedMs > quarterInfo.endMs`（未来季预签/录错日期）分支，导致 `activeTotalBig` 计入而分桶全漏。

## 牵出的失败类

同机制第 1 次｜mistakeClass: cross-quarter-contract-conservation-gap｜处置：建议类修（增设 `futureSignedContractsCents` 桶或将未来签约日明确列入 `unknowns` 并单测锁死 `quarter + prior + future === activeTotal` 守恒）。

## 修法

在 `deal-board.ts` 的 `DealBoardCashSummary` 新增 `futureSignedContractsCents`，将 `signedMs >= quarterInfo.endMs` 合同归入未来桶并写入 `unknowns`，锁死 `quarter + prior + future === activeTotal`。

## 修复判据

1. `v8-adversarial-edge` 夹具下 `activeContractTotalCents === quarterSignedCents + priorActiveContractsCents + futureSignedContractsCents`（或剔除未来签约日并写入 `unknowns`）；
2. 前台展示不再无声丢失未来签约金额。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-A/2026-12-26/Round 2（已覆盖 `[startMs, endMs)` / `< startMs` / `>= endMs` 精确三分与溢出隔离，0 P0/P1 残留）

- 变更：`deal-board.ts` 新增 `cashSummary.futureSignedContractsCents`（采用 `signedMs >= quarterInfo.endMs` 对齐 `dates.ts` 左闭右开区间），为未来签约日写入 `unknowns`，保证 `quarter + prior + future === activeTotal` 守恒。
- 未验证边界：真实浏览器 `US-V8-08` 将在 Wave 2 收口统一实跑。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "tests/engine/deal-board-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-430: futureSignedContractsCents actual: undefined, expected: 550000000"
  },
  "green": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-board-invariants.contract.test.ts"
  },
  "mistakeClass": "cross-quarter-contract-conservation-gap",
  "leverageLayer": "L1"
}
```
