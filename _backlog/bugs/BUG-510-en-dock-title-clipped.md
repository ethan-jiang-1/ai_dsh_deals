---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-510：EN 左栏唯一入口「Data & Rules」被裁成「Data & R…」（73px vs 62px）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

EN 实测 .dbt-ledger-dock-title scrollWidth 73 / clientWidth 62，clipped true

## 症状

EN 左栏唯一入口标题被裁成「Data & R…」：`.dbt-ledger-dock-title` scrollWidth 73 / clientWidth 62（clipped=true, text-overflow ellipsis）。EN 文案 `Data & Rules`，但左栏只有 62px。用户唯一进入配置的入口名读不完整。

## 复现

```sh
# manual-en-20261226170734/findings.json → en-dock-label-metrics:
# {"text":"Data & Rules","scrollWidth":73,"clientWidth":62,"clipped":true,...}
# 截屏 evidence/en-dock-label.png
```

## 预期合同及出处

V9 AC-4「390px 零裁切」与全站唯一「资料与规程」入口（AC-5）：EN 应有可读完整标题。

## 根因定位

`locales.ts:889` `dockOpenStudio='Data & Rules'`，`styles.ts:2209` nowrap ellipsis 宽度不足。

## 去重

无同题归档卡。
