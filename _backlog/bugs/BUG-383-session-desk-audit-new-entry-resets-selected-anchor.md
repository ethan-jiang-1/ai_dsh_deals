---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-383：session-desk 选中 audit 卷宗后新 audit 结果到 head 会把 selectedAnchorId 拉回 quote 页

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane K：有状态 desk 脚本选中 audit 卷宗后注入新 audit 到 head，观察 selectedAnchorId 被 effect 重置回 matter.anchorId

## 症状

session-desk 选中一个 audit 卷宗后，新 audit 结果到 head（`auditEntries[0].callId` 变化）会让 effect 把 `selectedAnchorId` 拉回 `matter.anchorId`（quote 页），用户选择被夺走。复现：`node /tmp/bughunt-r5/lane-k/repro-k3-anchor-reset.ts`。

## 分诊与授权

- 严重级：P2 — 局部状态丢失（用户选中的卷宗被锚点重置）。
- 表面 / 边界：`client/session-desk-view.ts` 的 anchor 选择 effect / ② 行为
- DSH 不变量：用户选择不被后台更新夺走
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-k/repro-k3-anchor-reset.ts`
（见 lane K report / 脚本输出；新 audit 到 head 后 selectedAnchorId 回 matter.anchorId）
