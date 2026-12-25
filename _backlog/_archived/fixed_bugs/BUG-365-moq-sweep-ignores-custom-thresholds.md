---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-365：05 MOQ 4 档扫盘表对定制阈值无感：floor 改 9000 仍按样例自带 1500/2400 显示同一结果

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane G：有状态改 floor 1500→9000 看 studio MOQ sweep 表逐字不变；引擎对照删掉 sampleDeal 的显式 floor/target 后才变化

## 症状

05 的 4 档 MOQ 压力扫盘表对「定制阈值」完全无感：把 floorMarginBps 从 1500 改到 9000 后，四档数字/verdict 逐字不变（仍 100%/130% 有条件接）。原因：client 传 `trialDeal.milestoneMfg`（exampleDeals[0].sampleDeal 自带 `floorMarginBps:1500,targetMarginBps:2400`）给 `runMoqStressSweep(trialDeal.milestoneMfg, bpRec)`；`runMoqStressSweep` 内部 `respectInputThresholds:true` + `explicitThresholdKeys:new Set(['floorMarginBps','targetMarginBps'])` → 样例显式阈值盖掉蓝图定制阈值。同一行为也在 `workflow-gate-core.ts:1649`（runMoqStressSweep(ctx.dealInput.milestoneMfg, ctx.blueprint)）。

## 分诊与授权

- 严重级：P1 — 规程工作室是「改阈值→立刻看后果」的地方；扫盘表显示与当前生效阈值不符的结论（老板据此试算错）。不写账本，故非 P0。
- 表面 / 边界：`client/archetype-hub-view.ts` × `engine/declarative-eval.ts` runMoqStressSweep / ② 行为
- DSH 不变量：预览=落地；同一事实同口径
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-g/test-moq-ui.ts`（有状态 hook）与 `probe-moq-sweep-threshold.ts`（引擎）
边界：`archetype-hub-view.ts:409-417`、`declarative-eval.ts:921-966`、`:476-488`（resolveThreshold 显式优先）、`:388`；`workflow-gate-core.ts:1649` — 实际输出：

```text
sweep before has 有条件接? true 不能接 count 2
sweep after floor=9000 has 有条件接? true 不能接 count 2
BEFORE 100% · 2000 ¥700,111.78 17.87% · 有条件接 130% · 2600 ¥1,093,789.45 21.74% · 有条件接
AFTER  100% · 2000 ¥700,111.78 17.87% · 有条件接 130% · 2600 ¥1,093,789.45 21.74% · 有条件接
```

引擎对照：`probe-moq-sweep-threshold.ts` → `same? true`；把 sampleDeal 的 floor/target 删掉后 `diff from base after stripping? true`（样例阈值盖掉了定制阈值）。
期望：扫盘表随定制阈值变化（或 client 剥离样例显式阈值/由蓝图覆盖）。

## 根因（假设 → 已证）

runMoqStressSweep 的 `respectInputThresholds:true` + explicitThresholdKeys 让样例自带的 `floorMarginBps/targetMarginBps` 优先于 blueprint 的定制阈值；client 未剥离。

## 牵出的失败类

样例输入自带阈值盖过定制阈值（example thresholds shadow blueprint thresholds）｜处置：本轮仅建卡。

## 修法

mfgSweep UI 调 runMoqStressSweep 前解构剔除 sampleDeal 自带的 floorMarginBps/targetMarginBps，让 evaluateDealWithBlueprint 的阈值走蓝图生效；studio 改阈值后 flow 页 MOQ 4 档变化。

## 修复判据

选 milestone-mfg → flow 读 sweep；customize 改 floorMarginBps 9000 → flow 的 sweep HTML 与 before 不同。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-d1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch D1（首轮 3 P1 → 修 → 复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "tests/client/archetype-studio.client.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-365' tests/client/archetype-studio.client.test.ts",
    "exit": 1,
    "output": "BUG-365 新回归断言在 cc44c22 基线 worktree 复跑失败（红；8 个新测试全红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-365' tests/client/archetype-studio.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/archetype-studio.client.test.ts"
  },
  "mistakeClass": "sample-deal-thresholds-shadow-blueprint",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "client React 状态/可见性与 DSH 运行时字段契约；无编译期类型或集中门禁可直接捕获"
}
```
