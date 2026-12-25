---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-388：hydrateCompositeSubPackageThresholds 硬编码 respectInputThresholds:true：子包 Layer1 阈值被样例内联阈值压回

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane L：composite 顶层 override 生效、子包 override 被 example 内联阈值盖（top 3000 / child 600）

## 症状

`hydrateCompositeSubPackageThresholds` 硬编码 `respectInputThresholds:true`（`declarative-eval.ts:548`）：顶层 override 生效，但子包 override 被 example 内联阈值压回（top 3000 / child 600）。

## 分诊与授权

- 严重级：P2 — composite 子包 Layer 1 阈值被样例显式阈值盖掉（引擎 API）。
- 表面 / 边界：`engine/declarative-eval.ts` hydrateCompositeSubPackageThresholds / ② 行为
- DSH 不变量：Layer1 阈值在 composite 子包同口径
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane L report L3 / `check-composite-child-threshold.ts`、`check-composite-child-threshold2.ts`（top 3000 / child 600）。
