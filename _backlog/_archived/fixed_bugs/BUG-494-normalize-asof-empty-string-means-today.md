---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-494：normalizeAsOf('') 把显式空串当未提供，静默改成今天

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

probe-lax：normalizeAsOf(empty)=2026-12-27，normalizeAsOf("  ") 抛错；工具层已被 BUG-076 拦但引擎入口可绕

## 症状

`normalizeAsOf('')` 把显式空字符串当「未提供」，静默改成今天（2026-12-27）；`normalizeAsOf('  ')` 却正常抛 `asOf 必须是有效的 YYYY-MM-DD 日期`。`runHealth(root,{asOf:''})`、`buildHomeSnapshot(root,{asOf:''})` 因此静默用今天。工具层已有 BUG-076 的空串拦截，引擎层入口可以绕过。

## 复现

```sh
node /tmp/deals-hunt-data-evidence/probe-lax.ts | tail -1
# normalizeAsOf(empty)= 2026-12-27  normalizeAsOf("  ")=throws
```

## 预期合同及出处

dates.ts:53-66 注释“invalid explicit value is an argument error”；DATA-CONTRACT.md:61 日期严格 YYYY-MM-DD；tests/tools/hunt-tool-fixes.tooling.test.ts:30 已断言工具层 asOf:'' 必须拒。

## 根因（已证）

`engine/dates.ts:61` 判空把 `''` 与 undefined/null 并列。

## 去重

无同条（BUG-038 是快照 whitespace capturedAt；BUG-452 是 override POST 的 asOf）。


## 修法

`normalizeAsOf` 的默认分支只保留 undefined/null；空字符串走 parseIsoDate 校验并抛「asOf 必须是有效的 YYYY-MM-DD 日期」。

## 牵出的失败类

同机制再次发生｜mistakeClass: dict-prototype-and-input-validation｜处置：L1 类修——显式值不因 falsy 被静默替换，只有省略才用默认。

## 修复判据

normalizeAsOf("") throws；normalizeAsOf(undefined) 仍返回日期字符串；normalizeAsOf("  ") throws；工具层空串拦截与引擎一致。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：494 knownBug 转普通 test 通过；pnpm test 1074/1074。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/dates.ts",
    "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 1,
    "output": "旧 normalizeAsOf(\"\") 返回 2026-12-27；normalizeAsOf(\"  \") 才 throw"
  },
  "green": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  },
  "mistakeClass": "dict-prototype-and-input-validation",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设空串可等同未提供 asOf；实测 normalizeAsOf(\"\") 返回今天而 \"  \" 抛错，已把显式空串归入参数错误（仅 undefined/null 默认 today）。"
}
```
