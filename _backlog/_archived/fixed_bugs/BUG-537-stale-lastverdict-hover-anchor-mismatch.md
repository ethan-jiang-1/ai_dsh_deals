---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-537：v1 quote→overview 后 lastVerdict 不重置：侧栏 hover 把上一单的不能接挂在宁海化工（HT-2026-047）名下

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

只读审计 session-matter-core v1 分支字段级合并无 reset；repro 真实 meta 折叠 + hover slot 渲染出现旧 verdict 配新 anchor

## 症状

v1 quote → overview 后 `lastVerdict` 不重置：侧栏 hover 把上一单的「不能接」挂在新的「宁海化工（HT-2026-047）」名下。渲染出的 hover digest：

`<strong>宁海化工（HT-2026-047）</strong><span>不能接 · 本季目标 ¥40,000,000；已签 …</span>`

这个「不能接」来自上一单 `BJ-2026-1201` 的 quote verdict，而 overview meta 已把 anchor 换成 HT-2026-047。SmartRouter 的 existingVerdict 同源也受影响。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test /tmp/deals-hunt2-session/repro.test.ts
# [C] after overview: matterKind=overview anchorType=contract anchorId=HT-2026-047 anchorLabel=宁海化工（HT-2026-047）
# [C] stale lastVerdict="不能接" | lastHeadline starts: "本季目标 ¥40,000,000；已签 …"
# [C] hover digest has anchorLabel 宁海化工? true | has stale 不能接? true
# ✔ C: v1 quote->overview keeps stale lastVerdict and hover digest shows it on the new contract anchor
```

（quote meta 与 overview meta 由真实 `buildQuoteMeta` / `buildOverviewMeta` 生成，`foldDealsMatterEvent` 顺序折叠，再用真实 `sidebar.session.row.hover` slot 渲染。）

## 预期合同及出处

ARCHITECTURE.md:61（dealsMatter 供侧栏/头部/本单账本共用）、:138（foldDealsMatterEvent 是唯一 owner）、:66（右栏「本单台账」语义）。新 v1 meta 没给 verdict 且 anchor 已换（quote→contract）时，lastVerdict 应清空（或显式带 anchor 归属），不能与新的 anchorLabel 同屏显示。

## 根因定位

`session-matter-core.ts:268-315` 的 v1 分支对每个字段「meta 给了才覆盖，否则沿用 state」；anchorType/anchorId 会换的值没有字段级 reset，而 `lastVerdict` 是唯一来自 meta 但 v1 overview/health 不提供的字段（`:286` `lastVerdict = typeof meta.verdict === 'string' ? … : state.lastVerdict`）。消费：`session-fusion.ts:1425-1428`。

## 根因

`foldDealsMatterEvent` 对 `lastVerdict` 做字段级合并：meta 没有 `verdict` 就沿用上一状态。v1 overview/health 会换掉 matterKind 与 anchor，却不带 verdict，于是上一单报价的「不能接」留在新锚点上。侧栏 hover 把 `lastVerdict` 与新 `anchorLabel` 同屏渲染。同一合并规则也出现在 v2 deal-canvas 与 workflow-audit 分支。

## 修法

在 fold 的唯一 owner `session-matter-core.ts` 里：meta 给了 `verdict` 就用它；没给且 matterKind / anchorType / anchorId 任一变化，就把 `lastVerdict` 清空。同一锚点刷新且仍无 verdict 时保留原值。v1、v2 deal-canvas、workflow-audit 三条分支共用这条规则。不改 hover 渲染。

## 牵出的失败类

同机制第 1 次｜处置：类修。失败类是「投影字段级合并在锚点切换后仍保留旧判断」。邻接变体：quote→overview、quote→health、同机制的 v2/workflow-audit 换锚。已修 BUG-536 是 workflow-audit 不折叠，不是 lastVerdict 滞后。

授权：自授权（P1/P2 修理型）；只改 session-matter-core 折叠与专属测试，不改公开 schema 或共享索引。

## 去重

旧卡无 lastVerdict 相关；BUG-093 是 quarter/signature；无活跃卡。

## 修复判据

- 加序列测试：quote meta→overview meta 后 `lastVerdict === ''`（或 lastVerdictAnchorId !== anchorId 就不能展示）；health 同理；
- hover HTML 断言「不能接」不再出现。

## 修复落地（2026-12-27）

审查：通过 — review-session538, 2026-12-27, BUG-537/538 interrogate；lead 复跑 invariants 4/4 与邻接 32/32 退出 0。

fold 在 meta 无 verdict 且 matterKind / anchorType / anchorId 变化时清空 lastVerdict。v1、v2 deal-canvas、workflow-audit 共用 `resolveFoldedLastVerdict`。hover 仍渲染投影字段，不再把上一单「不能接」挂到新锚点。

红：`node --test tests/engine/session-matter-invariants.contract.test.ts` 修前退出 1；hover digest 在「宁海化工（HT-2026-047）」旁仍显示「不能接」。

绿：同一命令修复后退出 0。邻接 `session-matter.contract.test.ts` / `analysis-edge.contract.test.ts` 联跑通过。

未验证：真实 DSH 页面、`pnpm probe:page`、全仓 `pnpm check` / `pnpm test`、业务验收。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "tests/engine/session-matter-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/session-matter-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-537 hover digest still showed stale quote verdict 不能接 on contract anchor 宁海化工（HT-2026-047）"
  },
  "green": {
    "command": "node --test tests/engine/session-matter-invariants.contract.test.ts tests/engine/session-matter.contract.test.ts tests/engine/analysis-edge.contract.test.ts",
    "exit": 0,
    "output": "BUG-537 pass; adjacent session-matter and analysis-edge suites pass"
  },
  "guard": { "path": "tests/engine/session-matter-invariants.contract.test.ts" },
  "mistakeClass": "override-precedence-and-merging",
  "leverageLayer": "L1",
  "premiseFalsified": "字段级合并在 meta 未给 verdict 时沿用上一状态即可；quote→overview 换锚后 lastVerdict 仍是上一单不能接，hover 把它挂到新合同名下。"
}
```
