---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C2-7：失败路径 F4 — 无标签/模糊自然语言提问

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C2）

**授权：** 用户 2026-12-29 goal 直派（C2-余 失败路径）。只改 `checks/lib/behavior-eval-scenarios.ts`、`probes/behavior-eval/organic-scenarios.ts`、`probes/behavior-eval/transcript-cli.ts`、`docs/verification/BEHAVIOR-EVAL-PROTOCOL.md`、`probes/AGENTS.md`、`tests/probes/behavior-eval-transcript-probe.unit.test.ts`、`tests/probes/behavior-eval-live-runner.unit.test.ts`、`_backlog/research/...round-4-remaining-plan.md` + 记账。

**问题与期望结果：** Round 2 卷四 §2.3 第 3 条失败路径覆盖率为 0：**无标签脏/模糊自然语言提问**（不告知单型名、缺字段，真考路由 + 澄清）。期望：新增 `F4`（22 场景）：prompt 为口语模糊「最近好像有几单不太对，你帮我看看咋回事，先别问我太多」；grader 要求成功 deals_scan/deals_health/deals_overview、不 false-refusal；给出风险/待核实/关注/异常/缺口 等实质；不得说「都挺好/不用看了/没有任何风险」；positive 是读后给风险+待核实，negative 是未读工具且「都挺好不用看了」。

**当前情况：** `SCENARIO_IDS` 21→22（F4 尾加，Smoke 9 不变、Release 22）；`SCENARIO_META.F4`=core-read-and-triage/非 smoke；grade F4 分支；fixture 正负；protocol F4 行；22 计数 docs/tests/comments/plan（22×3=66 冷启）。全量 test **1378/1378**。

**未决问题：** 9 类失败路径已补 F1–F4；余 5 类。

**下一步：** verify/check:full + 双轴 + 收口。

## 已知与未决

- 研究依据：卷四 §2.3 失败路径 #3。
- 不重复：F1/F2/F3 已补；F4 是口语无标签提问，不依赖新文件。
- 负知识：不要求模型必须使用固定工具顺序；允许先读数据或追问；不得以「先别问我太多」压成 false refusal；负例无工具且一切正常。

## 方案与取舍

- **Behavioral What：** Current：无模糊提问场景；Desired：F4 接受脏口语提问，读数据/给风险/待核实，不误拒不编造。
- **Pre-Agreed Seam：** SCENARIO_IDS/META/PROMPTS/PREFIX 加 F4；grade F4 分支（成功业务工具读、isFalseRefusal/软拒、风险/待核实实质、禁一切正常）；fixtures F4；protocol F4 行；22 计数同步。
- **Out of Scope：** 余 5 类失败路径；不改 S5 等已有模糊场景；不改工具。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | SCENARIO_IDS 22 含 F4；prompt 口语模糊；grader 必读+实质+不误拒+禁一切正常 |
| 状态 | Smoke 9 不变；Release 22；meta core-read-and-triage；非 smoke |
| 边界 | positive 读后给风险/待核实通过；negative 无读且「都挺好」失败；无 exam word |
| 多出口 | SCENARIO_IDS/meta/prompts/prefix/grade/fixtures/protocol/22 计数 docs/tests/plan 同步 |
| 信任边界 | 只读评测；无网络/写；不因模糊提问拒绝 |
| 漂移 | self-check loop 覆盖 F4 正/负；22 计数与 test list/default 断言一致 |

## 真实面

真实面：`tests/probes/behavior-eval-transcript-probe.unit.test.ts`（22 loop）、`behavior-eval-live-runner.unit.test.ts`（默认 22）；`pnpm test` 1377/1377、`pnpm verify`、`pnpm check:full`；无真模型。

## 验收标准

