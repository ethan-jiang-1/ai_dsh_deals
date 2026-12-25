---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-410：host mappingUnit 变 null 后仍保留旧 unitConfirmed/mapping.unit（无依据旧确认）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：host hybrid mappingUnit null 时 hydrate 不清 unitConfirmed

## 症状

host `mappingUnit` 变 null 时 `nextUnit` 分支什么都不写，保留旧 `unitConfirmed` / `mapping.unit`（`:1122-1129`）→ 无依据的旧确认。

## 分诊与授权

- 严重级：P2 — 旧确认残留在 host 已无单位时。
- 表面 / 边界：`client/connector-model.ts` hydrateFromHostSnapshot / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-11。
