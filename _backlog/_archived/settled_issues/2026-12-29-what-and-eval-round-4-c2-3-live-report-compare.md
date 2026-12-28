---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C2-3：`compare-cli --live` 批量消费两份 live-runner 报告

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C2）

**授权：** 用户 2026-12-29 goal 直派（C2-余）。只改 `probes/behavior-eval/compare-cli.ts`、`probes/behavior-eval/live-runner-core.ts`、新增 `tests/probes/behavior-eval-live-report-compare.unit.test.ts`；不改 preset/工具/评测场景。

**问题与期望结果：** Round 2 卷四：`compare-cli.ts --live` 只接手动构造的单个 `--packet <json>`，**无批量消费两份 live-runner 报告的能力**（C2 exit：「`compare-cli --live` 批量接 live-runner 报告」）。期望：`--live --baseline-report <json> --candidate-report <json>` 批量读两份 live-runner 报告（`schema:1`, `runs[]`），按 scenario 对齐 trial、比较 pass rate：输出 improved/regressed/unchanged、整体 delta、verdict（candidate-better / candidate-worse / tie）；有 regressed 时 exit 1 / `ok:false`，否则 0；scenario 集合或 trial 数不一致报错；报告不得走 symlink；支持 `--out`；保留原 `--packet` 单包 live 模式。

**当前情况：** 现有 `--live` 先要求 `--packet`/vendors/judge；无 report 分支。实测新 CLI 测试：baseline S1 [true,false] vs candidate [true,true] → exit0 / verdict candidate-better / delta 0.5；candidate 退化 → exit1 / ok false / candidate-worse；S1 vs S2 → 非 0 + `scenarios differ`；symlink report → 非 0。全量 test **1376/1376**（testFiles 202）。

**未决问题：** 无。

**下一步：** verify/check:full + 双轴 + 收口。

## 已知与未决

- 研究依据：卷四 §2.4 制度原因 4（compare-cli --live 断开）；Blueprint C2 exit。
- 不重复：C2-1 turns、C2-2 res.text；本片只做 batch report compare。
- 负知识：不接 `/judge-cmd` 时不需要 API key；两条报告都无网络/无模型调用；`schema:1`+`runs[]` 校验；scenarioId 须在 `SCENARIO_IDS` 内；trial 正整数、ok boolean；match trial count；不比较两份不同 scenario 集合；`--baseline-report`/`--candidate-report` 任一缺失时报用法退出1；`--out` 走 `assertSafeOutPath`。

## 方案与取舍

- **Behavioral What：** Current：`--live` 只能单 packet 走盲评；无批量报告比较。Desired：`--live --baseline-report --candidate-report` 一次消费两份 live-runner report，出 per-scenario pass rate delta 与 improved/regressed/verdict，退化 exit1。
- **Pre-Agreed Seam：** `live-runner-core.compareLiveRunnerReports(baseline, candidate)` 纯函数；`compare-cli` 新增 `--baseline-report`/`--candidate-report` 分支；`--out` 复用安全写路径。
- **Out of Scope：** 不改 live-runner 报告生成；不接入 LLM judge；不改 `--compare-logs`/`--blind-ab`；不新增报告 schema 字段。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | `--live` 同时支持 packet 与两份 report 两条路；report 必须 schema:1/runs[]、scenarioId∈SCENARIO_IDS、trial≥1、ok boolean；集合/trial 一致 |
| 状态 | improved/regressed/unchanged 基于 per-scenario passRate delta；overall delta；verdict 三值；regressed→exit1/ok:false |
| 边界 | symlink/非普通文件拒绝；缺一 report 退出1+用法；空 runs 或不同 scenario 集合报错；trial 数不一致报错 |
| 多出口 | stdout JSON 与 `--out` 同内容；to stdout mode `live-runner-report-compare`；旧 `--packet` 分支不动 |
| 信任边界 | 报告文件只读、不跟随 symlink；无网络/无 API key 调用；不改 preset/模型 |
| 漂移 | 新 CLI 测试覆盖 improved/regressed/mismatch/symlink；helper `compareLiveRunnerReports` 纯函数锁；全量 1376 |

## 真实面

真实面：`tests/probes/behavior-eval-live-report-compare.unit.test.ts`、`pnpm test` 1376/1376、`pnpm verify`、`pnpm check:full`；无真模型。

## 验收标准

1. **AC-1 · 批量比较**：`compare-cli --live --baseline-report B --candidate-report C` 输出 `mode=live-runner-report-compare`，per-scenario pass rate delta；improved/regressed/unchanged/verdict；S1 1/2→2/2 → `candidate-better`、delta 0.5、exit0；退化 → `candidate-worse`、ok:false、exit1。
2. **AC-2 · Fail-closed**：scenario 集合不一致 → 报错非 0；symlink report → 非 0；缺 baseline/candidate 任一 → 用法退出1；trial 数不一致/空 runs 报错；原 `--packet` live 分支与 `--self-check` 仍过。
3. **AC-3 · 门禁**：`pnpm test` 1376/1376、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`compare-cli.ts`、`live-runner-core.ts`、新增 `tests/probes/behavior-eval-live-report-compare.unit.test.ts` + 记账。

