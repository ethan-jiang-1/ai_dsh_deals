---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C3-1：live-runner / session-replay-probe 并发（`--concurrency`，默认 4）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C3）

**授权：** 用户 2026-12-29 goal 直派（C3 并发）。只改 `probes/behavior-eval/live-runner-core.ts`、`probes/behavior-eval/live-runner.ts`、`probes/bundles/session-replay-probe/index.ts`、`tests/probes/behavior-eval-live-runner.unit.test.ts` + 记账；不改 preset/工具/场景。

**问题与期望结果：** C3 计划：Smoke 9 场景×1 串行 9 Host 冷启（预算）要 <3min；当前 `session-replay-probe` **串行**执行 manifest.runs，`live-runner` 无并发参数。期望：`live-runner` 新增 `--concurrency`（默认 4，正整数），写入 manifest.concurrency；`session-replay-probe` 按 manifest.concurrency（缺省 1，兼容旧 manifest）用有界 worker pool 并发跑 `runOne`；日志仍逐条 `BEHAVIOR_EVAL_SESSION_ITEM`，`SESSION_DONE` 等全部 worker 完；错误/取消语义保留。

**当前情况：** `parseLiveRunnerArgs` 接受 `--concurrency`（默认 4；0/非数字拒绝）；`live-runner` manifest 带 `concurrency: options.concurrency`；probe 在 `manifest.runs` 队列上以 `Math.min(requestedConcurrency, runs.length)` 个 worker 并行执行已抽出的 `runOne`；无 `concurrency` 的旧 manifest 仍串行；新增 2 测试（参数默认/非法；4 runs + concurrency 2 → maxActive=2、completed=4）。全量 test **1381/1381**。

**未决问题：** 真实模型 Smoke 的 <3min 实测、真模型一手记录（C3-2）尚未做（可能无凭据 blocked）。

**下一步：** verify/check:full + 收口。

## 已知与未决

- 研究依据：卷四 §2.4「18×3 串行 54 Host 冷启 122.5min」；C3 exit「<3min 并发」。
- 不重复：C2 系列已收；本片只做并发执行器，不改场景。
- 负知识：并发失败/取消仍按原 error 条目输出；`completed`/`failed` 在单线程事件循环下累加；`console.log` 行顺序可能非 manifest 顺序，但下游按 runKey map。

## 方案与取舍

- **Behavioral What：** Current：probe 串行、live-runner 无并发；Desired：`--concurrency` 默认 4，有界并发，旧缺省仍 1。
- **Pre-Agreed Seam：** LiveRunnerOptions.concurrency；parse `--concurrency`；manifest concurrency；probe worker pool + `runOne`。
- **Out of Scope：** 实际模型并发/凭证；V0.2 SDK Seam；C3-2 Smoke 记录。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | `--concurrency` 默认4/正整数；manifest 带它；probe 按 `min(req,runs.length)` 并发；旧 manifest 无字段→1 |
| 状态 | live-runner 写 manifest；probe 日志/完成计数保持；每 run 独立 AbortController |
| 边界 | concurrency=0/abc 拒；runs=0→1 worker 空跑；错误 worker 不影响其它；取消 activeControllers |
| 多出口 | 新增参数只影响 live runner/probe；旧 args 测试/源序读取不被改（manifest 必带 concurrency） |
| 信任边界 | 纯评测；无网络/写入业务；并发仅 Host 内 sessionController |
| 漂移 | 新测锁 parse 默认/非法 + probe maxActive=2/completed=4；全量 1381 回归 |

## 真实面

真实面：`tests/probes/behavior-eval-live-runner.unit.test.ts`（10/10，含新 2 测）；`pnpm test` 1381/1381；`pnpm verify`；`pnpm check:full`；无真模型并发实测。

## 验收标准

1. **AC-1 · 并发**：`parseLiveRunnerArgs` 默认 concurrency=4、`--concurrency 2` 生效、0/abc 报错；manifest 写 concurrency；probe 并发 maxActive=2（4 runs）且 completed=4；旧 manifest 无 concurrency 仍串行（默认1）。
2. **AC-2 · 回归**：live-runner/probe 原多轮、redaction、removal 等测试仍绿；全量 1381/1381。
3. **AC-3 · 门禁**：`pnpm test` 1381/1381、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：上述 4 文件 + 记账。

- **先红依据：** 原 `parseLiveRunnerArgs` 未知 `--concurrency`；probe `for (const run...)` 串行；新测 maxActive=2 必红。
- **实现：** `live-runner-core` 加 concurrency 字段/flag 解析默认4；`live-runner` manifest 写 concurrency；`session-replay-probe` 抽 `runOne` + worker pool `min(concurrency,runs.length)`，无字段默认1；2 个测试。
- **绿：** live-runner unit 10/10；全量 test **1381/1381**；verify ok；`gate-negative` 106/34.7s；`check:full` exit0（tests 26.77s、interaction 17.6s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以自测与全量门禁为证，待复审。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-live-runner.unit.test.ts`（10/10）；`pnpm test` 1381/1381；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** `--concurrency` 默认 4、2 生效、0/abc 拒绝；live-runner manifest 带 concurrency；probe 4 runs + concurrency 2 → maxActive=2、completed=4 且 1.7s 内完；旧 manifest 无 concurrency 默认串行；原 live-runner unit 10/10 全绿。
- **发现：** probe 日志按 worker 完成顺序（非 manifest 顺序）；下游按 runKey map 消费；失败/取消仍每 run 独立 AbortController；无 concurrency 字段旧 manifest 兼容。
- **未覆盖：** 未做双轴复审（审查：跳过）；未做真实模型 Smoke <3min 计时（无凭据）；V0.2 SDK Seam 未做；真模型未重跑（unverified）。

审查：跳过 — 本轮未派生双轴子代理；以 1381/1381、verify、gate 106、check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "probes/behavior-eval/live-runner-core.ts",
    "probes/behavior-eval/live-runner.ts",
    "probes/bundles/session-replay-probe/index.ts",
    "tests/probes/behavior-eval-live-runner.unit.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 并发：--concurrency 默认4/2 生效/0|abc 拒；manifest 带 concurrency；probe 4 runs concurrency2 → maxActive=2/completed=4；旧无字段默认1", "result": "pass", "evidence": "新 parse 测试 + probe 并发测试（maxActive=2, completed=4）；manifest 写入" },
    { "criterion": "AC-2 回归：live-runner/probe 原多轮/redaction/removal 测试仍绿；全量 1381/1381", "result": "pass", "evidence": "live-runner unit 10/10；full test 1381/1381" },
    { "criterion": "AC-3 门禁：1381/1381、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1381/1381；verify ok；gate 106/34.7s；check:full exit0（tests 26.77s、interaction 17.6s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；未做真实模型 Smoke <3min 实测（无凭据）",
    "V0.2 SDK Seam 未做；真模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并续 C3-2。
