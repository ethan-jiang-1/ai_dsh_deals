---
status: 已修
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-362：走查清单/ARCHITECTURE 的 Tab 名仍写 6+1 生意类型/业务规则口径，实际 locale 是「生意模型与口径」

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane H（文档对拍）：grep 走查清单与 ARCHITECTURE 的 Tab 名，对照 locales.ts hubTabRules 实际值

## 症状

V7.2 改名后走查清单 `docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md:11` 仍写「第 3 页签『6+1 生意类型』」，实际 locale `hubTabRules='生意模型与口径'`（`locales.ts:1526`）；`ARCHITECTURE.md:66` 表里仍写 Tab 名「业务规则口径」（同文件 `:161` 已是「生意模型与口径」）。

## 分诊与授权

- 严重级：P2 — 文档/走查清单名称漂移（会让人找不到页签）。
- 表面 / 边界：docs 的 walkthrough 清单 / ④ 文档
- DSH 不变量：文档与 locale 一致
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现：`grep -n "6+1 生意类型\|业务规则口径" docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md docs/design/ARCHITECTURE.md` 对照 `locales.ts:1526` 的 `hubTabRules` 实际值「生意模型与口径」。

## 根因（假设 → 已证）

V7.2 把 Tab 改名并新增 6+1 工作室时，这两处旧名未同步。

## 牵出的失败类

改名后文档引用未同步（stale UI label references）｜处置：本轮仅建卡。

## 修法

走查清单/ARCHITECTURE 页签名改 locale 的 生意模型与口径。

## 修复判据

回归测试 `tests/checks/hunt-doc-fixes.contract.test.ts`（含 BUG-362）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-362' tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "BUG-362 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-362' tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  },
  "mistakeClass": "stale-ui-label-references",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
