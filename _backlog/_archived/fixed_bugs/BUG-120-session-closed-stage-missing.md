---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-120：isAnchorClosedInSnapshot 不识别默认规则里的终态「已签约」，侧栏悬停不会提示手动归档

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 规则词表契约：DEFAULT_RULES.stageProbabilitiesBps 含「已签约」=10000（终态），把 opp.stage 设为已签约后 isAnchorClosedInSnapshot 返回 false（丢单/已赢单为 true）。

## 症状

DEFAULT_RULES.stageProbabilitiesBps 含「已签约」=10000（rules-core.ts:17），把某个 opp.stage 设为「已签约」时 isAnchorClosedInSnapshot 返回 false（丢单、已赢单为 true），frozen hover digest 不显示「底表显示该单已结案，建议手动归档收纳」。既有测试 session-fusion.client.test.ts:288-295 用的是词汇表里没有的「已赢单」，所以是绿的。

## 分诊与授权

- 严重级：P2 — 默认词表的终态之一不被识别，侧栏悬停不提示手动归档。
- 表面 / 边界：engine session-matter-core / ② 行为（isAnchorClosedInSnapshot 直接调用）
- DSH 不变量：规则词表与行为闭集一致
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-120/repro-closed-stage.ts`（exit 1 = 缺陷复现）。

合同依据：notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md §4（bottom-table closed → 提示手动归档）；docs/operations/OPERATIONS.md:44。

代码：session-matter-core.ts:538 `regex /赢单|丢单|结案|关闭|放弃/`；DEFAULT_RULES.stageProbabilitiesBps「已签约」=10000。

## 根因（假设 → 待证）

正则没有「已签约」这个默认终态词。修法：以规则的概率/终态集判定，不靠手写正则。

## 修法

isAnchorClosedInSnapshot 的终态正则加入默认词表的「已签约」终态（丢单/已签约），侧栏悬停才能提示已结案。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-closed-stage.ts](../../../tests/repro/BUG-120/repro-closed-stage.ts)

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
    "command": "node tests/repro/BUG-120/repro-closed-stage.ts",
    "exit": 1,
    "output": "BUG: standard default closed stage 已签约 is not recognized by /赢单|丢单|结案|关闭|放弃/"
  },
  "green": {
    "command": "node tests/repro/BUG-120/repro-closed-stage.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/session-matter.contract.test.ts"
  }
}
```
