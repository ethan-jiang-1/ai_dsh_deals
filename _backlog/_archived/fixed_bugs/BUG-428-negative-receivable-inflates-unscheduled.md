---
status: 已修
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-428：deal-board.ts 未校验回款计划负金额静默虚增未排期余额并产出负已收

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 恢复非负金额校验与 fail-loud 降级合同，无新增持久取舍。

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
- 授权：用户 2026-12-26 /goal 授权（Wave 1 W1-A）

## 复现

复现状态：稳定 — 独立临时目录构造 `合同.csv`（`HT-1` 金额 `1000000`）与 `回款计划.csv`（`HT-1,2026-12-01,500000,-200000`）并调用 `buildHomeSnapshot`：实测 `receivedCents: -20000000`、`scheduledOutstandingCents: 70000000`、`unknowns: []`。负 `dueAmount=-100000` 时 `HT-FUT` 合同 `400000000` 产出 `unscheduledCents: 410000000`、`unknowns: []`。

边界：引擎 `deal-board.ts`

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts` 解析 `receivablesTable`（约第 547-565 行）仅检查 `parseMoneyToCents` 返回 `ok`，未校验 `dueBig < 0n || recBig < 0n`（若业务确有冲红/退款应显式语义化建模，而非让 `amount - dueSum` 静默膨胀）。

## 牵出的失败类

同机制第 1 次｜mistakeClass: negative-receivable-unvalidated｜处置：建议类修（统一收口回款行解析验证器，拒绝或降级负 `dueAmount`/`receivedAmount` 并写入 `unknowns`；与 `overview` 回款口径保持一致）。

## 修法

在 `records.ts` 导出单一纯 BigInt 校验器 `parseReceivableRecord`；`deal-board.ts` 与 `overview.ts` 同源调用，负金额拒入账并记 `unknowns`（`overview.collections.partial = true`），保留 `0n` 合法里程碑。

## 修复判据

1. 负 `dueAmount` 与负 `receivedAmount` 不再静默参与 `unscheduledCents` / `receivedCents` / `outstandingCents` 合计，且产出明确 `unknowns` 告警；
2. 零元里程碑（`0`）与正常正金额保持通过。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-A/2026-12-26/Round 2（已将校验抽至 `records.ts` 共享 `parseReceivableRecord` 并接入 `overview.ts` 与 `deal-board.ts`，0 P0/P1 残留）

- 变更：`records.ts` 导出单一纯 BigInt 校验器 `parseReceivableRecord`；`deal-board.ts` 与 `overview.ts` 同源调用，负 `dueAmount` / 负 `receivedAmount` 均拒入账并记 `unknowns`（`overview.collections.partial = true`），保留 `0n` 合法里程碑。
- 未验证边界：真实浏览器 `US-V8-08` 将在 Wave 2 收口统一实跑。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/records.ts",
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "tests/engine/deal-board-invariants.contract.test.ts",
    "tests/engine/overview.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "BUG-428: dealBoard actual: -20000000 expected: 0; overview result.collections.partial was false !== true"
  },
  "green": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-board-invariants.contract.test.ts"
  },
  "mistakeClass": "negative-receivable-unvalidated",
  "leverageLayer": "L1"
}
```
