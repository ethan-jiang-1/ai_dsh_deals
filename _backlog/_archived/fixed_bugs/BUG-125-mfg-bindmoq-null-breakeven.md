---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-125：breakEvenQty=null（永远无法平衡）被写成 0：mustNegotiateText 说「盈亏平衡须 ≥0 件」

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 投影有损审计：unitPrice=100、unitMaterialProcessCost=500、nre=1,000,000、share=20%、moqBindingClause=false，evaluate → breakEvenQty=null，但 clause 渲染成 0 件。

## 症状

unitPrice=100、unitMaterialProcessCost=500、nre=1,000,000、share=2000、moqBindingClause=false → verdict 不能接、breakEvenQty=null，但 mustNegotiateText 输出「…盈亏平衡须 ≥0 件，砍单须补摊研发/开模费」。代码 :1132 `breakEvenQty: Number(breakEvenQty ?? 0n)` 把 null sentinel 转成 0 后放进 clause params；render 里本已有 `?? '—'` 路径（render.ts:281-283）但被 0 占掉。

## 分诊与授权

- 严重级：P2 — 永远无法平衡被展示成须 ≥0 件（误导谈判）。
- 表面 / 边界：engine deal-economics-core 渲染子句 / ② 行为（evaluate 直接调用）
- DSH 不变量：不得把未知/无解伪装成具体 0
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-125/repro-mfg-bindmoq-null-breakeven.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:259（breakEvenQty 语义）；deals-quote-negotiation SKILL 要求原样给出 mustNegotiateText。

代码：deal-economics-core.ts:1132（null→0）、:1102-1106（null=永不平衡）；src/tools/render.ts:281-283。

## 根因（假设 → 待证）

null sentinel 被 `?? 0n` 变成 0 再放 clause params；应保留 null/显式「无法平衡」文案。

## 修法

breakEvenQty === null 时改用新子句 key mfg.bindMoqUnreachable（params 只带 orderQty，不再 Number(null??0n)=0）；render.ts 与 canvas 的 EN/ZH canvasClause 模板补「按当前单价与成本无法达到盈亏平衡」文案，正常数值仍走 mfg.bindMoq。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-mfg-bindmoq-null-breakeven.ts](../../../tests/repro/BUG-125/repro-mfg-bindmoq-null-breakeven.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "tests/engine/deal-economics.contract.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-125/repro-mfg-bindmoq-null-breakeven.ts",
    "exit": 1,
    "output": "BUG: 永远无法平衡 (breakEvenQty=null) 被渲染成「盈亏平衡须 ≥0 件」"
  },
  "green": {
    "command": "node tests/repro/BUG-125/repro-mfg-bindmoq-null-breakeven.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  }
}
```
