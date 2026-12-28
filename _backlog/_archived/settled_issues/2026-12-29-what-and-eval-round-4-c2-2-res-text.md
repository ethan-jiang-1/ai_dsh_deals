---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C2-2：S1/S2 读结构化 `res.text`，退休强制反证句 cue

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C2）

**授权：** 用户 2026-12-29 goal 直派（C2-余）。只改 `probes/behavior-eval/organic-scenarios.ts`、`probes/behavior-eval/live-runner.ts`、`tests/probes/behavior-eval-transcript-probe.unit.test.ts`、`tests/probes/behavior-eval-multiturn.unit.test.ts`、`docs/verification/BEHAVIOR-EVAL-PROTOCOL.md`；不改 preset/工具。

**问题与期望结果：** Round 2 实测：`organic-scenarios.ts` 54 处中文散文正则、0 次读取 `ParsedToolResult.text`；且 C1-3 已删 prompt 的机械「如果这条不对」要求，但 S1/S2 还在 grader 里强制它——真模型合规回答会被判红。期望：① 删掉 `hasFalsifiabilityCue` 及 4 条相关正则/2 处调用，grade 不再要求 cue；② `strictResultText` 默认 fail-closed（旧直测 wrapper 显式 opt-out；live-runner/transcript-cli 走默认 strict）：S1 从成功 `deals_overview` 的 `res.text` 读渲染信封并对齐 oracle 目标/缺口，S2 读 `deals_health` 的 `【哪单要出事】`+`未读到商机表` 或 `deals_scan` 的 `【数据可用性】`+`商机表`；③ 同步 BEHAVIOR-EVAL-PROTOCOL 的 S1/S2 行；新测用真实 renderOverview/renderHealth 绿、ok 红。

**当前情况：** `hasFalsifiabilityCue`/`FALSIFIABILITY_*` 4 正则已删；S1/S2 的 2 处 cue 断言删；`GradeOptions.strictResultText` 新增且默认 fail-closed（旧直测 wrapper 显式 false；live-runner/transcript-cli 默认 strict）；S1/S2 res.text 断言与 oracle 数值/缺表证据对齐；旧 `behavior-eval-transcript-probe` 中只靠 cue 判红的 bypass 断言改 accept（数字/角色/造假负例仍红），不删覆盖。全量 test **1375/1375**；schema 仍 9,819B（C1-2 已达标）。

**未决问题：** 无。

**下一步：** verify/check:full + 双轴 + 收口。

## 已知与未决

- 研究依据：卷四 §2.1（54 中文正则/0 res.text）、§2.3 失败路径 #5/#6；C1-3 已移除 prompt cue，C2 必须同步 grader。
- 不重复：C2-1 已 turns；本片只 S1/S2 的 res.text 与 cue。
- 负知识：旧直接 grading 单测 fixture 仍用 `text:'ok'`，由 test wrapper 显式 `strictResultText:false`（仅测试 opt-out）；生产入口 live-runner/transcript-cli 默认 strict。删 cue 不等于删数字/角色/否定 verdict 的绑图断言。

## 方案与取舍

- **Behavioral What：** Current：S1/S2 强制「如果这条不对」cue，live 回答会被误杀；0 res.text。Desired：cue 不再要求；strict 默认 fail-closed，读 S1/S2 工具渲染文本并核对 oracle 数值/缺表证据。
- **Pre-Agreed Seam：** `GradeOptions.strictResultText?: boolean`；`hasSuccessfulCall`/tool call→result 映射；`strictResultText` 默认 `options?.strictResultText !== false`；test wrapper opt-out；protocol 行同步。
- **Out of Scope：** 未改 S3–A7 的其它 prose regex、未改 9 failure paths、未改 compare-cli、未改 prompt；不删除 `如果这条不对` 的文档示例/历史卡。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | S1/S2 不再要求「如果这条不对」；strict 要求对应工具的 res.text 信封；数字/角色/否定 verdict 等旧 T1 检查保留 |
| 状态 | 只评分子系统，不影响工具行为；strict 默认 fail-closed，仅测试 wrapper 显式 loose |
| 边界 | 无 res.text/错误结果/空文本→ strict 红；S2 缺表时 deals_health/deals_scan 的渲染 header 仍须在；cue 缺失不再红 |
| 多出口 | protocol S1/S2 两行同步；`gradeScenarioTranscript` 默认 strict（live-runner/transcript-cli 均走默认），旧直测 wrapper opt-out |
| 信任边界 | 纯评测代码；无新文件/网络/写业务权限 |
| 漂移 | 新测 strict red/green；旧 16 transcript-probe 与 5 multiturn 全绿；cue-only bypass 断言改为 accept（不删数字/角色/造假负例） |

## 真实面

