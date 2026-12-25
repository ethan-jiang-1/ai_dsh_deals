---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-407：DSH state:failed 的 error 原因被丢弃，UI 还把 failed 显示成停用

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：mapRemoteServerRows 丢 state failed 的 error 字段，config-bay 显示停用

## 症状

DSH `state:'failed'` 的 `error` 原因被丢弃（`RemoteServerRowLike` 无 error 字段，`:230-239`、`:1400-1407`），UI 还把它显示成「停用」（`config-bay-view.ts:338`）。

## 分诊与授权

- 严重级：P2 — 失败原因不可见、状态文案错（failed 显示停用）。
- 表面 / 边界：`client/connector-model.ts` mapRemoteServerRows × `config-bay-view.ts` / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-8。
