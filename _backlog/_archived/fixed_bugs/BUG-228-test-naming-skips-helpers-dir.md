---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-228：checkTestNaming 整段跳过 tests/helpers：tests/helpers/untagged.test.ts 无 type 段 verify 绿且会被 node --test 执行

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L5 门禁 mutation（/tmp 副本）：新建 tests/helpers/untagged.test.ts（无 type 段），node --test 会执行，但 verify 的 checkTestNaming 整段跳过 tests/helpers

## 症状

checks/verify.ts:518 的 checkTestNaming 对 relativeFile.startsWith('tests/helpers/') 直接 continue。在 /tmp 副本新建 tests/helpers/untagged.test.ts（import test … 无 type 段），node --test 可执行；同步 count 后 verify exit 0。tests/AGENTS.md:11 与 tests/README.md:17 要求新测试统一 <subject>.<type>.test.ts。

## 分诊与授权

- 严重级：P2 — 测试命名门禁被目录跳过；helpers 里的 .test.ts 会真进入 pnpm test 也不被命名检查。
- 表面 / 边界：checks verify checkTestNaming / ③ 注册
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定（/tmp 副本）：新建 tests/helpers/untagged.test.ts、count testFiles +1、刷新 digest：

  node checks/verify.ts   # ACTUAL exit 0
  node --test tests/helpers/untagged.test.ts  # 真的会跑

期望：checkTestNaming 报「tests 新文件名必须是 <subject>.<type>.test.ts…：tests/helpers/untagged.test.ts」。

## 根因（假设 → 已证）

checks/verify.ts:518 直接跳过 tests/helpers/ 前缀；BUG-090 修的是 .spec.ts，不是 helpers 跳过。

## 牵出的失败类

新测试命名门禁目录盲区第 1 次｜BUG-090 邻接｜处置：待用户决定修复。


## 修法

checkTestNaming 仅跳过 tests/helpers/ 下的非测试辅助文件，对其中的 .test.ts/.spec.ts 同样执行 <subject>.<type>.test.ts 命名检查。

## 修复判据

tests/helpers/tmp-untagged-check.test.ts 会被 checks/verify.ts 拒绝。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-228

```json fix-evidence
{
  "changes": [
    "checks/verify.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-228\" tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "tests/helpers/untagged.test.ts bypassed checkTestNaming (Round 3 L5-8)"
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
