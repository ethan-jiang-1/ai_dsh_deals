---
status: 已修
severity: P2
opened: 2026-12-27
source: toolchain
---

# BUG-459：四个 E2E 副检查绕过 receipt gate：receipt failed 仍打印 PASS 退出 0

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

runner 4 个副检查 finalize 的 ok 不含 runtimeIssues 且不调 validateE2eReceipt（静态 + 行号核实）

## 症状

runner 里 4 个附加检查（`runPartialTableMatrix` / `runSharedProfileCheck` / `runSharedStudioCheck` / `runEnEmptyCheck`）绕过统一的 Gate 03 receipt 校验：它们的 `finalize` 已经把 `runtimeIssues>0` 写进 `status:'failed'`，但返回 `ok: errText === undefined`（不含 runtimeIssues）、从不调用 `validateE2eReceipt`。因此会出现「receipt 已 failed，但控制台打印 ✓ PASS、进程退出码 0」的假绿。

## 复现

静态：`grep -n 'return { ok: errText === undefined\|validateE2eReceipt' probes/e2e/runner.ts`
- `:1243` 唯一一次 validateE2eReceipt 调用（主 scenario 路径）
- `:1303/1359/1418/1477` finalize 的 status 为 `... && runtimeIssues === 0`
- `:1311/1365/1424/1483` 却 `return { ok: errText === undefined, summary: 'PASS ...' }`

（4 条补检路径的 ok 均不包含 runtimeIssues === 0，也不消费 validateE2eReceipt 的返回值。）

## 预期合同

每条 E2E 收据都必须过同一 Gate 03；CLI 的 ✓/PASS 与退出码必须与 `receipt.status === 'passed'` 一致（RE-61 Gate 03 数字孪生防空转 / runtime issues 门）。

## 根因（已证）

`probes/e2e/runner.ts:1295,1311,1365,1424,1483`；validate 仅 `:1243`。

## 去重

无同题归档卡。


## 修法

main 与 4 条副检查（US-V8-07 矩阵、06-shared、12-shared、11-en-empty）统一改用 `finalizeValidatedE2eRun`，副检查 ok 同时要求 `errors.length===0`；新增结构守卫断言 runner 无裸 `.finalize(` 调用且 5 处都经统一 helper。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——把「E2E 结束」的入口收敛为一个经过收据+磁盘账本校验的 helper。

## 修复判据

runner 内不存在直接 `recorder.finalize(`（只有 finalizeValidatedE2eRun），main + 4 副检查共 5 处调用该唯一门；副检查的 ✓/exit 与 errors 一致；结构测试通过。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

变更：runner.ts 4 个 run*Check/Matrix 和 main 都改为 finalizeValidatedE2eRun（成功/失败摘要都带 receipt errors）；新增结构测试。验证：17/17 单测；US-V8-07 矩阵/06-shared/12-shared/11-en-empty 均在 --scenario all 中 PASS。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/runner.ts",
    "probes/e2e/recorder.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "✖ every E2E finalize site goes through the single validated receipt gate — runner 直接调用 recorder.finalize() 5 处，四条副检查绕过 validateE2eReceipt"
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设四条 E2E 副检查各自看 errText 即可代表 Gate 03；实测 finalize 出的 failed 收据从未被 validate，已让 main + 4 条副检查全部走同一个 finalizeValidatedE2eRun 收口。"
}
```
