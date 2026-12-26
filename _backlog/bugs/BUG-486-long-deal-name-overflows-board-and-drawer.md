---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-486：超长单名把单卡与抽屉横向撑爆（标题 2532px / drawer 2550 vs 680）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

临时 fixture 把 OPP-1101 商机名称改 227 字符无断点 ASCII，实测 card scrollWidth 1898、drawer scrollWidth 2550 vs clientWidth 680

## 症状

超长单名把单卡与抽屉横向撑爆：临时 fixture 把 OPP-1101 商机名称改成 227 字符（汉字 + 6 段无断点 ASCII）后，`.dbt-v8-card-name` scrollWidth=clientWidth=1898、right=2274.8（vw 1440）；打开抽屉 `drawer.scrollWidth 2550` vs `clientWidth 680`，`.dbt-v8-drawer-title` scrollWidth 2532 / clientWidth 464；原文视图 2550/680。文字冲出卡片/抽屉右缘。320/390 窄屏也可能溢出。

## 复现

```sh
node /tmp/deals-hunt-adversarial-ux/probe.ts longname
# run-longname/shots/longname-drawer.png；数值见上
```

## 预期合同及出处

V9 AC-4「390px 零裁切零溢出」+ V9 视觉质量边界；任意合法长度单名不得造成横向溢出。

## 根因定位

`styles.ts:1048`（.dbt-v8-card-name）、`:1173`（.dbt-v8-drawer-title）无 overflow-wrap:anywhere；`:1171` 只给 wrap 加了 min-width:0。全文无 overflow-wrap。

## 去重

grep 超长名称/overflow-wrap 无同题。
