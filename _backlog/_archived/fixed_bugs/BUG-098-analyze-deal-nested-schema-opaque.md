---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-098：deals_analyze_deal 的嵌套 payload schema 只有裸 {type:'object'}，模型可见契约不含 12–20 个字段名与单位

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 模型可见契约审计：读注册出来的 tool parameters schema 与 deals-quote-negotiation SKILL.md，逐字段核对 fixedDelivery / tradeEpc 的嵌套字段是否在任一模型可见面出现（全部 false）。

## 症状

`deals_analyze_deal` 工具 parameters 里 `fixedDelivery` / `tradeEpc` 等都是 `{ type: 'object', description: ... }`，没有 properties / required / 字段描述；顶层 schema 里也没有 quoteAmountCents、vatRateBps、bomCostCents、customerAdvanceBps、personDaysHundredths 等字段名。SKILL.md 里同样没有。字段只定义在 TS interface（模型读不到）。模型要成功调用只能猜 12–20 个英文键名 + 分/基点单位，猜错即抛「必须安全整数」；fixed-delivery / trade-epc 两个主流程在真实模型会话无法可靠调用。

## 分诊与授权

- 严重级：P1 — 新工具的核心载荷字段对模型不可见，模型无法构造合法调用（真实会话主路径受阻）。
- 表面 / 边界：tools parameters schema（模型可见契约）/ ② 行为（读取注册的 tool definition + skill 文本）
- DSH 不变量：model-visible contract 必须可执行
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-098/repro-nested-schema-opaque.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:253-256（deals_analyze_deal 支持 6 类封闭正交商业基底）；工具 description 自己也宣称支持 fixed-delivery / trade-epc。

代码：packages/dsh-deals-butler/src/tools/tooling.ts:465-466（fixedDelivery / tradeEpc 都是裸 object，无 properties/required），:450-482 顶层 schema 无那些字段名；presets/deals/skills/deals-quote-negotiation/SKILL.md 无字段。

## 根因（假设 → 待证）

V6.1 为无 zod / 动态加载把嵌套 schema 简化成裸 object，字段契约只留在 TS interface 里，没同步到 model-visible schema / skill。修法：补嵌套 properties/required（或一个模型可见的字段表 skill）。

## 修法

新增 src/tools/analyze-schema.ts：为 fixedDelivery（quoteInput/rules/historyBaseline）、tradeEpc、recurringSaas、timeMaterial（含 roles 项）、milestoneMfg、generalFallback、composite（subPackages 项与 6 类子载荷）、unknowns/evidence 补全嵌套 JSON Schema 的 properties/required/描述（整数分/基点单位）；tool parameters 引用它，并在 deals-quote-negotiation SKILL.md 加字段/单位说明。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-nested-schema-opaque.ts](../../../tests/repro/BUG-098/repro-nested-schema-opaque.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/analyze-schema.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md",
    "tests/tools/deal-analyze.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-098/repro-nested-schema-opaque.ts",
    "exit": 1,
    "output": "FAIL: nested payload field contract is not visible to the model; a valid call requires guessing 12-20 field names + units"
  },
  "green": {
    "command": "node tests/repro/BUG-098/repro-nested-schema-opaque.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/deal-analyze.tooling.test.ts"
  }
}
```
