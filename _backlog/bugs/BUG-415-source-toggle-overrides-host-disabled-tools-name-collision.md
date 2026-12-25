---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-415：停用 bundle 经 sourceToggleOverrides 仍 enabledForTurn=true；mapRemoteServerRows 同名行 tools 串

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：host 停用 bundle 后 toggle override 仍 true；同名 remote server 行复用同一 tools 数组

## 症状

`sourceToggleOverrides` 允许「host 停用 bundle 但 enabledForTurn 仍 true」；`mapRemoteServerRows` 同名行 tools 串（`:1378-1381`、`:1394-1424`）。

## 分诊与授权

- 严重级：P2 — host 已停用仍被当本次来源；同名 MCP 行共享 tools。
- 表面 / 边界：`client/connector-model.ts` / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-16。
