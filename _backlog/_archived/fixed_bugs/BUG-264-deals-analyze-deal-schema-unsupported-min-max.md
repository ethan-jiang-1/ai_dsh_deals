---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-264：deals_analyze_deal schema含DSH 0.3.0-rc.4不支持的上下界关键字

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane D（RE-31 Ch.02 真实 DSH 0.3.0-rc.4 assertSupportedJsonSchema 对拍）

## 症状
以真实安装的 DSH `0.3.0-rc.4` `assertSupportedJsonSchema` 校验 6 个工具的 `parameters` schema 时，`deals_analyze_deal` 触发 20 处 `UNSUPPORTED_SCHEMA` 违例（其余 5 个工具全过）；`dsh-tool-registry-ptc` 的 `jsonSchemaToTs` 捕获异常后静默把整个工具参数类型降级为 `unknown`，`defineTool` / `dsh-cordis-host-runner` 则直接拒收。

## 分诊与授权
- 严重级：P1 — 违反 DSH 0.3.0-rc.4 工具 Schema 子集契约，导致 PTC SDK 类型退化与严格消费方拒绝
- 表面 / 边界：Host 工具（`analyze-schema.ts`） / ③ 注册与真实 DSH 契约
- DSH 不变量：fail-loud / 官方 Schema 边界
- 触及面：公共行为 / 工具 Schema（BUG-216 残留）
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-d/repro-check-all.mjs`
边界：`packages/dsh-deals-butler/src/tools/analyze-schema.ts:40-59, 262` — 实际输出：
```text
=== FINDING 1: deals_analyze_deal.parameters rejected by DSH 0.3.0-rc.4 assertSupportedJsonSchema ===
CODE: UNSUPPORTED_SCHEMA | VIOLATION COUNT: 20
FIRST: schema.properties.fixedDelivery.properties.rules.properties.floorMarginBps.minimum is not a supported keyword (subset: type/oneOf/properties/required/additionalProperties/items/enum/const + annotations)
LAST: schema.properties.composite.properties.subPackages.items.properties.fixedDelivery.properties.rules.properties.fundingDaysAlert.maximum is not a supported keyword (subset: type/oneOf/properties/required/additionalProperties/items/enum/const + annotations)
```

## 根因（假设 → 已证）
`quoteRules` 在 5 个字段上保留了 `minimum`/`maximum`（且经 `composite.subPackages.items.properties.fixedDelivery.properties.rules` 重复展开共 20 处）；`tooling.ts` 直调 `ctx.tools.register` 绕过了 `defineTool` 的注册期校验。

## 牵出的失败类
绕过官方工具定义器导致的 Schema 契约漂移（BUG-216 残留）｜处置：本轮仅建卡。

## 修法

Removed unsupported minimum/maximum keywords from quoteRules schema and documented exact RULE_LIMITS ranges in each field description. Verified all 6 registered tool parameter schemas pass real DSH 0.3.0-rc.4 assertSupportedJsonSchema (TOTAL PASSED: 6).

## 修复判据

- Zero minimum/maximum keywords across all 6 tool schemas
- quoteRules descriptions retain RULE_LIMITS bounds
- Real DSH 0.3.0-rc.4 assertSupportedJsonSchema passes all 6 tools

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/analyze-schema.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-264: all tool parameter schemas omit unsupported minimum/maximum and pass DSH 0.3.0-rc.4 subset (1.842084ms)"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/analyze-boundary.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/analyze-schema.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-264: all tool parameter schemas omit unsupported minimum/maximum and pass DSH 0.3.0-rc.4 subset (1.842084ms)"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/analyze-boundary.contract.test.ts"
  }
}
```
