---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-508：EN 已读资料 Calculation assumptions 整段中文（季度/阶段概率/口径日期）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

EN → ledger-dock → config-hub-tab-lineage：标题英文但 assumptions 全中文

## 症状

EN「已读资料」的 Calculation assumptions 整段中文：标题英文，内容却是 `季度：2026Q4；已签按签约日在本季的合同统计。… 阶段概率 … 口径日期 …`。EN 界面大量引擎假设文字未本地化。

## 复现

```sh
# manual-en-20261226170609/findings.json → en-hub-lineage
# 打开 EN → .dbt-ledger-dock-trigger → config-hub-tab-lineage
# 截屏 evidence/en-hub-lineage.png
```

## 预期合同及出处

V9 AC-7 EN 零中文（US-V8-11 charter 智能手机覆盖 ConfigHub Laneage）。

## 根因定位

`customization-view.ts:170` 直接渲染 `snapshot.overview.assumptions`（`overview.ts:506` 生成中文），无 EN 分支。

## 去重

无同题归档卡。
