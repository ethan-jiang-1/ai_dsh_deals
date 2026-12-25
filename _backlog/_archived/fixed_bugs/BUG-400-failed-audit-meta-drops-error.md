---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-400：失败 audit 的 WorkflowAuditMeta 丢 error，dealsAudit 只剩空卡

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane J：ok:false 的 audit 结果 fold 后 meta 无 error 字段

## 症状

失败 audit 的 meta 丢 `error`（dealsAudit 空卡）：ok:false 的 workflow 结果仍产出可 fold 的 meta，但不带错误原因，卷宗只剩空卡。

## 分诊与授权

- 严重级：P2 — 失败态丢原因（dealsAudit/卷宗无法诊断）。
- 表面 / 边界：`tools/workflow-runner.ts` buildWorkflowAuditMeta / `engine/workflow-audit-core.ts` fold / ② 行为
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

见 lane J report J9。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

失败 audit presentationMeta/normalize/desk 卷宗保留 error。

## 修复判据

回归测试 `tests/tools/deal-analyze.tooling.test.ts`（含 BUG-400）通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "packages/dsh-deals-companion-template/src/index.ts",
    "tests/client/session-desk.client.test.ts",
    "tests/client/archetype-studio.client.test.ts",
    "tests/client/deal-canvas.client.test.ts",
    "tests/tools/deal-analyze.tooling.test.ts",
    "tests/engine/phase2-audit-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-400' tests/tools/deal-analyze.tooling.test.ts",
    "exit": 1,
    "output": "BUG-400 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-400' tests/tools/deal-analyze.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/deal-analyze.tooling.test.ts"
  },
  "mistakeClass": "failed-audit-meta-drops-error",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
