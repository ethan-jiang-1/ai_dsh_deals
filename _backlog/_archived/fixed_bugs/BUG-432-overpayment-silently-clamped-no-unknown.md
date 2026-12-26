---
status: 已修
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-432：单笔回款超付被静默钳零 outstandingCents 而未写入 unknowns

> 严重级别：P2｜发现：2026-12-26｜状态：已修

去向：none — 恢复 fail-loud 钳零同时告警合同，无新增持久取舍。

## 抓法

针对 deal-board.ts 超付边界的 Node 定向探针（Probe U）

## 症状

单笔回款里程碑发生超付（`receivedAmount > dueAmount`，如应回款 `500000`、已回款 `600000`）时，`deal-board.ts` 静默把 `outstandingCents` 钳零为 `0`，同时把全部 `600000` 计入 `receivedCents`，且 `unknowns` 为空，老板看不到超付/冲红提醒。

## 分诊与授权

- 严重级：P2 — 隐式钳零掩盖财务异常（超付可能意味着录错数或未冲抵退回）
- 表面 / 边界：数据合同/引擎 / ② 行为
- DSH 不变量：fail-loud
- 触及面：none
- 授权：用户 2026-12-26 /goal 授权（Wave 1 W1-A）

## 复现

复现状态：稳定 — 临时目录写入 `HT-1` 合同 `1000000`、`回款计划.csv` 行 `HT-1,2026-12-10,500000,600000`，调用 `buildHomeSnapshot`：实测 `payments[0] = { dueCents: 50000000, receivedCents: 60000000, outstandingCents: 0 }`、`unknowns: []`。

边界：引擎 `deal-board.ts`

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts` 第 555-558 行计算 `diffBig = dueBig - recBig` 后直接 `outBig = diffBig > 0n ? diffBig : 0n`，未在 `diffBig < 0n` 时写入 `unknowns` 提示超付。

## 牵出的失败类

同机制第 1 次｜mistakeClass: overpayment-silent-clamp｜处置：建议类修（凡对财务差额做钳零兜底处统一同时记录 `unknowns`，与超排期钳零规则保持同源对称）。

## 修法

在 `records.ts` 的 `parseReceivableRecord` 返回精确 `overpaidBig`；`deal-board.ts` 保留 `outstandingCents = 0` 防负待收，并在 `overpaidBig > 0n` 时写入含合同号、到期日与差额的 `unknowns` 告警。

## 修复判据

1. 单笔回款 `receivedAmount > dueAmount` 时保留钳零防负待收，但必须在 `dealBoard.unknowns` 写入明确超付告警（含合同号、到期日与差额）；
2. `receivedAmount === dueAmount` 不产生误报。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-A/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：`records.ts` 的 `parseReceivableRecord` 返回精确 `overpaidBig`；`deal-board.ts` 保留 `outstandingCents = 0` 防负待收，同时在 `overpaidBig > 0n` 时写入含合同号、到期日与差额的 `unknowns` 告警，`recBig === dueBig` 不产生误报。
- 未验证边界：无。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/records.ts",
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "tests/engine/deal-board-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-432: overpayment must emit warning containing contractId, dueDate, and delta (actual: false)"
  },
  "green": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-board-invariants.contract.test.ts"
  },
  "mistakeClass": "overpayment-silent-clamp",
  "leverageLayer": "L1"
}
```
