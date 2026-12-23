---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-202：决策研判的一次性 viewRequest 聚焦在 completeViewRequest 后被会话锚点立刻夺回

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L4 状态机序列：挂载 deals-session-desk，带 matter.anchorId 与 viewRequest.focus.callId，模拟 DSH completeViewRequest 清空后重渲染，看焦点是否保持

## 症状

决策研判的 props.inspect() 跨视图直达聚焦：挂载带 viewRequest.focus.callId=call_focus_9 的 deals-session-desk，effect 调 completeViewRequest 后 DSH 把父层 viewRequest 置 null（dsh-client-ui-conversation stores.ts:33）。同一 effect 再次执行，focusCallId 变空 → nextAnchor = matter.anchorId（如 BJ-2026-1201）→ 刚聚焦的 canvas 被会话锚点换成 quote 页。ARCHITECTURE.md:62 承诺的「props.inspect() 跨视图直达聚焦并消费 viewRequest」在会话已有 dealsMatter.anchorId 的常态下 100% 失效。

## 分诊与授权

- 严重级：P1 — 决策研判核心跨视图直达功能在常态下不可用（焦点只活到 ack 前一次渲染）。
- 表面 / 边界：client session-desk-view / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l4-desk-focus-reverts.ts（lead 复跑 exit 1）：

  initial render 有 DealCanvasPanel；effect 调 completeViewRequest 1 次
  actual: focused canvas still shown = false; quote 分支 desk-send-to-chat-btn 出现
  AssertionError: the one-shot viewRequest focus is lost the moment it is acknowledged

期望：ack（消费一次性 viewRequest）后仍停在聚焦的 canvas，直到用户主动切 tab。

## 根因（假设 → 已证）

session-desk-view.ts:175-212：focusCallId 来自 props.viewRequest；completeViewRequest 清空后 effect 的 else 分支用 matter?.anchorId || fusion.focusAnchorId 覆盖 selectedAnchorId。现有测试 completeViewRequest: () => {} 不模拟清空。

## 牵出的失败类

viewRequest 聚焦失效，第 1 次｜BUG-178 邻接（不同表面）｜处置：待用户决定修复。


## 修法

session-desk-view 用 focusLockedRef 与 prevAnchorRef 锁定已消费的 viewRequest 画布，仅当 session anchor 真实变更或用户主动点击 switcher 时才释放。

## 修复判据

completeViewRequest 清空 props.viewRequest 后仍停留在聚焦的 DealCanvasPanel。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-202

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/l4-desk-focus-reverts.ts",
    "exit": 1,
    "output": "AssertionError: the one-shot viewRequest focus is lost the moment it is acknowledged"
  },
  "green": {
    "command": "node /tmp/l4-desk-focus-reverts.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-state-guards.client.test.ts"
  }
}
```
