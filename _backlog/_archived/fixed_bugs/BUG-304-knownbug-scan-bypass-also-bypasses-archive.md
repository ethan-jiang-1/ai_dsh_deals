---
status: 已修
severity: P1
opened: 2026-12-23
source: gate
---

# BUG-304：knownBug扫描漏解构/计算属性/重导出与evaluateKnownBug，可带活归档

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 门禁元变异探针，纯 /tmp 仓副本）

## 症状
继 BUG-144、BUG-221 后第 3 次绕过：通过计算属性 `xfh['knownBug']`、解构重命名 `const { knownBug: kb } = xfh`、重导出 helper、或直接调用 `evaluateKnownBug('BUG-025')`，既逃过 `verify` 扫描，也让 `pnpm bug:archive` 在仍有活跃 xfail 时成功归档。

## 分诊与授权
- 严重级：P1 — 归档不留活 xfail 的核心守卫可被轻易绕过（同机制第 3 次）
- 表面 / 边界：门禁 + 工具链（`checks/test-architecture.ts:210-245`、`tools/bugs.ts:330`） / ② 门禁
- DSH 不变量：fail-closed
- 触及面：门禁合同（BUG-144/221 同族）
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/verify-clean.ts`
边界：`checks/test-architecture.ts:210-245`、`tools/bugs.ts:330` — 实际输出：
```text
[BYPASS] knownBug namespace computed xfh["knownBug"]("BUG-025") (real=0)
[BYPASS] knownBug destructured const { knownBug: kb } = xfh (real=0)
[BYPASS] knownBug via re-export helper (real=0)
[BYPASS] evaluateKnownBug("BUG-025") direct call (real=0)
archive WITH live bypassed knownBug(): exit= 0 stdout= 已归档 BUG-245：_backlog/bugs/BUG-245-archive-bypass.md → _backlog/_archived/fixed_bugs/BUG-245-archive-bypass.md
```

## 根因（假设 → 已证）
`knownBugLocalNames` 只用正则解析直接具名导入与命名空间点调用，未覆盖解构、计算属性、重导出与 `evaluateKnownBug`。

## 牵出的失败类
同机制第 3 次（正则扫描替代 AST / 符号追踪）｜处置：本轮仅建卡。

## 修法

Upgraded checks/test-architecture.ts scanKnownBugCalls with a fixed-point local re-export graph (export *, export { a as b } from, local import re-export), namespace dot & computed property tracking, destructuring/renaming/dynamic-import destructuring, direct evaluateKnownBug scanning, and zero file exemptions beyond tests/helpers/xfail.ts; automatically blocks archiveBug in tools/bugs.ts. Isolated evaluateKnownBug unit assertions in tests/checks/test-architecture.contract.test.ts into a subprocess so the real repo scans clean with 0 violations.

## 修复判据

- Catches xfh["knownBug"] / xfh['knownBug'] computed property calls
- Catches destructured/renamed const { knownBug: kb } = xfh
- Catches re-exported knownBug / evaluateKnownBug from local barrel/helper modules
- Catches direct, aliased, namespace, computed, and destructured evaluateKnownBug calls
- archiveBug rejects archiving BUG-245 when bypassed knownBug remains
- scanKnownBugs(REPO_ROOT) reports [] and verifyTestArchitecture(REPO_ROOT) reports 0 problems

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "checks/test-architecture.ts",
    "tests/checks/test-architecture.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-304: verifyTestArchitecture catches computed access, destructuring, re-export, and direct evaluateKnownBug -> actual [] expected [\"BUG-025\",\"BUG-026\",\"BUG-027\",\"BUG-028\",\"BUG-029\",\"BUG-030\"]"
  },
  "green": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts tests/checks/package-manifest.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/test-architecture.contract.test.ts"
  }
}
```
