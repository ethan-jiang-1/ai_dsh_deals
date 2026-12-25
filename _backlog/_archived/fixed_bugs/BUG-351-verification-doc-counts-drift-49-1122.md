---
status: 已修
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-351：文档数字漂移：FEATURE-MAP 写 gate-negative 34 实际 49；RULE-ENFORCER-MAP 写 any 1,123 实际 1,122

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane H（文档对拍）：grep 两份现行对照表数字，对照 node checks/code-invariants.ts 与 current-verification.json 实测值

## 症状

文档数字漂移：`docs/verification/FEATURE-MAP.md:19` 写 gate-negative「34 条变异负控」，实际 `current-verification.json` `gateNegative=49`（41 个 expectFailure 调用 + 8 个 `console.log('ok - ...')` = 49）；`docs/verification/RULE-ENFORCER-MAP.md:10` 写 any 压降至 **1,123**，实际 `node checks/code-invariants.ts` → `no-new-explicit-any=1122`（VERIFICATION 也写 1122）。

## 分诊与授权

- 严重级：P2 — 纯文档数字，但两份都是本轮新增/现行对照表，会误导门禁水位判断。
- 表面 / 边界：`docs/verification/FEATURE-MAP.md`、`RULE-ENFORCER-MAP.md` / ④ 文档
- DSH 不变量：文档数字与运行值一致
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

```sh
node checks/code-invariants.ts            # no-new-explicit-any=1122
grep -c 'expectFailure(' checks/gate-negative.ts   # 42（含定义行 → 41 调用）
grep -c "console.log('ok -" checks/gate-negative.ts # 8
node -e "console.log(require('./docs/verification/current-verification.json').counts.gateNegative)"  # 49
```

## 根因（假设 → 已证）

新增 gate-negative 条目后未同步 FEATURE-MAP 的 34；code-invariants 从 1123 降到 1122 后未同步 RULE-ENFORCER-MAP。

## 牵出的失败类

门禁计数文档漂移（stale doc counts）｜处置：本轮仅建卡。

## 修法

文档数字 gate-negative 49 / any 1122（命令确认）。

## 修复判据

回归测试 `tests/checks/hunt-doc-fixes.contract.test.ts`（含 BUG-351）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-351' tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "BUG-351 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-351' tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  },
  "mistakeClass": "stale-doc-counts",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
