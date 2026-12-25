---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-367：applyArchetypesUpdate 用旧 snapshot 闭包：保存 in-flight 期间刷新后 asOf 被回滚到旧日期，ledgerSignature 写回旧值

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane G：有状态 hook 脚本 捕获旧 onArchetypesUpdated → 刷新到 asOf 2026-12-24 → 调旧回调 → asOf 回 2026-12-20、ledgerSignature sig

## 症状

`applyArchetypesUpdate` 用渲染时的旧 `snapshot` 闭包展开：保存 in-flight 期间一次快速刷新会被保存响应回滚。复现：`snapshot asOf 2026-12-20` → 刷新 → `asOf 2026-12-24` → 旧的 `onArchetypesUpdated` 回调 → `asOf` 回到 `2026-12-20` 且 ledgerSignature 也写回旧值。`config-hub-view.ts:57-66` 的 `applyArchetypesUpdate` 做 `{...snapshot, archetypes: nextArchetypes, ...}`，`snapshot` 是那次 render 的 `fusion.snapshot`；调用方 `archetype-hub-view.ts:524-527` / `:557-560` await 后调当时 render 捕获的旧闭包，而不是读 store 最新快照。侧栏 `deals-ledger-quick-refresh`（`cockpit-dock.ts:321-329`）在 config hub 可见，可触发刷新。

## 分诊与授权

- 严重级：P1 — 保存成功后把快照的 `asOf`/`generatedAt`/`overview` 等整体写回旧时点（用户看到「已保存」但数据回滚到旧日期，ledgerSignature 也回旧值）；需「点保存→响应前刷新」窗口。合同 owner Note:31「一键保存立即生效……同时刷新 ledgerSignature」、plan:29「预览→保存→读回→撤销同一事实」。
- 表面 / 边界：`client/config-hub-view.ts` applyArchetypesUpdate × `client/archetype-hub-view.ts` 保存响应 / ② 行为
- DSH 不变量：保存后的快照是新事实，不得被旧闭包回滚
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-g/test-config-hub-stale-closure.ts`（真实 createConfigHubView + createSessionFusionStore + createConnectorOverlayStore）
边界：`config-hub-view.ts:57-66`、`archetype-hub-view.ts:524-527,557-560`、`cockpit-dock.ts:321-329`、`session-fusion.ts:271-275` — 实际输出：

```text
hub rendered stub? true
captured onArchetypesUpdated? function snapshot asOf 2026-12-20
after refresh asOf 2026-12-24
after stale callback asOf 2026-12-20 ledgerSignature sig
```

期望：保存响应只合入 `archetypes` + `ledgerSignature`，基于最新 store 快照；刷新后的 `asOf: 2026-12-24` 保留。

## 根因（假设 → 已证）

`applyArchetypesUpdate` 闭包捕获旧 `snapshot` 并 `{...snapshot, ...}` 回写；没有在回调执行时读 store 当前值。

## 牵出的失败类

保存响应按旧快照闭包整体回写（stale snapshot closure rollback）｜处置：本轮仅建卡。

## 修法

config-hub-view applyArchetypesUpdate 回调里读 deps.fusionStore.getSnapshot().snapshot（而非 render 闭包 snapshot），以最新 asOf/ledgerSignature 为底只改 archetypes（+新签名）。

## 修复判据

asOf 2026-12-20 → setSnapshotData asOf 2026-12-24 → 调旧 onArchetypesUpdated → asOf 仍 2026-12-24，ledgerSignature 更新。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-d1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch D1（首轮 3 P1 → 修 → 复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "tests/client/archetype-studio.client.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-367' tests/client/archetype-studio.client.test.ts",
    "exit": 1,
    "output": "BUG-367 新回归断言在 cc44c22 基线 worktree 复跑失败（红；8 个新测试全红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-367' tests/client/archetype-studio.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/archetype-studio.client.test.ts"
  },
  "mistakeClass": "stale-snapshot-closure-rollback",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "client React 状态/可见性与 DSH 运行时字段契约；无编译期类型或集中门禁可直接捕获"
}
```
