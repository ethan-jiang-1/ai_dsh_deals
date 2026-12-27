---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-534：readonly-guard-policy.json 顶层 sessionConnectorScopes/toolCatalogHashes 类型写错被静默丢弃，守卫 fail-open

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

只读审计 guard-policy.ts:277/295 顶层类型错静默丢弃；repro 顶层 string/array → normalized undefined、generate ok、evaluate 放行

## 症状

`readonly-guard-policy.json` 顶层 `sessionConnectorScopes` 或 `toolCatalogHashes` 的类型写错（字符串/数组，常见手写形态）时，`normalizeGuardPolicy` 把「配置了但坏」当「没配置」静默丢弃 → 守卫 fail-open：

- 顶层 `sessionConnectorScopes: "…"`（非对象）：`normalized.sessionConnectorScopes = undefined`、`generateGuardPolicyJson(raw).ok = true`、`evaluate(..., {sessionId:'sess-unlisted'}) = null`（放行）、热读 guard verdict = undefined。本应「未登记会话默认拒绝」的整段隔离消失。
- 顶层 `toolCatalogHashes: [...]`（数组）：`normalized.toolCatalogHashes = undefined`、generate ok=true、`evaluate(tampered live hash) = null`、热读 guard 放行被篡改 definition 的工具。pin 归零。

