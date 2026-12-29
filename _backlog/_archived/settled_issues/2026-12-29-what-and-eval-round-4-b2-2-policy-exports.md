---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B2-2：`policy` 入口导出 64→40（删无调用宽桶，Expand–Contract 第二步）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B2）

**授权：** 用户 2026-12-29 goal 直派（B2 宽桶收窄）。只改 `packages/dsh-deals-butler/src/engine/policy/index.ts` + 记账；不改 caller、不 deep import。

**问题与期望结果：** 卷一：`policy/` 入口 64 导出槽宽桶。期望：全仓 import 使用名（含 `checks/rules/archetypes.ts` 动态 import 的 `validateBuiltinClauseCatalogEntry`）实测后，删掉无调用 re-export，64→**40**；不新增 deep import、不改 caller、不改变别名；目标 ≤15 留 B2-3（需先迁 25 个剩余调用名）。

**当前情况：** `policy/index.ts` 64→**40** 导出槽（types-and-aliases 25：含 types DealArchetypeBlueprintRecord/ArchetypeProjection/ArchetypeProjectionItem/DeclarativeClauseRule/DeclarativeCostAdjuster/ExampleDealSpec/ThresholdRange/WorkflowExecutorKind/WorkflowProjectionItem/WorkflowSpec/WorkflowStageId 等；effective-policy 11；evaluator 4 含 type MoqStressScenario）。删 24 个无调用 re-export。全量 test **1381/1381**；typecheck ok；module-boundaries 仍过。

**未决问题：** ≤15 未达（40）；ledger 68 宽桶、死门面、三分身、品牌类型未做。

**下一步：** verify/check:full + 收口；续 B2-3（ledger/剩余调用迁移）。

## 已知与未决

- 研究依据：卷一 64 槽 policy 入口；B2 行。
- 不重复：B2-1 workflow 63→23；此片 policy 64→40。
- 负知识：不 deep import（module-boundaries 禁）；不改 callers；保留动态 import 使用的 validateBuiltinClauseCatalogEntry；不删仍被 import 名字。

## 方案与取舍

- **Behavioral What：** Current：policy 64 导出槽，24 个无 import；Desired：仅 40 个使用名，接口变窄；≤15 留后续。
- **Pre-Agreed Seam：** 仅 policy/index.ts；按静态+动态使用名过滤 re-export。
- **Out of Scope：** ledger；policy ≤15；branded types；三分身；死门面。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | policy 入口 64→40；全部 import 使用名（含动态）保留；module-boundaries 过；无 deep import |
| 状态 | 仅 policy/index.ts；行为/别名不变；无测试改动 |
| 边界 | 删除 24 个无调用名；typecheck+1381 tests 证无 caller 断 |
| 多出口 | 入口仍唯一 public 面；callers 经入口；无 caller 改动 |
| 信任边界 | 纯结构收窄；无网络/写业务；无 preset |
| 漂移 | 全量 1381；typecheck；verify；check:full |

## 真实面

真实面：`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`pnpm check:full`；静态/动态 import 扫描。

## 验收标准

1. **AC-1 · 宽桶收窄**：policy/index.ts 导出 64→40；仅保留实际使用名（含动态 validateBuiltinClauseCatalogEntry）与 types；无 deep import。
2. **AC-2 · 回归**：typecheck、module-boundaries、1381/1381 全绿；无 caller 改动。
3. **AC-3 · 门禁**：`pnpm test` 1381/1381、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`policy/index.ts` + 记账。

- **先红依据：** policy index 64 exports；静态+动态使用名 40；24 个无调用 re-export。
- **实现：** 按使用名过滤重写 index（40）；未改 callers；未 deep import；全量 1381/typecheck 绿。
- **绿：** typecheck；全量 test **1381/1381**；verify ok；`gate-negative` 106/48.1s；`check:full` exit0（tests 31.51s、interaction 17.9s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 typecheck/全量门禁为证，待复审。
- **命令：** 静态+动态 import 扫描；`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** policy/index.ts 64→40 导出槽：types-and-aliases 25（含 types）、effective-policy 11、evaluator 4（含 type MoqStressScenario）；保留动态 import 的 validateBuiltinClauseCatalogEntry；删 24 个无调用 re-export；未改 caller、未新增 deep import；module-boundaries 过；全量 1381 绿。
- **发现：** 静态扫描漏了 `checks/rules/archetypes.ts` 动态 import 的 `validateBuiltinClauseCatalogEntry`，加入后避免断裂；40 仍高于 ≤15，剩余调用方需后续迁移。
- **未覆盖：** 未派生双轴（审查：跳过）；未达 ≤15；ledger 68 宽桶、死门面、三分身、品牌类型未做；无导出宽度棘轮。

审查：跳过 — 本轮未派生双轴子代理；以 typecheck/1381/1381/verify/gate 106/check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/policy/index.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 宽桶收窄：policy/index.ts 64→40；仅保留实际使用名（含动态）与 types；无 deep import", "result": "pass", "evidence": "policy/index.ts 重写 40 槽；静态+动态扫描；module-boundaries 过" },
    { "criterion": "AC-2 回归：typecheck、module-boundaries、1381/1381 全绿；无 caller 改动", "result": "pass", "evidence": "typecheck ok；module-boundaries ok；full test 1381/1381" },
    { "criterion": "AC-3 门禁：1381/1381、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1381/1381；verify ok；gate 106/48.1s；check:full exit0（tests 31.51s、interaction 17.9s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=360000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；未达 ≤15（40）；无导出宽度棘轮",
    "ledger 宽桶、死门面、三分身、品牌类型未做",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡并续 B2-3。