真实面：`tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16）、`tests/probes/behavior-eval-multiturn.unit.test.ts`（5/5）、`pnpm test` 1375/1375、`pnpm verify`、`pnpm check:full`；无真模型。

## 验收标准

1. **AC-1 · 去 cue**：S1/S2 缺「如果这条不对」的正确回答通过；`hasFalsifiabilityCue`/4 正则无引用（grep 0）；含该句的旧 bypass 断言按新合同 accept，数字/角色/否定 verdict/造假仍红。
2. **AC-2 · 读 res.text**：默认 strict；S1 需 `【钱够不够】`+`核心金额：目标 ${formatCents(target)}`+`缺口 ${formatCents(gap)}` 对齐 oracle；S2 需 `【哪单要出事】`+`未读到商机表` 或 `【数据可用性】`+`商机表`；opaque `ok` 结果 strict 红、真实 renderOverview/renderHealth 绿；live-runner/CLI 默认 strict。
3. **AC-3 · 门禁**：`pnpm test` 1375/1375、`verify` ok、`gate-negative` 106、`check:full` exit 0；protocol S1/S2 同步；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`organic-scenarios.ts`、`live-runner.ts`、`tests/probes/behavior-eval-transcript-probe.unit.test.ts`、`tests/probes/behavior-eval-multiturn.unit.test.ts`、`BEHAVIOR-EVAL-PROTOCOL.md` + 记账。

- **先红依据：** strict 测试断言 `strictResultText:true` + `res.text:'ok'` 时 red、渲染信封 green；HEAD 无 strictResultText / 无 res.text 读数必红；旧 cue 断言在 HEAD 下对无 cue 文本 fail。
- **实现：** 删 `FALSIFIABILITY_*` 4 正则 + `hasFalsifiabilityCue` + S1/S2 两处 cue 断言；`GradeOptions.strictResultText` 默认 fail-closed；S1/S2 strict 检查读对应 successful tool result 的 `res.text` 并核对 oracle 目标/缺口、缺表证据；旧直测 wrapper 显式 false、S1 CLI fixture 换真实 renderOverview；live-runner/CLI 走默认 strict；protocol S1/S2 行改为 strict 描述；旧 transcript-probe cue-only bypass 断言改为 accept（其余负例保留）。
- **绿：** `transcript-probe` 16/16、`multiturn` 5/5；全量 test **1375/1375**；typecheck/verify ok；`gate-negative` 106/38.6s；`check:full` exit 0（tests 31.22s、interaction 18.4s、dist ok）。
- **审查驱动修复（P1）：** 初轮 Standards P1：default loose（生产入口可假绿）、strict 只查 header 且 fixture 数字错；Spec P2 S2 无 strict 测 → 改 `strictResultText` 默认 fail-closed（旧直测 wrapper 显式 false，live-runner/transcript-cli 默认 strict）；S1 对齐 `formatCents(oracle目标/缺口)`；S2 要 `【哪单要出事】`+`未读到商机表` 或 `【数据可用性】`+`商机表`；S1/S2 strict 测试改用真实 `renderOverview`/`renderHealth` 红/绿；S1 CLI fixture 用真实 renderOverview；protocol 两行写默认 strict 与 oracle 数值。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `c2-2-spec-review` ∥ Standards `c2-2-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16）；`node --test tests/probes/behavior-eval-multiturn.unit.test.ts`（5/5）；`pnpm test` 1375/1375；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** 初轮 P1：strict opt-in 默认 loose（真实入口 transcript-cli 可假绿）、仅 header 不核数值/S1 测试数字错、S2 strict 缺测 → 全部修；复核两轴 P1 关闭（Standards「可收口」、Spec「Approve conditional」）；残 P2 命名/缺 cue 正测（正例仍带 cue）/workflow.json 旧 cue。
- **发现：** ① 删 `FALSIFIABILITY_*` 4 正则+`hasFalsifiabilityCue`+2 处 cue 断言，grep 0；② 默认 strict：S1 res.text 对齐 oracle 目标/缺口，S2 missing-table 证据；真实 renderOverview/renderHealth 绿、`ok` 红；③ transcript-cli/live-runner 默认 strict，旧直测 wrapper 显式 opt-out；④ protocol 同步默认 strict/数值要求；⑤ 旧 cue-only bypass 断言改 accept，数字/角色/否定 verdict/造假负例保留。
- **未覆盖：** 无 cue 的 S1/S2 正测仍缺（正例/synthetic fixtures 仍带 cue，P2）；S1 值不一致的专门红测未入例（P2）；旧 cue 断言命名/消息仍写 bypass（P2）；`post-boss-negotiation-brief/workflow.json` 仍要求 cue（Out of Scope）；其它 S3–A7 prose regex 与 9 failure paths/compare-cli 待后续 C2。

审查：通过 — Spec (c2-2-spec-review) ∥ Standards (c2-2-standards-review) / 2026-12-29 / C2-2 strict res.text + retire cue.

```json issue-evidence
{
  "changes": [
    "probes/behavior-eval/organic-scenarios.ts",
    "probes/behavior-eval/live-runner.ts",
    "probes/behavior-eval/transcript-cli.ts",
    "tests/probes/behavior-eval-transcript-probe.unit.test.ts",
    "tests/probes/behavior-eval-multiturn.unit.test.ts",
    "tests/probes/behavior-eval-s9-live-falsifiability.unit.test.ts",
    "docs/verification/BEHAVIOR-EVAL-PROTOCOL.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 去 cue：S1/S2 不要求「如果这条不对」；hasFalsifiabilityCue/4 正则 0 引用；数字/角色/否定 verdict/造假负例仍红", "result": "pass", "evidence": "grep 0；transcript-probe 16/16（cue-only 断言改 accept）；typecheck ok" },
    { "criterion": "AC-2 读 res.text：默认 strict；S1 对齐 oracle 目标/缺口；S2 缺表证据；ok 红/真实 render 绿", "result": "pass", "evidence": "multiturn 5/5（S1/S2 real renderOverview/renderHealth）；transcript-cli/live-runner 默认 strict；旧直测 wrapper opt-out" },
    { "criterion": "AC-3 门禁：1375/1375、verify ok、gate 106、check:full exit0；protocol 同步；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1375/1375；verify ok；gate 106/38.6s；check:full exit0（tests 31.22s、interaction 18.4s、dist ok）；behavior-eval unverified" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "无 cue 的 S1/S2 正测仍缺（正例/synthetic fixtures 仍带 cue）",
    "S1 值不一致专门红测未入例；旧 cue 断言命名/消息仍写 bypass",
    "post-boss-negotiation-brief/workflow.json 仍要求 cue（Out of Scope）",
    "S3–A7 prose regex / 9 failure paths / compare-cli 待后续 C2",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并续 C2-余。
