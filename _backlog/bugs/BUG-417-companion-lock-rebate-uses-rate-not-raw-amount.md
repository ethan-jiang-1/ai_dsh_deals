---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-417：companion kernel 用 rebateRateBps>0 代替 rawRebate>0：rawRebate=0 仍发 lockRebate danger 并降级

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane M：rawRebate=0 输入 companion 有条件接 [trade.lockRebate] vs builtin 能接

## 症状

companion kernel 用 `rebateRateBps>0` 代替 `rawRebate>0`（`:223`）：`rawRebate=0` 仍发 `trade.lockRebate`（danger）并降级。复现：companion 有条件接 [trade.lockRebate] vs builtin 能接 []。

## 分诊与授权

- 严重级：P2 — 假必谈条款（rawRebate 0 却报锁返点）。
- 表面 / 边界：`companion/src/index.ts` 自定义 kernel / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

`node /tmp/bughunt-r5/lane-m/repro-lockrebate.ts`
