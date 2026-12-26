---
status: 已修
severity: P2
opened: 2026-12-26
source: e2e
---

# BUG-435：英文界面下 V8 DealBoardHome 定心总调与 DealBriefDrawer 泄露硬编码中文状态与消歧后缀

> 严重级别：P2｜发现：2026-12-26｜状态：已修

去向：none — 收口英文界面结构化枚举与阶段文案本地化契约。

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

## 根因

同上（已证）。

## 修法

在 `locales.ts` 补齐 `v8.stageCode.*`、`v8.oppStageText.*` 与 `v8.disambig*`；`deal-board-view.ts` 与 `deal-brief-drawer.ts` 全部经 `localizeStageText` 与结构化字段本地化渲染，移除测试对 `stageText` 的 mock 遮蔽。

授权：用户 2026-12-26 /goal 授权（Wave 2 W2-A）

## 牵出的失败类
同机制第 1 次｜mistakeClass: en-chrome-hardcoded-zh-leak｜处置：建议类修（引擎导出结构化枚举/标签如 `stageCode` 与 `disambiguationTag`，由客户端通过 `locales.ts` 渲染；同步在 `deal-desk.client.test.ts` 中不要用 mock 替换掉 `urgentFocus[].label` 而绕过真数据校验）。

## 修复判据

1. EN 模式下 `DealBriefDrawer`（`HT-2026-047` 等）状态副行不再出现 `回款超期` / `未排回款` / `已签待回款` / `已结案` / `方案报价`；
2. EN 模式下 `calmLead.urgentFocus` 药丸不再出现 `（新中标增补）` / `（YYYY-MM 签约）` 等硬编码中文后缀。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W2-A/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：在 `locales.ts` 补齐 `v8.stageCode.*`、`v8.oppStageText.*` 与 `v8.disambig*`；`deal-board-view.ts` 与 `deal-brief-drawer.ts` 全部经 `localizeStageText` 与结构化字段本地化渲染，移除测试对 `stageText` 的 mock 遮蔽。
- 未验证边界：真实远端企业账本自定义中文阶段名仍按用户业务数据原样展示；隔离浏览器 US-V8-01 已实跑 PASS。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/deal-board-view.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "tests/client/deal-desk.client.test.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 1,
    "output": "BUG-435: DealBoardHome EN leaked zh chrome: bt-v8-card-summary\">方案报价</p>"
  },
  "green": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-v8-modal-and-board.client.test.ts"
  },
  "mistakeClass": "en-chrome-hardcoded-zh-leak",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设引擎中文 label/stageText 可直接透传至 UI 且 mock 测试足以覆盖英文态，实测 EN 模式泄露硬编码中文状态与消歧标签，已改为结构化枚举经 locales.ts 渲染并解除测试遮蔽。"
}
```
