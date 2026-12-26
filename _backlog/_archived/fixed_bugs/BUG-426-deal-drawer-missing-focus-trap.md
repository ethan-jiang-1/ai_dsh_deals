---
status: 已修
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-426：V8 DealBriefDrawer 缺少初始焦点与 Tab/Shift+Tab 焦点陷阱

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 新增共享无障碍焦点陷阱模块供所有弹层同源复用。

## 抓法

US-V8-10 真实页面 E2E（drawer-modal-focus-trap 步骤）复现

## 症状

`DealBriefDrawer` 声明了 `role="dialog"` 与 `aria-modal="true"`，但打开抽屉时未将初始焦点移入抽屉内部，且在抽屉最后一个可聚焦元素按 `Tab`、或在第一个元素按 `Shift+Tab` 时焦点直接逃逸到背景页面。

## 分诊与授权

- 严重级：P1 — 模态抽屉未履行 `aria-modal="true"` 键盘无障碍与焦点隔离合同，较仓内既有 `DrawerShell` 出现回退
- 表面 / 边界：client 面板 / ② 行为与真实页面交互
- DSH 不变量：不适用
- 触及面：none
- 授权：待分诊（本次只报不修）

## 复现

复现状态：稳定 — `pnpm e2e:run --scenario US-V8-10`（查看 `drawer-modal-focus-trap` 步骤）

边界：client 面板 — 打开 `OPP-1101` 抽屉后检查 `initialInside`、`tabAfterLast`、`shiftTabBeforeFirst` 焦点位置（静态检查 `packages/dsh-deals-butler/src/client/deal-brief-drawer.ts` 亦无任何 `Tab` 拦截或初始 `.focus()` 调用）。

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/client/deal-brief-drawer.ts` 的键盘监听（约第 251-271 行）只处理 `Escape` / `ArrowLeft` / `ArrowRight`，未实现初始焦点落位，也未复用 `DrawerShell`（`src/client/index.ts` 约第 893-911 行）的 `Tab` / `Shift+Tab` 焦点环约束。

## 根因

同上（已证）。

## 修法

新增 `dialog-focus-trap.ts` 集中维护 LIFO 弹层栈、初始焦点、Tab/Shift+Tab 环绕及关闭回焦；`DrawerShell` 与 `DealBriefDrawer` 统一接入，`unregister()` 使用 `modalStack.indexOf(entry)` 防陈旧句柄误删新条目。

授权：用户 2026-12-26 /goal 授权（Wave 2 W2-A）

## 牵出的失败类
同机制第 1 次｜mistakeClass: modal-focus-trap-missing｜处置：建议类修（抽取共用 dialog focus-trap hook 供 `DrawerShell` 与 `DealBriefDrawer` 同源复用，避免每新增一个抽屉就漏写焦点陷阱）。

## 修复判据

1. 打开 `DealBriefDrawer` 后 `document.activeElement` 位于 `[data-testid="v8-deal-drawer"]` 内；
2. 在末项按 `Tab` 环回抽屉首项，在首项按 `Shift+Tab` 环回抽屉末项；
3. `EvidenceDrawer` 覆盖在其上时焦点陷阱仍归属顶层抽屉，两次 `Escape` 依次关闭并恢复触发按钮焦点。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W2-A/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：新增 `dialog-focus-trap.ts` 集中维护 LIFO 弹层栈、初始焦点、Tab/Shift+Tab 环绕及关闭回焦；`DrawerShell` 与 `DealBriefDrawer` 统一接入，`unregister()` 使用 `modalStack.indexOf(entry)` 防陈旧句柄误删新条目。
- 未验证边界：屏幕阅读器（VoiceOver/NVDA）人工走查未执行；隔离浏览器 US-V8-10 已实跑 PASS。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/dialog-focus-trap.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 1,
    "output": "DealBriefDrawer aside missing ref / focus trap not wired via shared dialog-focus-trap"
  },
  "green": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-v8-modal-and-board.client.test.ts"
  },
  "mistakeClass": "modal-focus-trap-missing",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设每个抽屉/弹窗可各自手写 Esc 与焦点逻辑，实测新增 DealBriefDrawer 漏写焦点陷阱且叠加弹层相互串关，已改为单一 LIFO dialog-focus-trap.ts 统一托管。"
}
```
