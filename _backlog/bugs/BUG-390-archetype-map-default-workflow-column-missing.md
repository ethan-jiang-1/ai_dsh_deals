---
status: 排查中
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-390：archetypes/MAP.md 默认工作流列漏 04/05/06a 的 4 条实际挂接

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane L：MAP.md 默认工作流列 vs registry/workflows.json 实际挂接

## 症状

`archetypes/MAP.md` 的默认工作流列漏 04/05/06a 的 4 条实际挂接（低置信，文档对拍）。

## 分诊与授权

- 严重级：P2 — 文档数据漂移。
- 表面 / 边界：`archetypes/MAP.md` / ④ 文档
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

对照 `MAP.md` 默认工作流列与 `registry.json` / 各 `workflows.json` 的实际挂接（lane L report L5）。