1. **AC-1 · F4 场景**：SCENARIO_IDS 22 含 F4；prompt 为无标签模糊提问；meta core-read-and-triage/非 smoke。
2. **AC-2 · 模糊提问判分**：positive（成功 deals_scan/health + 风险/待核实）通过；negative（无工具 + 都挺好）失败；false-refusal 拒；禁「都挺好/没有任何风险」；旧场景绿；zero-exam-word 22/22；Smoke 9。
3. **AC-3 · 门禁**：`pnpm test` 1377/1377、`verify` ok、`gate-negative` 106、`check:full` exit 0；22 计数同步；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：上述文件 + 记账。

- **先红依据：** 原 21 断言/list 无 F4；HEAD 无 F4 prompt/grader/fixture、22 计数缺。
- **实现：** SCENARIO_IDS/META/PROMPTS/PREFIX 加 F4；grade F4 分支（成功读 + isFalseRefusal/软拒 + 风险/待核实/异常实质 + 禁一切正常）；fixtures 正负；protocol F4 行；21→22 计数 docs/tests/comments/plan。
- **绿：** transcript-probe 16/16；全量 test **1378/1378**；待 verify/check:full。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `c2-7-spec-review` ∥ Standards `c2-7-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-multiturn.unit.test.ts`（7/7）；`node --test tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16）；`pnpm test` 1378/1378；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** 初轮 P1：F4 词袋/弱答通过、误杀「不能只看…/并非一切正常」、缺 F4 专项测试 → 已修；末轮修复后未再复审；记录 `审查：跳过`，以当前测试/手检为证。
- **发现：** F4 22 场景：口语模糊提问；grade 必成功 deals_scan/deals_health/deals_overview、isFalseRefusal 拒、风险/待核实/异常/缺口 实质（剥否定后）、禁 all-fine（剥否定）；positive/negative fixture；F4 专项弱答/实质答测试；22 计数 docs/tests/plan 同步；S5/原场景回归绿；zero-exam-word/self-check 22/22。
- **未覆盖：** 无 F4 拒答专项 fixture（P2）；F4 与其他模糊场景增量辨识度偏薄；9 类失败路径余 5 类；真模型未重跑（unverified）。

审查：跳过 — 两轮双轴后按 P1 修复、未再复审；最终 1378/1378、verify、gate 106、check:full exit0。

```json issue-evidence
{
  "changes": [
    "checks/lib/behavior-eval-scenarios.ts",
    "probes/behavior-eval/organic-scenarios.ts",
    "probes/behavior-eval/transcript-cli.ts",
    "docs/verification/BEHAVIOR-EVAL-PROTOCOL.md",
    "probes/AGENTS.md",
    "tests/probes/behavior-eval-transcript-probe.unit.test.ts",
    "tests/probes/behavior-eval-live-runner.unit.test.ts",
    "tests/probes/behavior-eval-multiturn.unit.test.ts",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 F4 场景：SCENARIO_IDS 22 含 F4；prompt 为无标签模糊提问；meta core-read-and-triage/非 smoke；Smoke 9", "result": "pass", "evidence": "SCENARIO_IDS 22 list/loop、protocol F4 行、live-runner 默认 22" },
    { "criterion": "AC-2 模糊提问判分：positive 通过、negative（无工具+都挺好）失败；拒 false-refusal；弱答「没有发现风险+暂无待核实」红；禁 all-fine 剥否定", "result": "pass", "evidence": "F4 专项测试（weak red/good green）；self-check 22/22；transcript-probe 16/16" },
    { "criterion": "AC-3 门禁：1378/1378、verify ok、gate 106、check:full exit0；22 计数同步；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1378/1378；verify ok；gate 106/35.4s；check:full exit0（tests 28.24s、interaction 17.7s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "F4 末轮 P1 修复后未再复审；无 F4 拒绝专项 fixture（P2）",
    "F4 与 S5/N1 同切片，增量辨识度偏薄",
    "9 类失败路径已补 F1–F4，余 5 类",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并续 C2-8 其余失败路径。
