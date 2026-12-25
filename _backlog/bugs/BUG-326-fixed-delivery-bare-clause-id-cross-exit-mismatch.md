---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-326：fixed-delivery 裸内置 clause id：deals_analyze_deal 与 deals_quote 结论相反、逐条条款重复追加

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane F（RE-31 差分/跨出口）：同一 fixed-delivery 输入 + 裸 disabledClauses/customClauses，分别走 deals_analyze_deal 与 deals_quote，对照 verdict 与 mustNegotiate

## 症状

fixed-delivery 的 `disabledClauseIds` / `customClauses` 用**裸内置键**（如 `warranty`）时，`deals_analyze_deal` 与 `deals_quote` 结论相反 / 条款重复：
- 裸 `disabledClauses:['warranty']` → analyze `能接 clauses=[]`，deals_quote `有条件接 mustNegotiate=['warranty']`；
- 裸 `customClauses` id=`warranty` → analyze `有条件接 clauses=['fixed.warranty']`，deals_quote `mustNegotiate=['warranty','warranty']`（重复追加）。

引擎 `quote-core.applyQuoteOverlayClauses` 明确同时接受 `item.key` 与 `'fixed.'+item.key`，`blueprint-loader` 读 Layer 1 时也不强制前缀，所以这是被引擎接受的合法输入；官方 Studio 保存只认 `fixed.*`，若视裸 id 为不支持面可降 P2。

## 分诊与授权

- 严重级：P1 — 同一 fixed-delivery 单据 + 同一 Layer 1 叠加，`deals_analyze_deal` 与 `deals_quote` 的 verdict 和必须谈条款键集不一致（DATA-CONTRACT:268「完全同口径」），能接 vs 有条件接；另附 activeCustomClauses 过滤同根失效。
- 表面 / 边界：`engine/quote.ts` × `engine/quote-core.ts` × `engine/deal-economics-core.ts`（overlay clauses 匹配）/ ② 行为
- DSH 不变量：同一事实同口径（cross-exit oracle）
- 触及面：none（本轮只报不修）
- 授权：本轮只报不修（用户 2026-12-25 直派）；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-f/repro-f2-fixed-clause-id.ts`（脚本 exit 1 = 缺陷在）
边界：`quote.ts:307-308`（base key 变 `fixed.${item.key}`）、`:330-333`（只调 applyOverlayClauses 等值匹配）、`quote-core.ts:489-490`（双向匹配）；`deal-economics-core.ts:208-229`（等值匹配但 fixed base 键是裸的）— 实际输出：

```text
--- prefixed disabled: analyze verdict=能接 clauses=[]
    deals_quote verdict=能接 mustNegotiate=[]
--- bare disabled: analyze verdict=能接 clauses=[]
    deals_quote verdict=有条件接 mustNegotiate=["warranty"]
--- bare custom override: analyze verdict=有条件接 clauses=["fixed.warranty"]
    deals_quote verdict=有条件接 mustNegotiate=["warranty","warranty"]
BUG REPRODUCED: fixed-delivery analyze vs deals_quote disagree
```

期望：同一固定单 + 同一 Layer 1 叠加，两出口 verdict 与必须谈条款键集一致；裸 id 与 `fixed.` 前缀等价（或两者都拒绝），不能一边停用/覆盖、一边保留或重复追加。附带：`evaluateDealWithBlueprint()` 的 `activeCustomClauses` 用 `result.clauses.some(c => c.key === rule.id)` 过滤（`declarative-eval.ts:893-897`），fixed 的 key 被映射成 `fixed.warranty` 后查不到 → `activeCustomClauses=[]`。

## 根因（假设 → 已证）

`quote.ts:307-308` 把 base clause key 映射成 `fixed.${item.key}`，`:330-333` 的 `applyOverlayClauses` 只做等值匹配；`quote-core.ts:489-490` 的 `applyQuoteOverlayClauses` 却兼容裸 id 与 `fixed.` 前缀。`evaluateDealWithBlueprint` / analyze 的 base key 是裸的，所以同一裸 id 在 analyze 命中、在 quote 不命中。

## 牵出的失败类

clause id 前缀归一化只在部分出口做（overlay clause-id prefix mismatch）｜处置：本轮仅建卡。
