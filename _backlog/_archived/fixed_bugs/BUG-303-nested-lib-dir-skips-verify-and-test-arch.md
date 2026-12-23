---
status: 已修
severity: P1
opened: 2026-12-23
source: gate
---

# BUG-303：verify/test-architecture/verification-current在任意深度跳过lib/

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 门禁元变异探针，纯 /tmp 仓副本）

## 症状
BUG-222 仅修了 `computeVerificationSourceDigest`，`checks/verify.ts`、`checks/test-architecture.ts` 与 `checks/verification-current.ts` 仍在任意深度跳过名为 `lib` 的目录。手写 JS 放进 `src/lib/sneaky.js` 或含过期 `knownBug` 的测试放进 `tests/lib/stale-xfail.test.ts` 完全逃过全部门禁，而 `run-tests` 仍会执行 `tests/lib/*.test.ts`。

## 分诊与授权
- 严重级：P1 — 门禁盲区可被任意深度 `lib/` 绕过（违背硬约束 10 与零过期 xfail 守卫）
- 表面 / 边界：门禁（`checks/verify.ts:227`、`checks/test-architecture.ts:68`、`checks/verification-current.ts:110`） / ② 门禁
- DSH 不变量：fail-closed
- 触及面：门禁合同（BUG-222 残留）
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/verify-clean.ts`
边界：上述三门禁文件 — 实际输出：
```text
[BYPASS] host src/lib/sneaky.js handwritten JS (real=0)
[BYPASS] tests/lib/stale-xfail.test.ts (knownBug BUG-025) (real=0)
=== CLEAN tests/lib/ executed by run-tests? === exit= 0 health: tests 1/1 (0.17s / budget 60.0s, slowest: executes inside tests/lib 1ms) | xfail 0
```

## 根因（假设 → 已证）
三处目录遍历均写死 `if (entry.name === 'lib') continue`，未限定只跳过顶层或 `packages/<pkg>/lib`、`probes/<pkg>/lib`。

## 牵出的失败类
同机制第 2 次（BUG-222 残留三处）｜处置：本轮仅建卡，建议抽共享目录遍历函数。

## 修法

Exported shared isGeneratedLibPath (/^(?:packages\/[^/]+\/lib|probes\/[^/]+\/lib|lib)$/) from checks/test-architecture.ts and replaced arbitrary-depth entry.name === "lib" skips in checks/verify.ts, checks/test-architecture.ts, and checks/verification-current.ts (both collectFiles and countTestFiles).

## 修复判据

- packages/dsh-deals-butler/src/lib/sneaky.js is caught by checks/verify.ts
- tests/lib/stale-xfail.test.ts is scanned by verifyTestArchitecture
- tests/lib/*.test.ts is counted by verifyCurrentVerification testFiles
- packages/<pkg>/lib and probes/<pkg>/lib remain skipped

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "checks/test-architecture.ts",
    "checks/verification-current.ts",
    "checks/verify.ts"
  ],
  "red": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-303: verify, test-architecture, and verification-current scan nested src/lib and tests/lib -> staleXfailBugIds actual [] expected [\"BUG-999\"]"
  },
  "green": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts tests/checks/package-manifest.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  }
}
```
