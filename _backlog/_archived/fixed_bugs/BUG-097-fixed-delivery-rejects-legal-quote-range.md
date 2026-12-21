---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-097：fixed-delivery 拒绝 quote-core / CSV 合法的高费率报价（上界写死 5000/3000 bps），破坏「100% 委托 quote-core 同口径零误差」

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 契约边界 + RE-31 差分：用 quote.ts 合法范围（0–10000 bps）的输入同时送 evaluateQuoteSandbox 与 evaluateDealEconomics(fixed-delivery)，4 个字段被更窄的 assertSafeInt 误拒。

## 症状

同一 quoteInput（CSV 合法、evaluateQuoteSandbox 能算出 verdict/margin）：warrantyRateBps=8100、vatRateBps=6000、annualCapitalRateBps=6000、surchargeRateBps=5000 时，quote-core / deals_quote 正常给结果，而 evaluateDealEconomics(fixed-delivery) 抛 `warrantyRateBps 超出允许范围 [0, 5000]` 等错。quote.ts:71,76,78,80 的合法范围是 0–10000 bps（tests/engine/quote-core.contract.test.ts:138,140 自己就用 8100/8200）。DATA-CONTRACT 明说 fixed-delivery 100% 委托 quote-core.ts 同口径零误差。

## 分诊与授权

- 严重级：P1 — 合法报价输入在 fixed-delivery 直接抛错无结果，且与 deals_quote 同数据不同判。
- 表面 / 边界：engine deal-economics-core / ② 行为（直接导入 evaluateDealEconomics）
- DSH 不变量：同一事实单一 owner（100% 委托 quote-core）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-097/repro-fixed-legal-range.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:225（「对一笔合法报价：」）与 :255（「fixed-delivery … 100% 委托 quote-core.ts（与 deals_quote 同口径零误差）」）；quote.ts:71,76,78,80 的 0–10000 bps 范围。

代码：packages/dsh-deals-butler/src/engine/deal-economics-core.ts:401,406,408,410（BPS_0_5000 / surcharge 0..3000）；对照 quote.ts:71,76,78,80。

## 根因（假设 → 待证）

evalFixedDelivery 又自写了一套比 quote.ts CSV 解析更窄的 assertSafeInt（vatRate/warrantyRate/annualCapital 5000、surcharge 3000），4 处常量与 quote.ts 的 0–10000 不一致。修法应以 quote-core 的合法范围为准，或者共享同一常量。

## 修法

evalFixedDelivery 的 4 个 assertSafeInt 上界与 quote.ts CSV 合法范围对齐：vatRateBps / warrantyRateBps / annualCapitalRateBps 0..10000、surchargeRateBps 0..10000（原 5000/3000），恢复与 quote-core 同口径。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-fixed-legal-range.ts](../../../tests/repro/BUG-097/repro-fixed-legal-range.ts)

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
    "command": "node --test --test-name-pattern='BUG-097' tests/engine/deal-economics.contract.test.ts",
    "exit": 1,
    "output": "Error: warrantyRateBps 超出允许范围 [0, 5000]"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-097' tests/engine/deal-economics.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  }
}
```
