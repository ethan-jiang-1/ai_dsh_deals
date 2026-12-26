---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-467：composite.subPackages[].archetypeId 不走 alias 归一化，02/01 代号被拒

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

把示例子包 archetypeId 换成 02 / 02-trade-epc / 01 → 不支持的单型；顶层 01 正常

## 症状

顶层 `archetypeId` 已接受 `01` / `01-fixed-delivery` / 大小写 alias，但 `composite.subPackages[].archetypeId` 不走 `resolveArchetypeIdAlias()`：用同一示例子包把 archetypeId 换成 `02` 或 `02-trade-epc` → 报 `不支持的单型: 02-trade-epc`；换 `01`→`01-fixed-delivery` 也报 `不支持的单型`。顶层 `deals_archetypes get "01"` 正常返回 fixed-delivery。alias 归一化不是 single-source。

## 复现

```sh
node /tmp/deals-hunt-host-tools/probe-tools.ts
# COMPOSITE sub alias "02-trade-epc" ERR 不支持的单型: 02-trade-epc
# COMPOSITE sub alias "02" ERR 不支持的单型: 02
# COMPOSITE sub alias "01" ERR 不支持的单型: 01
# ARCH get "01" → true fixed-delivery   （顶层 alias 正常）
```

## 预期合同

V9 Note 明确人机唯一编码「口头报 01 或复制 01-fixed-delivery 给 Agent 调用工具」以及 `resolveArchetypeIdAlias()` 为单一归一化器（declarative-eval.ts:68-87）；子包 archetypeId 同样应归一化到 canonical。

## 根因（已证）

`deal-economics-core.ts:2281` evalLeafSubPackage 把 raw sub.archetypeId 直接传 evaluateDealEconomics（:2755 default 抛出）；`tooling.ts:1080-1095` hydrate 也用 `blueprintById.get(raw sp.archetypeId)`；入口 schema enum 同样只认 canonical（workflow-gate-core.ts:1063-1069）。

## 去重

alias 关键词命中的归档都是外币/路径别名，无同条。


## 修法

tooling 在构造 rawCanonicalInput 前把 composite.subPackages[].archetypeId 经 `resolveArchetypeIdAlias` 归一化；`normalizeWorkflowDealInput` 同样 canonicalize；`analyzeRequiredMissingPaths` 的 sub payloadKey 用归一化后的 id。

## 牵出的失败类

同机制再次发生｜mistakeClass: entity-identity-and-dedup｜处置：L1 类修——composite 子包与顶层共用唯一 alias 归一化器，不再各自查 raw id。

## 修复判据

composite sample 的 subPackages[0].archetypeId=02、[1]=01 经 deals_analyze_deal 仍得 ok 与 verdict（不再「不支持的单型: 02」）。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：composite 子包 alias 02/01 的 sample 经 deals_analyze_deal 得到 ok true + verdict；W2 tool 测试 6/6。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "tests/tools/input-contract-hardening.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 1,
    "output": "旧路径 COMPOSITE sub alias \"02-trade-epc\" / \"02\" / \"01\" → ERR 不支持的单型: 02（top-level 01 正常）"
  },
  "green": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/input-contract-hardening.tooling.test.ts"
  },
  "mistakeClass": "entity-identity-and-dedup",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设顶层 archetypeId 的 alias 归一化已覆盖子包；实测 composite.subPackages[].archetypeId 的 02/01 直接进 evaluateDealEconomics 报「不支持的单型」，已让子包 alias 在 hydration/eval 前走同一 resolveArchetypeIdAlias。"
}
```
