---
status: 已修
severity: P1
opened: 2026-12-23
source: gate
---

# BUG-305：module-specifiers漏模板/别名/内置模块，client放行node:

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 零外部依赖边界元变异探针）

## 症状
1) `checks/verify.ts` 在 `src/client/` 下放行 `node:` 内置模块（静态 `import 'node:child_process'` 门禁 0 报错）；
2) 仅遍历 `.ts`，跳过 `.mts`/`.cts`/`.tsx`；
3) `checks/module-specifiers.ts` 跳过含 `${}` 的模板动态 import，并漏掉 `process.getBuiltinModule('child_process')` 与别名 `createRequire`。

## 分诊与授权
- 严重级：P1 — 违背硬约束 4（零外部依赖 / client 禁引 Node 内置），同机制第 4 次漏点（继 BUG-087/145/223）
- 表面 / 边界：门禁（`checks/module-specifiers.ts:12-27`、`checks/verify.ts:386-394`） / ② 门禁
- DSH 不变量：fail-closed
- 触及面：门禁合同
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/verify-clean.ts`
边界：`checks/module-specifiers.ts:12-27`、`checks/verify.ts:386-394` — 实际输出：
```text
[BYPASS] client static import "node:child_process" (real=0)
[BYPASS] host process.getBuiltinModule("child_process") (real=0)
[BYPASS] host import(`left-${""}pad`) (real=0)
[BYPASS] host createRequire aliased req("left-pad") (real=0)
[BYPASS] host new .mts file importing left-pad (real=0)
```

## 根因（假设 → 已证）
`verify.ts:392` 无条件 `continue` 了 `spec.startsWith('node:')`（未区分 client）；仅扫 `.ts`；正则扫描器未覆盖上述动态/别名形态。

## 牵出的失败类
同机制第 4 次（BUG-087/145/223）｜处置：本轮仅建卡。

## 修法

Updated checks/module-specifiers.ts to return interpolated template literal specifiers (instead of skipping them), detect process.getBuiltinModule (dot, optional-chaining, bracket), and track createRequire import aliases, namespace imports, local require aliases, and inline createRequire()() calls. Updated checks/verify.ts checkEdges() to scan /\.[cm]?tsx?$/, reject dynamic template specifiers containing ${, and forbid node: imports under src/client/.

## 修复判据

- src/client/ importing node:child_process is rejected
- .mts/.cts/.tsx files are scanned for undeclared modules
- Interpolated template literals like import(`left-${""}pad`) are reported
- process.getBuiltinModule("child_process") is reported
- Aliased createRequire(import.meta.url) calls are reported without false positives on unrelated req() functions

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "checks/module-specifiers.ts",
    "checks/verify.ts"
  ],
  "red": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "module specifier scan: missing prefix-${name}, left-${\"\"}pad, ./local-${name}.ts, child_process, node:fs, node:path, left-pad, other-pkg, inline-pkg; verify.ts did not match /bad-node\\.ts.*node:child_process/"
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
