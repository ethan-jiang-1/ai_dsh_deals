---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-409：hydrateFromHostSnapshot 用 host mappingUnit 覆盖老板刚确认的 unitConfirmed/mapping.unit

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane I：confirmUnit('yuan') 后 host hybrid 变化 → 单位回 wan

## 症状

`hydrateFromHostSnapshot` 用 host 的 `mappingUnit` 覆盖老板刚确认的 `unitConfirmed` / `mapping.unit`（`:1122-1129`）：`confirmUnit('yuan')` 后 host hybrid 变化 → 变回 wan。

## 分诊与授权

- 严重级：P2 — 用户确认的单位被 host 快照重置（与 BUG-282 相邻）。
- 表面 / 边界：`client/connector-model.ts` hydrateFromHostSnapshot / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane I report I-10。
