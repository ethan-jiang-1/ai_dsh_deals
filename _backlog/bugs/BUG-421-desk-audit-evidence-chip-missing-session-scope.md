---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-421：desk audit evidence chip 未带 scope=session：snapshot 优先查表可把 verified:false 洗成 snapshot 的 verified:true

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane K：audit-only 卷宗点 chip 时 InlineEvidenceViewer scope prop undefined（toolview 明确 scope session）；未端到端调 route

## 症状

desk audit evidence chip 的 `InlineEvidenceViewer` 未带 `scope=session`（`session-desk-view.ts:886-889` 只在有 activeCanvas 时传）；audit-only 卷宗（无同 dealId canvas）点 chip → host 路由 snapshot 优先（`host/index.ts:518-529`），workflow chip 是 rememberSessionEvidence 的 session 证据、evidenceId 不含 verified → 可把 verified:false 洗成 snapshot 的 verified:true + highlight（BUG-201 类）。`toolview.ts:511-527` 同 chip 明确 scope:'session'。复现：`node /tmp/bughunt-r5/lane-k/repro-k8-desk-audit-evidence-scope.ts`（scope prop undefined）。未端到端造碰撞调 route。

## 分诊与授权

- 严重级：P2（候选 P1，未端到端证明）— 证据 verified 状态可能被 snapshot-first 查表洗白。
- 表面 / 边界：`client/session-desk-view.ts` InlineEvidenceViewer scope / ② 行为（证据路由）
- DSH 不变量：verified:false 不得被洗成 true（BUG-201 失败类）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

`node /tmp/bughunt-r5/lane-k/repro-k8-desk-audit-evidence-scope.ts`（audit has dealId DEAL-EPC-204、dealsCanvas entries 0、scope prop undefined）。
