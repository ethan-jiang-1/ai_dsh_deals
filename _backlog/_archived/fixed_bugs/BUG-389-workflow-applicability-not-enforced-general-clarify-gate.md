---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-389：wf-general-clarify-gate applicableArchetypes 只有 general-fallback 却被 04/05/06a 挂成默认，verify 不校验

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane L：读 workflow.json 的 applicableArchetypes 与默认挂接，对照 verify 无 applicability 校验

## 症状

`wf-general-clarify-gate` 的 `applicableArchetypes` 只有 `general-fallback`，却被 04/05/06a 挂成默认流程；`verify` 不校验 applicability。

## 分诊与授权

- 严重级：P2 — 通用澄清流程被挂到不适用单型（工作流适用性校验缺口）。
- 表面 / 边界：`archetypes/**/workflows.json` 的 applicableArchetypes × `checks/verify.ts` / ② 行为
- DSH 不变量：applicableArchetypes 必须被校验/生效
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

见 lane L report L4（读 `wf-general-clarify-gate/workflow.json` applicableArchetypes 与 04/05/06a 的挂接；verify 无校验）。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

verify 校验 workflow slot applicableArchetypes；general-clarify-gate 补 04/05/06a。

## 修复判据

回归测试 `tests/checks/gate-hardening.contract.test.ts`（含 BUG-389）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-389' tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-389 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-389' tests/checks/gate-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  },
  "mistakeClass": "workflow-applicability-unchecked",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
