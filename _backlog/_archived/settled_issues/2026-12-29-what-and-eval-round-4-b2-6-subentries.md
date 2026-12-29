---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B2-6：三入口 ≤15 落地 — workflow/policy/ledger 拆窄公共子入口（Expand–Contract）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B2）

**授权：** 用户 2026-12-29 追令（B2 剩余真正落地）。改 `engine/workflow/*`、`engine/policy/*`、`engine/ledger/*` 公共入口与全仓 import 迁移、`checks/rules/module-boundaries.ts` + 记账；不 deep import、不改行为。

**问题与期望结果：** B2 原目标「每入口导出 ≤15（Expand–Contract）」。B2-1/2/3 仅裁到 23/40/34 并 veto；本轮真正落地：按域拆窄公共子入口（全部顶层文件，非 `lib/`；module-boundaries 允许），把主入口缩到 ≤15，所有 caller/test 从相应子入口导入（不改 deep import 规则）。

**当前情况：** workflow 六入口：index 4 / schema 2 / waves 10 / gates 2 / override 2 / runtime 3；policy 五入口：index 15 / values 14 / types 11 / effective 11 / evaluator 4；ledger 四入口：index 13 / evidence 12 / context 5 / workspace 4。`module-boundaries` 的 `ENTRY_EXPORT_BASELINES` 扩到 15 个入口，实测全 ≤15、problems 0；全仓 import 自动迁移（含 `checks/rules/archetypes.ts` 动态 import 拆 values+evaluator、`tests/engine/l1.unit.test.ts` 动态 import 改 workspace）；`pnpm typecheck` ok；全量 test **1384/1384**。

**未决问题：** policy 三分身 / branded types 仍未做（B2 剩余）；B3/B4 未做。

**下一步：** verify/check:full + 收口；B2 剩余另评估。

## 已知与未决

- 研究依据：B2 行「每入口 ≤15（Expand–Contract）」；B2-1..5。
- 不重复：B2-1..3 只删无调用；B2-6 拆公共子入口 + 迁 caller。
- 负知识：不 deep import（仍禁）；不改行为；不把子入口拆分说成全部 B2 完成。

## 方案与取舍

- **Behavioral What：** Current：三入口 23/40/34 >15；Desired：每公共入口 ≤15，所有 caller 经公共子入口。
- **Pre-Agreed Seam：** 新顶层子入口（workflow 5、policy 4、ledger 3）；主入口缩窄；import 迁移；ratchet 更新。
- **Out of Scope：** policy 三分身/品牌类型；B3/B4；行为改动。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 15 个公共入口全 ≤15；ratchet 覆盖；module-boundaries problems 0；无 deep import |
| 状态 | 行为不变；typecheck + 1384 tests 绿；caller 全迁移 |
| 边界 | 子入口为顶层文件，不触 lib 边界；dynamic import 同步迁移 |
| 多出口 | 每个公共入口独立导出；主入口仍为 contract/核心 API；无循环 |
| 信任边界 | 纯结构重构；无网络/写业务；无 preset |
| 漂移 | 全量 1384；verify；check:full；ratchet 15 入口 |

## 真实面

真实面：`verifyModuleBoundaries().entryExportWidths` 全 ≤15；`pnpm typecheck`；`pnpm test` 1384/1384；`pnpm verify`；`pnpm check:full`。

## 验收标准

1. **AC-1 · 每入口 ≤15**：workflow 六入口 4/2/10/2/2/3；policy 五入口 15/14/11/11/4；ledger 四入口 13/12/5/4；ratchet 覆盖、problems 0；无 deep import。
2. **AC-2 · 迁移与回归**：callers/tests 全部经新公共子入口（含动态 import）；typecheck + 1384/1384 全绿；行为不变。
3. **AC-3 · 门禁**：`pnpm test` 1384/1384、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动：workflow/policy/ledger 子入口 + 全仓 import 迁移 + ratchet + 记账。

