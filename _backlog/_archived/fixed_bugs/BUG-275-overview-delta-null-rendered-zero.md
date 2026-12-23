---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-275：OverviewSection把周环比溢出deltaCents=null渲染成+¥0

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.03 null 缺失值投影检查）

## 症状
周环比金额差溢出为 `deltaCents: null`（BUG-056 保护输出）时，首页 `OverviewSection` 将其渲染成 `"+¥0"`，把未知溢出伪装成「金额无变化」。

## 分诊与授权
- 严重级：P1 — 溢出未知金额被误显示为确定值 `+¥0`
- 表面 / 边界：client 面板（`client/index.ts:267`） / ② 行为
- DSH 不变量：不适用（证据与降级硬约束 3）
- 触及面：公共行为 / UI 投影
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-1.ts`（CHECK 5）
边界：`packages/dsh-deals-butler/src/client/index.ts:267` — 实际输出：
```text
OverviewSection deltaCents=null renders: "+¥0"
```

## 根因（假设 → 已证）
`change.deltaCents >= 0 ? '+' : '−'` 中 `null >= 0` 为 `true`，`Math.abs(null)` 为 `0`。

## 牵出的失败类
`null >= 0 === true` 伪造零值（与 `renderQuotes` 同源）｜处置：本轮仅建卡。

## 修法

Guarded change.deltaCents for null/undefined/non-finite values in OverviewSection before evaluating >= 0, rendering '—' instead of '+¥0'.

## 修复判据

- OverviewSection renders <span class="dbt-row-amount">—</span> when weekOverWeek change.deltaCents is null.

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/view-render.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-275\" tests/client/view-render.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: deltaCents=null must never render as +¥0"
  },
  "green": {
    "command": "node --test tests/client/view-render.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/view-render.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/view-render.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-275\" tests/client/view-render.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: deltaCents=null must never render as +¥0"
  },
  "green": {
    "command": "node --test tests/client/view-render.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/view-render.test.ts"
  }
}
```
