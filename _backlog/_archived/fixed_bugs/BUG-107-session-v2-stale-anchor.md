---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-107：schemaVersion 2 无锚点 deal-canvas 不清旧 anchorId，还把旧 anchorId 改挂到新标题上

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 状态投影/状态机：先后 fold v1 quote meta 与 v2 deal-canvas meta（anchorType:none, anchorId:''），检查 dealsMatter.anchorId 是否清空（v1 会清，v2 不清）。

## 症状

先 v1 quote meta 锚定 BJ-2026-1201，再收到 v2 meta（anchorType:'none', anchorId:'', anchorLabel:'', title:'某长尾单测算'）→ 得到 {anchorType:'none', anchorId:'BJ-2026-1201', anchorLabel:'某长尾单测算'}；旧 anchor 仍被 session-fusion.ts:898-902 同对象 siblings、1042-1043 MatterReverseBadges（只比 anchorId）、879-897 本单账本 quote 查找（不看 anchorType）当成同一事项，且 anchorLabel 与 anchorId 指的不是同一个对象。v1 无锚点 meta 的对照输出 anchorId 为空。

## 分诊与授权

- 严重级：P1 — 无锚点的单型分析仍带旧 anchorId（还换新标题），把两件无关事项混为一谈（siblings/反向徽标/本单账本都错）。
- 表面 / 边界：engine session-matter-core（dealsMatter 折叠）+ client session-fusion / ② 行为（foldDealsMatterEvent 直接调用）
- DSH 不变量：同一事实单一 owner（v1/v2 语义等价）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-107/repro-v2-stale-anchor.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/ARCHITECTURE.md:61（dealsMatter 同步折叠 … 兼容 schemaVersion: 1 与 2）；session-matter-core 的 v1 分支对 anchorType none/anchorId '' 会清空。

代码：packages/dsh-deals-butler/src/engine/session-matter-core.ts:196-201（anchorId 空则沿用 state.anchorId；anchorLabel 又回退 meta.title）、:223-237。

## 根因（假设 → 待证）

v2 分支把「meta.anchorId=''」当成「未提供」沿用旧值，而没有像 v1 一样按 anchorType none 清空。修法：anchorType none 时强制 anchorId/anchorLabel 清空。

## 修法

schemaVersion 2 分支按 v1 语义处理 anchor：anchorType==='none' 时清空 anchorId 与 anchorLabel（不再沿用旧 anchorId 或把 meta.title 当 label）；其它 anchorType 才取 meta 值/回退。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-v2-stale-anchor.ts](../../../tests/repro/BUG-107/repro-v2-stale-anchor.ts)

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
    "command": "node tests/repro/BUG-107/repro-v2-stale-anchor.ts",
    "exit": 1,
    "output": "after: anchorType none but anchorId still BJ-2026-1201 (anchorLabel = new title)"
  },
  "green": {
    "command": "node tests/repro/BUG-107/repro-v2-stale-anchor.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/session-matter.contract.test.ts"
  }
}
```
