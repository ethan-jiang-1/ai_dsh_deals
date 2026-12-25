---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-396：deals_archetypes get render 把 enabled:false 的 adjuster/clause 当生效项列出

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane J：enabled:false adjuster/clause 的 get render 输出未标记未生效

## 症状

`deals_archetypes get` 的 render 把 `enabled:false` 的 adjuster/clause 当生效项列出（value 里有 enabled 字段但 render 不筛/不标）。

## 分诊与授权

- 严重级：P2 — 模型可见 render 与生效状态不一致。
- 表面 / 边界：`tools/render.ts` deals_archetypes get / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane J report J5。
