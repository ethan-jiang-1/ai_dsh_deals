---
status: 排查中
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-393：SKILL.md 硬编码阈值（>60天 / ≥15%）与 Layer 1 改后的动态 appendix 冲突

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane L：SKILL.md 静态阈值 vs Layer1 改后的 appendix（billingAlertDays=120）

## 症状

`SKILL.md` 硬编码阈值（04「>60 天」、01「≥15%」）与 Layer 1 改后的动态 appendix 冲突（content 同时含 >60天 和 billingAlertDays=120）。

## 分诊与授权

- 严重级：P2 — Skill 内容与生效阈值矛盾（模型见两套数字）。
- 表面 / 边界：`archetypes/**/SKILL.md` × Layer1 动态 appendix / ④ 文档
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane L report L8。
