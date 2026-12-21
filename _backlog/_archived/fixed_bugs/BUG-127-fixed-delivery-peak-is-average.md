---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-127：fixed-delivery 把「平均垫资额」原样当作「峰值净垫资 / Peak cash outflow」展示

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 投影字段审计：quote-core 的 avgFundedCents 是「平均垫资额」；evaluateDealEconomics 把它原值赋给 peakCashOutCents，渲染/客户端标注「峰值净垫资」。

## 症状

fixed-delivery 顶层 `peakCashOutCents: BigInt(sim.input.avgFundedCents)`（deal-economics-core.ts:464），而输入是「平均垫资额」（DATA-CONTRACT:231），渲染（render.ts:329 `峰值净垫资`）与 client locales（`Peak cash outflow` / `峰值净垫资`）却直接把它标成峰值。平均垫资额给不出峰值；实测 avgFundedCents=500000000 即 result.peakCashOutCents=500000000。

## 分诊与授权

- 严重级：P2 — 字段语义误导（均值冒充峰值）。
- 表面 / 边界：engine deal-economics-core + render / ② 行为（evaluate 直接调用）
- DSH 不变量：同一事实单一 owner；字段不得改口径
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-127/repro-fixed-peak-is-avg.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:231「资金成本 = 平均垫资额 × …」；:256 的「峰值净垫资」属 trade-epc 时间序现金流；render.ts:329。

代码：deal-economics-core.ts:464；:451-455（fixed-delivery 的 cashflow 也是用 avgFunded/fundingDays 造的三个节点）。

## 根因（假设 → 待证）

6 单型统一 peakCashOutCents 汇总 KPI，fixed-delivery 无峰值来源，用 avgFunded 填。修法：给真实峰值或不要把平均值标成峰值。

## 修法

fixed-delivery 的 peakCashOutCents 不再取输入 avgFundedCents，改为按全部成本在回款前的净垫资：max(0, sim.costs.totalCostCents − advIn)，同步把 cashflow 中点 cumulative 改为 −peakCashOut（峰谷与 top-level 一致）；avgFundedCents 仍只用于资金成本公式。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-fixed-peak-is-avg.ts](../../../tests/repro/BUG-127/repro-fixed-peak-is-avg.ts)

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
    "command": "node --test --test-name-pattern='BUG-127' tests/engine/deal-economics.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: 500000000n !== 500000000n (peakCashOutCents is the avgFundedCents input)"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-127' tests/engine/deal-economics.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  }
}
```
