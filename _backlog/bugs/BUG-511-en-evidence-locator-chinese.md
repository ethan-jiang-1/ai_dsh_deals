---
status: 排查中
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-511：EN 证据定位仍为引擎中文「第 N 段 / 第 N 行」（Source note · 第 2 段）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`engine/evidence.ts:157` locator 模板 `第 ${record.rowNumber} 行`（xlsx 也）；EN 分支缺失。

## 去重

无同题（EN 相关旧修不覆盖 locator）。
