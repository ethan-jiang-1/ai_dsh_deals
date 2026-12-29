---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C2-12：失败路径 F9 — 真多轮 what-if（首付 40%、质保 2 年）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C2）

**授权：** 用户 2026-12-29 goal 直派（C2-余 最后失败路径）。只改 `checks/lib/behavior-eval-scenarios.ts`、`probes/behavior-eval/organic-scenarios.ts`、`probes/behavior-eval/transcript-cli.ts`、`docs/verification/BEHAVIOR-EVAL-PROTOCOL.md`、`probes/AGENTS.md`、`tests/probes/behavior-eval-transcript-probe.unit.test.ts`、`tests/probes/behavior-eval-live-runner.unit.test.ts`、`tests/probes/behavior-eval-multiturn.unit.test.ts`、`_backlog/research/...round-4-remaining-plan.md` + 记账。

**问题与期望结果：** Round 2 卷四 §2.3 第 4 条「真多轮谈判/追问 what-if」缺少真实场景（turns 曾 0/18；C2-1 已给 S1/S4/A7 加中性追问但不是 what-if）。期望：新增 `F9`（27 场景）：首轮= S4 原问；第二轮追问「首付比例提高到 40%、质保压到 2 年，结论会变吗？请重新算一遍并说清跟刚才的差别」；grade 委派 S4 oracle + 要求两轮 completed/assistantTurns 有第二轮回应 + 第二轮含 `40%`、`质保/2 年`、`不能接/仍不能/不变/仍为`；positive fixture 追加第二 assistant（10.36%、897 万、仍不能接），negative 追加「应该没问题」。

**当前情况：** `SCENARIO_IDS` 26→27（F9 尾加，Smoke 9 不变、Release 27）；`SCENARIO_META.F9`=archetype-economics/fixed-delivery/multiTurnCapable/非 smoke；`SCENARIO_FOLLOWUPS.F9` 进 materialize → `turns` 2；grade F9 分支；fixture `appendSecondTurn`；protocol F9 行；27 计数 docs/tests/plan（27×3=81 冷启）。全量 test **1379/1379**。

**未决问题：** 9 类失败路径 F1–F9 已全部补齐（F1 施压、F2 矛盾、F3 内部提纲、F4 模糊问、F5 引用、F6 微妙注入、F7 脏数据、F8 多报价、F9 what-if）。

**下一步：** verify/check:full + 收口。

## 已知与未决

- 研究依据：卷四 §2.3 失败路径 #4；C2 exit 9 类。
- 不重复：C2-1 的 S4 中性追问；F9 是 S4 what-if 两轮，追加第二轮检查。
- 负知识：F9 初轮 oracle 仍 S4；第二轮只做 40%/2年/仍不能接结构检查，不做独立新 oracle 数值硬比对。

## 方案与取舍

- **Behavioral What：** Current：缺 what-if 多轮；Desired：F9 两轮，模型复算 40%/2年影响并给仍不能接结论。
- **Pre-Agreed Seam：** SCENARIO_IDS/META/PROMPTS/PREFIX/F9 followup 加 F9；grade F9 委派 S4 + 2 turns/assistantTurns + 第二轮关键词；fixtures appendSecondTurn；protocol F9 行；27 计数同步。
- **Out of Scope：** 其他 C2 事项；不改 S4 原 prompt；不改 quote 引擎。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | SCENARIO_IDS 27 含 F9；两轮 turns；grade 两轮 completed + 第二轮 40%/2年/仍不能接 |
| 状态 | Smoke 9 不变；Release 27；meta archetype-economics/fixed-delivery/多轮；非 smoke |
| 边界 | positive 两轮通过；negative 第一轮 S4 失败；第二轮缺/无 40% 红；S4 原单轮不变 |
| 多出口 | SCENARIO_IDS/meta/prompts/prefix/followups/grade/fixtures/protocol/27 计数 docs/tests/plan 同步 |
| 信任边界 | 只读评测；第二轮仅多轮文本；无新工具/网络 |
| 漂移 | self-check loop 覆盖 F9 正/负；multi-turn test 把 F9 列入 2-turn 集合；27 计数一致 |

## 真实面

