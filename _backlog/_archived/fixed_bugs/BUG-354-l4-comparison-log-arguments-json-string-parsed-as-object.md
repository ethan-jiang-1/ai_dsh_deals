---
status: 已修
severity: P2
opened: 2026-12-25
source: toolchain
---

# BUG-354：L4 对比探针把 v4 tool/call arguments JSON 字符串当对象读，firstTurnArchetypeHit 恒 false

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane H：用真实 DSH v4 日志 shape 调 parseSimpleLogToComparisonRecord，routedArchetypeFirstTurn 为 null；对象 shape 才得到 trade-epc

## 症状

L4 对比探针 `parseSimpleLogToComparisonRecord`（`probes/l4/archetype-comparison-core.ts:214-223`）把 DSH v4 `tool/call.data.arguments`（JSON **字符串**，同仓 `probes/l4/transcript-probe.ts:365` 已强制）当对象读 → 真实日志 `routedArchetypeFirstTurn` 恒 `null` → `firstTurnArchetypeHit` 恒 false。真实 shape 输入得到 null，只有对象 shape 才得到 trade-epc。

## 分诊与授权

- 严重级：P2 — L4 对比指标从真实日志恒为 false（虚假未命中）；`void expectedArchetype` 也没用。
- 表面 / 边界：`probes/l4/archetype-comparison-core.ts` 的日志解析 / ② 行为（探针）
- DSH 不变量：真实日志解析正确
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `/tmp/bughunt-r5/lane-h/repro-h7.ts`：真实 shape（arguments 为 JSON 字符串）→ null；对象 shape → trade-epc。

## 根因（假设 → 已证）

`:214-223` 直接读 `arguments` 对象字段，没有 `JSON.parse` / 类型分支；与 `transcript-probe.ts:365` 的 v4 强制解析不一致。

## 牵出的失败类

日志解析按旧 shape 读 v4 字符串字段（log shape mismatch）｜处置：本轮仅建卡。

## 修法

L4 tool/call arguments JSON 字符串先 JSON.parse，坏 JSON fail-closed。

## 修复判据

回归测试 `tests/probes/l4-archetype-comparison.unit.test.ts`（含 BUG-354）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-354' tests/probes/l4-archetype-comparison.unit.test.ts",
    "exit": 1,
    "output": "BUG-354 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-354' tests/probes/l4-archetype-comparison.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/behavior-eval-archetype-comparison.unit.test.ts"
  },
  "mistakeClass": "log-shape-mismatch",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
