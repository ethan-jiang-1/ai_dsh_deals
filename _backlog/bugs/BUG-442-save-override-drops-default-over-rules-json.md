---
status: 排查中
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-442：saveArchetypeOverride 在存在 规则.json 覆盖时丢弃改回默认值的阈值并谎报已保存并立即生效

> 严重级别：P1｜发现：2026-12-26｜状态：排查中

## 抓法

隔离 harness 实测 pnpm e2e:run --scenario US-V8-12 + saveArchetypeOverride 引擎复现

## 症状

当 `<dataDir>/规则.json` 已将 `floorMarginBps` 设为 `1500`（15%）时，老板在后台规程工作室把 `01-fixed-delivery` 底线毛利率改回出厂默认 `1200`（12%）并点击保存，界面弹出绿色成功横幅「已保存并立即生效，后续新审单自动按此规矩执行。」，但 `savedFiles=[]` 且刷新快照后 `floorMarginBps` 立刻弹回 `1500`。

## 复现

1. 运行 `pnpm e2e:run --scenario US-V8-12`（夹具含 `规则.json: { quote: { floorMarginBps: 1500, targetMarginBps: 2200 } }`）。
2. 实测输出：`saved=1200, snapshotFloorAfterReload=1500 (expect 1200, 规则.json=1500), banner="已保存并立即生效，后续新审单自动按此规矩执行。"`。
3. 引擎复现：`saveArchetypeOverride(dir, { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1200 } } })` 返回 `saveOk=true, savedFiles=[]`，随即 `loadArchetypeBlueprints` 返回 `floorMarginBps=1500`。

## 根因定位

- `packages/dsh-deals-butler/src/engine/archetype-override-store.ts:392-397, 859` 将等于 Layer-0 默认值（`1200`）的键从 `economics.override.json` 中删除（若无其他键则删除整个文件）。
- 但 `packages/dsh-deals-butler/src/engine/blueprint-loader.ts:702-720` 的合并顺序是 **Layer-0 内置 → `规则.json` → Layer-1 `定制叠加/`**。Layer-1 键被剪枝后，下层 `规则.json` 的 `1500` 立即重新生效。

## 预期合同

只要老板显式保存某个阈值，即使数值等于 Layer-0 出厂默认，也应覆盖 `规则.json` 并在刷新后保持生效；若持久化层拒绝或无法生效，绝不得返回「已保存并立即生效」。

## 牵出的失败类

mistakeClass: override-layer-precedence-loss

剪枝逻辑假设下层只有 Layer-0 默认值而忽略了中间层 `规则.json`，导致三层覆盖模型出现回弹失真。

## 证据面与未验证边界

- 已证：隔离 harness + 真实浏览器 `US-V8-12` + 引擎直测复现。
- 未证：撤销/重置历史栈在三层覆盖下的全部组合。

## 修复判据

1. 在 `规则.json` 设置 `floorMarginBps: 1500` 时，保存 `1200` 后 `loadArchetypeBlueprints` 与 `GET /deals-butler/snapshot` 均稳定返回 `1200`。
2. 补 `rules.json + layer-1 override` 回归单测。
