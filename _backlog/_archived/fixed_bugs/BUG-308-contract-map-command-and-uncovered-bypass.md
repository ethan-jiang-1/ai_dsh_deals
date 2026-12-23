---
status: 已修
severity: P1
opened: 2026-12-23
source: gate
---

# BUG-308：contract-map跳过pnpm exec/链式命令/glob并放行--占位符

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 合同账门禁元变异探针）

## 症状
在 `CONTRACT-TEST-MAP.md` 中写入 `pnpm exec no-such-cmd-xyz`、`pnpm test && pnpm no-such-script-xyz`、`node --test tests/does-not-exist-*.test.ts` 或未覆盖原因 `"--"`，`checks/contract-map.ts` 全部 0 报错放行。

## 分诊与授权
- 严重级：P1 — 合同追踪证据账门禁可被伪造命令/空占位符绕过（继 BUG-079/146 复发）
- 表面 / 边界：门禁（`checks/contract-map.ts:151-162, 227-230`） / ② 门禁
- DSH 不变量：fail-closed
- 触及面：门禁合同
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/verify-clean.ts`（4 项 `contract-map` 变异均产生 0 条 `contract-map` 问题）。
边界：`checks/contract-map.ts:151-162, 227-230`。

## 根因（假设 → 已证）
`checkCommands` 忽略 `exec`/`dlx`、忽略 `&&`/`;` 之后命令、跳过含 `*` 的 glob 参数未验命中数；`uncoveredReason` 仅拒绝精确 `['—', '-', '–']`。

## 牵出的失败类
同机制第 3 次（BUG-079/146 残留）｜处置：本轮仅建卡。

## 修法

Updated checks/contract-map.ts checkCommands() to split chained commands across &&, ||, ;, and |, validate pnpm exec binaries/paths, reject unverified pnpm dlx, verify node --test glob arguments match at least one real file, and reject punctuation/dash/whitespace-only uncoveredReason placeholders.

## 修复判据

- Chained commands after &&, ||, ;, | are validated
- pnpm exec validates local path or node_modules/.bin target; pnpm dlx is rejected
- node --test globs with 0 matches are rejected while matching globs pass
- Placeholder uncoveredReason values such as "--" are rejected

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "checks/contract-map.ts"
  ],
  "red": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-308: AssertionError && chained fake pnpm script"
  },
  "green": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts tests/checks/package-manifest.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/contract-map.contract.test.ts"
  }
}
```
