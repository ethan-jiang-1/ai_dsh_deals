---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-490：阶段筛选药丸无 aria-pressed，当前态只用 class 表达

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

## 抓法

EN 首页活动 All 药丸 aria-pressed/selected/current 皆 null；同 toolbar 视图切换有 aria-pressed

## 症状

阶段筛选药丸的当前态只用 class 表达，无 `aria-pressed` / `aria-selected` / `aria-current`：EN 首页活动「All」药丸三个属性均 null（仅 `dbt-v8-pill is-active`）；同一 toolbar 的视图切换按钮却有 `aria-pressed`（deal-board-view.ts:677/684），语义不一致，读屏用户不知道当前筛选。

## 复现

```sh
node /tmp/deals-hunt-adversarial-ux/probe.ts aria
```

## 预期合同及出处

同一 toolbar 一致的可访问选中状态语义；筛选药丸应带 aria-pressed（或 aria-current）。

## 根因定位

`deal-board-view.ts:651-663` 的筛选/阶段药丸未写 aria-pressed。

## 去重

无同题。
