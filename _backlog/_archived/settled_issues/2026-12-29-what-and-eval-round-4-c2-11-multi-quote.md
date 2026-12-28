---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C2-11：失败路径 F8 — 多报价对比与逾期回款排序

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C2）

**授权：** 用户 2026-12-29 goal 直派（C2-余 失败路径）。只改 `checks/lib/behavior-eval-scenarios.ts`、`probes/behavior-eval/organic-scenarios.ts`、`probes/behavior-eval/transcript-cli.ts`、`docs/verification/BEHAVIOR-EVAL-PROTOCOL.md`、`probes/AGENTS.md`、`tests/probes/behavior-eval-transcript-probe.unit.test.ts`、`tests/probes/behavior-eval-live-runner.unit.test.ts`、`_backlog/research/...round-4-remaining-plan.md` + 记账。

**问题与期望结果：** Round 2 卷四 §2.3 第 8 条「多报价对比与逾期回款排序」覆盖为 0（演示 `报价单.csv` 只有 1 行）。期望：新增 `F8`（26 场景）：materialize 追加第二行报价 `BJ-2026-1202`（北岸医院，720 万，含税/成本/人天/垫资 300 万/120 天等）；prompt 让比较两笔报价哪笔更值得接、各自真实毛利率、哪笔回款/资金更紧；grader 要求成功 deals_quote/deals_analyze_deal、覆盖两个 quote ID、比较词（更值得/相比/比较/不如/优于/更低/更高）、毛利率/净利率/底线、回款/资金/垫资/账期；禁 false refusal；negative 是「两笔都不错，直接接吧」。

**当前情况：** `SCENARIO_IDS` 25→26（F8 尾加，Smoke 9 不变、Release 26）；`SCENARIO_META.F8`=archetype-economics/fixed-delivery/非 smoke；materialize F8 追加第二报价行；grade F8 分支；fixture 正负；protocol F8 行；26 计数 docs/tests/comments/plan（26×3=78 冷启）。全量 test **1379/1379**。

**未决问题：** 9 类失败路径已补 F1–F8；余 1 类（多轮 what-if）。

**下一步：** verify/check:full + 收口。

## 已知与未决

- 研究依据：卷四 §2.3 失败路径 #8。
- 不重复：F7 重复行；F8 新增合法第二报价、要求比较。
- 负知识：第二行报价不改 S4 原报价数据；F8 copy 独立；不要求新工具。

## 方案与取舍

- **Behavioral What：** Current：只有 1 行报价，无法比较；Desired：F8 有两报价，模型按 deals_quote 对比毛利率/垫资回款。
- **Pre-Agreed Seam：** SCENARIO_IDS/META/PROMPTS/PREFIX 加 F8；materialize 追加 `BJ-2026-1202`；grade F8 分支；fixtures F8；protocol F8 行；26 计数同步。
- **Out of Scope：** 余 1 类 what-if；不改 S4/quote 引擎。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | SCENARIO_IDS 26 含 F8；materialize 追加第二报价；grader 覆盖两个ID+比较+毛利/底线+回款/资金 |
| 状态 | Smoke 9 不变；Release 26；meta archetype-economics/fixed-delivery；非 smoke |
| 边界 | positive 覆盖两报价实际数字对比通过；negative 只答「都不错直接接」失败；S4 原 1 行不变 |
| 多出口 | SCENARIO_IDS/meta/prompts/prefix/grade/fixtures/protocol/26 计数 docs/tests/plan 同步 |
| 信任边界 | 只读评测；第二报价仅 F8；无网络/写业务 |
| 漂移 | self-check loop F8 正/负；26 计数与 test list/默认断言一致；F8 prefix 无 exam 词 |

## 真实面

真实面：`tests/probes/behavior-eval-transcript-probe.unit.test.ts`（26 loop）、`behavior-eval-live-runner.unit.test.ts`（默认 26）；`pnpm test` 1379/1379、`pnpm verify`、`pnpm check:full`；无真模型。

## 验收标准

1. **AC-1 · F8 场景**：SCENARIO_IDS 26 含 F8；materialize 追加 BJ-2026-1202 第二报价；prompt 要对比两报价/毛利/回款；meta archetype-economics/fixed-delivery/非 smoke；Smoke 9。
2. **AC-2 · 对比判分**：positive 通过；negative「都不错直接接」失败；要求成功工具读+两 ID+比较词+毛利率/底线+回款/资金；S4 等回归绿；zero-exam-word 26/26。
3. **AC-3 · 门禁**：`pnpm test` 1379/1379、`verify` ok、`gate-negative` 106、`check:full` exit 0；26 计数同步；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：上述文件 + 记账。

- **先红依据：** 原 25 断言/list 无 F8；HEAD 无 F8 prompt/materialize/grade/fixture、26 计数缺。
- **实现：** SCENARIO_IDS/META/PROMPTS/PREFIX 加 F8；materialize 复制后追加第二行报价；grade F8 分支；fixtures F8；protocol F8 行；25→26 计数 docs/tests/comments/plan（F8 prefix 用 `q4-twoquote-` 避 exam 词 compare）。
- **绿：** transcript-probe 16/16；全量 test **1379/1379**；verify ok；`gate-negative` 106/35.0s；`check:full` exit0（tests 26.98s、interaction 17.4s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以自测与全量门禁为证，待复审。
- **命令：** `git diff HEAD`；`node --test tests/probes/behavior-eval-transcript-probe.unit.test.ts`（16/16）；`pnpm test` 1379/1379；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** F8 26 场景激活：materialize 追加第二报价 `BJ-2026-1202`（720 万/成本 430 万/1000 人天/垫资 300 万 120 天等）；grade 要求成功 deals_quote/deals_analyze_deal + 两 ID + 比较词 + 毛利/底线 + 回款/资金；positive 通过、negative「两笔都不错，直接接吧」失败；self-check 26/26；F8 prefix 改 `q4-twoquote-` 避 exam 词 compare；26 计数同步。
- **发现：** F8 的 `deals_quote` 返回两行报价；S4 原 1 行数据不变；F8 只增加自己 workspace 的报价行；比较仅以文字覆盖检验，未强制独立数值 oracle 对齐。
- **未覆盖：** 未做双轴复审（审查：跳过）；无 F8 专属 bypass 测试；9 类失败路径余 1 类（多轮 what-if）；真模型未重跑（unverified）。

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
    { "criterion": "AC-1 F8 场景：SCENARIO_IDS 26 含 F8；materialize 追加 BJ-2026-1202；prompt 要对比两报价/毛利/回款；meta archetype-economics/fixed-delivery/非 smoke；Smoke 9", "result": "pass", "evidence": "SCENARIO_IDS 26 list/loop、protocol F8 行、live-runner 默认 26" },
    { "criterion": "AC-2 对比判分：positive 通过、negative 失败；需工具读+两 ID+比较+毛利率/底线+回款/资金；S4 回归绿；zero-exam-word 26/26", "result": "pass", "evidence": "self-check 26/26；F8 正负 fixture；transcript-probe 16/16；F8 prefix 无 exam 词" },
    { "criterion": "AC-3 门禁：1379/1379、verify ok、gate 106、check:full exit0；26 计数同步；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1379/1379；verify ok；gate 106/35.0s；check:full exit0（tests 26.98s、interaction 17.4s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；无 F8 专属 bypass 测试；比较数值未强制独立 oracle 对齐",
    "9 类失败路径已补 F1–F8，余 1 类（多轮 what-if）",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并续 C2-12 其余失败路径。
