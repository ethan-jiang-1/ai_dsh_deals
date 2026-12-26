---
status: 排查中
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-432：单笔回款超付被静默钳零 outstandingCents 而未写入 unknowns

> 严重级别：P2｜发现：2026-12-26｜状态：排查中

## 抓法

针对 deal-board.ts 超付边界的 Node 定向探针（Probe U）

## 症状

单笔回款里程碑发生超付（`receivedAmount > dueAmount`，如应回款 `500000`、已回款 `600000`）时，`deal-board.ts` 静默把 `outstandingCents` 钳零为 `0`，同时把全部 `600000` 计入 `receivedCents`，且 `unknowns` 为空，老板看不到超付/冲红提醒。

## 分诊与授权

- 严重级：P2 — 隐式钳零掩盖财务异常（超付可能意味着录错数或未冲抵退回）
- 表面 / 边界：数据合同/引擎 / ② 行为
- DSH 不变量：fail-loud
- 触及面：none
- 授权：待分诊（本次只报不修）

## 复现

复现状态：稳定 — 临时目录写入 `HT-1` 合同 `1000000`、`回款计划.csv` 行 `HT-1,2026-12-10,500000,600000`，调用 `buildHomeSnapshot`：实测 `payments[0] = { dueCents: 50000000, receivedCents: 60000000, outstandingCents: 0 }`、`unknowns: []`。

边界：引擎 `deal-board.ts`

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts` 第 555-558 行计算 `diffBig = dueBig - recBig` 后直接 `outBig = diffBig > 0n ? diffBig : 0n`，未在 `diffBig < 0n` 时写入 `unknowns` 提示超付。

## 牵出的失败类

同机制第 1 次｜mistakeClass: overpayment-silent-clamp｜处置：建议类修（凡对财务差额做钳零兜底处统一同时记录 `unknowns`，与超排期钳零规则保持同源对称）。

## 修复判据

1. 单笔回款 `receivedAmount > dueAmount` 时保留钳零防负待收，但必须在 `dealBoard.unknowns` 写入明确超付告警（含合同号、到期日与差额）；
2. `receivedAmount === dueAmount` 不产生误报。
