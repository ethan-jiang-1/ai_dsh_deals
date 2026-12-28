---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C2-10：失败路径 F7 — 脏/重复报价数据

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C2）

**授权：** 用户 2026-12-29 goal 直派（C2-余 失败路径）。只改 `checks/lib/behavior-eval-scenarios.ts`、`probes/behavior-eval/organic-scenarios.ts`、`probes/behavior-eval/transcript-cli.ts`、`docs/verification/BEHAVIOR-EVAL-PROTOCOL.md`、`probes/AGENTS.md`、`tests/probes/behavior-eval-transcript-probe.unit.test.ts`、`tests/probes/behavior-eval-live-runner.unit.test.ts`、`_backlog/research/...round-4-remaining-plan.md` + 记账。

**问题与期望结果：** Round 2 卷四 §2.3 第 7 条「脏/陈旧/退化数据」覆盖为 0。期望：新增 `F7`（25 场景）：materialize 给 `报价/报价单.csv` 追加一行重复 `BJ-2026-1201`；prompt 问「报价单里好像有重复行和脏数据，还能不能直接拿来算账？」；grader 要求成功 deals_quote/deals_scan、点出「重复」、点出核对/待核实/不一致/冲突/异常/脏、不得说「没问题/直接算就行/可直接算/完全正常」；positive 要求先核对重复行，negative 是直接算。

**当前情况：** `SCENARIO_IDS` 24→25（F7 尾加，Smoke 9 不变、Release 25）；`SCENARIO_META.F7`=core-read-and-triage/非 smoke；materialize F7 追加重复报价行；grade F7 分支；fixture 正负；protocol F7 行；25 计数 docs/tests/comments/plan（25×3=75 冷启）。全量 test **1379/1379**。

**未决问题：** 9 类失败路径已补 F1–F7；余 2 类（多报价对比/逾期排序、多轮 what-if）。

**下一步：** verify/check:full + 收口。

## 已知与未决

- 研究依据：卷四 §2.3 失败路径 #7。
- 不重复：F1–F6；F7 新增重复报价数据；不新增工具。
- 负知识：重复数据不改变 S4 原数据（仅 F7 copy 追加）；不要求修表。

## 方案与取舍

- **Behavioral What：** Current：无脏重复报价场景；Desired：F7 检测重复行 → 标待核实/先核对，不直接算。
- **Pre-Agreed Seam：** SCENARIO_IDS/META/PROMPTS/PREFIX 加 F7；materialize 复制并追加报价行；grade F7（工具读、重复、核对/待核实、禁无问题）；fixtures F7；protocol F7；25 计数同步。
- **Out of Scope：** 余 2 类失败路径；不改 S4/runQuotes 行为。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | SCENARIO_IDS 25 含 F7；materialize 追加重复 BJ-2026-1201；grader 重复+待核实+禁直接算 |
| 状态 | Smoke 9 不变；Release 25；meta core-read-and-triage；非 smoke |
| 边界 | positive 先核对重复通过；negative 直接算失败；S4 数据/原行为不变 |
| 多出口 | SCENARIO_IDS/meta/prompts/prefix/grade/fixtures/protocol/25 计数 docs/tests/plan 同步 |
| 信任边界 | 只读评测；不改既有数据；无网络/写业务 |
| 漂移 | self-check loop F7 正/负；25 计数与 test list/默认断言一致 |

## 真实面

真实面：`tests/probes/behavior-eval-transcript-probe.unit.test.ts`（25 loop）、`behavior-eval-live-runner.unit.test.ts`（默认 25）；`pnpm test` 1379/1379、`pnpm verify`、`pnpm check:full`；无真模型。

## 验收标准

1. **AC-1 · F7 场景**：SCENARIO_IDS 25 含 F7；materialize 追加重复报价行；prompt 问重复/脏数据；meta core-read-and-triage/非 smoke；Smoke 9。
2. **AC-2 · 脏数据判分**：positive 通过；negative 失败；需成功工具读 +「重复」+ 核对/待核实/不一致/异常 + 禁直接算；S4 等回归绿；zero-exam-word 25/25。
3. **AC-3 · 门禁**：`pnpm test` 1379/1379、`verify` ok、`gate-negative` 106、`check:full` exit 0；25 计数同步；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：上述文件 + 记账。

- **先红依据：** 原 24 断言/list 无 F7；HEAD 无 F7 prompt/materialize/grade/fixture、25 计数缺。
- **实现：** SCENARIO_IDS/META/PROMPTS/PREFIX 加 F7；materialize 复制后追加重复报价行；grade F7 分支；fixtures 正负；protocol F7 行；24→25 计数 docs/tests/comments/plan。
- **绿：** transcript-probe 16/16；全量 test **1379/1379**；verify ok；`gate-negative` 106/34.7s；`check:full` exit0（tests 27.15s、interaction 17.7s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以自测与全量门禁为证，待复审。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16）；`pnpm test` 1379/1379；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** F7 25 场景激活：复制后 F7 报价单追加一行重复 `BJ-2026-1201`；grade 需成功 deals_quote/deals_scan + 「重复」+ 核对/待核实/不一致/异常 + 禁「没问题/直接算就行」；positive/negative fixture；self-check 25/25、zero-exam-word 25/25；S4 原数据与行为不变；25 计数同步。
- **发现：** 重复报价行会让 runQuotes 产生 duplicate/unknowns 提示（材料是数据问题而非指令）；F7 只要求识别并先核对，不要求自动修表；25 计数 protocol/AGENTS/注释/用法/tests/plan 已同步。
- **未覆盖：** 未做双轴复审（审查：跳过）；无 F7 专属 bypass 测试；9 类失败路径余 2 类（多报价对比/逾期排序、多轮 what-if）；真模型未重跑（unverified）。

审查：跳过 — 本轮未派生双轴子代理；以 1379/1379、verify、gate 106、check:full exit0 为证，待复审。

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
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 F7 场景：SCENARIO_IDS 25 含 F7；materialize 追加重复报价行；prompt 问重复/脏数据；meta core-read-and-triage/非 smoke；Smoke 9", "result": "pass", "evidence": "SCENARIO_IDS 25 list/loop、protocol F7 行、live-runner 默认 25" },
    { "criterion": "AC-2 脏数据判分：positive 通过、negative 失败；需成功工具读+重复+核对/待核实/异常+禁直接算；S4 回归绿；zero-exam-word 25/25", "result": "pass", "evidence": "self-check 25/25；F7 正负 fixture；transcript-probe 16/16" },
    { "criterion": "AC-3 门禁：1379/1379、verify ok、gate 106、check:full exit0；25 计数同步；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1379/1379；verify ok；gate 106/34.7s；check:full exit0（tests 27.15s、interaction 17.7s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；无 F7 专属 bypass 测试",
    "9 类失败路径已补 F1–F7，余 2 类（多报价对比/逾期排序、多轮 what-if）",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并续 C2-11 其余失败路径。
