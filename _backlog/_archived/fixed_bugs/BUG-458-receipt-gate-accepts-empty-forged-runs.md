---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-458：validateE2eReceipt 把 0 步 0 断言的空跑/伪造收据验成绿

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

直接调用 E2eRecorder + validateE2eReceipt 录一次 request 不 step、伪造 schema/status，validator 返回 []

## 症状

`validateE2eReceipt` 自称 Fail-closed RE-61 Gate 03，但一个**没有调用过 `session.step()`、没有断言、没有 trace.jsonl** 的空跑收据会被验成绿：`finalize` 把 `scenarios[0].steps` 强制 `Math.max(stepsCount,1)` 成 1，validator 的 `steps>=1` 通过；`dual_track_checks:0` 也没有被拦。用任意伪造的 `schema:999`、`status:'failed'` 与 `scenarios[0].status:'passed'` 不一致、错 scenario_id、`duration_ms:-1` 也全部返回 `[]`。这会让任何空转/报错收据被当成“通过 Gate 03”。

## 复现

```sh
node /tmp/deals-hunt-e2e-tooling/empty-receipt-repro.ts
# → top-level steps: 0, dual_track_checks: 0
# → scenarios[0].steps: 1, status: passed
# → validateE2eReceipt(empty run): []
# → trace.jsonl exists: false
# → validateE2eReceipt(forged identifiers/status/schema): []
# → validateE2eReceipt(status=failed but scenario=passed): []
```

（该脚本直接 import `probes/e2e/recorder.ts` 的 E2eRecorder/validateE2eReceipt，记录一次 request 后 finalize。）

## 预期合同

Gate 03 receipt 必须是自洽且 fail-closed：步数 =0 / `dual_track_checks=0` / 无 trace / `status` 与 `scenarios[].status` 冲突 / 未知 schema / 负 duration 必须返回非空 errors 并 FAIL。

## 根因（已证）

- `probes/e2e/recorder.ts:363`：`steps: Math.max(stepsCount, 1)`
- `probes/e2e/recorder.ts:165-169`：只在 `steps >= 1` 判断，未查 `dual_track_checks`
- `probes/e2e/recorder.ts:107-175`：未校验 `schema`、`status`/`scenarios[].status` 一致性、scenario_id、duration、deals_api_requests
- `probes/e2e/recorder.ts:341-354`：finalize 未要求 trace 存在

## 去重

搜索 `_archived/fixed_bugs` 的 receipt/validateE2eReceipt 无同题；活跃 0。


## 修法

`validateE2eReceipt` 增 schema/scenario_id/fixture_id/status/steps/dual_track_checks/duration_ms/deals_api_requests 及跨字段一致性校验；`finalize` 不再把 0 步改成 1；新增 `validateE2eRunArtifacts` 交叉校验 receipt↔manifest↔trace↔network，`finalizeValidatedE2eRun` 为唯一收口。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——收据不再是可单独伪造的 JSON，必须同 trace/network 账本对账。

## 修复判据

0 步/0 dual_track/无 trace/伪造 schema、status、scenario_id、负 duration 的收据都被 validateE2eReceipt 报错；validateE2eRunArtifacts 对缺 trace.jsonl 报 MISSING_TRACE、steps 与 trace 不符报 TRACE_STEP_MISMATCH；正常 1 步 1 oracle 收据通过。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

变更：recorder.ts 的 validateE2eReceipt/finalize/validateE2eRunArtifacts/finalizeValidatedE2eRun；runner.ts 主流程改用统一收口。验证：单测覆盖空跑、伪造 schema/status/scenario_id/负 duration/steps/dual_track、缺 trace、trace vs receipt 不一致；17/17。真实 run 生成的 receipt 经新 validator 仍 PASS（US-V8-13 等）。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/recorder.ts",
    "probes/e2e/runner.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "✖ RE-61 Gate 03 rejects an empty run instead of manufacturing one step — 1 !== 0（finalize 把 0 步伪造为 1）；forged receipt 返回 []"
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
  "premiseFalsified": "原前提假设 finalize 的 Math.max(steps,1) 兜底加上 requests_observed>=1 就足以代表 Gate 03；实测 0 步 0 断言、伪造 schema/status、无 trace 都被验成绿，已把收据与磁盘 ledger 交叉校验收口成 fail-closed 唯一门。"
}
```
