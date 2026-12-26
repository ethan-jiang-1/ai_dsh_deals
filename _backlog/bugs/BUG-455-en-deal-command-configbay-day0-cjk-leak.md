---
status: 排查中
severity: P2
opened: 2026-12-26
source: e2e
---

# BUG-455：EN 英文界面下 /deal 弹窗工作流、配置舱 AI 代配助手及 Day 0 后端消息泄露硬编码中文

> 严重级别：P2｜发现：2026-12-26｜状态：排查中

## 抓法

真实 DSH EN Locale 端到端实测 US-V8-11 / US-V8-11-en-empty 目检截图 + deal-command-ui 单元测试

## 症状

在原生 DSH 英文模式（`locale.preference: en`、`<html lang="en">`）下，三个用户直接可见的界面仍出现大段硬编码中文：
1. `ConfigBayView`「AI setup assistant」默认欢迎语与推荐方案卡片（`用友财务 · 只读回款查询方案`、`仅开启 3 项只读查询…`）。
2. `Day0ColdStart` 空目录状态直接原样展示 Host 返回的中文 `data.message`（`没有找到可读的生意数据；把包含 销售/ 表格的…`）。
3. `/deal` 命令弹窗（`deal-command-ui.ts`）中 `workflows` 分组直接输出中文 `title` 与 `summary`（`固定包干范围与毛利双岗核查`）。

## 复现

1. 运行 `pnpm e2e:run --scenario US-V8-11`，查看 `04-en-configbay.png` 与 `trace.jsonl`：`bayCjkSample=[告诉我你想接入什么资料|或直接贴上对方的说明|我只在独立配置会话里工作|不读任何客户群聊或邮件|生成的方案须你亲手点确认才会生效|用友财务]`。
2. 运行 `US-V8-11-en-empty`：实测 `day0MsgHasCjk=true, msg="没有找到可读的生意数据…"`。
3. 调用 `registerDealCommandUi` 的 `options()`（EN translator）：实测 `wfLabel="固定包干范围与毛利双岗核查", wfDetail="核查范围与毛利"`。

## 根因定位

- `packages/dsh-deals-butler/src/client/connector-model.ts:736, 746-747` 硬编码中文初始消息与默认方案对象。
- `packages/dsh-deals-butler/src/client/deal-board-view.ts:603` 在 EN 态原样渲染 Host 中文 `data.message`。
- `packages/dsh-deals-butler/src/client/deal-command-ui.ts:163-171` 只对 blueprint 做了 `nameEn/summaryEn` 分支，漏掉了 workflow 的双语字段。

## 预期合同

EN 模式下所有客户端可见 chrome、默认引导话术、推荐方案卡片、空态说明与 `/deal` 弹窗列表均应为英文，不夹杂硬编码中文。

## 牵出的失败类

mistakeClass: en-chrome-hardcoded-zh-leak

与 `BUG-435` 同机制第 2 次触发（二级熔断）：仓库缺乏覆盖真实 DSH `locale.preference: en` 的端到端零 CJK 守卫，导致新老模块均存在未本地化的硬编码中文对象。

## 证据面与未验证边界

- 已证：真实 DSH 原生 EN 模式浏览器实跑截图（`US-V8-11` / `US-V8-11-en-empty`）+ `deal-command-ui` 函数复现。
- 未证：未对 `ConfigBayView` IT 控制台所有 4 个子标签做 EN 逐句人工审校。

## 修复判据

1. EN 模式下 `ConfigBayView` AI 代配初始消息与默认方案、`Day0ColdStart` 空态说明及 `/deal` 工作流分组均零硬编码中文。
2. 将 `US-V8-11` 与 `US-V8-11-en-empty` 的零 CJK 断言设为硬门禁验证。
