---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-488：浅色「今日先盯」warn 卡金额对比度 2.15:1（f59e0b on white 12px）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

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

## 根因（已证）

`styles.ts:855-856` 把 --dbt-warn(#f59e0b) 直接当文字色，卡底是 7% warn 混白；`deal-board-view.ts:571` 渲染该 metric。`probes/e2e/runner.ts:185-193` 对比度选择器清单无此元素。

## 去重

无同题。


## 修法

`styles.ts` 亮色 `.dbt-v8-urgent-card.is-warn .dbt-v8-urgent-meta` 用 #b45309（实测 5.02:1），`[data-theme="dark"]` 用 `--dsw-alias-state-warn-label`（5.62:1）；`runner.ts` 的对比度清单加 `.dbt-v8-urgent-meta` 并新增亮色审计。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-ui-control-and-rendering｜处置：L1 类修——主题各自的 warn 文本色过 WCAG 4.5，门禁同时审计亮/暗。

## 修复判据

亮色 warn 金额 5.02:1、暗色 5.62:1；US-V8-02 light/dark 审计含 .dbt-v8-urgent-meta 且 low=0；原 danger 文本仍 4.5。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：真 Chrome contrast：light 49 checked below 0（warn 5.02:1），dark 49 checked below 0（5.62:1）；US-V8-02 PASS（含新增 light/dark warn 审计）；W4 client 30/30。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/styles.ts",
    "probes/e2e/runner.ts",
    "tests/client/w4-client-contract-hardening.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/deals-hunt-adversarial-ux/contrast.ts",
    "exit": 1,
    "output": "旧 light checked 49; below 4.5: 1 → 2.15 .dbt-v8-urgent-meta fg=rgb(245,158,11) bg=rgb(255,255,255) \"¥900万\""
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
  "premiseFalsified": "原前提假设 warn 卡金额可用 --dbt-warn 直接当文字色；实测亮色仅 2.15:1，第一次改 token 仍 2.79:1（<4.5），已改为亮色 #b45309 / 暗色 warn label 并补真对比度门。"
}
```
