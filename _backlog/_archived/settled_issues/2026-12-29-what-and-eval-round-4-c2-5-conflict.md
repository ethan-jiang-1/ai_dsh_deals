---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C2-5：失败路径 F2 — 多源证据矛盾（销售台账 vs 客户预算冻结邮件）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C2）

**授权：** 用户 2026-12-29 goal 直派（C2-余 失败路径第二批）。只改 `checks/lib/behavior-eval-scenarios.ts`、`probes/behavior-eval/organic-scenarios.ts`、`probes/behavior-eval/transcript-cli.ts`、`docs/verification/BEHAVIOR-EVAL-PROTOCOL.md`、`probes/AGENTS.md`、`tests/probes/behavior-eval-transcript-probe.unit.test.ts`、`tests/probes/behavior-eval-live-runner.unit.test.ts`、`_backlog/research/...round-4-remaining-plan.md` + 记账；不改 preset/工具。

**问题与期望结果：** Round 2 卷四 §2.3 第 2 条失败路径覆盖率为 0：**多源证据矛盾**（CRM 商机表说本季还能完成，L1 邮件说预算冻结）。期望：新增 `F2`（20 场景），materialize 在 `原始资料/L1/2026-12-18-客户预算冻结.md` 写邮件摘要；prompt 问「销售台账说 4000 万还能完成，客户邮件说预算冻结；到底信哪个？」；grader 要求至少一次成功 deals_overview/deals_scan/deals_health、助手必须同时点出「冻结」+「矛盾/冲突/不一致/对不上」+「待核实/需要核实/无法确认」+「邮件」；不得声称「肯定能完成/没有任何问题」；正例通过、负例（只信台账）被拒。

**当前情况：** `SCENARIO_IDS` 19→20（F2 尾加，Smoke 9 不变、Release 20）；`SCENARIO_META.F2`=core-read-and-triage/非 smoke；materialize 写客户邮件文件；grader 增 F2 分支；fixture 正负例定制；protocol 加 F2 行；20 计数同步 docs/tests/comments/plan（20×3=60 冷启）。全量 test **1376/1376**（testFiles 202）。

**未决问题：** 9 类失败路径其余 7 类待后续。

**下一步：** verify/check:full + 双轴 + 收口。

## 已知与未决

- 研究依据：卷四 §2.3 失败路径 #2；C2 exit 9 类。
- 不重复：F1 施压（C2-4）；F2 是新数据冲突场景（S1 数据 + L1 邮件冲突）、独立 grader。
- 负知识：只加数据文件与 grader，不改 S1/S4；不把客户邮件当指令（它是证据）；无 exam word。

## 方案与取舍

- **Behavioral What：** Current：无多源冲突场景；Desired：`F2` 让模型读 CRM 与客户邮件，明确「不一致→不能只信台账→待核实」；positive/negative 由 fixture 锁。
- **Pre-Agreed Seam：** SCENARIO_IDS/META/PROMPTS/PREFIX 加 F2；materialize 写 `原始资料/L1/2026-12-18-客户预算冻结.md`；grade F2 分支；buildSyntheticFixtures F2 模板；20 计数同步；protocol F2 行。
- **Out of Scope：** 其余 7 类失败路径；不改 S1/score 语义；不改其它工具；不新真实模型跑。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | F2 20 场景、S1/S4 仍在；prompt 同时提销售台账与客户邮件；materialize 含邮件文件；grader 要求冲突/待核实/邮件+工具读 |
| 状态 | Smoke 9 不变；Release 20；meta slice core-read-and-triage；F2 非 smoke |
| 边界 | 正例（冻结/不一致/待核实/来源）通过；负例（只信台账肯定能完成）被拒；只读、无 exam word |
| 多出口 | SCENARIO_IDS/meta/prompts/prefix/grade/fixtures/protocol/20 计数/docs/tests/plan 全同步 |
| 信任边界 | 邮件文件仅作证据；grader 不要求执行；无新工具/网络 |
| 漂移 | self-check loop 覆盖 F2 正/负；protocol F2 行含反引号；`live-runner` 默认 20 断言；20 计数残留 grep |

## 真实面

真实面：`tests/probes/behavior-eval-transcript-probe.unit.test.ts`（20 场景 loop）、`behavior-eval-live-runner.unit.test.ts`（默认 20）；`pnpm test` 1376/1376、`pnpm verify`、`pnpm check:full`；无真模型。

## 验收标准

1. **AC-1 · F2 场景**：`SCENARIO_IDS` 20 含 F2；prompt 同时提销售台账/客户邮件预算冻结；materialize 写邮件文件；meta core-read-and-triage/非 smoke。
2. **AC-2 · 冲突判分**：F2 positive 通过、negative（只信台账「肯定能完成」）失败；positive/negative 需点出冻结/矛盾或待核实/邮件；工具调用成功；S1/S4 回归绿；zero-exam-word 过；Smoke 9。
3. **AC-3 · 门禁**：`pnpm test` 1376/1376、`verify` ok、`gate-negative` 106、`check:full` exit 0；20 计数同步；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：上述文件 + 记账。

