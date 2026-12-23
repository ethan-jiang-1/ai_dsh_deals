---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-247：trade-epc现金流与峰值垫资漏算融资成本，终点≠netProfit且peak<-netProfit

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A（RE-31 Ch.03 400-seed PBT 内部核算守恒检测）

## 症状
在 400 组随机+极值种子测试中，177/400 违反 `cashflow[last].cumulativeCents === netProfitCents`（差值恰好等于 `financing`），95/400 违反 `peakCashOutCents >= -netProfitCents`。

## 分诊与授权
- 严重级：P1 — 内部核算关键恒等式破缺，低估峰值垫资
- 表面 / 边界：数据合同/引擎（`deal-economics-core.ts`） / ② 行为
- DSH 不变量：不适用（算账守恒硬约束 1）
- 触及面：公共行为 / 内部核算
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts`
边界：`packages/dsh-deals-butler/src/engine/deal-economics-core.ts:608-625` — 实际输出：
```text
BUG-A trade-epc cf/peak:
netProfit=-100000 cfLast=0 financing=100000 peak=1000000 minCf=-1000000
```
（极值例：`quote=bom=1_000_000, vat=0, adv=0, upstreamPrepay=10000, cPay=365, rate=1000`；大额种子 diff 可达 `300000000000000n`。）

## 根因（假设 → 已证）
`evalTradeEpc` 在遍历现金流事件时累计 `financing` 并从 `netProfit` 扣减，但未将 `financing` 扣入现金流里程碑，也未保证 `peakCashOut` 覆盖 `-netProfit`。

## 牵出的失败类
现金流/峰值/融资自洽缺口（BUG-135/169/193/194 的 `trade-epc` 漏网兄弟）｜处置：本轮仅建卡，建议类修全 7 形态通用守恒 PBT 守卫。

## 修法

Deducted accrued financing from trade-epc's final cashflow milestone delta and cumulativeCents and updated minCum before deriving peakCashOut, ensuring cashflow[last].cumulativeCents === netProfitCents and peakCashOutCents covers both trough and -netProfitCents.

## 修复判据

- trade-epc cashflow[last].cumulativeCents === netProfitCents
- trade-epc peakCashOutCents >= max(0n, -min(0n, ...cashflow))
- trade-epc peakCashOutCents >= max(0n, -netProfitCents)

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-247 trade-epc cashflow endpoint and peakCashOutCents include financing cost: AssertionError 0n !== -100000n; trade-epc[0]: cashflow[last].cumulativeCents=-1112183082 !== netProfitCents=-1139934591"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-invariants.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-247 trade-epc cashflow endpoint and peakCashOutCents include financing cost: AssertionError 0n !== -100000n; trade-epc[0]: cashflow[last].cumulativeCents=-1112183082 !== netProfitCents=-1139934591"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-invariants.contract.test.ts"
  }
}
```
