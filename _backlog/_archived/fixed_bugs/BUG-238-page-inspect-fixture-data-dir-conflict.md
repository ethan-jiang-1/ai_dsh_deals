---
status: 已修
severity: P2
opened: 2026-12-22
source: toolchain
---

# BUG-238：page-inspect 同时给 --fixture 和 --data-dir 不报错，静默忽略 --data-dir（exit 0）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L7 探针参数互斥校验：usage 写三种互斥，但代码只检 --url 冲突；--fixture empty-dir --data-dir demo → exit 0 并报告 fixture empty-dir，显式 data-dir 被丢弃

## 症状

page-inspect.ts:57 的 usage 把 --fixture / --data-dir / --url 写成互斥 [--fixture … | --data-dir <dir> | --url <url>]；:62-65 只拒了 --url ↔ 其它组合，未拒 --fixture ↔ --data-dir。node probes/page-inspect.ts --fixture empty-dir --data-dir "$PWD/deals-workspace/生意管家" --json → exit 0，报告 fixture: "empty-dir"，页面文本是「还没有读到生意数据」而不是 demo 的缺口内容（显式 data-dir 被静默丢弃）。--demo 与 --fixture 的组合也被忽略。

## 分诊与授权

- 严重级：P2 — 探针参数冲突不报错，测的根本不是传的数据（会误导验证）。
- 表面 / 边界：probes page-inspect 参数 / ③ 注册（工具链）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。

  node probes/page-inspect.ts --fixture empty-dir --data-dir "$PWD/deals-workspace/生意管家" --json --timeout-ms 180000
  # ACTUAL exit 0，fixture: "empty-dir"；文本含 还没有读到生意数据，data-dir 被丢弃

期望：像 --url 冲突一样 exit 2 报错。

## 根因（假设 → 已证）

probes/page-inspect.ts:62-65 缺 --fixture 与 --data-dir/--demo 的冲突校验；:161-163 的 fixtureName 优先。

## 牵出的失败类

page-inspect 参数冲突未拒，第 1 次｜处置：待用户决定修复。


## 修法

page-inspect.ts 在参数校验处拒绝同时传入 --fixture 与 --data-dir（exit 2 并打印冲突原因）。

## 修复判据

同时传 --fixture 与 --data-dir 时 exit 2 且 stderr 含 --fixture 与 --data-dir。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-238

```json fix-evidence
{
  "changes": [
    "probes/page-inspect.ts",
    "tests/checks/page-states.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-238\" tests/checks/page-states.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: Expected conflict exit 2, got 0 (silently ignored --data-dir)"
  },
  "green": {
    "command": "node --test tests/checks/page-states.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/page-states.contract.test.ts"
  }
}
```
