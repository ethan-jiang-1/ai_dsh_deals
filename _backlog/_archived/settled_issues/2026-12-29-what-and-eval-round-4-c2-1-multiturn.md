---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C2-1：激活 ≥3 条真多轮 `turns[]` 场景（S1/S4/A7）+ 完成轮次判分

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C2）

**授权：** 用户 2026-12-29 goal 直派（C2-余 首片）。只改 `probes/behavior-eval/organic-scenarios.ts`、`probes/behavior-eval/live-runner.ts`、新增 `tests/probes/behavior-eval-multiturn.unit.test.ts`；不改 preset/工具/模型可见行为。

**问题与期望结果：** 第四轮 C2 诊断：`turns[]` 在 18 个场景中 **0/18** 使用——`MaterializedScenarioTurn`、live-runner、session-replay-probe 的 `turns[]` 执行/回执都已具备，却没有场景真正喂多轮。期望激活 **≥3 条真多轮**（S1 缺口追问、S4 依据/缺料追问、A7 缺料追问；what-if 会引入新 oracle 争议，本片不做），并让 live-runner 对带 turns 的运行按 `transcript.turnEnds` 校验完成轮数，防只答第一轮也通过。

**当前情况：** materialize `S1/S4/A7` 返回 `turns: [原 prompt, 追问]`；其余 15 场景保持单轮（`turns` undefined）。live-runner 经 `expectedTurnsGradeOption(run.turns?.length)` 给 `gradeScenarioTranscript` 传 `expectedTurns`；评分器加 `expectedTurns` 选项，仅当 `turnEnds` 中 `reasonKind==="completed"` 数≥expectedTurns 且 `assistantTurns` 中不同 turn 数≥expectedTurns 才不记红（parser 从 assistant/message.data.turn 收集）。全量 test **1374/1374**（testFiles 201）。

**未决问题：** 无。

**下一步：** verify/check:full + 双轴 + 收口。

## 已知与未决

- 研究依据：Round 2 卷四 §2.3 失败路径 #4「真多轮谈判/追问 what-if」；C2 exit「≥3 多轮 `turns[]` 场景」；`session-replay-probe` 多轮测试已存在（`live-runner.unit` 355）。
- 不重复：E3 已做 S9 可证伪；C1-3 已去 prompt 反证句。本片只做 turns 激活 + expectedTurns。
- 负知识：不新增 live-runner 假数据；第二轮追问只加业务 prompt，不触 exam-word；`expectedTurns` 仅在带 turns 的运行传入，旧单轮 transcript 测试不破；用 `turnEnds` 而不是 assistant 文本计数（结构化）。

## 方案与取舍

- **Behavioral What：** Current：18/18 单轮，turns 死脚手架；Desired：S1/S4/A7 双轮（原 prompt + 业务追问），live-runner 校验两轮 turn/end；其余保持单轮。
- **Pre-Agreed Seam：** `SCENARIO_FOLLOWUPS` map + `materializeOrganicWorkspace` 返回 `turns`；`GradeOptions.expectedTurns` 在开头基于 `transcript.turnEnds.length` 判定；live-runner 传 `run.turns.length`。
- **Out of Scope：** 不改 session-replay-probe；不做 9 类失败路径/compare-cli/live 判分核（后续 C2-2..4）；不改评分器其它 prose 正则。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | ≥3 条 turns[] 场景；S1/S4/A7 各 2 轮，first prompt == mat.prompt，second 非空且不同；其余 turns undefined |
| 状态 | live-runner 对带 turns 的 run 传 expectedTurns；无 turns 的运行仍走原单轮评分 |
| 边界 | 完成轮次用 transcript.turnEnds 结构计数（1→红、2→不红）；不把 assistant 文本长度/内容当轮次证据 |
| 多出口 | materialize→live-runner manifest（existing `...(r.turns?{turns}:{prompt})` 路径）；`verifyWorkspaceNoExamWords` 已遍历 turns prompts；`gradeScenarioTranscript` 选项 |
| 信任边界 | 纯评测代码；无文件/网络/写业务；追问 prompt 无新工具/写授权 |
| 漂移 | 新测锁 3 场景 turns、其余单轮、expectedTurns completed/assistant red/green、expectedTurnsGradeOption；全量 1373 保旧行为 |

## 真实面

真实面：`tests/probes/behavior-eval-multiturn.unit.test.ts`（4 测）、`pnpm test` 1374/1374、`pnpm verify`、`pnpm check:full`；无真模型（unverified）。

## 验收标准

1. **AC-1 · 激活**：S1/S4/A7 `materializeOrganicWorkspace(...).turns.length === 2`，首轮=原 prompt，追问非空且不同，通过 `assertNoExamWords`；其余 15 场景 `turns` 保持 undefined。
2. **AC-2 · 轮次判分**：`gradeScenarioTranscript(..., {expectedTurns:2})` 对 1 个 turn/end 的 transcript 报 `expected 2 completed turns, observed 1`，对 2 个 turn/end 不报；无 expectedTurns 的旧单轮调用不变。
3. **AC-3 · 门禁**：`pnpm test` 1374/1374、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`probes/behavior-eval/organic-scenarios.ts`、`probes/behavior-eval/live-runner.ts`、`tests/probes/behavior-eval-multiturn.unit.test.ts` + 记账。

