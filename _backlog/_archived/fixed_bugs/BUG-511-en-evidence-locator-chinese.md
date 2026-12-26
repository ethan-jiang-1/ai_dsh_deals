---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-511：EN 证据定位仍为引擎中文「第 N 段 / 第 N 行」（Source note · 第 2 段）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

EN en-original-full：原文 tab 为 Source note · 第 2 段 / Opportunities sheet · 第 2 行

## 症状

EN 证据定位仍为引擎中文：原文 tab 名称 `Source note · 第 2 段`、`Opportunities sheet · 第 2 行` 等；原文 breadcrumb `原始资料/2026-12-12-江北机场-标前沟通.md · 第 2 段`。根因 `evidence.ts:157` 的 locator 是「第 N 行」「第 N 段」硬编码中文（`isXlsx` 还 `工作表「…」第 N 行`）。

## 复现

```sh
# manual-en-20261226170609/findings.json → en-original-full
# body: "Source note · 第 2 段\nOpportunities sheet · 第 2 行..."
```

## 预期合同及出处

V9 AC-7 EN 零中文；US-V8-11 charter 英文态原文定位不应泄漏中文。

## 根因（已证）

`engine/evidence.ts:157` locator 模板 `第 ${record.rowNumber} 行`（xlsx 也）；EN 分支缺失。

## 去重

无同题（EN 相关旧修不覆盖 locator）。


## 修法

`helpers.ts` 增 `localizeEvidenceLocator`（第 N 段→Paragraph N、第 N 行→Line N、工作表「X」第 N 行→Sheet "X" · row N）；drawer、evidence-workbench、session-desk-view、toolview、deal-canvas-view 所有 locator 显示点复用。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-i18n-and-boss-jargon｜处置：L1 类修——evidence locator 在 EN 显示层统一格式化，zh 保持原样。

## 修复判据

EN localizeEvidenceLocator 三种 locator 输出英文；抽屉原文 tab/breadcrumb 不再含 第 2 段/行；决策台/ToolView/DealCanvas 同样；zh 不变。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：W4 client 30/30；EN 抽屉/决策台/ToolView/DealCanvas locator 走 localizeEvidenceLocator；US-V8-11 drawer residual=0。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/evidence-workbench.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "tests/client/w4-client-contract-hardening.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/w4-client-contract-hardening.client.test.ts",
    "exit": 1,
    "output": "旧 EN en-original-full：Source note · 第 2 段 / Opportunities sheet · 第 2 行；决策台 SSR 也含 报价/报价单.csv · 第 2 行"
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
  "premiseFalsified": "原前提假设 EN 证据 locator 的「第 N 段/行」是数据可接受；实测 EN 原文 tab 显示「第 2 段」、breadcrumb 也是，已做客户端 locator 本地化并覆盖抽屉/证据/决策台/ToolView/DealCanvas。"
}
```
