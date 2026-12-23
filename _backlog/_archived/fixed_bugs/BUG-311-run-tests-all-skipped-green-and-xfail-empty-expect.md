---
status: 已修
severity: P1
opened: 2026-12-23
source: toolchain
---

# BUG-311：run-tests全skip退出0，xfail.ts空串expectError吞无关崩溃

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 Runner 反常探针自检）

## 症状
1) 当测试集全部为 `test.skip`（`pass=0, skipped=2`）时，`tools/run-tests.ts` 输出 `health: tests 0/2` 并 `exit 0`；
2) `tests/helpers/xfail.ts` 的 `evaluateKnownBug` 接受空串 `expectError: ''`，因 `message.includes('')` 恒真，直接把无关 `TypeError` 吞成 `xfail`。

## 分诊与授权
- 严重级：P1 — 测试执行器与 xfail 机制出现假绿（RE-51 Ch.05 典型 Runner 漏洞）
- 表面 / 边界：工具链/测试底座（`tools/run-tests.ts:106-119`、`tools/test-telemetry-reporter.ts:14-48`、`tests/helpers/xfail.ts:47`） / ② 工具链
- DSH 不变量：fail-closed
- 触及面：测试运行器（邻接 BUG-227）
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/probe-6-tests-helpers.ts`（用例 `6a`, `6g`）
边界：`tools/run-tests.ts:106-119`、`tests/helpers/xfail.ts:47` — 实际输出：
```text
=== 6a: run-tests all skipped === exit= 0
health: tests 0/2 (0.41s / budget 60.0s, slowest: skipped 1 1ms) | xfail 0
=== 6g: empty string expectError masks TypeError === RETURNED { status: 'xfail', bugId: 'BUG-999', reason: 'completely unrelated crash' }
```

## 根因（假设 → 已证）
`testTelemetryReporter` 丢弃了 `skipped`/`todo`/`cancelled` 计数，`run-tests.ts` 只检查 `total === 0`（BUG-227 残留）；`evaluateKnownBug` 未拒绝空串或纯空白 `expectError`。

## 牵出的失败类
Runner 假绿（RE-51 Ch.05；BUG-227 残留）｜处置：本轮仅建卡。

## 修法

Preserved skipped, todo, and cancelled counts in tools/test-telemetry-reporter.ts; updated tools/run-tests.ts to print non-zero skipped/todo/cancelled counts and fail with exit 1 when total === 0 or passed === 0; added assertValidExpectError() in tests/helpers/xfail.ts (used in both evaluateKnownBug and knownBug) to reject empty or whitespace-only expectError strings. Also updated the pre-existing hardcoded 5/5 assertion in tests/tools/test-runner-budget.tooling.test.ts (money.test.ts now has 7 passing tests) to check passed === total && total >= 5.

## 修复判据

- all-skipped and all-todo test runs exit non-zero and report skipped/todo counts and 0 passing
- evaluateKnownBug and knownBug reject empty or whitespace-only expectError strings loudly

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "tools/test-telemetry-reporter.ts",
    "tools/run-tests.ts",
    "tests/helpers/xfail.ts",
    "tests/tools/test-runner-budget.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/dual-guard-and-overlay-cli.tooling.test.ts tests/tools/default-model-inherit.tooling.test.ts tests/tools/bugfix.tooling.test.ts tests/tools/test-runner-budget.tooling.test.ts tests/tools/harness-inherit-policy.tooling.test.ts tests/tools/harness.test.ts",
    "exit": 1,
    "output": "✖ BUG-311: test runner fails loud when all tests are skipped or todo (0 passing) — all-skipped must fail loud, got exit 0: health: tests 0/2\n✖ BUG-311: xfail rejects empty or whitespace-only expectError instead of swallowing unrelated crashes — Missing expected rejection"
  },
  "green": {
    "command": "node --test tests/tools/dual-guard-and-overlay-cli.tooling.test.ts tests/tools/default-model-inherit.tooling.test.ts tests/tools/bugfix.tooling.test.ts tests/tools/test-runner-budget.tooling.test.ts tests/tools/harness-inherit-policy.tooling.test.ts tests/tools/harness.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/test-runner-budget.tooling.test.ts"
  }
}
```
