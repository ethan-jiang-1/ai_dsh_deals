---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-399：deals_archetypes action=workflow 的 render 只标题+计数，丢掉 value 的 steps/summary

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane J：对比 value 与 render，summary/steps 未进入文本

## 症状

`deals_archetypes action=workflow` 的 render 只输出标题+计数，丢掉 value 的 `steps` / `summary`（模型看不到流程详情）。

## 分诊与授权

- 严重级：P2 — 模型可见 render 有损投影。
- 表面 / 边界：`tools/render.ts` / ② 行为
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

见 lane J report J8。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

deals_archetypes workflow render 补 summary/stage/executor/readonlyGuarantee/steps。

## 修复判据

回归测试 `tests/tools/deal-analyze.tooling.test.ts`（含 BUG-399）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-399' tests/tools/deal-analyze.tooling.test.ts",
    "exit": 1,
    "output": "BUG-399 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-399' tests/tools/deal-analyze.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/deal-analyze.tooling.test.ts"
  },
  "mistakeClass": "archetypes-workflow-render-drops-steps",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
