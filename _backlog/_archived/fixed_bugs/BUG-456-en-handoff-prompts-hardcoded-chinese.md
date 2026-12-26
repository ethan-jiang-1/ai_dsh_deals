---
status: 已修
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-456：EN 英文界面下多处会话交接提示词（Dossier/Sandbox/DriftBanner/SessionDesk）硬编码中文

> 严重级别：P2｜发现：2026-12-26｜状态：已修

去向：none — 将全部跨组件会话交接提示词统一收敛至双语工厂。

## 抓法

审计 client/*.ts 各交接提示词生成器并与原生 EN 态对比

## 症状

在英文模式（EN）下，老板从 `DealsDossierTab`（右侧伴读台）、`QuoteSandboxPanel`（试算沙盒）、`DealsInputDock`（底表变更漂移横幅）或 `DealsSessionDeskView` 点击「发到会话 / 填入草稿」时，注入输入框的提示词是硬编码中文（例如「试算结果（只读模拟，未改原报价）：」「底表文件已更新：请按最新账本文件复算…」），与英文界面割裂。

## 复现

核对以下源码行的硬编码中文模板字符串：
- `packages/dsh-deals-butler/src/client/cockpit-dock.ts:737, 835`（`insertChatDraft` 风险复核与回款跟进提示词）。
- `packages/dsh-deals-butler/src/client/sandbox-view.ts:676-679`（报价试算结果草稿）。
- `packages/dsh-deals-butler/src/client/session-fusion.ts:694-696`（漂移横幅 `followPrompt`）。
- `packages/dsh-deals-butler/src/client/session-desk-view.ts:646, 699` 及其对应的 `dealPrompt`/`colPrompt`。

## 根因定位

与 `DealBriefDrawer` / `renderAuditDossier`（已按 `isEn` 分支生成提示词）不同，上述组件直接拼接了中文模板字符串，未经过 `locales.ts` 或 `isEn` 分支。

## 预期合同

EN 模式下点击任一「发到会话 / 填入草稿 / 按新底表复算」入口生成的草稿文本应与当前 DSH 语言一致（英文）。

## 根因

同上（已证）。

## 修法

新增共享双语提示词工厂 `handoff-prompts.ts`；将 `session-desk-view.ts`、`cockpit-dock.ts`（含 Hero 卡、`+` 菜单、slash 触发）、`sandbox-view.ts` 与 `session-fusion.ts`（含 Drift Banner 与 `deals-weekly-quick-btn`）的交接提示词全部改为经 `handoff-prompts.ts` 生成，并加静态守卫。

授权：用户 2026-12-26 /goal 授权（Wave 2 W2-B）

## 牵出的失败类
mistakeClass: en-chrome-hardcoded-zh-leak

与 `BUG-435` 同机制第 3 次触发（二级熔断）：提示词构建逻辑散落在多个视图组件内，缺乏统一的 i18n prompt builder 与 EN 零 CJK 单测。

## 证据面与未验证边界

- 已证：精确源码行号核对（`cockpit-dock.ts:737,835`、`sandbox-view.ts:676-679`、`session-fusion.ts:694-696`、`session-desk-view.ts:646,699`）。
- 未证：未在浏览器内逐个点击 4 处按钮截图输入框。

## 修复判据

1. 上述 4 处交接提示词统一接入 `locales.ts` 双语模板或 `isEn` 分支。
2. 补 EN 态提示词零 CJK 单测（仅允许透传数据实体名如客户/项目原名）。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W2-B/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：新增共享双语提示词工厂 `handoff-prompts.ts`；将 `session-desk-view.ts`、`cockpit-dock.ts`（含 Hero 卡、`+` 菜单、slash 触发）、`sandbox-view.ts` 与 `session-fusion.ts`（含 Drift Banner 与 `deals-weekly-quick-btn`）的交接提示词全部改为经 `handoff-prompts.ts` 生成，并加静态守卫。
- 未验证边界：真实远端 LLM 对英文交接提示词的多轮工具调用遵循度未跑（无模型凭据）。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/handoff-prompts.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "tests/client/wave2-session-desk-and-dock.client.test.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/wave2-session-desk-and-dock.client.test.ts tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 1,
    "output": "BUG-456: EN weekly quick prompt, SessionDesk, CockpitDock Dossier, Hero, + menu, and sandbox prompts leaked hardcoded Chinese"
  },
  "green": {
    "command": "node --test tests/client/wave2-session-desk-and-dock.client.test.ts tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-session-desk-and-dock.client.test.ts"
  },
  "mistakeClass": "en-chrome-hardcoded-zh-leak",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设会话交接提示词只是内部中文模版无需随 UI 语言切换，实测 EN 模式下多处按钮将中文提示词直接注入输入框，已收口至单一双语工厂 handoff-prompts.ts 并配静态守卫。"
}
```
