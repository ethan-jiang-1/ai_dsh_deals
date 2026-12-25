---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-386：成本构成条把 credit adjuster 当正向 100% 画：percent 合计 1100%，negative adjuster 未按负项处理

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane K：profit + credit adjuster 调 computeCostBreakdownBars，得到 pctSum=1100 positivePct=1000

## 症状

`computeCostBreakdownBars` 把 negative adjuster（credit）显示为正向 100% 条：profit+credit adjuster 时 `pctSum=1100 positivePct=1000`（rev=943,396,226；adjuster:-94,339,623:100）。成本构成条百分比合计 1100%，把返还/抵扣当正成本画。复现：`node /tmp/bughunt-r5/lane-k/repro-k6-costbars-pct.ts`。

## 分诊与授权

- 严重级：P2 — 展示口径错（条百分比超 100%，credit 条画成正向）。
- 表面 / 边界：`client/cockpit-seams.ts` computeCostBreakdownBars / ② 行为
- DSH 不变量：UI 投影与数字同源
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-k/repro-k6-costbars-pct.ts`（profit + credit adjuster 分支 `centsSum=rev pctSum=1100 positivePct=1000`；负 adjuster 条仍 100）