（`normalizeGuardPolicy` 对 map 内 per-entry 的坏值会保留 fail-closed sentinel，顶层类型错却没有；BUG-111/112 只修了 per-entry。）

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test /tmp/deals-hunt2-host/repro.test.ts
# P1-a 顶层 sessionConnectorScopes 写成字符串 → 会话隔离整段消失，未登记会话放行
# P1-b 顶层 toolCatalogHashes 写成数组 → pin 整段消失，被篡改 live hash 放行
# 热读路径两条也都放行；负控（形状正确）仍拒绝
# normalized.sessionConnectorScopes = undefined / normalized.toolCatalogHashes = undefined
# generateGuardPolicyJson(raw).ok = true / evaluate(unlisted session) = null
```

## 预期合同及出处

ARCHITECTURE.md:151「readonly-guard-policy.json 热读…损坏即 fail-closed…未登记 sessionConnectorScopes 会话」；notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md:15「sessionConnectorScopes 配置非空时对未登记或缺失 sessionId 的会话默认拒绝（除非显式配置 '*'）」；:14「toolCatalogHashes 改为 fail-closed…缺失或不一致一律拒绝」。

## 根因定位

`guard-policy.ts:295` 只有 `typeof === 'object' && !Array.isArray` 才读 scopes（hashes 在 :277 同理）；`:319` 只有非空才挂字段；`:376-395` resolveSessionScopeAllowSet 字段缺失 → null = 不限制；`:505-512` 无 pin → 不校验 live hash。normalize 把顶层类型错和「没配置」混为一态。

## 根因

已证：`normalizeGuardPolicy` 对顶层 `sessionConnectorScopes` / `toolCatalogHashes` 只在值是普通对象时读取；字段存在但类型非法时丢弃该字段，后续把缺失当成未配置，于是 generate ok、evaluate 放行。HEAD 71aff21 对顶层字符串 scopes 与数组 hashes 同样 fail-open。

## 分诊与授权

- 严重级：P1 — 损坏的会话隔离或 hash pin 被当成未配置，守卫 fail-open。
- 表面 / 边界：engine guard-policy 归一化 / 热读 JSON 与固定 readonlyGuardPolicy
- 触及面：none（恢复既有 fail-closed 合同，不改 preset、公共 schema 或门禁合同）
- 授权：本轮用户授权修复；仅恢复既有 fail-closed 合同。

## 牵出的失败类

`dict-prototype-and-input-validation` 再次出现。共同隐含前提是「可选配置类型错误可当缺省丢弃」。处置：L1 类修——字段存在但非法则标记损坏并清空 MCP 白名单；字段缺席或空映射仍保留合法白名单。

## 去重

已修 BUG-111（per-entry hash 值）、BUG-112（per-entry scope 值）、BUG-267（__proto__ key）都不同；无活跃卡。

## 修复判据

- raw 有 own `sessionConnectorScopes`/`toolCatalogHashes` 但顶层类型非法 → 保留 fail-closed 标记（非空 deny-all map / 非匹配 sentinel），generate ok=false 或热读拒绝；
- 参数化顶层类型 ∈ {string, array, number} 断言 evaluate 返回拒绝字符串、generate ok:false、热读文件路径也拒绝；
- 负控：形状正确的 pin / scopes 仍拒绝。

## 修法与二次熔断取证

- 共同前提「可选配置类型错误可当缺省丢弃」被证伪：原实现里五类非法顶层值均可通过直接判定和热读；BUG-111/112 已暴露同一类丢失损坏状态的问题。`pnpm bug:stats --all` 中 `dict-prototype-and-input-validation` 为 10 次，按 L1 类修处理。
- engine 归一化统一区分缺省与两个映射字段的非法类型；非法策略以内部标记携带损坏状态，并清空 MCP 工具和资源白名单；重复归一化保留标记，生成器据同一状态拒绝。无需新增 JSON 字段；内置工具保持原有行为。合法空映射、通配符、hash 与热读恢复保留。
- 授权：本轮用户授权修复；仅恢复既有 fail-closed 合同，不更改 preset、公共 schema 或门禁合同。

## 修法

engine 归一化统一区分缺省与两个映射字段的非法类型；非法策略以内部标记携带损坏状态，并清空 MCP 工具和资源白名单；重复归一化保留标记，生成器据同一状态拒绝。仅接受本 realm 的普通对象或 null 原型映射。合法空映射、通配符、hash 与热读恢复保留。

## 本轮实施证据（待独立审查与整合）

- 修前：`node --test tests/tools/guard-policy-shape.tooling.test.ts` exit 1，21 项中 20 失败、1 通过，断言实际 `null` 或热读 `undefined` 而非拒绝字符串。修后加 loader 和热读恢复断言；同命令 exit 0，22/22 通过。
- 邻接：`node --test tests/tools/guard-policy-shape.tooling.test.ts tests/tools/guard-boundary-matrix.tooling.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts` exit 0，35/35 通过；`pnpm typecheck` exit 0。
- 永久守卫：`tests/tools/guard-policy-shape.tooling.test.ts`；覆盖两字段、5 种非法形状、二次 normalize、会话 override、资源/loader/直调、生成器及热读，合法缺省与修复热读负控。
- 独立审查补测：固定配置中普通 `Map`/`Date` 被当空对象而放行。修前 `node --test --test-name-pattern='fixed policy rejects|ordinary and null-prototype' tests/tools/guard-policy-shape.tooling.test.ts` exit 1（4 失败、1 通过）；修后同命令 exit 0（5/5），仅接受本 realm 的普通对象或 null 原型映射。
- 边界与风险：文件路径来自 JSON.parse；固定 `readonlyGuardPolicy` 则是 `unknown`，既有 preset 未设置此项，程序调用或具有配置权的管理员仍可能输入任意 JavaScript 对象。当前原型检查不是完整的敌意 JS 对象校验：经人为改为 null 原型的 Map/Date 可被当空字典，已有实验证实存在 fail-open；跨 realm 普通字典则被拒绝（fail-closed）。不把这两种情况声明为已覆盖或修复；更强的可信 JSON 输入边界另议，不能以这些定向测试替代。
- 未验证：全仓 build/check、真实 DSH 安装/会话，留整合者执行；未归档、未提交，状态暂不翻转。

## 修复落地（2026-12-27）

红：`node --test tests/tools/guard-policy-shape.tooling.test.ts` 修前 exit 1。绿：同命令 exit 0，27/27。邻接 `guard-boundary-matrix` / `mcp-readonly-guard` / `hunt-guard-fixes` / `dual-guard-and-overlay-cli` 合计 58/58。独立审查 review-guard2 对照 HEAD 71aff21：顶层类型错 fail-closed；敌意 JS 边界（人为 null 原型的 Map/Date）仍 fail-open，但 JSON.parse 产不出这类对象，不构成本卡必须修的 P0/P1，记为剩余风险。未跑全仓 build/check、真实 DSH 安装/会话、host snapshot 路由。未归档、未提交。

审查：通过 — review-guard2，2026-12-27；本卡合同面 no verified P0/P1。剩余风险：进程内人为 null 原型 Map/Date、继承非 own 字段。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/tools/guard-policy-shape.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/guard-policy-shape.tooling.test.ts",
    "exit": 1,
    "output": "top-level sessionConnectorScopes/toolCatalogHashes type errors dropped; generate ok and evaluate allowed unlisted session or tampered hash"
  },
  "green": {
    "command": "node --test tests/tools/guard-policy-shape.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/guard-policy-shape.tooling.test.ts"
  },
  "mistakeClass": "dict-prototype-and-input-validation",
  "leverageLayer": "L1",
  "premiseFalsified": "可选映射字段类型写错可当缺省丢弃；顶层字符串 scopes 与数组 hashes 实测会让未登记会话和被篡改 hash 放行。"
}
```
