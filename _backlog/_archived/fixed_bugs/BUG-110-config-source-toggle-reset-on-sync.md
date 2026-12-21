---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-110：「本次提问资料」来源开关被任何一次 syncRemoteRuntime 静默重新勾上（enabledForTurn 被 listBundles 合并覆盖）

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 stateful 反例：用户 toggleSourceForTurn 关掉 tencent-docs 后调用一次普通 syncRemoteRuntime（保存/删除自定义 MCP、刷新等），enabledForTurn 又回 true。

## 症状

用户输入菜单取消勾选「本次提问资料」里的 tencent-docs → enabledForTurn=false；随后任意一次 syncRemoteRuntime（保存自定义 MCP 成功、切换/删除自定义 MCP、点 RPC 刷新、enableConnectorsBundleLive 等）→ enabledForTurn 又变 true，来源静默重新纳入下一次提问。自定义 MCP 的 enabledForTurn 同样在 mapRemoteServerRows 被 !isOff 重写（:970）。实测：after sync … enabledForTurn=true；after user unchecks: false；after plain refresh: true (phase=connected)。

## 分诊与授权

- 严重级：P1 — 用户明确关闭的「本次提问资料」来源被普通刷新静默重新勾上（隐私/来源范围）。
- 表面 / 边界：client connector-model 状态机 / ② 行为（store sync 直接调用）
- DSH 不变量：用户选择必须保持；不得静默扩大来源
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-110/repro-source-toggle-reset.ts`（依赖同目录 harness.ts；exit 1 = 缺陷复现）。

合同依据：locales.ts:432/1133 `menuGroupSources: 'Sources for this question' / '本次提问资料'`，connector-model.ts:646 的 checked 用 isSourceEnabledForTurn（用户可关闭的 per-question 开关）；notes B1:19 说明 syncRemoteRuntime 会对接 listBundles。

代码：connector-model.ts:942（listBundles merge 里 enabledForTurn: phase === 'connected' 无条件重算）、:1529-1535（toggleSourceForTurn 只改 state）、:593-599（isSourceEnabledForTurn）、:970。

## 根因（假设 → 待证）

listBundles 合并把 remote bundle enabled 当成 enabledForTurn，未保留/合并本地 per-question toggle 状态。

## 修法

新增 sourceToggleOverrides Map 记录用户每次 toggleSourceForTurn 的 per-question 选择；listBundles merge 与 mapRemoteServerRows 在默认 enabledForTurn 之前先看这个 Map，保留用户显式开关。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-source-toggle-reset.ts](../../../tests/repro/BUG-110/repro-source-toggle-reset.ts)
- [harness.ts](../../../tests/repro/BUG-110/harness.ts)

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
    "command": "node tests/repro/BUG-110/repro-source-toggle-reset.ts",
    "exit": 1,
    "output": "BUG: user per-question source toggle was lost; source is included in the next question again"
  },
  "green": {
    "command": "node tests/repro/BUG-110/repro-source-toggle-reset.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  }
}
```
