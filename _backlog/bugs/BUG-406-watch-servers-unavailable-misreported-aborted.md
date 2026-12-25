---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-406：watchServers 正常返回 {available:false} 被当成 connectors stream aborted error

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：watchServers 返回 available:false，观察 rpcStatus=error + abort 文案

## 症状

`watchServers` 正常返回 `{available:false}` 被 finally 造出 `error:"connectors stream aborted"`（`:1430` + `:1518-1524`），而不是 `unavailable`。

## 分诊与授权

- 严重级：P2 — 正常「不可用」被误报成 error（错误状态精度）。
- 表面 / 边界：`client/connector-model.ts` watchServers / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-7（`probes1.ts` I7）。
