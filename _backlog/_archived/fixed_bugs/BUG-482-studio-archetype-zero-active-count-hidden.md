---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-482：Tab 3 五类 0 单原型卡不显示在跑单数（archNoActiveDeals 定义未用）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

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

## 根因（已证）

`archetype-hub-view.ts:744-745` 条件 `activeCount > 0`；`archNoActiveDeals` 未使用。

## 去重

无同题（BUG-233 是文档 6/7 类计数，无关）。


## 修法

`archetype-hub-view.ts` 的 activeCount 分支改为始终渲染 Badge：>0 用 brand + 「在跑 N 单」，0 用 muted + `t('archNoActiveDeals')`。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-ui-control-and-rendering｜处置：L1 类修——0 单与在跑单共用同一 badge 渲染路径。

## 修复判据

trade-epc / recurring-saas / time-material / composite / general-fallback 五张 0 单卡都显示「暂无在跑」；有单的 fixed-delivery/milestone-mfg 仍显示在跑数。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：482 knownBug 转普通 test 通过；W4 client 套件 30/30。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "tests/client/e2e-hunt-known-bugs.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/e2e-hunt-known-bugs.client.test.ts",
    "exit": 1,
    "output": "旧 BUG-482 zero-active archetype card trade-epc is missing the 暂无在跑 badge"
  },
  "green": {
    "command": "node --test tests/client/e2e-hunt-known-bugs.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/e2e-hunt-known-bugs.client.test.ts"
  },
  "mistakeClass": "client-ui-control-and-rendering",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 0 单原型卡不显示在跑 badge 也足够；实测 5 张 0 单卡无「暂无在跑」，已把 archNoActiveDeals 用于 0 单 badge。"
}
```
