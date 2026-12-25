---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-384：session-desk 在 dealsAudit 投影未到时就 completeViewRequest 消费 focus，之后条目到了也永不聚焦

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane K：先有 viewRequest 后到投影，脚本复现 focus 被提前 consume 后不再聚焦（BUG-202 相邻竞态）

## 症状

`viewRequest` focus 在 `dealsAudit`/`dealsCanvas` 投影尚未到达时就被 `completeViewRequest()` 消费，之后条目到了也永远不聚焦（BUG-202 的相邻竞态：ack-before-target）。复现：`node /tmp/bughunt-r5/lane-k/repro-k4-focus-before-projection.ts`。

## 分诊与授权

- 严重级：P2 — 跨视图直达的 focus 时序竞态，命中失败后不重试。
- 表面 / 边界：`client/session-desk-view.ts` 的 viewRequest focus effect / ② 行为
- DSH 不变量：request 不得在目标存在前被 consume
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-k/repro-k4-focus-before-projection.ts`


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

focus effect 等 dealsAudit 投影到后再聚焦+completeViewRequest。

## 修复判据

回归测试 `tests/client/session-desk.client.test.ts`（含 BUG-384）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-384' tests/client/session-desk.client.test.ts",
    "exit": 1,
    "output": "BUG-384 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-384' tests/client/session-desk.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-desk.client.test.ts"
  },
  "mistakeClass": "focus-ack-before-target-projection",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
