---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-346：roleSummaryByStepId ≤512B 可击穿：lone surrogate 583B、NUL 1693B（JSON 转义膨胀）

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane D：构造 Layer 2 role markdown 含 lone surrogate / NUL，buildArchetypeProjection 的 roleSummaryByStepId 实测超 512B

## 症状

`roleSummaryByStepId` 的「≤ 512 UTF-8 bytes」保证可被击穿：L2 的 role markdown 含 lone surrogate（实测 583B）或 NUL（实测 1693B）。原因：`clipUtf8` 按 UTF-16 code unit 逐字删可能产生 lone surrogate；字节预算循环之后最后一次 `duty = clipUtf8(duty, 100)` 不再复查 JSON 大小；`Buffer.byteLength('\u0000')===1` 而 `JSON.stringify` 输出 `\u0000` 6 字节（lone surrogate 3 vs 6），按 raw UTF-8 估算后序列化超限。`stripRoleJargonLine` 不清控制字符。

## 分诊与授权

- 严重级：P2 — 数值/投影边界合同被破；需 Layer 2 role markdown 含控制字符或 lone surrogate。
- 表面 / 边界：`engine/blueprint-loader.ts` roleSummaryByStepId / ② 行为
- DSH 不变量：≤ 512B 硬预算
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/D03-role-summary-512.ts`、`D03b-role-summary-nul.ts`
边界：`blueprint-loader.ts:1089-1129`（`summarizeRoleMarkdown`）、`:1107-1113`（clipUtf8）、`:1118-1126` — 实际：lone surrogate → 583B；NUL → 1693B。

## 根因（假设 → 已证）

clipUtf8 按 UTF-16 截断可造 lone surrogate；预算按 raw UTF-8 而非 JSON 序列化后字节；最后一次 clip 后不复查。

## 牵出的失败类

预算按 raw 字节不算 JSON 转义膨胀（byte budget vs JSON escape inflation）｜处置：本轮仅建卡。

## 修法

roleSummary 按 JSON.stringify 后字节预算裁剪，先去控制字符/孤立代理项。

## 修复判据

回归测试 `tests/engine/archetype-registry.contract.test.ts`（含 BUG-346）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-346' tests/engine/archetype-registry.contract.test.ts",
    "exit": 1,
    "output": "BUG-346 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-346' tests/engine/archetype-registry.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/archetype-registry.contract.test.ts"
  },
  "mistakeClass": "byte-budget-vs-json-escape-inflation",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
