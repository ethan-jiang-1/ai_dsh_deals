---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-219：首页「快捷追问」输入切到「本周节奏」再回来就清空

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L4 导航往返状态：首页快捷追问输入整句问题 → 点「本周节奏」→ 点回「首页」，输入框 value 变空

## 症状

首页「快捷追问」在输入框里输入整句问题后点左侧导航「本周节奏」，再点回「首页」，输入框 value 变空。index.ts:1026,1096 只在 ready && activeView === 'brief' 时挂 HomeQuickAskBar；session-fusion.ts:1104-1125 的 text 是组件内 useState，卸载即丢。OPERATIONS.md:45 把快捷追问条列为首页正式入口。

## 分诊与授权

- 严重级：P2 — 普通子导航往返丢用户已输入的整句问题（同 BUG-177 条件渲染卸载草稿的失败类）。
- 表面 / 边界：client index HomeQuickAskBar / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l4-quickask-draft-loss.ts（lead 复跑 exit 1）：

  输入「下周哪几单要出事？」→ 点 navRhythm → 点 navBrief → 输入框 value ""
  AssertionError: quick-ask draft text was silently cleared by the nav round-trip

期望：切回 brief 时文本仍在（或至少显式提示草稿清空）。

## 根因（假设 → 已证）

index.ts:1026,1096 条件渲染卸载组件；session-fusion.ts:1104-1125 本地 useState。

## 牵出的失败类

快捷追问草稿丢失，第 1 次｜处置：待用户决定修复。


## 修法

HomeQuickAskBar 支持受控 draft/onDraftChange，HomeView 持有 quickAskDraft，切「本周节奏」再返回时草稿保留。

## 修复判据

首页输入问题后切「本周节奏」再切回，输入框内容仍在。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-219

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/l4-quickask-draft-loss.ts",
    "exit": 1,
    "output": "AssertionError: quick-ask draft text was silently cleared by the nav round-trip"
  },
  "green": {
    "command": "node /tmp/l4-quickask-draft-loss.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-state-guards.client.test.ts"
  }
}
```
