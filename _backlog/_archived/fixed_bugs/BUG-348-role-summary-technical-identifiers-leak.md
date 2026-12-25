---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-348：roleSummaryByStepId 仍有 12/13 条技术标识残留（milestonePa、warrantyBoundaryClear 等），老板白话不成立

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane D：对 buildArchetypeProjection 的 13 个 roleSummaryByStepId 扫唯一技术 token，12 条残留；对照 V7.2 37 词黑话门禁

## 症状

`roleSummaryByStepId` 的「老板白话 / 剔除技术标识」未成立：13 个 summary 里 12 个仍有唯一技术 token——`milestonePa`、`warrantyBoundaryClear`、`annualPrepayConfirmed`、`timesheetCutoffClear`、`handoverBufferDocumented`、`subPackageId`、`cashGapRiskNotes`、`scopeExclus`、`true`、`[]` 等；部分因 96B 截断被截成半个字段名。这是老板可见规程工作室的 `roleSummaryByStepId` 数据源（不是隐藏字段）。

## 分诊与授权

- 严重级：P2 — 老板可见投影的「零黑话」合同被破（V7.2 37 词门禁覆盖不到这些新标识）。
- 表面 / 边界：`engine/blueprint-loader.ts` summarizeRoleMarkdown / ② 行为
- DSH 不变量：老板层零技术黑话（V7.2）
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/D06-jargon-leak.ts`
边界：`blueprint-loader.ts:1078-1087`（`stripRoleJargonLine` 固定 denylist 缺项）、`:1105-1106`（先 clipUtf8 到 96/80B 可能截半个字段名）— 现有测试 `tests/engine/archetype-registry.contract.test.ts:321` 只断言 4 个词。

## 根因（假设 → 已证）

固定 denylist 缺 `milestonePaymentClear` / `warrantyBoundaryClear` / `onboardingBoundaryClear` / `annualPrepayConfirmed` / `timesheetCutoffClear` / `handoverBufferDocumented` / `subPackageId` / `cashGapRiskNotes`；先 clip 再拼，截断半个字段名。

## 牵出的失败类

老板白话投影仍泄露技术标识（jargon denylist incomplete）｜处置：本轮仅建卡。

## 修法

roleSummary 用技术 token 过滤替固定 denylist。

## 修复判据

`tests/engine/archetype-registry.contract.test.ts` 中对应回归断言通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "tests/engine/archetype-registry.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/archetype-registry.contract.test.ts",
    "exit": 1,
    "output": "BUG-348 回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test tests/engine/archetype-registry.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/archetype-registry.contract.test.ts"
  },
  "mistakeClass": "jargon-denylist-incomplete",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
