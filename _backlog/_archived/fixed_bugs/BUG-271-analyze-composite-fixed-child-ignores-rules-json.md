---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-271：deals_analyze_deal的composite内含fixed-delivery子包忽略规则.json翻转判定

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane C（RE-31 Ch.02 独立调用 vs 组合调用差分）

## 症状
同一 `quoteInput` 在工作区 `规则.json`（`floorMarginBps: 8000, targetMarginBps: 8500`）下，单独作为 `fixed-delivery` 传入 `deals_analyze_deal` 返回 `不能接`（`rulesSource: read`），作为 `composite` 子包传入时忽略 `规则.json` 并返回 `有条件接`（`rulesSource: undefined`）。

## 分诊与授权
- 严重级：P1 — 组合单子包与单包对同一报价给出相反判定，违背 BUG-164 同口径契约
- 表面 / 边界：Host 工具（`tooling.ts:563-573`） / ② 行为
- DSH 不变量：不适用（单一事实源）
- 触及面：公共行为 / 规则加载
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-c/04-deep-verify.ts`（及 `03-schema-exec-diff.ts`）
边界：`packages/dsh-deals-butler/src/tools/tooling.ts:563-573` — 实际输出：
```text
solo: 不能接 clauses: [{"key":"fixed.price","severity":"danger","params":{"label":"报价水平","demand":"含税报价至少提到 ¥7,264,245.26，才能达到目标毛利 85.00%（底线 ¥5,448,637.85）"}}]
comp: 有条件接 clauses: [{"key":"composite.slaBoundary","severity":"warn"}]
```

## 根因（假设 → 已证）
`loadRules(root)` 与规则合并仅检查顶层 `args.fixedDelivery`，未遍历 `args.composite.subPackages[i].fixedDelivery`，也未上报 `rulesSource`/`rulesWarnings`。

## 牵出的失败类
顶层分发漏处理组合子包（BUG-164 残留面）｜处置：本轮仅建卡。

## 修法

Extended workspace 规则.json loading and rule merging in deals_analyze_deal to cover every composite subPackage containing fixedDelivery, reporting rulesSource, rulesWarnings, and sources.read consistently.

## 修复判据

- Composite fixedDelivery subPackages merge workspace 规则.json with explicit overrides taking precedence
- rulesSource, rulesWarnings, and sources.read include 规则.json

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-271: composite fixed-delivery subPackage loads and merges workspace 规则.json (70.52575ms)"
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
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-271: composite fixed-delivery subPackage loads and merges workspace 规则.json (70.52575ms)"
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
