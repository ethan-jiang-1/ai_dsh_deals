---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-405：删除自定义 MCP 不清 probeStates：同名重加显示旧探测通过 N 工具，在途 probe 还会写回已删 server

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：删除+同名重加，probeStates 残留；延迟 probe 完成写回已删 server

## 症状

删除自定义 MCP 不清 `probeStates`：同名重加仍显示上次「探测通过 N 工具」；在途 probe 完成后还会写回已删除 server（`:1581-1590`、`:1860-1901`）。

## 分诊与授权

- 严重级：P2 — 陈旧探测结果/在途写回（假探测结果）。
- 表面 / 边界：`client/connector-model.ts` probeStates / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-6。
