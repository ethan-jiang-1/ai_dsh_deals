---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-358：软链 slug 目录被 loader 拒但 projection overrideHistory.hasOverrides=true、store 报 false（UI 撤销必失败）

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane D：建软链 slug 目录，对照 loadArchetypeBlueprints 投影 overrideHistory 与 getArchetypeOverrideHistory 的 hasOverrides

## 症状

软链的 `<slug>` 目录被 loader 拒（warning、threshold 未生效），但 projection 的 `overrideHistory.hasOverrides=true`；store 自己的 `getArchetypeOverrideHistory` 报 false。`readSlugHistorySummary:1138` 只查顶层两层、不查 slug。UI 会显示撤销按钮，但 store 会 `SYMLINK_REJECTED`。

## 分诊与授权

- 严重级：P2 — projection 与 store 对同一状态给出相反结论（撤销按钮可点但必失败）。
- 表面 / 边界：`engine/blueprint-loader.ts` readSlugHistorySummary × `archetype-override-store.ts` / ② 行为
- DSH 不变量：同一事实同源
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/H09-symlink-history.ts` 与 `H09b`（lane D report D9）：projection hasOverrides=true，getArchetypeOverrideHistory 报 false，loader warning。

## 根因（假设 → 已证）

`readSlugHistorySummary:1138` 只查顶层两层，不查 slug 的符号链接；store 的读取路径会逐级 lstat 拒软链。

## 牵出的失败类

历史摘要读取与写入路径的软链校验不对称（symlink check asymmetry）｜处置：本轮仅建卡。

## 修法

readSlugHistorySummary 同查 slug 段软链，与 store 对齐。

## 修复判据

回归测试 `tests/engine/archetype-override-store.contract.test.ts`（含 BUG-358）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-358' tests/engine/archetype-override-store.contract.test.ts",
    "exit": 1,
    "output": "BUG-358 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-358' tests/engine/archetype-override-store.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/archetype-override-store.contract.test.ts"
  },
  "mistakeClass": "symlink-check-asymmetry",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
