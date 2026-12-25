---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-401：deals_health / deals_quote presentationMeta 的 quarter 恒为 ''（overview 是真实季度）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane J：对比 snapshot.quarter、overview meta.quarter、health/quote meta.quarter

## 症状

`deals_health` / `deals_quote` presentationMeta 的 `quarter` 恒 `''`（`presentation-meta.ts:302,355`），而 `buildOverviewMeta.quarter` 是真实 quarter、`ledgerSignature` 内部用 quarterForSignature 得到正确 quarter。客户端只在 meta.quarter truthy 时显示季度徽标/加 query → 健康/报价卡没有季度徽标（既有代码，非 V7.2 新回归）。

## 分诊与授权

- 严重级：P2（低价值旧代码）— 字段不一致、UI 徽标缺失。
- 表面 / 边界：`tools/presentation-meta.ts` health/quote meta.quarter / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane J report J10（`probe-audit-meta.ts` / `probe-preview-layer1.ts` 输出：snapshot.quarter 2026Q4，health/quote meta.quarter ''）。
