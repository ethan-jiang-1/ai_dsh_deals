---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-421：desk audit evidence chip 未带 scope=session：snapshot 优先查表可把 verified:false 洗成 snapshot 的 verified:true

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane K：audit-only 卷宗点 chip 时 InlineEvidenceViewer scope prop undefined（toolview 明确 scope session）；未端到端调 route

## 症状

desk audit evidence chip 的 `InlineEvidenceViewer` 未带 `scope=session`（`session-desk-view.ts:886-889` 只在有 activeCanvas 时传）；audit-only 卷宗（无同 dealId canvas）点 chip → host 路由 snapshot 优先（`host/index.ts:518-529`），workflow chip 是 rememberSessionEvidence 的 session 证据、evidenceId 不含 verified → 可把 verified:false 洗成 snapshot 的 verified:true + highlight（BUG-201 类）。`toolview.ts:511-527` 同 chip 明确 scope:'session'。复现：`node /tmp/bughunt-r5/lane-k/repro-k8-desk-audit-evidence-scope.ts`（scope prop undefined）。未端到端造碰撞调 route。

## 分诊与授权

- 严重级：P2（候选 P1，未端到端证明）— 证据 verified 状态可能被 snapshot-first 查表洗白。
- 表面 / 边界：`client/session-desk-view.ts` InlineEvidenceViewer scope / ② 行为（证据路由）
- DSH 不变量：verified:false 不得被洗成 true（BUG-201 失败类）
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

`node /tmp/bughunt-r5/lane-k/repro-k8-desk-audit-evidence-scope.ts`（audit has dealId DEAL-EPC-204、dealsCanvas entries 0、scope prop undefined）。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

desk audit evidence chip 恒传 scope:session。

## 修复判据

回归测试 `tests/client/session-desk.client.test.ts`（含 BUG-421）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-421' tests/client/session-desk.client.test.ts",
    "exit": 1,
    "output": "BUG-421 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-421' tests/client/session-desk.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-desk.client.test.ts"
  },
  "mistakeClass": "desk-evidence-chip-missing-session-scope",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
