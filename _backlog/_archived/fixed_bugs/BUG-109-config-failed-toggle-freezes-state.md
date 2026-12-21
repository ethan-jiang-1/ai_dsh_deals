---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-109：官方连接器切换 RPC 失败后 userToggledIds 永久生效，之后 listBundles 真相被忽略，UI 仍显示 connected

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 状态机反例：connector-model 的 toggleOfficialConnectLive 在 await RPC 前把 id 加进 userToggledIds 且失败不撤销；随后 listBundles 给 enabled:false 仍无法改 phase。

## 症状

listBundles enabled:true → connected；点切换 → setBundleEnabled 拒绝（rpcError）；此后远端 enabled 变 false，再 sync（或点刷新），bundleStatus 从 enabled 变 installed，但 phase 仍是 connected、enabledForTurn 仍是 true（同一行 UI 同时显示 installed 与 connected 的矛盾状态）。实测：initial phase=connected enabledForTurn=true；toggle RPC result ok=false rpcError=policy denied；after refresh bundleStatus=installed phase=connected enabledForTurn=true。

## 分诊与授权

- 严重级：P1 — 一次失败的切换后，状态机永久忽略远端 listBundles 真相（直到再成功的 toggle），UI 持续显示 connected。
- 表面 / 边界：client connector-model 状态机 / ② 行为（store sync 直接调用）
- DSH 不变量：RPC 拒绝如实报错；读来的 truth 必须反映
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-109/repro-failed-toggle-freezes-state.ts`（依赖同目录 harness.ts；exit 1 = 缺陷复现）。

合同依据：client/AGENTS.md:10「未知、缺数据…必须显式可见；读不到就说读不到」；notes/implemented/architecture/2026-12-21-connector-phase-b1-live-wiring.md:19「RPC 拒绝如实报错」。

代码：connector-model.ts:1118（await RPC 前先 userToggledIds.add(id) 且失败不撤销）、:1126-1142（失败分支不恢复集合）、:938-942（merge 时 userToggledIds.has(id) 就跳过 phase/enabledForTurn）。

## 根因（假设 → 待证）

保护「in-flight listBundles 不覆盖用户刚点的 toggle」的 userToggledIds 只 add 不 delete，失败路径也先 add；成功路径也同样永久保留（后续外部变更同样被忽略）。

## 修法

去掉永久 userToggledIds 冻结：toggleOfficialConnectLive / toggleOfficialConnect 改为 bump officialEpoch；syncRemoteRuntime 在 await listBundles 前记录 epochBefore，回来若 epoch 变了就跳过这次陈旧合并。RPC 失败不再写任何冻结标记，后续 sync 正常反映远端 truth。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-failed-toggle-freezes-state.ts](../../../tests/repro/BUG-109/repro-failed-toggle-freezes-state.ts)
- [harness.ts](../../../tests/repro/BUG-109/harness.ts)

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
    "command": "node tests/repro/BUG-109/repro-failed-toggle-freezes-state.ts",
    "exit": 1,
    "output": "BUG: failed toggle poisoned userToggledIds; sync reports bundleStatus=installed but phase stays connected"
  },
  "green": {
    "command": "node tests/repro/BUG-109/repro-failed-toggle-freezes-state.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  }
}
```
