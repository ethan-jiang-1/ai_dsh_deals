---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-418：companion kernel breakdown key 改名+硬编码中文 label，EN 画布显示中文且按内置 key 查表失配

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane M：companion 与 builtin breakdown key/label 对拍（diff-base.ts）

## 症状

companion kernel 的 breakdown key 改名（bomExVat/bomCost 等 5 个）并自带中文 label（`:254-260`）；client `deal-canvas-view.ts:636` 的 `item.label ?? t(key)` → EN 界面中文、按内置 key 查表失配。

## 分诊与授权

- 严重级：P2 — EN 界面中文 + 成本构成条 key 失配。
- 表面 / 边界：`companion/src/index.ts` breakdown × `client/deal-canvas-view.ts:636` / ② 行为（双语投影）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

`node /tmp/bughunt-r5/lane-m/diff-base.ts`（key 数组比对）
