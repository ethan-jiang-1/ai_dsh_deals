---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-151：fixedDelivery.rules 阈值未做 RULE_LIMITS 校验：floorMarginBps=-1000 把 不能接 翻成 能接

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 边界：给 analyze payload 的 rules.floorMarginBps 传 -1000 看 verdict。

## 症状

fixedDelivery.rules 的阈值没有做 RULE_LIMITS 校验：floorMarginBps=-1000 被接受并让原本 不能接 的报价变成 能接（margin −360 bps，floorVal −1000）。同一报价不传 rules 时是 不能接；规则.json 的同样值会被 RULE_LIMITS 拒绝。

## 分诊与授权

- 严重级：P2 — 模型/调用方可给任意负数或超大阈值绕过 规则.json 的规则门。
- 表面 / 边界：engine（deal-economics-core.ts mergeQuoteRules）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-economics/repro-fixed-rules-range-unvalidated.ts`（exit 1 = 缺陷复现）。

依据：docs/design/ARCHITECTURE.md 的规则默认值与合并校验（DEFAULT_RULES / RULE_LIMITS / mergeRules）+ rules-core.ts 的 quote.floorMarginBps 0..10000；analyze-schema.ts:35-46 只写 type:integer。

## 根因（假设 → 已证）

已证 — mergeQuoteRules 直接 ?? 取 override，无 assertSafeInt/RULE_LIMITS；工具入口也未校验。

## 修法

mergeQuoteRules 按 RULE_LIMITS 校验 override，越界/非整数忽略回默认；analyze-schema 的 quoteRules 同步补 minimum/maximum。

## 牵出的失败类

同「规则阈值绕过规则门」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（越界 rules 被拒或 clamp，不翻 verdict）；修前 exit 1。
- 负控/邻接：合法域内覆盖仍生效。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "packages/dsh-deals-butler/src/tools/analyze-schema.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-fixed-rules-range-unvalidated.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-fixed-rules-range-unvalidated.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
