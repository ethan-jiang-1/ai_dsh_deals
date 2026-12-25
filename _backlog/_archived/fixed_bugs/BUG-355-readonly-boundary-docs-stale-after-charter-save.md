---
status: 已修
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-355：多处现行文档仍称只读/唯一写动作是 deals_snapshot，未同步 V7.2 的 owner-only 规程保存写通道

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane H（文档对拍）：grep 只读写边界表述，对照 ARCHITECTURE.md:181 与 owner-override Note 的写通道

## 症状

V7.2 新增 owner-only POST 写 `<dataDir>/定制叠加/...override.json` 后，多处现行文档仍称「唯一写动作是 deals_snapshot / 本地文件只写周快照」：`packages/dsh-deals-butler/README.md:44`、`README.md:131`、`ARCHITECTURE.md:67`、`DATA-CONTRACT.md:186`、`PRODUCT.md:44`；而 `ARCHITECTURE.md:181` 自己已写该 Host POST 写盘 → 同文件自相矛盾。

## 分诊与授权

- 严重级：P2 — 文档合同漂移（只读边界表述与「唯一写动作」口径），误导授权/审计判断。
- 表面 / 边界：docs / README / PRODUCT 的写边界声明 / ④ 文档
- DSH 不变量：文档合同与现行实现一致
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

`grep -rn "唯一.*写\|只写\|写动作" README.md docs/design/*.md docs/product/PRODUCT.md packages/dsh-deals-butler/README.md` 对照 `ARCHITECTURE.md:181` 与 BUG 引用的 owner Note（POST /deals-butler/archetype-override）。

## 根因（假设 → 已证）

V7.2 加写通道时只更新了 Owner Note / DATA-CONTRACT 新段，未同步这些旧表述。

## 牵出的失败类

写边界文档在新增写通道后未全局同步｜处置：本轮仅建卡。

## 修法

现行文档补 owner-only 定制叠加 写通道并区分快照写。

## 修复判据

回归测试 `tests/checks/hunt-doc-fixes.contract.test.ts`（含 BUG-355）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-355' tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "BUG-355 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-355' tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  },
  "mistakeClass": "write-boundary-docs-not-synced",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
