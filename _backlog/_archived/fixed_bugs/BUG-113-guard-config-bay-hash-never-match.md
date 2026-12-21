---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-113：配置舱展示的 readonly-guard-policy.json 用 parameters:{} 与占位 description 算 toolCatalogHash，照抄后白名单工具必被 hash 校验拒绝

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 Runner 元验证：用 buildFirewallEvaluation 产出的真实 policyJson，按真实 DSH ToolDefinition（name+原文 description+inputSchema 派生的 parameters）算 live hash 再走 evaluateGuardDecision，得到「已变化，已暂停以防 Rug-Pull」。

## 症状

配置舱 buildFirewallEvaluation 对每个 tool 都以 `parameters: {}` + 占位 description 算 pin（probe 出来的 tools 的 description 被写成 `'Probed via DSH mcpManager'`，connector-model.ts:1100）。真实 DSH McpToolDefinition 的 parameters 是 inputSchema 派生的非空 JSON schema、description 是服务端原文 → 两个 hash 输入都不同。把界面 <pre> 里那份 readonly-guard-policy.json 原样放到数据目录后，所有 allowedMcpTools 都报「toolCatalogHash 校验未通过，已暂停以防 Rug-Pull」。实测：policy allows tool=true；policy hash f233060e…；live hash d56a832e…；evaluate → 只读守卫：…已暂停…；且仓库没有「对真实 definition 计算 pin」的入口（CLI 不接受 hashes），这条反 Rug-Pull 链路走不通。

## 分诊与授权

- 严重级：P1 — 配置舱展示的 pin 与真实 DSH definition 必不一致，按 UI 照抄即 100% fail-closed 拒掉所有白名单工具，连接器接入被卡死。
- 表面 / 边界：client connector-model 配置舱 ↔ engine guard-policy / ② 行为（buildFirewallEvaluation + evaluateGuardDecision 直接调用）
- DSH 不变量：hash 输入与真实 DSH ToolExecution 契约一致；fail-closed
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-113/repro-config-bay-hash-mismatch.ts`（exit 1 = 缺陷复现）。

合同依据：notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md:14「按真实 DSH `ToolExecution` 契约读取 … 与配置舱使用完全一致的限定公开名 `mcp__<server>__<tool>`；缺失或不一致一律拒绝」；docs/design/ARCHITECTURE.md:175 fail-closed toolCatalogHashes。

代码：packages/dsh-deals-butler/src/client/connector-model.ts:440（`computeToolCatalogHash({ name: qualified, description: tool.description, parameters: {} })`）、:1100（probe 后 description 写成占位）。

## 根因（假设 → 待证）

客户端 state 的工具只有 {name, description}，没保留真实 inputSchema；hash 复制了占位值。修法：把真实 definition 的 description/parameters 原样纳入 hash，或去掉这个不可兑现的 pin 展示，并提供按真实 definition 生成 pin 的入口。

## 修法

buildFirewallEvaluation 不再用 parameters:{} + 占位 description 生成假 toolCatalogHashes；生成的 policyJson 明确带空 toolCatalogHashes:{}（客户端只拿得到 probe toolNames，算不出真实 hash），evaluateGuardDecision 不带 liveToolHash 做演示判定 → 照抄的 policy 不会拒绝自己的白名单工具。red-team 的 hash 漂移演练保留自有 hash 计算。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-config-bay-hash-mismatch.ts](../../../tests/repro/BUG-113/repro-config-bay-hash-mismatch.ts)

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
    "command": "node tests/repro/BUG-113/repro-config-bay-hash-mismatch.ts",
    "exit": 1,
    "output": "BUG: config-bay generated policy denies its own allowlisted tool on a realistic DSH definition"
  },
  "green": {
    "command": "node tests/repro/BUG-113/repro-config-bay-hash-mismatch.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  }
}
```