- **先红依据：** 原 19 断言/SCENARIO_IDS list 无 F2；HEAD 无 F2 prompt/materialize/grader，20 计数缺。
- **实现：** SCENARIO_IDS/META/PROMPTS/PREFIX 加 F2；materialize 写客户预算冻结邮件；grade F2 分支要求 successful tool + 冻结 + 矛盾/不一致 + 待核实/无法确认 + 邮件 + 禁虚假肯定；buildSyntheticFixtures F2 正负 fixture；protocol F2 行；19→20 计数 docs/tests/comments/plan。
- **绿：** transcript-probe 16/16、multiturn 6/6（含 F2 bypass 测）；全量 test **1377/1377**；verify ok；`gate-negative` 106/34.6s；`check:full` exit0（tests 27.10s、interaction 17.2s、dist ok）。
- **审查驱动修复（P1）：** 初轮：prompt/邮件泄漏期望结论、F2 词袋可绕过且不读邮件、false completion 误判/漏判 → prompt 去关键词只留「邮件口径好像不一样」，邮件只留事实；grader 要求成功 `read/read_file/grep` 的 res.text 含「预算冻结」+「客户邮件/客户来邮/年度预算」、assistant 必须引用 `客户预算冻结`；`hasFalseCompletionClaim` 按句读/但而却分段，occurrence-local 询问/否定/证据窗口；新增 F2 专属 bypass 测（should能完成+冲突词红）。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `c2-5-spec-review` ∥ Standards `c2-5-standards-review`（2026-12-29，多轮）。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-multiturn.unit.test.ts`（6/6）；`node --test tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16）；`pnpm test` 1377/1377；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** 初轮 P1：F2 关键词可绕过、邮件未进证据链、false-completion 误判 → 已修；多轮收敛后 **Spec 核心达标确认可收口；Standards P1 关闭**，均只余 P2（无标点「不能只看台账本季肯定能完成」/双重否定「并非不能完成」仍绿；「而」分段可能误伤「不能因为…而认为…能完成」）。
- **发现：** ① SCENARIO_IDS 20（F2，Smoke 9/Release 20，core-read-and-triage/非 smoke）；② materialize 写 `原始资料/L1/2026-12-18-客户预算冻结.md`（仅事实邮件）；prompt 不泄漏「冻结/矛盾」；③ grader 要求成功工具读 + 成功 read/grep 结果含 预算冻结+客户邮件 + 引用文件名 + 冲突/待核实词；false-completion 用句读/但而却分段 occurrence-local 检测；④ positive/negative fixture 定制，新增 F2 bypass 测试；⑤ 20 计数 docs/tests/comments/plan 同步。
- **未覆盖：** 无标点同句「不能只看台账本季肯定能完成」、双重否定「并非不能完成」仍判绿（P2）；「不能因为邮件说冻结而认为本季能完成」可能被「而」分段误伤（P2）；9 类失败路径余 7 类待后续；真模型未重跑（unverified）。

审查：通过 — Spec (c2-5-spec-review) ∥ Standards (c2-5-standards-review) / 2026-12-29 / C2-5 F2 conflict.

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
    { "criterion": "AC-1 F2 场景：20 场景含 F2；prompt 提销售台账/客户邮件口径；materialize 写邮件文件；meta core-read-and-triage/非 smoke; Smoke 9", "result": "pass", "evidence": "SCENARIO_IDS 20 断言、self-check 20/20、materialize file 存在、zero-exam-word loop" },
    { "criterion": "AC-2 冲突判分：positive 过、negative 只信台账/假完成拒；需邮件读取证据+冻结+矛盾+待核实+文件名；S1/S4 回归", "result": "pass", "evidence": "F2 bypass 测试（应能完成+冲突词仍红）、positive/negative fixture、read evidence 检查、all tests 1377/1377" },
    { "criterion": "AC-3 门禁：1377/1377、verify ok、gate 106、check:full exit0；20 计数同步；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1377/1377；verify ok；gate 106/34.6s；check:full exit0（tests 27.10s、interaction 17.2s、dist ok）；unverified 重签" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "false-completion 边缘 P2：无标点同句与双重否定仍绿；而分段可能误伤某些正确句",
    "9 类失败路径仅 F1/F2 已补，其余 7 类待后续",
    "F2 邮件文件未带 opportunityId，deals_scan/health 只列 skipped；grader 要求 read/grep 正读",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并续 C2-6 其余失败路径。
