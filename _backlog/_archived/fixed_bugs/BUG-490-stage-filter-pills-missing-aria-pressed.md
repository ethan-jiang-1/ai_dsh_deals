---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-490：阶段筛选药丸无 aria-pressed，当前态只用 class 表达

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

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

## 根因（已证）

`deal-board-view.ts:651-663` 的筛选/阶段药丸未写 aria-pressed。

## 去重

无同题。


## 修法

`deal-board-view.ts` 的 all 与 stages 药丸都加 `aria-pressed: stageFilter === ...`，与 view toggle 的 aria-pressed 语义一致。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-ui-control-and-rendering｜处置：L1 类修——所有工具栏筛选按钮暴露可访问选中态。

## 修复判据

DealBoardHome 渲染的所有 .dbt-v8-pill 都有 boolean aria-pressed；恰好一个为 true；点击切换后 selected 随之变化。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：W4 client 套件 30/30；真 Chrome aria 探针 EN pill aria-pressed true/false 正确。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-board-view.ts",
    "tests/client/w4-client-contract-hardening.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/deals-hunt-adversarial-ux/probe.ts aria",
    "exit": 1,
    "output": "旧 EN 首页活动 All 药丸 aria-pressed/selected/current 皆 null，只有 dbt-v8-pill is-active"
  },
  "green": {
    "command": "node --test tests/client/w4-client-contract-hardening.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/w4-client-contract-hardening.client.test.ts"
  },
  "mistakeClass": "client-ui-control-and-rendering",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设阶段筛选药丸的 is-active class 足以表达选中；实测 All 药丸 aria-pressed/selected/current 全 null，已给全部筛选药丸加 aria-pressed。"
}
```
