---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-488：浅色「今日先盯」warn 卡金额对比度 2.15:1（f59e0b on white 12px）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

.dbt-v8-urgent-card.is-warn 的 .dbt-v8-urgent-meta「¥900万」实测 2.15:1，暗色 7.31 通过；对比度选择器清单漏该元素

## 症状

浅色主题「今日先盯 3 件事」warn 卡的金额对比度仅 2.15:1（<4.5）：`.dbt-v8-urgent-card.is-warn` 内 `.dbt-v8-urgent-meta` 的「¥900万」fg rgb(245,158,11) on rgb(255,255,255)（12px/600，正常文本需 4.5）。暗色 7.31 通过。测试对比度清单没列 `.dbt-v8-urgent-meta`，所以漏网。

## 复现

```sh
node /tmp/deals-hunt-adversarial-ux/contrast.ts
# run-contrast/shots/contrast-light.png 第三张琥珀卡
```

## 预期合同及出处

V9 暗色/浅色对比度 ≥4.5（既有 v2-page-e2e 对比度门；BUG-410 同族）。正常文本 4.5:1。

## 根因定位

`styles.ts:855-856` 把 --dbt-warn(#f59e0b) 直接当文字色，卡底是 7% warn 混白；`deal-board-view.ts:571` 渲染该 metric。`probes/e2e/runner.ts:185-193` 对比度选择器清单无此元素。

## 去重

无同题。
