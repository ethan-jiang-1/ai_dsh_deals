---
status: 已修
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-369：Note/注释称 delivery:caller 不写 subagentCatalog 与 DSH rc.4 实际相反（spawn 本地仍写）

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane B：读本机 DSH subagent manager/catalog 源码与 Note:19 / workflow-audit-core.ts:469-471 对拍，发现语义写反

## 症状

Note/注释把 DSH rc.4 `subagentCatalog` 语义写反：Note:19 与 `workflow-audit-core.ts:469-471` 称「`delivery:'caller'` 不写 subagentCatalog」，实际 `spawn` 是 continuable 本地 provider（spawn-in-process:43；subagent/index.ts:287 → startLocal），`manager.ts:430` 无条件 `establishCatalogChild`（catalog.ts:149-160 写 version 3 + name）；只有 external 的 caller 才不写（manager.ts:452）。这是 B2 fail-closed 依据，写反后「运行中默认诚实呈现骨架」的结论不成立。

## 分诊与授权

- 严重级：P2 — 合同/注释/依据与 DSH 实际语义相反（audit 文档错误，导致错误设计依据）。
- 表面 / 边界：`engine/workflow-audit-core.ts` 注释 × Agent Note × DSH subagentCatalog / ④ 文档
- DSH 不变量：docs = reality
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

`grep -n 'caller' notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md packages/dsh-deals-butler/src/engine/workflow-audit-core.ts | head`，对照本机 DSH `dsh-subagent/src/manager.ts:430,452`、`catalog.ts:149-160`、`spawn-in-process:43`。见 lane B report B3 的引文。

## 根因（假设 → 已证）

把 external caller 的「不写 catalog」推广成所有 `delivery:'caller'`；`spawn` 是本地 continuable provider，会写 catalog。

## 牵出的失败类

对 DSH 运行版语义的注释写反（subagentCatalog semantics inverted）｜处置：本轮仅建卡。

## 修法

Note/注释更正：本地 spawn caller 仍写 subagentCatalog，仅 external caller 不写。

## 修复判据

回归测试 `tests/checks/hunt-doc-fixes.contract.test.ts`（含 BUG-369）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-369' tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "BUG-369 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-369' tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  },
  "mistakeClass": "subagent-catalog-semantics-inverted",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
