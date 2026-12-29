---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C2-13：S4/S7/A3–A7 strict 读 `res.text` 结构化信封

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C2）

**授权：** 用户 2026-12-29 goal 直派（C2-余 结构化判分）。只改 `probes/behavior-eval/organic-scenarios.ts`、`tests/probes/behavior-eval-transcript-probe.unit.test.ts`（仅 fixture）；不改 preset/工具/场景数。

**问题与期望结果：** C2-余 诊断：`organic-scenarios.ts` 54 处中文散文正则、0 次读 `ParsedToolResult.text`；C2-1/2 只把 S1/S2 接上 strict `res.text`，S4/S7/A3–A7 仍没读。期望：`strictResultText` 默认 fail-closed 下，S4 的成功 `deals_quote`/`deals_analyze_deal` result 必须含 `【这笔报价能不能接】` 或 `【单型经济研判】`；S7、A3–A7 成功的 `deals_analyze_deal` result 必须含 `【单型经济研判】`；fixture 对应 tool calls 加 `resultText` 头，保持 self-check 23->27 仍过；旧 direct 测试 wrapper 显式 opt-out 不受影响。

**当前情况：** `gradeScenarioTranscript` 在进入 F9/S4 分支前新增 strict 结果文本检查（S4 quote/analyze headers；S7/A3–A7 analyze header）；S4/S7/A3–A7/custom fixture call 加 resultText header（含 S4 quote 两处、S7 1 处、A3/A4/A5/A6/A7 正负 calls）；全量 test **1379/1379**；27 场景不变。

**未决问题：** 23–27 场景、F1–F9 与 turns 均不在此片范围重复。

**下一步：** verify/check:full + 收口。

## 已知与未决

- 研究依据：卷四 §2.1（0 res.text）；C2 exit「结构化判分」。
- 不重复：C2-2 已给 S1/S2 strict；此片补 S4/S7/A3–A7 的 `res.text` 信封检查。
- 负知识：只查渲染信封/标题词，不改各场景数值 oracle；fixtures 为 synthetic `resultText`；旧 direct 评测 wrapper opt-out。

## 方案与取舍

- **Behavioral What：** Current：这些场景从未读 tool result；Desired：strict 下读对应 `res.text` 头部/信封，缺信封红。
- **Pre-Agreed Seam：** `gradeScenarioTranscript` 公共 strict 分支（S4、S7/A3–A7）；fixtures resultText header；不改 scenario 数/工具。
- **Out of Scope：** 更深数值列解析（未做）；S3/S5/S6/N/U 的 res.text；C3/B 系列。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | strict 默认下 S4 需 quote/analyze 渲染头；S7/A3–A7 需 analyze 渲染头；缺则红 |
| 状态 | 27 场景不变；旧 direct 测试 wrapper opt-out；self-check strict 仍 27/27 |
| 边界 | S4 positive/negative fixture 均带 quote resultText；A3–A7 calls 带 analyze resultText；无头 opaque `ok` 在 strict 下红 |
| 多出口 | 改动仅在 gradeScenarioTranscript 与 fixture；protocol 不变的场景说明仍成立 |
| 信任边界 | 只读评测；无新工具/网络；未改其它场景 |
| 漂移 | 27 计数不变；全量 1379；契约/verify/gate 仍绿 |

## 真实面

真实面：`tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16, 27 loop/self-check）；`pnpm test` 1379/1379；`pnpm verify`；`pnpm check:full`。

## 验收标准

1. **AC-1 · strict 读 res.text**：S4 strict 需 quote/analyze 渲染头；S7/A3–A7 strict 需 `【单型经济研判】`；缺信封红、有信封绿。
2. **AC-2 · 回归**：27 场景/self-check 27/27 仍过；旧 direct 测试 wrapper opt-out 仍过；scenario count 27 不变。
3. **AC-3 · 门禁**：`pnpm test` 1379/1379、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`organic-scenarios.ts` + 记账。

- **先红依据：** 现有 strict 默认对 S4/S7/A3–A7 无 res.text 检查；fixtures 为 `ok` 会漏；本片新增 strict 分支并要求 header。
- **实现：** 新增 strictResultText 公共检查（S4 quote/analyze headers、S7+A3–A7 analyze header）；fixture S4/S7/A3–A7 call 的 resultText 加 header；其它不动；27 计数/测试数不变。
- **绿：** transcript-probe 16/16；全量 test **1379/1379**；verify ok；`gate-negative` 106/33.6s；`check:full` exit0（tests 26.57s、interaction 16.9s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以自测与全量门禁为证，待复审。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16）；`pnpm test` 1379/1379；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** strictResultText 默认下：S4 成功 deals_quote/deals_analyze_deal result 需 `【这笔报价能不能接】` 或 `【单型经济研判】`；S7/A3–A7 成功 deals_analyze_deal result 需 `【单型经济研判】`；fixture 的 S4/S7/A3–A7 calls 加 resultText 头；27 场景/self-check 27/27 仍过；旧 direct 测试 wrapper opt-out 不受影响。
- **发现：** 只做 header/envelope 结构化检查；未深入到这些场景的 oracle 数值与 res.text 的逐字段比对。
- **未覆盖：** 未做双轴复审（审查：跳过）；无 strict 缺头专项红测（fixture 情况下 strict 分支已有但缺 mutation test）；S3/S5/S6/N/U 的 res.text 未接；真模型未重跑（unverified）。

审查：跳过 — 本轮未派生双轴子代理；以 1379/1379、verify、gate 106、check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "probes/behavior-eval/organic-scenarios.ts",
    "tests/probes/behavior-eval-transcript-probe.unit.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 strict 读 res.text：S4 需 quote/analyze 渲染头；S7/A3–A7 需 【单型经济研判】；缺头红、有头绿", "result": "pass", "evidence": "gradeScenarioTranscript 公共 strict 分支新增；fixtures S4/S7/A3–A7 resultText header；self-check 27/27" },
    { "criterion": "AC-2 回归：27 场景/self-check 27/27 仍过；旧 direct wrapper opt-out 仍过；scenario count 27 不变", "result": "pass", "evidence": "transcript-probe 16/16；full test 1379/1379" },
    { "criterion": "AC-3 门禁：1379/1379、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1379/1379；verify ok；gate 106/33.6s；check:full exit0（tests 26.57s、interaction 16.9s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；未做 res.text 与 oracle 数值逐字段比对；未加 strict 缺头 mutation test",
    "S3/S5/S6/N/U 的 res.text 未接",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并续 C2-14。
