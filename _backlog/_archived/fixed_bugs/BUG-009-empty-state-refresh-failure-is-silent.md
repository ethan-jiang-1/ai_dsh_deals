---
status: 已修
severity: P2
opened: 2026-12-18
source: e2e
---

# BUG-009：无数据状态下刷新失败完全静默，没有错误或 stale 提示

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

真实页面 CDP：无数据首启状态断网后点 Refresh，观察 stale/error/alert 都不出现。

## 症状

页面处于无数据首启状态（Host 返回 `{ ok: false }`，例如数据目录不存在）时，断网后点「重新读取」：请求失败，`error` 状态已写入，但页面仍是原来的无数据提示；没有错误、没有「本次读取失败，仍显示上次结果」的 stale 提示、没有重试入口，也没有 alert/status 文本。浏览器观测：`{"stale":false,"error":false,"alert":null,"emptyStill":true,"refreshDisabled":false}`。

这违反 [docs/verification/VERIFICATION.md:100](../../../docs/verification/VERIFICATION.md) 检查单第 7 条（刷新失败给 stale 提示；首次读取失败显示错误与重试）和 UX 状态表「首次读取失败 → 明确的错误状态与重试」。

## 分诊与授权

- 严重级：P2 — 失败态不可见，用户会以为刷新成功但页面没变。
- 表面 / 边界：client `HomeView` 状态渲染 / 真实页面（headless Chrome + CDP offline）
- DSH 不变量：fail-loud（读取失败必须可见）
- 触及面：现有文档写明的刷新失败/错误状态
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 真实页面 + CDP offline

```sh
PAGE_SMOKE_DATA_DIR=/tmp/client-page-does-not-exist-xyz PAGE_DEMO=0 \
  EXPLORE_MODE=empty-real node /tmp/client-page-explore.ts
```

该 runner 在页面加载后切换 CDP 网络为 offline，再点击 `Refresh`。观测输出：

```text
{"stale":false,"error":false,"alert":null,"live":null,"emptyStill":true,"refreshDisabled":false}
```

截图：`/tmp/client-page-explore-shots-emptyreal/empty-real-refresh-fail.png`。同结果也通过拦截 `ok:false` 响应复现（`/tmp/client-page-emptyfail.log`）。

边界：`ok:false` 空态分支；正常已加载数据的刷新失败会显示 stale，未受影响。

## 根因（已证）

`HomeView` 只在 `ready && error` 渲染 `.dbt-stale`，只在 `data === null` 渲染 `ErrorState`；`empty` 分支先渲染 `EmptyState`，因此 `data` 为 `ok:false` 时 `error` 没有任何可见出口。

## 牵出的失败类

同一机制第 1 次：错误显示只覆盖「已有成功数据」和「从未有数据」，遗漏「已有空态/错误响应后再失败」。状态机需要在 empty 状态也显示刷新错误与重试。

## 修法（初步）

在 `empty` 或 `ok:false` 状态下，刷新失败时显示明确错误/重试（或 stale 提示），不把失败静默吞掉；补空态 + 失败的真实页面断言。

## 修复判据

无数据空态下点击刷新失败后必须出现错误/重试状态（`role=alert` 与 Retry），不再静默保留空态；初次失败、成功刷新及已有数据的 stale 提示路径不变。

## 修复落地（2026-12-18）

`HomeView` 在 empty + error 时渲染 `ErrorState`；empty 只在没有 error 时渲染 `EmptyState`。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/bugfix.client.test.ts"
  ],
  "red": {
    "command": "pnpm build && node --test --test-name-pattern='BUG-009' tests/client/bugfix.client.test.ts",
    "exit": 1
  },
  "green": {
    "command": "pnpm build && node --test --test-name-pattern='BUG-009' tests/client/bugfix.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/bugfix.client.test.ts"
  },
  "baseline": "02361b3"
}
```