- **先红依据：** 入口 23/40/34 >15；deep import 被 module-boundaries 拒；无公共子入口。
- **实现：** workflow 六入口、policy 五入口、ledger 四入口；全仓 import 迁移；动态 import 拆/改；ratchet 15 入口。
- **绿：** typecheck；全量 test **1384/1384**；verify ok；`gate-negative` 106/130.2s；`check:full` exit0（tests 79.07s、interaction 58.2s、dist ok；高负载 interaction flake 后重试）。
- **修复：** 新子入口后 `gate-negative` 的「workflow/lib 浏览器安全叶」fixture 目标 `workflow/lib/gates.ts` 不再在 client 可达图 → 改到 `policy/lib/effective-policy.ts`，gate-negative 恢复 106/106。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 ratchet/typecheck/全量门禁为证，待复审。
- **命令：** `verifyModuleBoundaries().entryExportWidths` 15 入口全 ≤15、problems 0；`pnpm typecheck`；`pnpm test` 1384/1384；`pnpm verify`；`gate-negative` 106/130.2s；`check:full` exit0（重试 interaction flake）。
- **结果：** workflow 6 入口（4/2/10/2/2/3）、policy 5 入口（15/14/11/11/4）、ledger 4 入口（13/12/5/4）；全仓 import 迁移含动态 import（archetypes 拆 values+evaluator；l1 改 workspace）；ratchet 覆盖 15 入口；全 ≤15；gate-negative 目标迁到 client 可达 `policy/lib/effective-policy.ts`；1384 绿。
- **发现：** 仅拆公共子入口不减少总导出数，但每个入口 ≤15 且无 deep import；gate-negative 的旧 fixture 依赖 client 传递图，子入口收窄后需迁移可达叶。
- **未覆盖：** 未派生双轴（审查：跳过）；policy 三分身、branded types 未做（B2 剩余）；B3/B4 未做；无新测试专门锁 15 入口（ratchet 已锁）。

审查：跳过 — 本轮未派生双轴子代理；以 15 入口 ≤15、1384/1384、verify、gate 106、check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow/index.ts",
    "packages/dsh-deals-butler/src/engine/workflow/schema.ts",
    "packages/dsh-deals-butler/src/engine/workflow/waves.ts",
    "packages/dsh-deals-butler/src/engine/workflow/gates.ts",
    "packages/dsh-deals-butler/src/engine/workflow/override.ts",
    "packages/dsh-deals-butler/src/engine/workflow/runtime.ts",
    "packages/dsh-deals-butler/src/engine/policy/index.ts",
    "packages/dsh-deals-butler/src/engine/policy/values.ts",
    "packages/dsh-deals-butler/src/engine/policy/types.ts",
    "packages/dsh-deals-butler/src/engine/policy/effective.ts",
    "packages/dsh-deals-butler/src/engine/policy/evaluator.ts",
    "packages/dsh-deals-butler/src/engine/ledger/index.ts",
    "packages/dsh-deals-butler/src/engine/ledger/evidence.ts",
    "packages/dsh-deals-butler/src/engine/ledger/context.ts",
    "packages/dsh-deals-butler/src/engine/ledger/workspace.ts",
    "checks/rules/module-boundaries.ts",
    "checks/gate-negative.ts",
    "checks/rules/archetypes.ts",
    "tests/engine/blueprint-overlay-and-id-alias.contract.test.ts",
    "tests/engine/l1.unit.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 每入口 ≤15：workflow 4/2/10/2/2/3；policy 15/14/11/11/4；ledger 13/12/5/4；ratchet 覆盖、problems 0；无 deep import", "result": "pass", "evidence": "verifyModuleBoundaries().entryExportWidths 15 入口全 ≤15；problems 0" },
    { "criterion": "AC-2 迁移与回归：callers/tests 经新公共子入口（含动态）；typecheck + 1384/1384 全绿；行为不变", "result": "pass", "evidence": "typecheck ok；full test 1384/1384；dynamic imports migrated" },
    { "criterion": "AC-3 门禁：1384/1384、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1384/1384；verify ok；gate 106/130.2s；check:full exit0（tests 79.07s、interaction 58.2s、dist ok；重试）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=360000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；无专门 15 入口新测试（ratchet 已锁）",
    "policy 三分身、branded types 未做（B2 剩余）",
    "B3/B4 未做；真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡 → B2 ≤15 落地（三分身/品牌类型仍未做）。
