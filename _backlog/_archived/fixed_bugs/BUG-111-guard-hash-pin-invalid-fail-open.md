---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-111：normalizeGuardPolicy 静默丢弃畸形的 toolCatalogHashes 值，工具退化为「未 pin」，任何 live hash 都被放行（fail-open）

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 反例变异 + RE-51 Runner 元验证：给合法 allowedMcpTools 配一个常见形态的畸形 pin（带 sha256: 前缀），normalize 后 pin 消失，evaluateGuardDecision 对 tampered live hash 返回 null（允许）。

## 症状

管理员把 pin 值写成常见复制形态 `sha256:<64hex>`、截断值，或 hash 对象的 key 大小写不一致 → normalize 后 `toolCatalogHashes` 变成 undefined → evaluateGuardDecision 直接返回 null（允许），即使 runtimeCtx.liveToolHash 明显不符。generateGuardPolicyJson 也返回 ok=true，不给任何告警。实测：normalized.toolCatalogHashes=undefined / generateGuardPolicyJson ok=true / evaluate with tampered live hash=null。

## 分诊与授权

- 严重级：P1 — 配置了 pin 但写错格式时，Rug-Pull 保护归零、任意 live hash 都被放行（fail-open），违背 fail-closed toolCatalogHashes 硬承诺。
- 表面 / 边界：engine guard-policy / ② 行为（normalize + evaluate 直接调用）
- DSH 不变量：fail-closed（缺失或不一致一律拒绝）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-111/repro-hash-pin-failopen.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/ARCHITECTURE.md:175（fail-closed `toolCatalogHashes`）；notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md:14「`toolCatalogHashes` 改为 fail-closed：… 缺失或不一致一律拒绝。」

代码：guard-policy.ts:256-263（只收 64 hex，其余静默丢）、:437-443（`if (pinnedHash)` 才校验；pin 被丢 = 当作没 pin）。

## 根因（假设 → 待证）

normalize 把「非法值」过滤掉，之后只有 truthy pinnedHash 才校验；「没有 pin」与「pin 非法」被混为同一态。修法：配置了 pin 但值非法时应拒绝/报错，或保留入口并 fail-closed。

## 修法

normalizeGuardPolicy 不再静默丢弃畸形 toolCatalogHashes：字符串值原样保留（trim/lowercase），空值/非字符串保留为 sentinel 'invalid-tool-catalog-hash'；evaluateGuardDecision 用 Object.hasOwn 判断是否有 pin（不再 truthiness），sentinel 永不匹配 live hash → 拒绝。generateGuardPolicyJson 对非 64 hex 的 hash 值返回 ok:false。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-hash-pin-failopen.ts](../../../tests/repro/BUG-111/repro-hash-pin-failopen.ts)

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
    "command": "node tests/repro/BUG-111/repro-hash-pin-failopen.ts",
    "exit": 1,
    "output": "BUG: invalid hash value was dropped -> pin absent -> tool allowed despite live hash mismatch (fail-open)"
  },
  "green": {
    "command": "node tests/repro/BUG-111/repro-hash-pin-failopen.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/mcp-readonly-guard.tooling.test.ts"
  }
}
```
