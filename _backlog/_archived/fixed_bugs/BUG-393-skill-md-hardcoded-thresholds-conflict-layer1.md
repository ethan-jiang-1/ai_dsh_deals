---
status: 已修
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-393：SKILL.md 硬编码阈值（>60天 / ≥15%）与 Layer 1 改后的动态 appendix 冲突

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane L：SKILL.md 静态阈值 vs Layer1 改后的 appendix（billingAlertDays=120）

## 症状

`SKILL.md` 硬编码阈值（04「>60 天」、01「≥15%」）与 Layer 1 改后的动态 appendix 冲突（content 同时含 >60天 和 billingAlertDays=120）。

## 分诊与授权

- 严重级：P2 — Skill 内容与生效阈值矛盾（模型见两套数字）。
- 表面 / 边界：`archetypes/**/SKILL.md` × Layer1 动态 appendix / ④ 文档
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

见 lane L report L8。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

01/04 SKILL.md 阈值改引用当前生效值，去硬编码。

## 修复判据

回归测试 `tests/tools/archetype-tools-and-skills.tooling.test.ts`（含 BUG-393）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-393' tests/tools/archetype-tools-and-skills.tooling.test.ts",
    "exit": 1,
    "output": "BUG-393 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-393' tests/tools/archetype-tools-and-skills.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/archetype-tools-and-skills.tooling.test.ts"
  },
  "mistakeClass": "skill-hardcoded-threshold-drift",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
