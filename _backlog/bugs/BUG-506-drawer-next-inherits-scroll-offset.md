---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-506：「下一单」继承上一单滚动偏移：scrollTop 165 → 新单落到底部 32

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

抽屉 1440×700 scrollTop 165 点 v8-drawer-next → 岚山港 scrollTop 32（新单最大值）

## 症状

「下一单」继承上一单的滚动偏移：1440×700 抽屉滚到 scrollTop 165 后点 `v8-drawer-next` → 标题切到岚山港设备数字孪生，scrollTop 变成 32（新单 scrollHeight 654 / clientHeight 622 的最大值，即直接落在底部），而不是新单顶部。

## 复现

```sh
# /tmp/deals-hunt-e2e-browser/runs/manual-zh-20261226170050/findings.json
# scroll-flip-700: beforeFlip 165 → afterFlip {title:"岚山港设备数字孪生", scrollTop:32}
```

## 预期合同及出处

切换单子时 drawer 应回到顶部（新单上下文从头阅读）。

## 根因定位

`deal-brief-drawer.ts:362-370` 的 deal.id 重置 effect 不重置 scrollTop。

## 去重

无同题归档卡。
