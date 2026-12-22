---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-164：deals_analyze_deal fixed-delivery 不读工作区 规则.json：同一报价 deals_quote 判 不能接、analyze 判 能接

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 跨出口对拍：同工作区同报价同规则文件走 deals_quote 与 deals_analyze_deal fixedDelivery，比 verdict/floorVal。

## 症状

同一工作区、同一报价、同一份 `规则.json`（quote.floorMarginBps=5000 / targetMarginBps=6000）：`deals_quote` 读规则得 margin 4550 < floor 5000 → 不能接；`deals_analyze_deal` 的 fixedDelivery.quoteInput 完全相同却未传 rules → 回退 DEFAULT_RULES.quote（floorVal 1200/targetVal 1800），判 verdict=能接、clauses=[]。同一报价两条路径结论相反。

## 分诊与授权

- 严重级：P1 — 工作区规则是老板确认过的口径；同一份 margin 4550 的报价被 deals_quote 判不能接、被 analyze 判能接并当作 no-clause 结论输出。
- 表面 / 边界：tools/engine（deals_analyze_deal fixed-delivery → evaluateDealEconomics）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/econ-followup/repro-fixed-rules-file-ignored.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:255「fixed-delivery … 100% 委托 quote-core.ts（与 deals_quote 同口径零误差）」；:132-135「规则.json … quote 口径可覆盖」；data.ts loadContext 读规则.json、quote.ts runQuotes 用它算 deals_quote。

## 根因（假设 → 已证）

已证 — tooling.ts:558-575 把 args.fixedDelivery 原样放进 canonicalInput，从不加载 规则.json；deal-economics-core.ts:398 mergeQuoteRules(fd.rules) 缺省回退 DEFAULT_RULES.quote（:366-375）。deals_quote 路径读工作区规则。

## 修法

deals_analyze_deal 的 fixed-delivery 读工作区 规则.json.quote 并逐键合并进 fixedDelivery.rules（显式 rules 优先），与 deals_quote 同规则口径。

## 牵出的失败类

同「deals_analyze_deal 不回工作区规则文件」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（同工作区同规则同结论：不能接/floor 5000）；修前 exit 1。
- 负控/邻接：显式 fixedDelivery.rules 覆盖优先；无 规则.json 时默认规则不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-fixed-rules-file-ignored.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-fixed-rules-file-ignored.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
