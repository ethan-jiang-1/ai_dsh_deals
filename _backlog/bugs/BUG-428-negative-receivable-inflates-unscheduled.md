---
status: 排查中
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-428：deal-board.ts 未校验回款计划负金额静默虚增未排期余额并产出负已收

> 严重级别：P1｜发现：2026-12-26｜状态：排查中

## 抓法

针对 deal-board.ts 回款计划负金额边界的 Node 定向探针（Probe H/O）

## 症状

`销售/回款计划.csv` 中出现负的 `应回款金额`（如 `-100000`）或负的 `已回款金额`（如 `-200000`）时，`deal-board.ts` 未做非负校验也不写入 `unknowns`，导致：
1. 负 `应回款金额` 使合同 `unscheduledCents` 大于合同总金额（`HT-FUT` 合同 `¥400万`，`dueAmount=-¥10万` → `unscheduledCents=¥410万`）；
2. 负 `已回款金额` 使 `receivedCents` 为负（`-¥20万`）且 `outstandingCents` 超过 `dueAmount`（`¥70万 > ¥50万`）。

## 分诊与授权

- 严重级：P1 — 脏负金额静默污染全盘资金水位与逾期额，无任何异常提示（违背数字与未知降级边界）
- 表面 / 边界：数据合同/引擎 / ② 行为
- DSH 不变量：fail-loud
- 触及面：none
- 授权：待分诊（本次只报不修）

## 复现

复现状态：稳定 — 独立临时目录构造 `合同.csv`（`HT-1` 金额 `1000000`）与 `回款计划.csv`（`HT-1,2026-12-01,500000,-200000`）并调用 `buildHomeSnapshot`：实测 `receivedCents: -20000000`、`scheduledOutstandingCents: 70000000`、`unknowns: []`。负 `dueAmount=-100000` 时 `HT-FUT` 合同 `400000000` 产出 `unscheduledCents: 410000000`、`unknowns: []`。

边界：引擎 `deal-board.ts`

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts` 解析 `receivablesTable`（约第 547-565 行）仅检查 `parseMoneyToCents` 返回 `ok`，未校验 `dueBig < 0n || recBig < 0n`（若业务确有冲红/退款应显式语义化建模，而非让 `amount - dueSum` 静默膨胀）。

## 牵出的失败类

同机制第 1 次｜mistakeClass: negative-receivable-unvalidated｜处置：建议类修（统一收口回款行解析验证器，拒绝或降级负 `dueAmount`/`receivedAmount` 并写入 `unknowns`；与 `overview` 回款口径保持一致）。

## 修复判据

1. 负 `dueAmount` 与负 `receivedAmount` 不再静默参与 `unscheduledCents` / `receivedCents` / `outstandingCents` 合计，且产出明确 `unknowns` 告警；
2. 零元里程碑（`0`）与正常正金额保持通过。
