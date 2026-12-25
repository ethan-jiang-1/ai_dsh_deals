---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-363：runQuotes 的 rulesSource 仍用全局 overlayStatus 提 warning，trade-epc 的坏 JSON 告警串到 fixed-delivery

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane F：fixed 合法 Layer1 + trade-epc 坏 JSON，runQuotes 得 fixed rulesSource.status=warning 且告警来自 02-trade-epc；analyze 路径为 read

## 症状

`runQuotes()` 的 `rulesSource` 仍用**全局** `loadedBlueprints.overlayStatus` 提 warning：fixed-delivery 自己只有合法 Layer 1 叠加（floor 1300，overlayWarningCount=0），而 trade-epc 有一个坏 JSON 的 Layer 1 文件 → fixed 的 `rulesSource.status='warning'`、file=`规则.json + archetypes/01-fixed-delivery`，`rulesWarnings` 里是 02-trade-epc 的坏 JSON 告警。analyze 路径用 active-only 计数会保持 `read`，两出口不一致。这是 2026-12-24 settled「rulesSource 跨单型误归属」的 quote 分支残余。

## 分诊与授权

- 严重级：P2 — 只影响告警归属（金额不错）。
- 表面 / 边界：`engine/quote.ts` runQuotes 的 rulesSource/warning 归属 / ② 行为
- DSH 不变量：warning 归属单型隔离；同事实同口径
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-f/repro-f4-quote-warning-attribution.ts`
边界：`quote.ts:487/499/514/529`；对照 `tooling.ts:1184-1187`（activeOverlayWarningCount，只算 active）— 实际：fixed `rulesSource.status=warning` + trade-epc 的坏 JSON 告警；analyze 路径为 `read`。

## 根因（假设 → 已证）

runQuotes 用全局 `loadedBlueprints.overlayStatus` / 全量 warning 判定，而不是当前单型 active 的 warning 计数。

## 牵出的失败类

跨单型 warning 归属再次泄漏到 rulesSource（warning attribution leakage）｜处置：本轮仅建卡。

## 修法

quote rulesSource warning 只取 fixed-delivery 自身 overlayWarningCount。

## 修复判据

回归测试 `tests/engine/quote.test.ts`（含 BUG-363）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-363' tests/engine/quote.test.ts",
    "exit": 1,
    "output": "BUG-363 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-363' tests/engine/quote.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/quote.test.ts"
  },
  "mistakeClass": "warning-attribution-leakage",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