- **先红依据：** 新 CLI 测试在 HEAD 上 `--live --baseline-report ...` 命中「缺 packet」分支 exit2 `live-missing-inputs`，不输出 batch 结果；加分支后红→绿。
- **实现：** `live-runner-core.ts` 加 `compareLiveRunnerReports`（schema/runs/scenario/trial/ok 校验；按 scenario 聚合 pass rate、整体 delta、improved/regressed/unchanged、verdict 三值）；`compare-cli.ts` 顶增 import，`--live` 分支优先处理 baseline/candidate report（双者缺一报用法；symlink/非普通文件拒；`--out` 用 assertSafeOutPath）；头部注释加用法；旧 packet 分支不变。
- **绿：** 新 CLI 测试 1/1；全量 test **1376/1376**；typecheck/verify ok；`gate-negative` 106/33.5s；`check:full` exit0（tests 27.23s、interaction 16.7s、dist ok）。
- **审查驱动修复（P1）：** 初轮 P1：trial 身份未对齐（重复 trial/[2,3] 可造假 improved）、负例/--out 测试缺口 → 报告内 `runKey` 唯一、(scenarioId,trial) 唯一且连续 1..n、两侧 trial 集合一致；报告路径逐级 symlink 检查；输出 basename；补 duplicate trial、trial mismatch、empty runs、unknown scenario、ok 非 bool、schema≠1、缺一 flag、父目录 symlink、unchanged/tie、`--out` 字节一致等测试。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `c2-3-spec-review` ∥ Standards `c2-3-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-live-report-compare.unit.test.ts`（1/1）；`pnpm test` 1376/1376；`pnpm verify`；`gate-negative` 106；`check:full` exit0（前次 runtime interaction flake 后重试）。
- **结果：** 初轮 P1：trial 身份未对齐/重复 trial 可造 improved、负例测试缺口 → 已修（runKey 唯一、trial 唯一且连续 1..n、两侧 trial 集合一致；补 10+ 负例/--out）；二轮两轴 **通过**（P1 全关；残 P2 逻辑重复、头部注释、--out 缺值旧行为）。
- **发现：** ① `compare-cli --live --baseline-report B --candidate-report C` 批量读两份 live-runner 报告，per-scenario pass rate/delta、improved/regressed/unchanged、verdict（candidate-better/worse/tie）、overall delta；改进 exit0/delta 0.5、退化 exit1/ok:false；② 报告必须 schema:1/runs[]、scenarioId∈SCENARIO_IDS、trial≥1、ok boolean；runKey 唯一、trial 唯一且连续、两侧集合一致；父目录/末级 symlink、空 runs、缺 flag 均拒；③ `--out` 与 stdout 字节一致（安全路径）；basename 输出；旧 `--packet`/`--self-check` 未动。
- **未覆盖：** 未接 LLM judge（issue Out of Scope）；`assertSafeReportPath` 与 `assertSafeOutPath` 逻辑重复；头部注释缺 `--live` 缺输入歧义说明；`--out` 缺值旧行为静默忽略；basename 无断言；真模型未重跑（unverified）。

审查：通过 — Spec (c2-3-spec-review) ∥ Standards (c2-3-standards-review) / 2026-12-29 / C2-3 live-runner report batch compare.

```json issue-evidence
{
  "changes": [
    "probes/behavior-eval/compare-cli.ts",
    "probes/behavior-eval/live-runner-core.ts",
    "tests/probes/behavior-eval-live-report-compare.unit.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 批量比较：--live --baseline-report --candidate-report 输出 mode + per-scenario delta/improved/regressed/unchanged/verdict；退化 exit1/ok:false", "result": "pass", "evidence": "新 CLI 测试 1/1：S1 1/2→2/2 candidate-better delta0.5 exit0；退化 candidate-worse exit1 ok:false；unchanged tie；per-scenario 字段实测" },
    { "criterion": "AC-2 fail-closed：scenario 集/trial 集不一致、重复 trial、空 runs、非法 schema/scenario/ok、symlink（含父目录）、缺 flag 均非0；--out 安全", "result": "pass", "evidence": "测试覆盖 duplicate trial、trial mismatch、empty、unknown scenario、null run、bad ok、schema≠1、missing flag、末级与父级 symlink；--out 字节一致" },
    { "criterion": "AC-3 门禁：1376/1376、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1376/1376；verify ok；gate 106/33.5s；check:full exit0（tests 27.23s、interaction 16.7s、dist ok）；behavior-eval unverified" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "未接 LLM judge（Out of Scope）",
    "assertSafeReportPath/assertSafeOutPath 逻辑重复；--live 缺输入注释未区分；--out 缺值旧行为静默忽略；basename 无断言",
    "该 CLI 测试含 spawn 多次，1/1 通过；真实 live-runner 报告样式的 trial 1..n 兼容",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并续 C2-余。
