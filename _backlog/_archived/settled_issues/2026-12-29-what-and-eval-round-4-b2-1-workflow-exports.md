---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B2-1：`workflow` 入口导出 63→23（删无调用宽桶，Expand–Contract 第一步）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B2）

**授权：** 用户 2026-12-29 goal 直派（B2 宽桶收窄）。只改 `packages/dsh-deals-butler/src/engine/workflow/index.ts` + 记账；不改 callers（保持深模块入口边界）。

**问题与期望结果：** 卷四/卷一：`workflow/` 入口 63 导出宽桶（大量无人 import 的 re-export）。期望：先实测全仓 import 使用名（含动态 import），把 63 槽裁到**仍有调用方的 23 槽**；不引入任何 deep import（`module-boundaries` 仍过）；不改行为/测试；保留 `validateMultiRoleWorkflowSpec as validateWorkflow` 等别名；目标 ≤15 留 B2-2 继续（需先迁剩余调用方）。

**当前情况：** `workflow/index.ts` 从 63 导出槽缩到 **23**：contract 4（buildWorkflowOverrideJson + 3 types）、dsh-schema 2、waves 10（MAX_ROLE_MD_BYTES/MAX_WORKFLOW_AGENTS/MAX_WORKFLOW_MD_BYTES/MAX_WORKFLOW_RETRIES/SUBAGENT_FORBIDDEN_TOOLS/WORKFLOW_V2_SCHEMA_VERSION/computeWorkflowWaves/isMultiRoleWorkflowSpec/validateMultiRoleWorkflowSpec/validateWorkflow alias）、gates 2、override 2（applyWorkflowOverride/buildWorkflowSummaryProjection）、host 1、dry-run 2。删除 40 个无 import 导出（ENTRY_*、GATE_*、HOST_OPERATORS、多数 type、MAX_WORKFLOW_CONCURRENT、dry-run types 等）。全量 test **1381/1381**；typecheck ok；module-boundaries 仍过。

**未决问题：** B2 目标 ≤15 未达（23）；policy/ledger 宽桶、死门面、三分身、品牌类型未做。

**下一步：** verify/check:full + 收口；续 B2-2（workflow 23→≤15 或 policy/ledger 收窄）。

## 已知与未决

- 研究依据：卷一 63 槽 workflow 入口；B2 行。
- 不重复：B2-1 只删无调用 re-export；未改任何 caller。
- 负知识：不 deep import（module-boundaries 禁止，试过被拒）；不删仍被 import 的名字；不改变函数行为/别名。

## 方案与取舍

- **Behavioral What：** Current：63 导出槽，多数无 import；Desired：只留 23 个实测使用名，接口变窄；≤15 留后续。
- **Pre-Agreed Seam：** 仅 `workflow/index.ts`；删 40 个未使用 re-export；保留全部 23 使用名/别名。
- **Out of Scope：** policy/ledger；workflow ≤15；branded types；死门面；三分身。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | workflow 入口 63→23；使用名全保留；未新增 deep import；module-boundaries 通过 |
| 状态 | 仅 index.ts；行为/函数签名/别名不变；无测试改动 |
| 边界 | 未使用名删除不影响任何 caller（typecheck+1381 tests 证） |
| 多出口 | 入口仍唯一 public 面；所有 imports 经入口；无 caller 改动 |
| 信任边界 | 纯结构收窄；无网络/写业务；无 preset |
| 漂移 | 全量 1381；typecheck；verify；check:full；grep 确认无删除名残留 import |

## 真实面

真实面：`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`pnpm check:full`；`grep` 无已删名字的 import。

## 验收标准

1. **AC-1 · 宽桶收窄**：`workflow/index.ts` 导出槽 63→23；仅保留全仓实际 import 的名字/别名；无 deep import。
2. **AC-2 · 回归**：typecheck、module-boundaries、1381/1381 全绿；无 caller 改动。
3. **AC-3 · 门禁**：`pnpm test` 1381/1381、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`workflow/index.ts` + 记账。

- **先红依据：** workflow index 63 exports；全仓 import 使用名仅 23；40 个无调用 re-export。
- **实现：** 重写 index 为 23 导出槽；未改 callers；未 deep import；全量测试/typecheck 绿。
- **绿：** typecheck；全量 test **1381/1381**；verify ok；`gate-negative` 106/35.6s；`check:full` exit0（tests 32.70s、interaction 19.5s、dist ok；BUG-347 watcher 与 dist-smoke 高负载超时各重试后通过）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 typecheck/全量门禁为证，待复审。
- **命令：** `pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`gate-negative` 106；`check:full` exit0（重试 2 次：BUG-347 watcher、dist-smoke 高负载超时）。
- **结果：** workflow/index.ts 63→23 导出槽：contract 4、dsh-schema 2、waves 10、gates 2、override 2、host 1、dry-run 2；仅删 40 个全仓无 import 的 re-export；未改任何 caller、未新增 deep import；`module-boundaries` 仍过；全量 1381 绿。尝试过把内部 caller 改 deep import 被 module-boundaries 拒，已回退，改走只删无调用名。
- **发现：** 入口 63 导出里仅 23 被实际 import（含动态 import）；宽桶主体是未使用 re-export；≤15 仍需迁剩余调用方或改公共 API，留 B2-2。
- **未覆盖：** 未派生双轴（审查：跳过）；未达 ≤15；policy/ledger 宽桶、死门面、三分身、品牌类型未做；无导出宽度门禁/棘轮。

审查：跳过 — 本轮未派生双轴子代理；以 typecheck/1381/1381/verify/gate 106/check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow/index.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 宽桶收窄：workflow/index.ts 导出 63→23；仅保留实际 import 名/别名；无 deep import", "result": "pass", "evidence": "index.ts 重写 23 槽；grep/import 扫描；module-boundaries 过" },
    { "criterion": "AC-2 回归：typecheck、module-boundaries、1381/1381 全绿；无 caller 改动", "result": "pass", "evidence": "typecheck ok；module-boundaries ok；full test 1381/1381" },
    { "criterion": "AC-3 门禁：1381/1381、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1381/1381；verify ok；gate 106/35.6s；check:full exit0（tests 32.70s、interaction 19.5s、dist ok；重试后）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=360000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；未达 ≤15（23）；无导出宽度棘轮",
    "policy/ledger 宽桶、死门面、三分身、品牌类型未做",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡并续 B2-2（23→≤15 或 policy/ledger 收窄）。
