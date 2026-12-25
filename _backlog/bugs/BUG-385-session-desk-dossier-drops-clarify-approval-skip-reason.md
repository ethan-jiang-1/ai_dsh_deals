---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-385：deals-session-desk 联审卷宗丢掉 clarifyQuestions / humanApprovalPrompt / skipped skipReason（toolview 有）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane K：同一 audit meta 分喂 toolview 与 desk dossier，desk 文本缺 clarifyQuestions/humanApprovalPrompt/skipReason

## 症状

deals-session-desk 的联审卷宗丢信息：`clarifyQuestions` / `humanApprovalPrompt` / skipped step 的 `skipReason` 在 desk dossier 完全不渲染（同一 meta 的 toolview 都渲染）。复现：`node /tmp/bughunt-r5/lane-k/repro-k5-dossier-drops-clarify.ts`。

## 分诊与授权

- 严重级：P2 — 卷宗视图丢行动信息（澄清问题/人工批准提示/跳过原因）。
- 表面 / 边界：`client/session-desk-view.ts` 的 audit dossier 渲染 / ② 行为（投影丢字段）
- DSH 不变量：同一 meta 两出口同字段
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-k/repro-k5-dossier-drops-clarify.ts`
