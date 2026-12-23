---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-252：recurring-saas零前置缺口且盈利72.78%却因月均贡献舍入为0判不能接

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane A（RE-31 Ch.03 400-seed PBT 边界极值探索）

## 症状
PBT 16/400 `recurring-saas` 样本 `upfrontBurdenCents === 0n`（实施费完全覆盖 CAC 与交付成本）、年净贡献为正、毛利率达 `72.78%`（远高于目标），却返回 `paybackTenths: null` 并直接判定 `verdict: '不能接'`。

## 分诊与授权
- 严重级：P1 — 零垫资高盈利单被误判「不能接」
- 表面 / 边界：数据合同/引擎（`deal-economics-core.ts`） / ② 行为
- DSH 不变量：不适用（算账口径硬约束 1）
- 触及面：公共行为 / 内部核算
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-a/repro-all.ts`
边界：`packages/dsh-deals-butler/src/engine/deal-economics-core.ts:781, 786, 846-853` — 实际输出：
```text
BUG-F recurring-saas zero upfront burden rejected as 不能接:
upfrontBurden=0 monthlyGrossContrib=0 profit=13732080 marginBps=7278 paybackTenths=null verdict=不能接
```

## 根因（假设 → 已证）
`monthlyGrossContrib = roundedDivBig(annualNetContrib, 12n)` 将 `1n..5n` 的正年贡献舍入为 `0n`；随后 `paybackTenths = monthlyGrossContrib > 0n ? ... : null` 未先处理 `upfrontBurden === 0n`（T+0 即回本，应为 `0n`），进而触发无条件 `不能接`。

## 牵出的失败类
除零保护短路误伤零前置边界｜处置：本轮仅建卡。

## 修法

Handled upfrontBurden === 0n before checking monthlyGrossContrib > 0n so zero-burden deals with annualNetContrib >= 0n return paybackTenths = 0n instead of null.

## 修复判据

- upfrontBurden === 0n && annualNetContrib >= 0n yields paybackTenths === 0n
- zero-burden profitable deal is not rejected as 不能接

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
    "output": "BUG-252 recurring-saas zero upfront burden with non-negative annual contribution yields paybackTenths=0n: null !== 0n"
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
    "output": "BUG-252 recurring-saas zero upfront burden with non-negative annual contribution yields paybackTenths=0n: null !== 0n"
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
