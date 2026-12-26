---
status: 排查中
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-483：决策研判称三条达线路径，但主演示单 Path C 仍低于底线（1127<1200）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

probe-path-c：price 1800✓ / effort 1287✓ / terms 1127✗ reachesFloor=false，标题仍写三条达线谈判路径对比

## 症状

「三条达线谈判路径对比」在主演示单（quoteId BJ-2026-1201，floor 1200bps）实际只有 2 条达线：Path price 1800 ✓、Path effort 1287 ✓、Path terms 1127 ✗（verdict 不能接、reachesFloor false，badge「仍低于底线」）。Path C 只把条款改善到「首付≥35%、质保≤2y、垫资≤90d」（cockpit-seams.ts:951-956），选不出能到 floor 的条款组合；标题仍写「三条达线谈判路径对比」。

## 复现

```sh
node /tmp/deals-hunt-client-ui/probe-path-c.mts   # paths 的 reachesFloor: price true, effort true, terms false; marginBps 1127 < 1200
```

## 预期合同及出处

V9 issue:20/AC-6:73「三条达线谈判路径对比」；「方案 C · 仅改条款」应选能达线的条款组合，或不要宣称三条都达线。不得展示一条明明未达线的「达线路径」。

## 根因定位

`cockpit-seams.ts:951-956` Path C 只做固定 35%/2y/90d 改善，`:974` reachesFloor；`session-desk-view.ts:742` 标题。

## 去重

无同题归档卡。