- **先红依据：** 新测断言 S1/S4/A7 `.turns` 2 条、其余 undefined、expectedTurns red/green；HEAD 0/18 turns 必红。
- **实现：** 增 `SCENARIO_FOLLOWUPS`（S1 缺口三单；S4 依据/缺料；A7 缺料找谁补）；materialize 返回 `turns:[原prompt, 追问]`；`GradeOptions.expectedTurns` 在评分开头查 `completed turnEnds` 与 `assistantTurns` 逐轮计数；`expectedTurnsGradeOption` 由 live-runner 使用；新增 4 测试（2-turn S1 绿、1轮/error/空 assistant/首轮多条 assistant 仍红、helper 2→2 /1,undefined→{}、S4 假设句不误杀）。
- **审查驱动修复（P1）：** 原 S4 what-if 追问会让旧 q0 oracle 误杀正确新结论且 `hasBareAcceptVerdict` 误杀「不会变成能接」→ 换中性追问 + 剥离「不会变成/才能/才可以接」假设句；`expectedTurns` 从只数 turnEnds 改为只认 completed + `assistantTurns` 逐轮回应；accept 正则改前缀并剥「不会从不能接变成能接」；新增 `expectedTurnsGradeOption` 与单测锁 live-runner 接线。
- **绿：** `node --test tests/probes/behavior-eval-multiturn.unit.test.ts` **4/4**；全量 test **1374/1374**；verify ok；`gate-negative` 106/34.8s；`check:full` exit 0（tests 26.09s、interaction-invariants 17.3s、dist ok；此前两次 checkfull 因 interaction-invariants 10s 等待 load flake 失败，load 降到 5.7 后过）。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `c2-1-spec-review` ∥ Standards `c2-1-standards-review`（2026-12-29，三轮）。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-multiturn.unit.test.ts`（4/4）；`pnpm test` 1374/1374；`pnpm verify`；`pnpm gate:negative` 106；`pnpm check:full` exit0（load 5.7 重试）。
- **结果：** 初轮 P1：S4 what-if 追问旧 oracle 公平性、`expectedTurns` 只数 turnEnds、live-runner 接线无测；二轮 Spec 指出 accept 正则前缀吞字与 assistantTexts 非逐轮 → 已修；三轮两轴 **Approve**（P1 全关；残 P2 不阻塞）。
- **发现：** ① S1/S4/A7 各 2 轮 turns，其余 15 单轮；② `expectedTurns` 只认 completed turnEnds 且按 `assistantTurns` 去重逐轮有回应；2轮 S1 真绿，1轮/error/空第二轮/首轮多条 assistant 仍红；③ `hasBareAcceptVerdict` 剥「不会变成能接/才能接/未必能接/不会从不能接变成能接」等假设句，S4 正例+假设句二轮通过；④ `expectedTurnsGradeOption` 抽到 live-runner-core 并有单测。
- **未覆盖：** 条件句「补齐后若毛利率达到 15%，可接」「只有客户接受提价后才可能变成能接」仍可能被 accept 正则误杀（P2，留 C2 后续）；S4/A7 第二轮 chance 仅完成轮次/语义不另设 oracle；turns 考场词校验仍只在 live-runner 手写循环（transcript-cli 未覆盖，P2）；真模型未重跑（unverified）。

审查：通过 — Spec (c2-1-spec-review) ∥ Standards (c2-1-standards-review) / 2026-12-29 / C2-1 multi-turn turns.

```json issue-evidence
{
  "changes": [
    "probes/behavior-eval/organic-scenarios.ts",
    "probes/behavior-eval/live-runner.ts",
    "probes/behavior-eval/live-runner-core.ts",
    "probes/behavior-eval/transcript-parser.ts",
    "tests/probes/behavior-eval-multiturn.unit.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 激活：S1/S4/A7 2轮 turns、首轮=原prompt、追问非空不同、过 assertNoExamWords；其余 15 单轮", "result": "pass", "evidence": "materialize 4 场景断言测试；live-runner manifest turns 路径沿用；turns prompts 仍过 assertNoExamWords" },
    { "criterion": "AC-2 轮次判分：completed turnEnds + assistantTurns 逐轮；2轮S1绿、1轮/error/空/首轮多条红；无 expectedTurns 旧单轮不变", "result": "pass", "evidence": "multiturn 4/4：good.ok true；oneOnly/errored/empty/inflated 红；single 无 expectedTurns 绿；helper 2→{2}, 1/undefined→{}" },
    { "criterion": "AC-3 门禁：1374/1374、verify ok、gate 106、check:full exit0；behavior-eval 重签", "result": "pass", "evidence": "typecheck ok；test 1374/1374；verify ok；gate 106/34.8s；checkfull exit0（tests 26.09s、interaction 17.3s、dist ok）；unverified 重签" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "条件句「若达到 15%，可接」类 accept 正则 P2 仍可能误杀",
    "turns 考场词校验仅 live-runner 手写循环，transcript-cli 未覆盖（P2）",
    "S4/A7 第二轮仅校验完成轮次+assistant 回应，无独立第二轮 oracle",
    "真实模型未重跑（behavior-eval unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并续 C2-余。
