---
status: 排查中
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-482：Tab 3 五类 0 单原型卡不显示在跑单数（archNoActiveDeals 定义未用）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

probe-archetype SSR：仅 fixed-delivery 8 单 / milestone-mfg 2 单有 badge；其余 5 类 0 单无任何在跑标记

## 症状

Tab 3 七类原型卡有 5 张不显示「在跑单数」：`archetype-hub-view.ts:744-745` 只有 activeCount > 0 才渲染 badge；0 单时完全不渲染（`archNoActiveDeals` 在 locales 定义了 zh/en 却全仓未用）。实测只有 fixed-delivery「在跑 8 单」与 milestone-mfg「在跑 2 单」有；trade-epc / recurring-saas / time-material / composite / general-fallback（0 单）没有任何在跑标记。

## 复现

```sh
node /tmp/deals-hunt-client-ui/probe-archetype.mts | tail -8
# fixed-delivery => 01 fixed-delivery 在跑 8 单 ...
# trade-epc => 02 trade-epc ... (无意中在跑单数)
# milestone-mfg => ... 在跑 2 单
```

## 预期合同及出处

V9 issue:42「7 类卡显性标 01 + fixed-delivery + 在跑单数」；0 单应显「暂无在跑」而不是缺 badge。

## 根因定位

`archetype-hub-view.ts:744-745` 条件 `activeCount > 0`；`archNoActiveDeals` 未使用。

## 去重

无同题（BUG-233 是文档 6/7 类计数，无关）。
