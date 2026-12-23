---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-207：deals_analyze_deal fixed-delivery 丢掉 quote-core 的 unknowns（100% 委托同口径不成立）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L8 跨出口差分：同一合法报价分别走 deals_quote 与 deals_analyze_deal(fixed-delivery)，比对 unknowns；analyze 只有调用方传入的，丢 quote-core 产生的范围边界/真实毛利率 unknowns

## 症状

同一合法报价：deals_quote 的 unknowns 含「真实毛利率:不含税收入为 0，无法计算毛利率」与「历史同类项目偏差…」；deals_analyze_deal 的 fixed-delivery 同输入 unknowns=[]、verdict 不能接、confidence 推断。范围边界为空时 quote unknowns 有「范围边界」「历史同类项目偏差」，analyze 也没有（虽有 fixed.scope clause）。DATA-CONTRACT.md:255「fixed-delivery：100% 委托 quote-core.ts（与 deals_quote 同口径零误差）」。

## 分诊与授权

- 严重级：P1 — 同口径两出口的 unknowns 缺失，模型看不到缺口原因（证据降级语义不一致）。
- 表面 / 边界：engine evalFixedDelivery / tools / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l8/zero-unknown.ts 与 /tmp/l8/scope-unknown.ts（lead 复跑成功）：

  quote unknowns = [真实毛利率:不含税收入为 0，无法计算毛利率, 历史同类项目偏差:…]
  analyze unknowns [] / verdict 不能接 / confidence 推断
  scope-unknown：quote unknowns [范围边界, 历史同类项目偏差] vs analyze []

期望：fixed-delivery 把 quote-core 产生的 unknowns 合并进结果。

## 根因（假设 → 已证）

deal-economics-core.ts:407-500 evalFixedDelivery 从不产 unknowns；tools/tooling.ts:628 直接取输入 unknowns。

## 牵出的失败类

fixed-delivery 同口径 unknowns，第 1 次｜BUG-005/097/150/164 邻接（不同问题）｜处置：待用户决定修复。


## 修法

deals_analyze_deal fixed-delivery 补齐 quote-core unknowns（范围边界/报价底线/目标毛利报价/真实毛利率），未显式传 historyBaseline 时复用 runQuotes 对齐工作区历史偏差 unknowns。

## 修复判据

同 quoteInput 下 deals_quote 的全部 unknowns item 均出现在 deals_analyze_deal.unknowns 中。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-207

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-207: analyze fixed-delivery 丢了 quote unknowns：[\"历史偏差 · 实施人天\",\"历史偏差 · 计划工期\"]"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/analyze-boundary.contract.test.ts"
  }
}
```
