---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-411：lastHybridKey 用 JSON.stringify 键序敏感（BUG-270 模式）：同值重排键序重触发 hydrate 覆盖确认态

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：同值不同键序的 hybridSources → hydrate 再次触发并覆盖 unitConfirmed

## 症状

`lastHybridKey = JSON.stringify(hs)` 键序敏感（`:1109-1111`，正是 `code-invariants.ts:34` 禁止的 BUG-270 模式）：同值重排键序重触发 hydrate → 再次覆盖确认态。

## 分诊与授权

- 严重级：P2 — 同值重排键序被当变化，重触发 hydrate 副作用。
- 表面 / 边界：`client/connector-model.ts` lastHybridKey / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-12。
