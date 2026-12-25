---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-412：snapshot 出错或 hybridSources 消失后仍保留旧 hybridSources 摘要

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：host snapshot 变无 hybridSources / 出错后 state.hybridSources 仍为旧值

## 症状

snapshot 出错 / `hybridSources` 消失后保留旧 `hybridSources` 摘要（`:1106-1108` 直接 return）；客户端无 UI 消费者，仅状态面旧值。

## 分诊与授权

- 严重级：P2 — 状态旧值残留。
- 表面 / 边界：`client/connector-model.ts` hydrateFromHostSnapshot / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-13。
