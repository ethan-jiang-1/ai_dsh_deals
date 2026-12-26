---
status: 已修
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-442：saveArchetypeOverride 在存在 规则.json 覆盖时丢弃改回默认值的阈值并谎报已保存并立即生效

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：implemented — [老板专属规程保存 Note](../../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)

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

## 根因

同上（已证，且 Round 1 审查进一步抓出：若 `pruneBaseline` 误混入 Layer 2 会污染校验基线，`undo` 未删空存根文件会误报 `hasOverrides: true`）。

## 修法

在 `blueprint-loader.ts` 新增 `includeLegacyRules?: boolean`；`archetype-override-store.ts` 在 `saveArchetypeOverride` 与 `resetArchetypeOverride(mode: 'undo')` 中独立加载严格不含 Layer 2 的 `Layer-0 + 规则.json` 作为 `pruneBaseline`，保留 `defaultThresholds` 为纯 Layer-0 默认，并用共享 `nonEmptyOverrideJsonOrNull()` 清除全部三类空存根文件；同步更新 owner Note 事实说明。

授权：用户 2026-12-26 /goal 授权（Wave 1 W1-C，含同步 owner Note 事实描述）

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

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-C/2026-12-26/Round 2（已隔离 Layer 2 基线并统一清理空存根文件，0 P0/P1 残留）

- 变更：`blueprint-loader.ts`、`archetype-override-store.ts` 与 `notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md` 同步更新。
- 未验证边界：真实浏览器 `US-V8-12` 将在 Wave 2 收口统一实跑。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "packages/dsh-deals-butler/src/engine/archetype-override-store.ts",
    "notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md",
    "tests/engine/archetype-override-store.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/archetype-override-store.contract.test.ts",
    "exit": 1,
    "output": "BUG-442: actual: [], expected: ['economics.override.json']; R2 Layer-2 leak true !== false & empty stub true !== false"
  },
  "green": {
    "command": "node --test tests/engine/archetype-override-store.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/archetype-override-store.contract.test.ts"
  },
  "mistakeClass": "override-layer-precedence-loss",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 Layer 1 下层只有 Layer-0 默认值（或可混入 Layer 2）用于修剪和顺序校验，实测中间层 规则.json 导致显式保存默认值回弹且混入 Layer 2 破坏回滚不变式，已改为独立加载严格 Layer-0 + 规则.json 基线并清除空存根文件。"
}
```
