---
status: 排查中
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-430：未来季度签约合同被 deal-board.ts 静默漏出 quarterSignedCents 与 priorActiveContractsCents

> 严重级别：P1｜发现：2026-12-26｜状态：排查中

## 抓法

US-V8-08 真实页面 E2E（adversarial-accounting-invariants 步骤）复现

## 症状

`销售/合同.csv` 中若存在签约日位于当前季度之后的合同（如当前 `2026Q4`，合同 `HT-FUTURE-01` 签约日 `2027-02-10`、金额 `¥400万`），`snapshot.dealBoard.cashSummary` 出现不守恒：`activeContractTotalCents = 700000000`（¥700万），但 `quarterSignedCents = 100000000`（¥100万）且 `priorActiveContractsCents = 200000000`（¥200万），两者之和仅 `¥300万`，`¥400万` 无处交代且 `unknowns` 无提示。

## 分诊与授权

- 严重级：P1 — 违反跨季度合同总额守恒不变量，造成钱袋子子项之和与在手总额静默对不上
- 表面 / 边界：数据合同/引擎 / ② 行为与真实页面 `US-V8-08`
- DSH 不变量：fail-loud
- 触及面：none
- 授权：待分诊（本次只报不修）

## 复现

复现状态：稳定 — `pnpm e2e:run --scenario US-V8-08`

边界：真实页面 `US-V8-08` 实测输出：`contractConserved=false(total=700000000,q+prior=300000000)`。

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts` 第 819-826 行只划分了 `isInQuarter(contract.signedMs, quarterInfo)`（本季）与 `contract.signedMs < quarterInfo.startMs`（前期），遗漏 `contract.signedMs > quarterInfo.endMs`（未来季预签/录错日期）分支，导致 `activeTotalBig` 计入而分桶全漏。

## 牵出的失败类

同机制第 1 次｜mistakeClass: cross-quarter-contract-conservation-gap｜处置：建议类修（增设 `futureSignedContractsCents` 桶或将未来签约日明确列入 `unknowns` 并单测锁死 `quarter + prior + future === activeTotal` 守恒）。

## 修复判据

1. `v8-adversarial-edge` 夹具下 `activeContractTotalCents === quarterSignedCents + priorActiveContractsCents + futureSignedContractsCents`（或剔除未来签约日并写入 `unknowns`）；
2. 前台展示不再无声丢失未来签约金额。
