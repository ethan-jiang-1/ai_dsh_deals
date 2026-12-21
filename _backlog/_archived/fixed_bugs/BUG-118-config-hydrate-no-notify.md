---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-118：宿主 snapshot.hybridSources 刷新时 hydrate 改了 mappingUnit / unitConfirmed 却不通知 connectorStore 订阅者，已挂载 hub 保持旧单位

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 状态订阅边界测试：用 makeEnv 的 fusionStore 先 setSnapshotData(hybridSources unit=wan) 再刷新为 yuan，观察 connectorStore listener 通知数=0 且 seam 未重建。

## 症状

`hybridSources.mappingUnit` wan→yuan（或初次晚到）后，fusionStore 刷新触发 ctx.effect 的 syncWithShell() → connector-model hydrateFromHostSnapshot 改了闭包 state（mapping.unit/unitConfirmed 变 yuan），但 `if (!force && lastSyncedShellMode === snap.shellMode) return` 早退不 emit，seam extensions 也不重建；已挂载的 ConfigHubView/ConfigBayView 仍持旧 unit（mapping 高亮、「待确认单位」状态滞后）。实测 listenerNotifications=0、seam heroInlinePrompt undefined。

## 分诊与授权

- 严重级：P2 — 数据已刷新但订阅者无通知，界面显示旧单位，可能按错单位确认映射。
- 表面 / 边界：client connector-model + session-fusion store 订阅 / ② 行为（store 直接调用）
- DSH 不变量：状态变化有通知（订阅一致）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-118/repro-hydrate-no-notify.ts`（依赖同目录 harness.ts；exit 1 = 缺陷复现）。

合同依据：notes/implemented/architecture/2026-12-21-connector-phase-b1-live-wiring.md:19（connectorStore.bindContext(ctx) 自动同步 Host snapshot.hybridSources）；client/AGENTS.md:10。

代码：connector-model.ts:741-742（hydrate 后 if !force && lastSyncedShellMode===snap.shellMode return 不 emit）、:712-737。

## 根因（假设 → 待证）

hydrateFromHostSnapshot 在 syncSeamExtensions(force=false 同 shellMode) 路径里 mutate state 却没有通知，也没触发 buildExtensions。

## 修法

hydrateFromHostSnapshot 改完 state（unitConfirmed/mapping.unit 等）后调用 emit()，订阅者与已挂载视图收到新单位；同 key 早退逻辑保留。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-hydrate-no-notify.ts](../../../tests/repro/BUG-118/repro-hydrate-no-notify.ts)
- [harness.ts](../../../tests/repro/BUG-118/harness.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "tests/client/connector-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-118/repro-hydrate-no-notify.ts",
    "exit": 1,
    "output": "BUG: hydrated state changed (yuan) with zero subscriber notification; mounted views keep the stale snapshot and seam prompt"
  },
  "green": {
    "command": "node tests/repro/BUG-118/repro-hydrate-no-notify.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  }
}
```
