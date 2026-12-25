---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-392：EN 工作室 ARCH_CLAUSES_EN_SUMMARY 键过期：trade.lockRebate 等 7 个真实 clause id 无 EN 文案显示裸 id

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane L：对照 7 个真实 clause id 与 ARCH_CLAUSES_EN_SUMMARY 的键

## 症状

EN 工作室的 `ARCH_CLAUSES_EN_SUMMARY` 键过期：`trade.lockRebate` 等 7 个真实 clause id 无 EN 文案 → 显示裸 id（lane G 未报）。

## 分诊与授权

- 严重级：P2 — EN 老板视图出现裸技术 id（零黑话/零中文门禁的相邻缺口）。
- 表面 / 边界：`client/locales.ts` / `archetype-hub-view.ts` 的 ARCH_CLAUSES_EN_SUMMARY / ④ 文案
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane L report L7（对照 7 个真实 clause id 与 EN summary 键）。
