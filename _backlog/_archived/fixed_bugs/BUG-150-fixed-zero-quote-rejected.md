---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-150：deals_analyze_deal fixed-delivery 拒绝 deals_quote 合法的 0 元含税报价

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 合法域对拍：quote-core 接受 quoteAmountCents=0，evaluateDealEconomics fixed 却抛。

## 症状

deals_quote / quote-core 合法接受 quoteAmountCents=0（返回 verdict=不能接、grossMarginBps=null），但 evaluateDealEconomics fixed-delivery 对同一输入抛 `quoteAmountCents 超出允许范围 [1, 100000000000000]`。

## 分诊与授权

- 严重级：P2 — 合法边界输入在一个出口 throw、另一出口能算，破坏「同口径零误差」。
- 表面 / 边界：engine（deal-economics-core.ts evalFixedDelivery）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-economics/repro-fixed-zero-quote-rejected.ts`（exit 1 = 缺陷复现）。

依据：docs/design/DATA-CONTRACT.md「fixed-delivery 100% 委托 quote-core.ts（与 deals_quote 同口径零误差）」；quote.ts:70 含税报价允许 0..1e12。

## 根因（假设 → 已证）

已证 — deal-economics-core.ts:402 assertSafeInt 的 min=1 与 quote.ts:70 的 0 合法域不一致（BUG-097 只对齐了 4 个 bps 域）；money 上界 1e14 也比 quote.ts 1e12 宽。

## 修法

fixed-delivery 合法域对齐 quote.ts CSV：quoteAmount/directCost/avgFunded 0..1e12、dayRate ≤1e8，patch 的 quoteAmount 下限改 0；负数仍拒。

## 牵出的失败类

同 BUG-097「fixed-delivery 与 quote-core 合法域不一致」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（0 元报价得到与 quote-core 同的 不能接）；修前 exit 1。
- 负控/邻接：负数仍拒；正统范围不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-fixed-zero-quote-rejected.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-fixed-zero-quote-rejected.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
