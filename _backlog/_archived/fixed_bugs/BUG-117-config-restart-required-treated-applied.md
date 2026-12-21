---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-117：DSH ChangeResult.application='restart-required' 被当作成功 → 连接器 / connectors bundle 立即显示 connected（实际要重启才生效）

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 RPC 契约边界：模拟 DSH pluginManager.setBundleEnabled 返回 {ok:true, value:{application:'restart-required'}}，调用 toggleOfficialConnectLive 看 phase/enabledForTurn。

## 症状

DSH dsh-plugin-manager 的 ChangeResult.application 是 `'applied' | 'restart-required' | …`；`restart-required` 表示要到下次启动才生效（官方工具说明「application field … is authoritative: applied means the change is in effect and needs no restart」）。connector-model.ts:1128-1141 只把 failed/overridden/cancelled 当失败，restart-required 落进 success → phase='connected'、enabledForTurn=true、bundleStatus='enabled'，按钮文案翻成「停用」。enableConnectorsBundleLive（:1159-1170）同样。

## 分诊与授权

- 严重级：P2 — 无 HMR 时 UI 先显示已连接（重启后才真实生效），误导用户以为可用。
- 表面 / 边界：client connector-model RPC 结果状态机 / ② 行为（fake RPC 直接调用）
- DSH 不变量：RPC 返回语义如实反映
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-117/repro-restart-required-treated-applied.ts`（依赖同目录 harness.ts；exit 1 = 缺陷复现）。

合同依据：DSH dsh-plugin-manager/src/types.ts:173-176；dsh-plugin-manager/src/tools.ts:89；notes B1.5:20 要求严格对齐 DSH RPC 结果。

代码：connector-model.ts:1128-1141（成功分支缺 restart-required 判断）、:1159-1170。

## 根因（假设 → 待证）

appStatus 白名单缺 'restart-required'，其余值都掉进成功分支。修法：提示「重启后生效」，且不立即显示 connected/enabledForTurn。

## 修法

toggleOfficialConnectLive / enableConnectorsBundleLive 在 answer.value.application 存在且 !== 'applied' 时按未生效处理：设 rpcError（说明需重启）、return ok:false，不改 phase/enabledForTurn。只在 'applied' 时才认为生效。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-restart-required-treated-applied.ts](../../../tests/repro/BUG-117/repro-restart-required-treated-applied.ts)
- [harness.ts](../../../tests/repro/BUG-117/harness.ts)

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
    "command": "node tests/repro/BUG-117/repro-restart-required-treated-applied.ts",
    "exit": 1,
    "output": "BUG: restart-required was reported as success and the connector is shown connected before restart"
  },
  "green": {
    "command": "node tests/repro/BUG-117/repro-restart-required-treated-applied.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  }
}
```
