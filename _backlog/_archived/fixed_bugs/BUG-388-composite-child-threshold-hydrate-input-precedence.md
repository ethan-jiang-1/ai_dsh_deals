---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-388：hydrateCompositeSubPackageThresholds 硬编码 respectInputThresholds:true：子包 Layer1 阈值被样例内联阈值压回

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane L：composite 顶层 override 生效、子包 override 被 example 内联阈值盖（top 3000 / child 600）

## 症状

`hydrateCompositeSubPackageThresholds` 硬编码 `respectInputThresholds:true`（`declarative-eval.ts:548`）：顶层 override 生效，但子包 override 被 example 内联阈值压回（top 3000 / child 600）。

## 分诊与授权

- 严重级：P2 — composite 子包 Layer 1 阈值被样例显式阈值盖掉（引擎 API）。
- 表面 / 边界：`engine/declarative-eval.ts` hydrateCompositeSubPackageThresholds / ② 行为
- DSH 不变量：Layer1 阈值在 composite 子包同口径
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

见 lane L report L3 / `check-composite-child-threshold.ts`、`check-composite-child-threshold2.ts`（top 3000 / child 600）。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

hydrateCompositeSubPackageThresholds 沿用 respectInputThresholds，不压回子包 Layer1。

## 修复判据

回归测试 `tests/engine/archetype-blueprints.contract.test.ts`（含 BUG-388）通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/tools/archetype-skill-provider.ts",
    "packages/dsh-deals-butler/src/engine/workflow-audit-core.ts",
    "checks/verify.ts",
    "docs/design/ARCHITECTURE.md",
    "docs/design/DATA-CONTRACT.md",
    "docs/product/PRODUCT.md",
    "README.md",
    "packages/dsh-deals-butler/archetypes/MAP.md",
    "tests/engine/archetype-blueprints.contract.test.ts",
    "tests/engine/archetype-registry.contract.test.ts",
    "tests/engine/archetype-override-store.contract.test.ts",
    "tests/engine/quote.test.ts",
    "tests/checks/hunt-doc-fixes.contract.test.ts",
    "tests/tools/archetype-tools-and-skills.tooling.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-388' tests/engine/archetype-blueprints.contract.test.ts",
    "exit": 1,
    "output": "BUG-388 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-388' tests/engine/archetype-blueprints.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/archetype-blueprints.contract.test.ts"
  },
  "mistakeClass": "composite-child-threshold-precedence",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
