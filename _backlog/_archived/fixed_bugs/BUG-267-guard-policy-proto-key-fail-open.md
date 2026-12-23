---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-267：normalizeGuardPolicy用{}存作用域与哈希：__proto__键触发整表清空fail-open

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane C（RE-31 Ch.07/Ch.02 只读守卫策略原型键 Fuzz）

## 症状
`readonly-guard-policy.json` 中 `sessionConnectorScopes` 或 `toolCatalogHashes` 含有合法类型的 `"__proto__"` 键（如 `{"__proto__": ["crm"]}` 或 `{"__proto__": "deadbeef"}`）时，`normalizeGuardPolicy` 会把整个映射静默清空并省略该字段，导致未登记会话或篡改哈希的 MCP 工具全部 fail-open 放行。

## 分诊与授权
- 严重级：P1 — 只读守卫关键隔离策略被合法 JSON 静默清空（fail-open）
- 表面 / 边界：数据合同/引擎 + Host 工具（`guard-policy.ts:262-287, 294-296`） / ② 行为
- DSH 不变量：fail-closed / 只读守卫边界
- 触及面：安全守卫（BUG-111/112 邻接新变体）
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-c/01-guard-bypass.ts`
边界：`packages/dsh-deals-butler/src/engine/guard-policy.ts:262-287, 294-296` — 实际输出：
```text
A1. sessionConnectorScopes={__proto__:[crm]}:
  normalized: {"allowedMcpTools":["mcp__crm__get_deal"],"allowedMcpResourceServers":[]} hasSessionConnectorScopes: false
  evaluate(sess-unlisted): null
  evaluate(no sessionId): null
B1. toolCatalogHashes={__proto__:"deadbeef"}:
  normalized: {"allowedMcpTools":["mcp__crm__get_deal"],"allowedMcpResourceServers":[]} hasToolCatalogHashes: false
Hot policy __proto__ scope bypass (sess-unlisted): undefined
```

## 根因（假设 → 已证）
`const hashes = {}` / `const scopes = {}` 赋值 `obj['__proto__'] = ...` 触发了 `Object.prototype.__proto__` setter 而非创建自有键，随后 `Object.keys()` 为空被丢弃。应改用 `Object.create(null)` 并显式拒绝原型键。

## 牵出的失败类
普通对象存不可信 JSON 字典键导致 fail-open（BUG-111/112 同族）｜处置：本轮仅建卡。

## 修法

Used Object.create(null) for toolCatalogHashes and sessionConnectorScopes in normalizeGuardPolicy, explicitly clamped forbidden prototype keys (__proto__, constructor, prototype) fail-closed (invalid sentinel / empty allow-set), rejected them in generateGuardPolicyJson, and used Object.hasOwn consistently.

## 修复判据

- Null-prototype maps for hashes and scopes
- __proto__/constructor/prototype keys cannot wipe maps fail-open
- Hot policy loader and evaluateGuardDecision deny unlisted/missing/prototype sessionIds

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/tools/mcp-readonly-guard.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-267: __proto__, constructor, prototype keys in guard policy never wipe maps fail-open — TypeError: Cannot convert undefined or null to object"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/mcp-readonly-guard.tooling.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/tools/mcp-readonly-guard.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-267: __proto__, constructor, prototype keys in guard policy never wipe maps fail-open — TypeError: Cannot convert undefined or null to object"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/mcp-readonly-guard.tooling.test.ts"
  }
}
```
