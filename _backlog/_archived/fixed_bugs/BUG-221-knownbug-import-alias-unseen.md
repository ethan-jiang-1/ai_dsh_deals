---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-221：knownBug 经 import alias 改名后 test-architecture 完全看不见，过期 xfail 可静默残留

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L5 门禁 mutation（/tmp 副本 + 刷新 digest）：import { knownBug as kbAlias } 后调用 kbAlias(BUG-025,...)，verify 仍 exit 0 且 xfail 0

## 症状

checks/test-architecture.ts 的 KNOWN_BUG_CALL_RE = /\bknownBug\s*\(/g 只认这个拼写。把测试写成 import { knownBug as kbAlias } from '../helpers/xfail.ts' 再 kbAlias('BUG-025', { expectError: /boom/ }, …)：node checks/verify.ts 仍 exit 0「verify: ok … xfail 0」，verifyTestArchitecture().xfailCount 也是 0；tools/bugs.ts:316 共用同一扫描器，归档也会放过。BUG-144 修了 expression 与同文件 const 字面量 ID，但 import alias 仍绕过。

## 分诊与授权

- 严重级：P2 — 门禁只证形状/拼写，过期 knownBug 可静默残留（同 BUG-144 家族）。
- 表面 / 边界：checks test-architecture / ③ 注册（门禁）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定（/tmp 副本）。在刷新 digest 的副本里向 tests/engine/money.test.ts 追加 import { knownBug as kbAlias } 并调用 kbAlias('BUG-025', …) 后：

  node checks/verify.ts   # exit 0: verify: ok … xfail 0
  verifyTestArchitecture().xfailCount  # 0

期望：exit 1「knownBug('BUG-025') 对应的缺陷卡不在活跃区」。对照：不加 alias 的同调用 → exit 1。

## 根因（假设 → 已证）

checks/test-architecture.ts:43 正则只看 knownBug；scanKnownBugCalls :214-234 不解析 import 绑定；checks/README.md:13 声称任意表达式位置也计入。BUG-144 只修 expression 与同文件 const。

## 牵出的失败类

knownBug 扫描绕过第 3 次｜BUG-144 邻接｜处置：待用户决定修复。


## 修法

scanKnownBugCalls 解析 xfail.ts 的具名 alias（`knownBug as X`）与命名空间导入（`import * as X`），把所有本地调用名纳入扫描。

## 修复判据

使用 import { knownBug as kb } 或 import * as xf 时 scanKnownBugs 均能识别对应 BUG-ID。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-221

```json fix-evidence
{
  "changes": [
    "checks/test-architecture.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-221\" tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "knownBug via import alias unseen by test-architecture (Round 3 L5-1)"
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
