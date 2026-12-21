---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-099：recurring-saas 的「真实首年现金缺口 / 峰值净垫资」只看 M0：年付刚好覆盖前置成本时报 0，但自身现金流 M6/M12 已 −15,773,584 分

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 不变量/差分：构造 annual 年付且 M0 净额=0 的合法 SaaS 输入，比对 evaluate 结果的 peakCashOut/year1PeakOut/financing 与同一结果 cashflow 的最低累计点（-15,773,584）。

## 症状

seats=100、listAnnualPriceCents=1,000,000、discountBps=0、contractYears=3、renewalLocked=true、onboardingFeeCents=0、onboardingCostCents=80,000,000、cacCents=20,000,000、variableCloudOpsBps=1000、vat=600、surcharge=1200、billingFrequency=annual、annualCapitalRateBps=600、max/targetPayback=600、floor=4000、target=5000 的合法输入：verdict=能接、margin=5395 bps，但 peakCashOutCents=0、year1PeakOutCents=0、financingCents=0；同一次结果 cashflow 却是 M0=0 | M6=−7,886,792 | M12=−15,773,584 | M24=68,452,832 | M36=152,679,248。`year1PeakOut = max(0, -m0Net)` 只看 t=0；首年后续 VAT/变动成本/附加税把 y1EndCum 打成负数却未回灌 peak/financing（故 financing=0）。「按 billingFrequency 核算真实首年现金缺口」的核心字段与实际现金流自相矛盾。

## 分诊与授权

- 严重级：P1 — 首年现金缺口被低估为 0 且不计资金成本，资金密集单可能被误判能接（此处 verdict=能接 / margin 5395 虽仍过 target=5000，但口径错误）。
- 表面 / 边界：engine deal-economics-core / ② 行为（evaluateDealEconomics 直接调用）
- DSH 不变量：同一事实单一 owner（现金流与 peak 同源）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-099/repro-saas-peak-cash-understated.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:257「recurring-saas … 按 `billingFrequency`…核算真实首年现金缺口、静态回本周期（十分之一月）与锁约期净贡献率」。

代码：packages/dsh-deals-butler/src/engine/deal-economics-core.ts:771-786（m0Net→year1PeakOut→financing→y1EndCum/M6/M12）、:848 `peakCashOutCents: year1PeakOut`、:874 `year1PeakOutCents`；现有 test #3 只断言年付场景 year1PeakOut=0 的正例与季度 >0，未覆盖此负例。

## 根因（假设 → 待证）

year1PeakOut = max(0, -m0Net) 只覆盖 t=0 的（年付 gross + onboarding − 前置成本）；首年后续 VAT/变动成本/附加税在 y1EndCum 变负却未回灌 peak/financing；无年度内逐期现金流。

## 修法

recurring-saas 首年现金缺口改为 min(m0Net, y1EndBeforeFinancing)（M6 是中点线性插值，不会更负）；据此算 year1PeakOut 与 financing，再重算 y1EndCum 与 m6Delta；同步把编码旧行为的 test #3 断言从 year1PeakOut===0 改为 >0 并保留其余断言。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-saas-peak-cash-understated.ts](../../../tests/repro/BUG-099/repro-saas-peak-cash-understated.ts)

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
    "command": "node --test --test-name-pattern='BUG-099' tests/engine/deal-economics.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: year-1 peak must reflect the trough (false)"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-099' tests/engine/deal-economics.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  }
}
```
