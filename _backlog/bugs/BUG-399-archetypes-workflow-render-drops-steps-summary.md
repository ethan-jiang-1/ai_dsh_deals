---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-399：deals_archetypes action=workflow 的 render 只标题+计数，丢掉 value 的 steps/summary

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane J：对比 value 与 render，summary/steps 未进入文本

## 症状

`deals_archetypes action=workflow` 的 render 只输出标题+计数，丢掉 value 的 `steps` / `summary`（模型看不到流程详情）。

## 分诊与授权

- 严重级：P2 — 模型可见 render 有损投影。
- 表面 / 边界：`tools/render.ts` / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane J report J8。
