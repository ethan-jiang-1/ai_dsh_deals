---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-101：time-material 的融资成本基数用整段 12 个月薪资（自身 peakCashOut 的 4 倍），把 2835 bps 的能接判成 2757 bps 不能接

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 不变量：比对同函数 financingCents 与其自己算出的 peakCashOutCents 口径；6,000,000 的 peak 却按 24,000,000 的 totalPayrollCash 算 90 天资金成本。

## 症状

roles=[{count:1, months:12, monthlyRateCents:3,000,000, monthlyCostCents:2,000,000}]、idleRateBps=0、billingCycleDays=90、vatRateBps=600、surchargeRateBps=1200、annualCapitalRateBps=600、floor=target=2800：financingCents=355,068、peakCashOutCents=6,000,000、marginBps=2757 → verdict 不能接。同 rate 的 capitalCost(peakCashOut=6,000,000, 600, 90)=88,767（4×）；按该口径 margin=2835 → 能接。代码 `financing = capitalCostBig(totalPayrollCash, rate, billingCycleDays)` 用整段 12 个月薪资 24,000,000，而 :956-959 的 peakCashOut = 月均现金 × billingCycleDays/30 = 6,000,000，两者自相矛盾。

## 分诊与授权

- 严重级：P1 — 同一函数里资金成本基数是自身 peakCashOut 的 4 倍，可把刚好达标的能接判成不能接。
- 表面 / 边界：engine deal-economics-core / ② 行为（evaluateDealEconomics 直接调用）
- DSH 不变量：同一事实单一 owner；资金成本 = 平均垫资额 × 年化率 × 天数 ÷ 365（DATA-CONTRACT:231）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-101/repro-tm-financing-total-payroll.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:258（time-material「一致口径闲置损耗 idle/(1-idle) 计入现金占用…」）与 :231「资金成本 = 平均垫资额 × 年化资金成本率 × 垫资天数 ÷ 365」。

代码：packages/dsh-deals-butler/src/engine/deal-economics-core.ts:949（`financing = capitalCostBig(totalPayrollCash, …, billingCycleDays)`）、:956-959（peakCashOut = monthlyCashOut × billingCycleDays/30）、:950 netProfit。

## 根因（假设 → 待证）

应使用 monthlyCashOut / peakCashOut 作为 average funded amount，却用了项目全周期 totalPayrollCash；与同函数 :956 的注释自相矛盾。（是否按其他口径——如整段薪资先行垫资——需业务确认，但同一结果里两套口径不应并存。）

## 修法

time-material 的 peakCashOut（月均 payroll × billingCycleDays/30）提前计算，并用它作为资金成本基数：financing = capitalCost(peakCashOut, annualCapitalRateBps, billingCycleDays)，不再用整段总薪资；netProfit/margin 随 financing 变化。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-tm-financing-total-payroll.ts](../../../tests/repro/BUG-101/repro-tm-financing-total-payroll.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics.contract.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-101/repro-tm-financing-total-payroll.ts",
    "exit": 1,
    "output": "BUG: 资金成本基数是整段 12 个月薪资而不是月均峰值垫资；4× 放大后把能接(2835bps)判成不能接(2757bps)"
  },
  "green": {
    "command": "node tests/repro/BUG-101/repro-tm-financing-total-payroll.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  }
}
```
