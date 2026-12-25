---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-385：deals-session-desk 联审卷宗丢掉 clarifyQuestions / humanApprovalPrompt / skipped skipReason（toolview 有）

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane K：同一 audit meta 分喂 toolview 与 desk dossier，desk 文本缺 clarifyQuestions/humanApprovalPrompt/skipReason

## 症状

deals-session-desk 的联审卷宗丢信息：`clarifyQuestions` / `humanApprovalPrompt` / skipped step 的 `skipReason` 在 desk dossier 完全不渲染（同一 meta 的 toolview 都渲染）。复现：`node /tmp/bughunt-r5/lane-k/repro-k5-dossier-drops-clarify.ts`。

## 分诊与授权

- 严重级：P2 — 卷宗视图丢行动信息（澄清问题/人工批准提示/跳过原因）。
- 表面 / 边界：`client/session-desk-view.ts` 的 audit dossier 渲染 / ② 行为（投影丢字段）
- DSH 不变量：同一 meta 两出口同字段
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-k/repro-k5-dossier-drops-clarify.ts`


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

desk 卷宗补渲染 clarifyQuestions / humanApprovalPrompt / skipReason。

## 修复判据

回归测试 `tests/client/session-desk.client.test.ts`（含 BUG-385）通过；见 fix-evidence。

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
    "command": "node --test --test-name-pattern='BUG-385' tests/client/session-desk.client.test.ts",
    "exit": 1,
    "output": "BUG-385 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-385' tests/client/session-desk.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-desk.client.test.ts"
  },
  "mistakeClass": "dossier-drops-audit-action-fields",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
