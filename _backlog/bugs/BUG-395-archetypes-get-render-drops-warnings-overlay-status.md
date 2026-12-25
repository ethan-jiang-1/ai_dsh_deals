---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-395：deals_archetypes get 的 render 丢掉 value 的 warnings/overlayStatus（list 有 get 无）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane J：同一次 load 的 list vs get render 对比，get 文本缺 warnings/overlayStatus

## 症状

`deals_archetypes action=get` 的 render 丢掉 value 里已有的 `warnings` / `overlayStatus`（`action=list` 有，get 没有）——模型只看到 get 文本时不知道自定阈值/覆盖有问题。

## 分诊与授权

- 严重级：P2 — 模型可见 render 丢字段（list/get 不一致）。
- 表面 / 边界：`tools/render.ts` deals_archetypes get / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane J report J4（`deals_archetypes` get vs list render 对比）。
