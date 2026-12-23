---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-286：InlineEvidenceViewer的useEffect漏写scope依赖，跨作用域同ID不重拉

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（& Lane D 交叉确认；RE-51 Ch.04 客户端 Hook 依赖审计）

## 症状
在 `InlineEvidenceViewer` 中，当 `evidenceId`/`asOf`/`quarter` 不变而 `scope` 从 `undefined`（首页快照）切到 `'session'`（研判会话证据）时，组件不重新请求 `/deals-butler/evidence`，持续展示旧作用域内容。

## 分诊与授权
- 严重级：P1 — 跨作用域切换同 ID 证据时展示陈旧/错源证据状态
- 表面 / 边界：client 面板（`session-desk-view.ts:144`） / ② 行为
- DSH 不变量：不适用（跨作用域一致性）
- 触及面：公共行为 / 内联证据查看器
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-3.ts`（CHECK 13）
边界：`packages/dsh-deals-butler/src/client/session-desk-view.ts:144` — 实际输出：
```text
Initial scope=undefined fetch: [
  '/deals-butler/evidence?id=ev_11111111111111111111&asOf=2026-12-20&quarter=2026Q4'
]
After switching to scope=session (same evidenceId/asOf/quarter): [
  '/deals-butler/evidence?id=ev_11111111111111111111&asOf=2026-12-20&quarter=2026Q4'
]
```

## 根因（假设 → 已证）
`useEffect` 依赖数组仅写 `[evidenceId, asOf, quarter]`，漏了 `scope`。

## 牵出的失败类
React Effect 依赖缺失（BUG-214 修复遗漏）｜处置：本轮仅建卡。

## 修法

Added scope to InlineEvidenceViewer's useEffect dependency array: [evidenceId, asOf, quarter, scope].

## 修复判据

- InlineEvidenceViewer useEffect re-runs whenever evidenceId, asOf, quarter, or scope changes.

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "tests/client/session-desk.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/session-desk.client.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: InlineEvidenceViewer useEffect must depend on scope (got [evidenceId, asOf, quarter])"
  },
  "green": {
    "command": "node --test tests/client/session-desk.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-desk.client.test.ts"
  }
}
```
