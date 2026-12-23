---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-185：time-material 等工期且 billingCycleDays 超过合同月数时峰值被放大 12 倍，能接判成不能接

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L1 同经济内容差分：等工期 vs 追加零成本角色走 non-uniform 分支；合法 billingCycleDays=365 下 peak/financing/margin/verdict 对拍

## 症状

time-material 等工期（所有角色 months 相同）且 billingCycleDays 超过合同月数时，峰值净垫资被放大。合法输入 roles=[{count:1, months:1, monthlyRateCents:1_000_000, monthlyCostCents:600_000}]、billingCycleDays=365（schema 允许 0..365）时：peakCashOutCents=7,300,000（总薪资只有 600,000，放大 12 倍）、financingCents=438,000、marginBps=-1075、verdict=不能接；同经济内容追加一个成本 0、月费 1 分、months=2 的角色走 non-uniform 分支后 → peak=600,000、financing=36,000、margin=3186、verdict=能接。

## 分诊与授权

- 严重级：P1 — 合法输入上峰值净垫资放大 12 倍，直接把 能接 判成 不能接（假拒绝）。
- 表面 / 边界：engine（deal-economics-core.ts time-material）/ ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告，不改产品源码）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。仓库根执行 node /tmp/l1econ/repro-A-tm-peak.ts（lead 复跑 exit 0）：

  A uniform: peak= 7300000n directPayroll= 600000n financing= 438000n marginBps= -1075n verdict= 不能接
  A non-uniform control: peak= 600000n directPayroll= 600000n financing= 36000n marginBps= 3186n verdict= 能接

期望：peak <= 全合同总薪资 600000、financing=36000、margin=3186、verdict=能接。

## 根因（假设 → 已证）

deal-economics-core.ts:1002-1006 的 uniformMonths 分支：monthlyCashOut = totalPayrollCash / maxMonths；peakCashOut = monthlyCashOut × billingCycleDays / 30，没有按 maxMonths 封顶。non-uniform 分支 1008-1016 有 m <= maxMonths 的封顶；同一输入仅因「等工期」走不同分支差 12 倍。

## 牵出的失败类

time-material 等工期峰值第 1 次｜BUG-165 残留变体（其修法保留原月均路径，未覆盖 billingCycleDays > 合同月数）｜处置：待用户决定修复；类级守卫应锁定 peakCashOut 不高于全合同总薪资，且等于自身 cashflow 最低累计的相反数。


## 修法

evalTimeMaterial 的 uniformMonths 分支将 rawPeak 按 totalPayrollCash 封顶，与 non-uniform 分支对齐。

## 修复判据

1 个月等工期 billingCycleDays=365 时 peakCashOutCents===600000n、financingCents===36000n、marginBps===3186n，与追加零成本角色对照一致。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-185

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/economics-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-185: 等工期 billingCycleDays=365 时 peak=7300000 超过全合同总薪资 600000"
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
