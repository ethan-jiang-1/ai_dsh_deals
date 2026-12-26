---
status: 已修
severity: P2
opened: 2026-12-26
source: e2e
---

# BUG-447：共享模式（shared）点击工作室入口误落入数据血缘页且缺失 onArchetypesUpdated 实时回刷

> 严重级别：P2｜发现：2026-12-26｜状态：已修

去向：none — 修复 shared 模式下入口 tab 同步与 `onArchetypesUpdated` 回刷接缝。

## 抓法

隔离 harness 实测 pnpm e2e:run --scenario US-V8-12（US-V8-12-shared 子检查）

## 症状

在非独立壳（`shellMode === 'shared'`）中点击顶栏「规程工作室」或抽屉「查看/调整本类规程」入口后，页面落到了 `数据血缘`（`lineage-card-view`）而非 `规程工作室`（`archetype-hub-view`）；且 `HomeView` 内嵌渲染的 `CustomizationStudio` 未传 `onArchetypesUpdated`，保存阈值后无法实时刷新前台快照。

## 复现

1. 运行 `pnpm e2e:run --scenario US-V8-12`，查看 `US-V8-12-shared` 子检查。
2. 实测输出：`Dual-track oracle failed at shared-studio-landing: hasArchHub=false, landedOnLineage=true`。

## 根因定位

- `packages/dsh-deals-butler/src/client/index.ts:933-940` 在非 standalone 分支只执行 `setActiveView('data')`，未向 `CustomizationStudio` 传递 `initialTab="rules"`。
- `packages/dsh-deals-butler/src/client/customization-view.ts:206` 的 `CustomizationStudio` 默认 `initialTab = 'lineage'`。
- `packages/dsh-deals-butler/src/client/index.ts:1044-1053` 渲染 `CustomizationStudio` 时漏传 `onArchetypesUpdated` 回调。

## 预期合同

无论 `standalone` 还是 `shared` 模式，点击「规程工作室」或某类单据的「调整本类规程」都应直达规程面板并支持保存后实时回刷前台快照。

## 根因

同上（已证）。

## 修法

`CustomizationStudio`（`customization-view.ts`）补 `useEffect` 在 `initialTab` 变更时同步激活 tab（保留 `onlyTab` 与手动切换），并透传 `onArchetypesUpdated`；`HomeView`（`index.ts`）在 shared 模式传入 `studioInitialTab="rules"` 与 `onArchetypesUpdated`。

授权：用户 2026-12-26 /goal 授权（Wave 2 W2-C）

## 牵出的失败类
mistakeClass: v8-cross-module-seam-drift

`standalone` 分支接入了 V7.2/V8 新路由参数与回调，但 `shared` 回退分支未同步。

## 证据面与未验证边界

- 已证：隔离共享 web profile + 真实浏览器 `US-V8-12-shared` 端到端失败复现。
- 未证：共享模式下 `Rules` 页保存后的多标签同步。

## 修复判据

1. `US-V8-12-shared` 点击 `v8-open-studio-btn` 后呈现 `archetype-hub-view`。
2. 共享模式保存阈值后前台 `snapshot.archetypes` 同步刷新。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W2-C/2026-12-26/Round 1（0 P0/P1 残留）

- 变更：`CustomizationStudio`（`customization-view.ts`）补 `useEffect` 在 `initialTab` 变更时同步激活 tab（保留 `onlyTab` 与手动切换），并透传 `onArchetypesUpdated`；`HomeView`（`index.ts`）在 shared 模式传入 `studioInitialTab="rules"` 与 `onArchetypesUpdated`。
- 未验证边界：多标签页并发打开 shared 工作室的跨 tab 同步未测；隔离浏览器 US-V8-12-shared 已实跑 PASS。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/wave2-studio-lineage-drawer.client.test.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/archetype-studio.client.test.ts tests/client/wave2-studio-lineage-drawer.client.test.ts",
    "exit": 1,
    "output": "BUG-447: updating initialTab from lineage to rules must switch to ArchetypeHubView (actual: null)"
  },
  "green": {
    "command": "node --test tests/client/archetype-studio.client.test.ts tests/client/wave2-studio-lineage-drawer.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-studio-lineage-drawer.client.test.ts"
  },
  "mistakeClass": "v8-cross-module-seam-drift",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 shared 模式下打开工作室默认落在首页首个 tab 且无需响应外部 initialTab 变化，实测误入血缘页且丢回调，已打通 HomeView → CustomizationStudio 双向接缝。"
}
```
