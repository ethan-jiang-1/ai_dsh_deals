---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-121：schemaVersion 2 全部硬编码 matterKind:'quote'，opportunity 锚定的商机分析在侧栏显示成「报价」事项字标

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 v1/v2 同事实对拍：v1 health meta → matterKind=deal；v2 deal-canvas + anchorType opportunity → matterKind=quote。

## 症状

v2 deal-canvas（anchorType:'opportunity', anchorId:'OPP-1102'）折叠出 matterKind='quote'（预期 deal，与 v1 health 同对象一致）；session-fusion.ts:1147-1156 以 matterKind 选 fusionGlyphQuote/fusionGlyphDeal，侧栏字标显示报价 glyph。代码 v2 分支 :225 无条件 `matterKind: 'quote'`。

## 分诊与授权

- 严重级：P2 — 商机分析在侧栏显示成报价字标（v1/v2 对同一对象含义不一致）。
- 表面 / 边界：engine session-matter-core / ② 行为（foldDealsMatterEvent 直接调用）
- DSH 不变量：同一事实单一 owner
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-121/repro-v2-deal-kind.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/ARCHITECTURE.md:61（dealsMatter 同步折叠 … 兼容 schemaVersion 1 与 2）。

代码：session-matter-core.ts:225（v2 分支 matterKind quote）；session-fusion.ts:1147-1156。

## 根因（假设 → 待证）

v2 分支把 matterKind 写死为 quote（v1 health 会归一为 deal）；应按 anchorType/archetype 选 deal/quote，或复用 v1 的同归一逻辑。

## 修法

schemaVersion 2 deal-canvas 折叠的 matterKind 不再硬编码 quote：anchorType==='opportunity' → deal，其余 → quote；same 判定同步用 nextMatterKind。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-v2-deal-kind.ts](../../../tests/repro/BUG-121/repro-v2-deal-kind.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "tests/engine/session-matter.contract.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-121/repro-v2-deal-kind.ts",
    "exit": 1,
    "output": "v2 opportunity-anchored deal canvas -> matterKind: quote (expected deal)"
  },
  "green": {
    "command": "node tests/repro/BUG-121/repro-v2-deal-kind.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/session-matter.contract.test.ts"
  }
}
```
