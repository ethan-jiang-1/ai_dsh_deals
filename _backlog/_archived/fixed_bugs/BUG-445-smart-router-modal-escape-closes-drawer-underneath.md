---
status: 已修
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-445：SmartRouterModal 缺 Escape 与焦点陷阱，叠在 DealBriefDrawer 上按 Escape 误关底层抽屉并卡死弹窗

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 复用统一 LIFO 弹层栈实现多层弹窗 Escape 隔离。

## 抓法

隔离 harness + seeder.ts 实测 pnpm e2e:run --scenario US-V8-13 并核验截图

## 症状

当某单已存在活跃 `deals` 会话时，在首页打开 `DealBriefDrawer` 并点击「按本类生意流程再跑一遍」弹出 `SmartRouterModal`（`z-index: 80`，`role="dialog" aria-modal="true"`）。此时按键盘 `Escape`，**顶层 `SmartRouterModal` 仍停留在屏幕上纹丝不动，而底层 `DealBriefDrawer` 被误关卸载**；按方向键也会在弹窗背后偷偷翻动底下单子。

## 复现

1. 运行 `pnpm e2e:run --scenario US-V8-13`（通过 `probes/e2e/seeder.ts` 预置 `BJ-2026-1201` 会话）。
2. 在首页打开 `OPP-1101` 的 `DealBriefDrawer`，点击「按本类生意流程再跑一遍」打开 `deals-smart-router-modal`。
3. 发送键盘 `Escape`。
4. 实测输出：`afterEscape: modalStillOpen=true (expect false), drawerStillOpen=false (expect true)`。

## 根因定位

- `packages/dsh-deals-butler/src/client/session-fusion.ts:1079-1127` 的 `SmartRouterModal` 声明了 `aria-modal="true"` 却没有任何 `Escape` 监听、初始焦点或 `Tab` 焦点陷阱。
- `packages/dsh-deals-butler/src/client/index.ts:1096-1102` 传给 `DealBriefDrawer` 的 `outerDrawerOpen` 仅写了 `Boolean(drawer)`，漏掉了 `Boolean(fusionState.routerPrompt)`。

## 预期合同

叠层弹窗必须按 LIFO 顺序响应键盘：顶层 `SmartRouterModal` 接管初始焦点与 `Tab` 陷阱，按 `Escape` 只关闭顶层 `SmartRouterModal`，底层 `DealBriefDrawer` 保持打开且不响应 `Escape` / `ArrowLeft` / `ArrowRight`。

## 根因

同上（已证）。

## 修法

`SmartRouterModal`（`session-fusion.ts`）与 `DrawerShell` / `DealBriefDrawer` 共用 `dialog-focus-trap.ts` LIFO 弹层栈，`Escape` 仅关闭栈顶弹层；`HomeView` 的 `outerDrawerOpen` 同步包含 `Boolean(drawer || fusionState.routerPrompt)`。

授权：用户 2026-12-26 /goal 授权（Wave 2 W2-A）

## 牵出的失败类
mistakeClass: modal-focus-trap-missing

与 `BUG-426`（`DealBriefDrawer` 缺焦点陷阱）同机制第 2 次触发（二级熔断）：项目缺少共用的 stacked dialog manager / focus-trap hook，每新增一个 `aria-modal` 弹层都会漏掉焦点陷阱与叠层 Escape 仲裁。

## 证据面与未验证边界

- 已证：隔离 harness + 真实浏览器 `US-V8-13` 端到端失败复现 + 叠层截图确认。
- 未证：屏幕阅读器语音播报行为。

## 修复判据

1. `SmartRouterModal` 实现初始焦点、`Tab`/`Shift+Tab` 焦点陷阱及 `Escape` 关闭。
2. `HomeView` 将 `outerDrawerOpen` 改为 `Boolean(drawer || fusionState.routerPrompt)`。
3. `US-V8-13` 中按一次 `Escape` 后 `modalStillOpen === false && drawerStillOpen === true`。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W2-A/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：`SmartRouterModal`（`session-fusion.ts`）与 `DrawerShell` / `DealBriefDrawer` 共用 `dialog-focus-trap.ts` LIFO 弹层栈，`Escape` 仅关闭栈顶弹层；`HomeView` 的 `outerDrawerOpen` 同步包含 `Boolean(drawer || fusionState.routerPrompt)`。
- 未验证边界：移动端物理键盘外接 ESC 行为未实机测；隔离浏览器 US-V8-13 已实跑 PASS。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/dialog-focus-trap.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 1,
    "output": "BUG-426 & BUG-445: outerDrawerOpen false / Escape on SmartRouterModal closed DealBriefDrawer underneath"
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
  "premiseFalsified": "原前提假设各弹窗可在独立 document keydown listener 中自行响应 Escape 而不互扰，实测叠层下 Escape 穿透关闭底层抽屉并卡死弹窗，已切到共享 LIFO modalStack 仅派发栈顶。"
}
```
