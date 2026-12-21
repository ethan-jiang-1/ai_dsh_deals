---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-112：sessionConnectorScopes 的值类型写错（string 而非 array）会使整个会话作用域配置消失，未登记会话也可访问 MCP

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 配置边界反例：把 sessionConnectorScopes 写成常见 typo 形态（"sess-a": "crm"），normalizeGuardPolicy 得到 undefined，evaluateGuardDecision 对 sess-unlisted 返回 null（允许）。

## 症状

管理员写成 `sessionConnectorScopes: { "sess-a": "crm" }`（漏数组）→ normalized.sessionConnectorScopes === undefined → resolveSessionScopeAllowSet 返回 null → 「sess-unlisted」（甚至缺 sessionId）调用 mcp__crm__query_deals 返回 null（允许）。generateGuardPolicyJson 同样 ok=true。实测：normalized.sessionConnectorScopes=undefined / generateGuardPolicyJson ok=true / evaluate unlisted session=null。

## 分诊与授权

- 严重级：P1 — 一个常见的类型 typo 会把整段会话隔离配置静默删掉，未登记会话也可用白名单内的 MCP 工具。
- 表面 / 边界：engine guard-policy / ② 行为（normalize + evaluate 直接调用）
- DSH 不变量：fail-closed（未登记 sessionConnectorScopes 会话默认拒绝）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-112/repro-malformed-session-scope-failopen.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/ARCHITECTURE.md:175「及未登记 `sessionConnectorScopes` 会话」；notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md:15「`sessionConnectorScopes` 配置非空时对未登记或缺失 `sessionId` 的会话默认拒绝（除非显式配置 `'*'`）」。

代码：guard-policy.ts:264-271（只复制 array 值；过滤后空对象就不写该字段）、:341-352（字段不存在 → 返回 null = 不限制）。

## 根因（假设 → 待证）

normalize 先过滤非法项，仅当结果非空才挂字段；「读到但非法」被当作「没配置」。修法：保留 scopes 字段并以空 allow-set 拒绝（或 normalize 报错）。

## 修法

normalizeGuardPolicy 对 sessionConnectorScopes 的非数组值不再丢弃整个 session key，而是保留该 key 并给空 allow-set（fail-closed）；于是 Object.keys(scopes)>0 仍成立，未登记/缺 sessionId 的会话被默认拒绝。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-malformed-session-scope-failopen.ts](../../../tests/repro/BUG-112/repro-malformed-session-scope-failopen.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/tools/mcp-readonly-guard.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-112/repro-malformed-session-scope-failopen.ts",
    "exit": 1,
    "output": "BUG: malformed sessionConnectorScopes was silently dropped; unlisted session allowed (fail-open)"
  },
  "green": {
    "command": "node tests/repro/BUG-112/repro-malformed-session-scope-failopen.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/mcp-readonly-guard.tooling.test.ts"
  }
}
```
