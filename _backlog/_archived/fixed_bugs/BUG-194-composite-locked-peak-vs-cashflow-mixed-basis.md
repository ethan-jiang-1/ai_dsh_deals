---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-194：composite 含未锁子包时 peakCashOut 按实锁口径而 cashflow 仍计入未锁子包，峰值小于自身最低累计

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L1 自洽不变量：composite 含未锁子包时，比对 peakCashOutCents 与自身 cashflow 最低累计（BUG-169 修后同类不变量）

## 症状

composite 含未锁子包（hasUnlockedSubPackages=true）时，返回的 peakCashOutCents 用实锁口径（200,000），但 cashflow 的 T+0/T+90 仍把未锁子包现金流计入（最低 −50,200,000）；同时 revExVat / netProfit 用的是实锁口径。同一结果的 peak 与自身 cashflow 最低点矛盾（peak < −trough）。DATA-CONTRACT.md:260 要求「判定与核心毛利强制按实锁保证口径」。

## 分诊与授权

- 严重级：P1 — 「峰值净垫资」与同结果现金流图互相矛盾；混合口径会误导老板对垫资规模的判断。
- 表面 / 边界：engine（deal-economics-core.ts evalComposite）/ ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l1econ/repro-F-composite-peak.ts（lead 复跑 exit 0）：

  verdict=有条件接 hasUnlocked=true，peakCashOut=200000n，cashflow min=-50200000n
  cashflow= T+0:-49700000 | T+90d:-50200000 | T+1y:417431

期望：peakCashOut 覆盖自身 cashflow 最低累计（或 cashflow 也只含实锁子包）。

## 根因（假设 → 已证）

deal-economics-core.ts:1719 返回 lockedPeakCash（实锁）当 hasUnlockedSubPackages；但 :1619-1623 的 stage0Delta / stagePeakCum 对所有子包（含未锁）求和，:1694-1700 的 cashflow 用 midCum = −peakCashOut（此时是 totalPeakCash）。实锁 peak 与全包 cashflow 两套口径混用。

## 牵出的失败类

composite 未锁子包口径分裂第 2 次｜BUG-167 邻接残留（未涉及 peak/cashflow）｜处置：待用户决定修复。


## 修法

evalComposite 另行累计 lockedStage0Delta 与 lockedStagePeakCum；含未锁子包时 peakCashOutCents 与 cashflow 统一使用实锁口径。

## 修复判据

含未锁子包时 peakCashOutCents === -min(cashflow.cumulativeCents) === 200000n。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-194

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/economics-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-194: composite peakCashOut=200000 小于自身 cashflow 最低累计 -50200000"
  },
  "green": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/economics-boundary.contract.test.ts"
  }
}
```
