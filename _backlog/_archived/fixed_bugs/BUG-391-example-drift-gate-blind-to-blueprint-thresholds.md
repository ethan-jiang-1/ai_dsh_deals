---
status: 已修
severity: P2
opened: 2026-12-25
source: gate
---

# BUG-391：样例零漂移校验对 blueprint 阈值漂移失明（样例内联阈值压过蓝图，verify 仍绿）

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane L：改 trade floor/target 600/1200→100/200，样例回归同款调用仍绿；删掉样例阈值后才变

## 症状

样例零漂移校验对 blueprint 阈值漂移失明：样例内联阈值 + verify 用 `respectInputThresholds:false`。把 trade floor/target 600/1200→100/200，verify 同款调用仍 `不能接=expected` 通过；删掉样例内联阈值才变 `有条件接`。

## 分诊与授权

- 严重级：P2 — 样例回归门禁对蓝图阈值改动假绿（样例内联阈值盖掉 blueprint）。
- 表面 / 边界：`checks/verify.ts` / `tests/engine/archetype-blueprints.contract.test.ts` 的样例回归 / ② 行为（门禁）
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

`node /tmp/bughunt-r5/lane-l/check-example-thresholds.ts` / `check-examples.ts`


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

verify 逐层比对样例内联阈值与蓝图 defaultThresholds，漂移即失败。

## 修复判据

回归测试 `tests/checks/gate-hardening.contract.test.ts`（含 BUG-391）通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/engine/workflow-audit-core.ts",
    "tools/workflow-cli.ts",
    "checks/verify.ts",
    "tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "tests/engine/workflow-gate-core.contract.test.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-391' tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-391 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-391' tests/checks/gate-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  },
  "mistakeClass": "example-inline-thresholds-shadow-blueprint",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
