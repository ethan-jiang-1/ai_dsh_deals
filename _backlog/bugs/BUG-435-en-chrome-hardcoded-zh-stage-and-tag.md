---
status: 排查中
severity: P2
opened: 2026-12-26
source: e2e
---

# BUG-435：英文界面下 V8 DealBoardHome 定心总调与 DealBriefDrawer 泄露硬编码中文状态与消歧后缀

> 严重级别：P2｜发现：2026-12-26｜状态：排查中

## 抓法

US-V8-01 英文检查步骤与 EN DealBriefDrawer SSR 探针联合复现

## 症状

在英文界面（`locale: en`）下打开 V8.2 `DealBriefDrawer` 查看在手合同 `HT-2026-047` 时，状态副行仍显示硬编码中文 `回款超期 · 2026-12-15`（而非英文 `Overdue · 2026-12-15`），在谈未报价单亦直接显示硬编码 `stageText`；同时 `deal-board.ts` 将中文消歧后缀（`（新中标增补）` / `（YYYY-MM 签约）`）直接烘焙进 `calmLead.urgentFocus[].label`，导致英文模式定心总调焦点药丸泄露硬编码中文标签（区别于 `2026-12-18` 壳卡记录的“引擎分析正文延后翻译”边界，这些属于 UI chrome 枚举/后缀）。

## 分诊与授权

- 严重级：P2 — V8 新增的 UI 状态枚举与消歧后缀绕过了双语字典，导致 EN 模式壳层泄漏中文
- 表面 / 边界：数据合同/引擎 + client 面板 / ② 行为与真实页面
- DSH 不变量：不适用
- 触及面：none
- 授权：待分诊（本次只报不修）

## 复现

复现状态：稳定 — 直接用 `flattenLocale(en)` 渲染 `DealBriefDrawer`（`deal = HT-2026-047`, `initialL2Mode = 'collections'`）：输出包含 `Deal size & timing ¥3.5M 回款超期 · 2026-12-15`；同时 `deal-board.ts` 产出的 `calmLead.urgentFocus[].label` 直接取自含中文后缀的 `displayName`（而非 `name` + `disambiguationTag` 由客户端按语言格式化）。

边界：引擎 `deal-board.ts` / 客户端 `deal-board-view.ts` 与 `deal-brief-drawer.ts`

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts` 硬编码中文 `stageText`（`回款超期`/`未排回款`/`已签待回款`/`已结案`/`方案报价`）并在 `calmLead.urgentFocus[].label` 直接塞入含中文的 `displayName`；`deal-brief-drawer.ts`（约第 442 行）和 `deal-board-view.ts`（约第 403 行）直接渲染原始字段未做枚举/标签国际化映射。

## 牵出的失败类

同机制第 1 次｜mistakeClass: en-chrome-hardcoded-zh-leak｜处置：建议类修（引擎导出结构化枚举/标签如 `stageCode` 与 `disambiguationTag`，由客户端通过 `locales.ts` 渲染；同步在 `deal-desk.client.test.ts` 中不要用 mock 替换掉 `urgentFocus[].label` 而绕过真数据校验）。

## 修复判据

1. EN 模式下 `DealBriefDrawer`（`HT-2026-047` 等）状态副行不再出现 `回款超期` / `未排回款` / `已签待回款` / `已结案` / `方案报价`；
2. EN 模式下 `calmLead.urgentFocus` 药丸不再出现 `（新中标增补）` / `（YYYY-MM 签约）` 等硬编码中文后缀。
