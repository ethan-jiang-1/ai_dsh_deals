---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-384：session-desk 在 dealsAudit 投影未到时就 completeViewRequest 消费 focus，之后条目到了也永不聚焦

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane K：先有 viewRequest 后到投影，脚本复现 focus 被提前 consume 后不再聚焦（BUG-202 相邻竞态）

## 症状

`viewRequest` focus 在 `dealsAudit`/`dealsCanvas` 投影尚未到达时就被 `completeViewRequest()` 消费，之后条目到了也永远不聚焦（BUG-202 的相邻竞态：ack-before-target）。复现：`node /tmp/bughunt-r5/lane-k/repro-k4-focus-before-projection.ts`。

## 分诊与授权

- 严重级：P2 — 跨视图直达的 focus 时序竞态，命中失败后不重试。
- 表面 / 边界：`client/session-desk-view.ts` 的 viewRequest focus effect / ② 行为
- DSH 不变量：request 不得在目标存在前被 consume
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-k/repro-k4-focus-before-projection.ts`
