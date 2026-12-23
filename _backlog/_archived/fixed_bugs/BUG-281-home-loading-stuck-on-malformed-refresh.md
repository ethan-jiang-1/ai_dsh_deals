---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-281：forceRefresh收到畸形JSON抢跑后Home刷新永久卡在loading=true

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.04 异步状态机竞态，实跑构建产物 lib/client/index.js）

## 症状
在 Home 点击刷新发起 `Home.load()` 后，若另一次 `forceRefresh()` 抢跑并收到畸形 JSON（或 `AbortError`），旧的 `Home.load()` 被 epoch 丢弃，Home 永远卡在 `loading = true`（刷新按钮永久 disabled）。

## 分诊与授权
- 严重级：P1 — 首页刷新按钮永久卡死（BUG-204 残留路径）
- 表面 / 边界：client 面板（`session-fusion.ts:130-156`、`client/index.ts:1251-1257`） / ② 行为
- DSH 不变量：不适用（状态机活性）
- 触及面：公共行为 / 首页刷新状态机
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-3.ts`（CHECK 17，直接跑 `lib/client/index.js`）
边界：`packages/dsh-deals-butler/src/client/session-fusion.ts:130-156` — 实际输出：
```text
After clicking Home refresh: loading = true
After forceRefresh(malformed JSON) + old Home load() resolves: Home loading = true
```

## 根因（假设 → 已证）
BUG-204 仅在 `setSnapshotData`/`setSnapshotError`/`setRefreshError` 递增了 `snapshotSettledSeq`，`runSnapshotRequest` 在 `!payload` 与 `AbortError` 早返回分支漏掉递增。

## 牵出的失败类
异步结算计数器漏分支（BUG-204 残留）｜处置：本轮仅建卡。

## 修法

Added settleSnapshotRequest() in session-fusion.ts and invoked it for the active epoch on !response, !payload (malformed JSON), unknown payload.ok, and AbortError branches.

## 修复判据

- snapshotSettledSeq increments on malformed JSON, AbortError, and non-boolean ok payload objects so Home never stays stuck loading.

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "tests/client/client-state-edge.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/client-state-edge.client.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: malformed JSON must bump snapshotSettledSeq so Home exits loading"
  },
  "green": {
    "command": "node --test tests/client/client-state-edge.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/client-state-edge.client.test.ts"
  }
}
```
