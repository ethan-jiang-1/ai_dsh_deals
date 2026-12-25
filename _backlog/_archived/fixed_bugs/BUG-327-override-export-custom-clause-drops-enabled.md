---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-327：buildArchetypeOverrideFiles 导出 customClauses 丢 enabled，导出再读回把已停用条款变启用

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane A：对带 enabled:false 的 customClauses 做 buildArchetypeOverrideFiles→validateClauseRule 往返，字段丢失

## 症状

`buildArchetypeOverrideFiles()` 导出 `customClauses` 时只写 `id/label/severity/when/negotiationScript`，漏了 `enabled`；重读 `validateClauseRule` 时 `enabled` 缺省为 `true`，于是「导出定制叠加 JSON」→ 再读回会把已停在 `enabled:false` 的自定义条款重新启用。对照同函数导出 `costAdjusters` 时有 `enabled: a.enabled`，属漏字段。

## 分诊与授权

- 严重级：P2 — 仅当存在 `company-config` 且 `enabled:false` 的自定义条款时触发（UI 用 `disabledClauseIds`，但 Layer 1/2 可写 `enabled:false`，loader 保留）。
- 表面 / 边界：`engine/declarative-eval.ts` 的 override 导出/读回 / ② 行为
- DSH 不变量：同源；导出→读回同一状态
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-a/a-override-enabled.ts`
边界：`declarative-eval.ts:1016-1028`（customClauses 映射漏 `enabled`）、`:472-473`（缺省 true）— 实际输出：

```text
"id": "custom.off", ... "negotiationScript": "x"        （无 enabled）
roundtrip custom.off enabled in json= undefined -> validated enabled= true
```

## 根因（假设 → 已证）

`customClauses.map(c => ({ id, label, severity, when, negotiationScript }))`（`:1016-1028`）漏 `enabled`；`validateClauseRule` 的 `const enabled = raw.enabled === undefined ? true : raw.enabled`（`:472-473`）。

## 牵出的失败类

序列化漏字段导致导出→读回状态漂移（lossy serializer）｜处置：本轮仅建卡。

## 修法

buildArchetypeOverrideFiles 导出 customClauses 保留 enabled 字段（含 enabled:false）。

## 修复判据

回归测试 `tests/engine/archetype-blueprints.contract.test.ts`（含 BUG-327）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-327' tests/engine/archetype-blueprints.contract.test.ts",
    "exit": 1,
    "output": "BUG-327 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-327' tests/engine/archetype-blueprints.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/archetype-blueprints.contract.test.ts"
  },
  "mistakeClass": "lossy-serializer",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
