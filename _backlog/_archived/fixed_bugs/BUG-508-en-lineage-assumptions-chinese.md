---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-508：EN 已读资料 Calculation assumptions 整段中文（季度/阶段概率/口径日期）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

EN → ledger-dock → config-hub-tab-lineage：标题英文但 assumptions 全中文

## 症状

EN「已读资料」的 Calculation assumptions 整段中文：标题英文，内容却是 `季度：2026Q4；已签按签约日在本季的合同统计。… 阶段概率 … 口径日期 …`。EN 界面大量引擎假设文字未本地化。

## 复现

```sh
# manual-en-20261226170609/findings.json → en-hub-lineage
# 打开 EN → .dbt-ledger-dock-trigger → config-hub-tab-lineage
# 截屏 evidence/en-hub-lineage.png
```

## 预期合同及出处

V9 AC-7 EN 零中文（US-V8-11 charter 智能手机覆盖 ConfigHub Laneage）。

## 根因（已证）

`customization-view.ts:170` 直接渲染 `snapshot.overview.assumptions`（`overview.ts:506` 生成中文），无 EN 分支。

## 去重

无同题归档卡。


## 修法

`customization-view.ts` 增 `localizeAssumptions`：对 overview/health/quotes 的 16 条已知中文假设句式做正则解析并输出 EN（阶段名走 `v8.oppStageText.*`）；`isEn` 提前定义并用于 LineageCardView。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-i18n-and-boss-jargon｜处置：L1 类修——引擎假设文本在 EN 显示层完整翻译，不用中文硬塞英文标题。

## 修复判据

EN Lineage 含 Quarter: 2026Q4 / Stage probabilities (bps): Lead=1000 / Basis date: 2026-12-18；不再含 季度：/高置信在途：/不含税收入 =/底线毛利率。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：W4 client 30/30；EN Lineage 实际渲染所有 3 组 16 条假设均为英文；审查 probe 通过。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "tests/client/w4-client-contract-hardening.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/w4-client-contract-hardening.client.test.ts",
    "exit": 1,
    "output": "旧 EN Lineage assumptions 全中文（季度：2026Q4；… 高置信在途：… 口径日期：…）"
  },
  "green": {
    "command": "node --test tests/client/w4-client-contract-hardening.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/w4-client-contract-hardening.client.test.ts"
  },
  "mistakeClass": "client-i18n-and-boss-jargon",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 Lineage 的 Calculation assumptions 是数据无需本地化；实测 EN 整段中文（季度/阶段概率/口径日期），已按当前三种 assumptions 句式全部翻译成英文。"
}
```
