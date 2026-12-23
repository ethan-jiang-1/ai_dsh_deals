---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-224：删掉 bugs README 的 bug-index 标记后，「活跃 bug 索引只能链接活跃卡」检查静默关闭

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L5 门禁 mutation（/tmp 副本）：删掉 bugs/README.md 的 <!-- bug-index:start/end --> 并塞一条归档卡链接；verify 与 backlog:verify 都 exit 0

## 症状

checks/backlog.ts:345 的 activeBugIndexProblems 在 start === -1 或 end === -1 时直接 return（缺 marker 静默返回而非报错）。删掉 _backlog/bugs/README.md 的 bug-index 标记后，再在该表塞一条指向已归档 BUG-025 的链接：node checks/verify.ts exit 0、node checks/backlog.ts verify ok。README.md:4 与 checks/README.md:11 都说活跃 bug 索引只能链接活跃卡、链接归档卡会被拒。tests/checks/backlog.test.ts:248-262 有 marker 在时的正控。

## 分诊与授权

- 严重级：P2 — 门禁在 marker 被删时静默关闭而非 fail-closed，活跃索引可链接归档卡。
- 表面 / 边界：checks backlog 索引检查 / ③ 注册
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定（/tmp 副本）：按上述删 marker + 加归档链接后：

  node checks/verify.ts         # ACTUAL exit 0
  node checks/backlog.ts verify # ACTUAL ok

期望：activeBugIndexProblems 报「活跃 bug 索引只能链接活跃卡」；缺 marker 也应报错。

## 根因（假设 → 已证）

checks/backlog.ts:345 if (start === -1 || end === -1 || end < start) return 静默返回；无别处检查 marker 存在。

## 牵出的失败类

bug 索引 marker fail-open，第 1 次｜BUG-083 / BUG-089 邻接｜处置：待用户决定修复。


## 修法

activeBugIndexProblems 缺失或错序 bug-index 标记时向 summary.problems 报错，不再静默 return。

## 修复判据

删除 bug-index:start/end 标记后 verifyBacklog 报出缺失成对标记错误。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-224

```json fix-evidence
{
  "changes": [
    "checks/backlog.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-224\" tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "missing bug-index markers silently disabled check (Round 3 L5-4)"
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