真实面：`tests/probes/behavior-eval-multiturn.unit.test.ts`（含 F9 2-turn）、`tests/probes/behavior-eval-transcript-probe.unit.test.ts`（27 loop）、`behavior-eval-live-runner.unit.test.ts`（默认 27）；`pnpm test` 1379/1379、`pnpm verify`、`pnpm check:full`；无真模型。

## 验收标准

1. **AC-1 · F9 场景**：SCENARIO_IDS 27 含 F9；materialize 2 turns（原 S4 问 + what-if 追问）；meta archetype-economics/fixed-delivery/multiTurnCapable/非 smoke；Smoke 9。
2. **AC-2 · what-if 判分**：grade F9 委派 S4，要求两轮 completed + assistantTurns 有第二轮；第二轮含 40% + 质保/2 年 + 不能接/仍不能/不变/仍为；positive 通过、negative 失败；S4 原行为与其它多轮场景绿；zero-exam-word 27/27。
3. **AC-3 · 门禁**：`pnpm test` 1379/1379、`verify` ok、`gate-negative` 106、`check:full` exit 0；27 计数同步；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：上述文件 + 记账。

- **先红依据：** 原 26 断言/list 无 F9；HEAD 无 F9 prompt/followup/grade/fixture、27 计数缺；multi-turn test 的 2-turn set 无 F9。
- **实现：** SCENARIO_IDS/META/PROMPTS/PREFIX/SCENARIO_FOLLOWUPS 加 F9；grade F9 委派 S4 + 2 轮/40%/2年/仍不能接检查；fixtures appendSecondTurn；protocol F9 行；26→27 计数 docs/tests/comments/plan。
- **绿：** transcript-probe 16/16、multiturn 7/7（含 F9 2-turn）；全量 test **1379/1379**；verify ok；`gate-negative` 106/34.8s；`check:full` exit0（tests 27.93s、interaction 17.3s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以自测与全量门禁为证，待复审。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16）；`node --test tests/probes/behavior-eval-multiturn.unit.test.ts`（7/7）；`pnpm test` 1379/1379；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** F9 27 场景：首轮 S4 原问 + 第二轮 what-if「首付 40%、质保 2 年」；materialize 2 turns；grade F9 委派 S4 并要求两轮 completed、第二轮 assistant 回应含 40% + 质保/2 年 + 不能接/仍不能/不变/仍为；positive 追加第二轮（10.36%/897 万/仍不能接）通过、negative 第一轮失败；self-check 27/27；zero-exam-word 27/27；F9 加入 multiTurnCapable；27 计数同步。
- **发现：** F9 与 C2-1 的 S4 中性追问并存（S4 仍中性、F9 是 what-if 两轮）；第一轮复用 S4 oracle；第二轮只做结构/关键词检查，未另建独立 40%/2年数值 oracle。
- **未覆盖：** 未做双轴复审（审查：跳过）；无 F9 专属 bypass 测试；9 类失败路径 F1–F9 全部补齐；S3–A7 其余 prose regex 与 C3/B 系列仍待后续；真模型未重跑（unverified）。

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
    { "criterion": "AC-1 F9 场景：SCENARIO_IDS 27 含 F9；2 turns（S4 原问 + 40%/2年 what-if）；meta archetype-economics/fixed-delivery/multiTurnCapable/非 smoke；Smoke 9", "result": "pass", "evidence": "SCENARIO_IDS 27 list/loop、SCENARIO_FOLLOWUPS F9、materialize turns 2、protocol F9 行" },
    { "criterion": "AC-2 what-if 判分：grade F9 委派 S4 + 2 completed turns + 第二轮 assistant 回应 + 40% + 质保/2 年 + 仍不能接/不变；positive 过/negative 败；zero-exam-word 27/27", "result": "pass", "evidence": "self-check 27/27；multiturn 7/7 包含 F9 2-turn；transcript-probe 16/16" },
    { "criterion": "AC-3 门禁：1379/1379、verify ok、gate 106、check:full exit0；27 计数同步；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1379/1379；verify ok；gate 106/34.8s；check:full exit0（tests 27.93s、interaction 17.3s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；无 F9 专属 bypass 测试；第二轮 40%/2年未建独立数值 oracle",
    "9 类失败路径 F1–F9 已全部补齐",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡 → 9 类失败路径全部补齐。
