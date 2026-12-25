---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-420：desk 的 openView('chat') 永远 no-op：DSH chat view 无 accepts 直接 return，草稿写了但不切换视图

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane K：按 DSH openView 的 accepts 检查语义模拟 openView('chat')，activated=[]；desk 的 send-to-chat 按钮复用同一函数

## 症状

`session-desk-view.ts:103` 的 `props.openView('chat')` 只传一个参；DSH `openView` 是 `(view, focus)`，且 `definition?.accepts?.includes(focus.kind) !== true` 就 return——内置 chat view Definition 无 `accepts`（`chat-snapshot-builder.ts:1234-1238`）。所以「切到 chat」永远 no-op：draft 写了但视图不切。V7.2 新增的 desk-audit-ask-missing / desk-audit-hold-floor 两个按钮复用同一函数（旧 quote/deal/collection 按钮也早就有）。复现：`node /tmp/bughunt-r5/lane-k/repro-k7-openview-chat-noop.ts` → activated=[]。

## 分诊与授权

- 严重级：P2 — 旧病新按钮：写草稿后不切视图（用户点击「回对话」无反应）。
- 表面 / 边界：`client/session-desk-view.ts:103` openView 调用 / ② 行为
- DSH 不变量：DSH API 参数签名
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定（按 DSH 0.3.0-rc.4 源码语义模拟）— `node /tmp/bughunt-r5/lane-k/repro-k7-openview-chat-noop.ts`
