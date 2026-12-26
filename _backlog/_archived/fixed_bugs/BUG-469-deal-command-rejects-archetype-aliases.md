---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-469：/deal 命令不认 01 代号与大小写 alias，与 list 自证和 resolveArchetypeIdAlias 不一致

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

/deal "01" / "FIXED-DELIVERY" → 未找到；/deal list 自己打印 01 代号；/deal "01-fixed-delivery" success

## 症状

`/deal` 命令只认 `bp.id` / `bp.slug`，不认人类代号 01 或大小写 alias：`/deal "01"` → `未找到指定的单型或轻流程…`（同一条错误列表里却打印 `- 01 …（fixed-delivery / 01-fixed-delivery）`）；`/deal "FIXED-DELIVERY"` → error；`/deal "01-fixed-delivery"` / ` fixed-delivery ` → success。`resolveArchetypeIdAlias()` 明明接受 01..06b。

## 复现

```sh
node /tmp/deals-hunt-host-tools/probe-deal-command.ts
# /deal "01" → error 未找到指定的单型或轻流程…
# /deal "01-fixed-delivery" → success
# /deal "FIXED-DELIVERY" → error
```

## 预期合同

`/deal list` 自己打印 `01 …（fixed-delivery / 01-fixed-delivery）`；用户照列表报 01 应成功；与 `deals_analyze_deal` / `resolveArchetypeIdAlias` 同一编码体系（V9 人机唯一编码）。

## 根因（已证）

`deal-command.ts:167` 只做 `bp.id === normalized || bp.slug === normalized`（:139 trim 后），未走 `resolveArchetypeIdAlias`。

## 去重

无同条。


## 修法

deal-command.ts 匹配 blueprint 时计算 `aliasId = resolveArchetypeIdAlias(normalized)` 并与 bp.id 一并匹配；保留 workflow 的 wf: 前缀路径。

## 牵出的失败类

同机制再次发生｜mistakeClass: entity-identity-and-dedup｜处置：L1 类修——/deal 与 analyze/archetypes 共用同一 alias 归一化器。

## 修复判据

/deal 01、FIXED-DELIVERY、01-fixed-delivery 都 success 且显示 canonical row；未知输入仍 error。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：新增 alias 断言 01 / FIXED-DELIVERY / 01-fixed-delivery 全 success；deal-command 测试 3/3；pnpm test 1074/1074。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/deal-command.ts",
    "tests/tools/deal-command-and-action-card.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/deal-command-and-action-card.tooling.test.ts",
    "exit": 1,
    "output": "旧 /deal \"01\" → error 未找到指定的单型或轻流程…（同一错误列表却打印 01 代号）；\"FIXED-DELIVERY\" → error"
  },
  "green": {
    "command": "node --test tests/tools/deal-command-and-action-card.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/deal-command-and-action-card.tooling.test.ts"
  },
  "mistakeClass": "entity-identity-and-dedup",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 /deal 的 id/slug 匹配已覆盖人类代号；实测 /deal 自己打印 01 代号却不认 01、FIXED-DELIVERY，已把 resolveArchetypeIdAlias 接入匹配。"
}
```
