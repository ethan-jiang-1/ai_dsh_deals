---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-193：recurring-saas 多年锁约且年度净贡献为负时 peakCashOut 只算首年，小于自身 cashflow 最低点

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L1 种子属性：year1 trough 与 contractYears>1 的续约年净贡献为负时，断言 peakCashOut ≥ -min(cashflow.cumulative)（BUG-169 守卫式），发现多年锁约下失败

## 症状

recurring-saas 多年锁约（contractYears=2、renewalLocked=true）且年度净贡献为负时，peakCashOutCents 只按首年 fixed-point 计算（67,668），但结果自身 cashflow 最低累计到 −134,335（M12 −67,668 → M24 −134,335），financing 也只按首年基数 1001。违反同一结果自洽（BUG-169 修复后测试把 peak == −trough 当不变量）。此情形 payback 为 null，verdict 已是不能接（不翻判定）。

## 分诊与授权

- 严重级：P1 — 「峰值净垫资」被低估一半，融资成本和后续年度现金缺口口径错（与 BUG-169 同型自洽不变量）。
- 表面 / 边界：engine（deal-economics-core.ts evalRecurringSaas）/ ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l1econ/repro-C-saas-multiyear-trough.ts（lead 复跑 exit 0）：

  peakCashOut=67668n，cashflow min=−134335n，financing=1001n
  cashflow M0:1000000 | M6:466166 | M12:-67668 | M24:-134335

期望：peakCashOut ≥ 134335（覆盖自身最低累计）。

## 根因（假设 → 已证）

deal-economics-core.ts:796-817 的 fixed-point 只遍历首年：min(m0Net, y1EndBeforeFinancing − financing)；:830-844 又追加续约年（锁定年净贡献为负时逐年更低）。year1PeakOut 命名即首年，但对外 peakCashOutCents（render.ts:335「峰值净垫资」）沿用了它。

## 牵出的失败类

saas 峰值/融资自洽第 3 次｜BUG-099、BUG-169 邻接残留｜处置：待用户决定修复。


## 修法

evalRecurringSaas 多年锁约且 annualNetContrib < 0 时把后续续约年累计缺口纳入 fixed-point 最低点求解，peakCashOut 覆盖全期 cashflow 最低点。

## 修复判据

多年锁约负贡献下 peakCashOutCents === -min(cashflow.cumulativeCents)。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-193

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/economics-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-193: peakCashOut=67668 小于自身 cashflow 最低累计 -134335"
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
