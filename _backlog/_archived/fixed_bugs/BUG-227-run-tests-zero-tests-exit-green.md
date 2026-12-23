---
status: 已修
severity: P2
opened: 2026-12-22
source: toolchain
---

# BUG-227：run-tests 在 0 个测试时也算绿：glob 不匹配 → health: tests 0/0 … exit 0

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L5 工具链边界：node tools/run-tests.ts "tests/nothing-here/**/*.test.ts" 匹配 0 文件，输出 health: tests 0/0 且 exit 0

## 症状

node tools/run-tests.ts 'tests/nothing-here/**/*.test.ts' 匹配 0 文件时输出 health: tests 0/0 (0.10s / budget 60.0s, slowest: none 0ms) | xfail 0 并 exit 0。contract tests/README.md:15 说 pnpm test 由 run-tests 调 node --test 输出 health 遥测与预算检查；tools/README.md:14 带预算的 node:test 运行器。0 个测试不应算绿。

## 分诊与授权

- 严重级：P2 — 「一个测试都没跑」在 run-tests 也绿灯（防空跑断言只缺在入口）。
- 表面 / 边界：tools run-tests / ③ 注册（工具链）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。在仓库根执行：

  node tools/run-tests.ts 'tests/nothing-here/**/*.test.ts'
  # ACTUAL exit 0，最后一行 health: tests 0/0 … | xfail 0

期望：exit≠0（0 tests 不能算绿）。对照：不存在文件 tests/does-not-exist.test.ts → exit 1。

## 根因（假设 → 已证）

tools/run-tests.ts:35 目标由 argv 优先；:79-116 无「至少跑了一个测试」断言。

## 牵出的失败类

run-tests 空跑绿灯，第 1 次｜处置：待用户决定修复。


## 修法

telemetry.total === 0 时写入 budgetErrors 并以非 0 状态退出。

## 修复判据

glob 匹配 0 个测试时 tools/run-tests.ts exit 非 0。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-227

```json fix-evidence
{
  "changes": [
    "tools/run-tests.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-227\" tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "run-tests exited 0 with 0/0 tests (Round 3 L5-7)"
  },
  "green": {
    "command": "node --test tests/checks/gate-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  }
}
```
