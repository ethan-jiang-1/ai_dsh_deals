---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-414：toggleSourceForTurn 只拦 missing，可给 disconnected 官方源置 enabledForTurn=true

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：disconnected 官方源走 toggleSourceForTurn 后 enabledForTurn=true

## 症状

`toggleSourceForTurn` 只拦 missing，可给 disconnected 官方源置 `enabledForTurn=true`（`:2051`）；菜单外路径，`activeExtraSources` 仍按 phase 过滤。

## 分诊与授权

- 严重级：P2 — 可开关限制之外仍能写 enabledForTurn（状态不一致）。
- 表面 / 边界：`client/connector-model.ts` toggleSourceForTurn / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-15。
