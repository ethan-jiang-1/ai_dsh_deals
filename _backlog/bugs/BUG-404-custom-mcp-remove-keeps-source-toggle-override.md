---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-404：removeCustomMcpLive 不清 sourceToggleOverrides：同名重加沿用旧关闭态，connected 但 enabledForTurn=false

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：删 server → 同名重加，enabledForTurn 沿用旧 toggle 关闭态（BUG-283 相邻）

## 症状

`removeCustomMcpLive` 不清 `sourceToggleOverrides`，同名重加（DSH 行 id 固定 `mcp-server-<name>`）沿用旧「本次提问」关闭态 → connected 但 `enabledForTurn=false`（`:1860-1901`；BUG-283 相邻变体）。

## 分诊与授权

- 严重级：P2 — 重新添加同名 server 后默认不在本次提问来源（旧开关残留）。
- 表面 / 边界：`client/connector-model.ts` removeCustomMcpLive / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-5。
