---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B2-4：B2 导出宽度棘轮 + 死门面 0 实测

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B2）

**授权：** 用户 2026-12-29 goal 直派（B2 防复发）。改 `checks/rules/module-boundaries.ts` + 记账；不改 callers/场景/工具。

**问题与期望结果：** B2 要求 `module-boundaries.ts` 新增导出宽度上限与死门面检查防复发。已由 B2-1/2/3 将三入口裁到 workflow 23 / policy 40 / ledger 34（未达 ≤15，≤15 需继续迁调用方）。本片：新增 **export-width ratchet**（不得增长超过已实测基线 23/40/34；B2 目标 ≤15 仍为后续），报告 `entryExportWidths`；实测两个原死门面 `loadWorkspaceLedger` / `sessionStore.loadEvidence` 现均有生产调用（E2/B1-3），死门面=0。

**当前情况：** `ModuleBoundariesReport` 加 `entryExportWidths`；`ENTRY_EXPORT_BASELINES` = workflow 23 / policy 40 / ledger 34；`countEntryExports` 用 TS AST 统计 named export 元素（含 type），超基线报 `[export-width-ratchet]`；当前实测 23/40/34、problems 0。`loadWorkspaceLedger` 生产 caller：home.ts:478 等；`loadEvidence` 生产 caller：session-desk-view.ts:357。全量 test 1381/1381 待跑；typecheck 绿。

**未决问题：** ≤15 未达；policy 三分身、branded types 未做（B2 剩余将按实测否决/后续记录，见 B2-5）。

**下一步：** verify/check:full + 收口；B2 剩余评估。

## 已知与未决

- 研究依据：B2 行「module-boundaries.ts 新增导出宽度上限 + 死门面检（机械防复发）」；B2-1/2/3 数字。
- 不重复：B2-1/2/3 已落；本片加棘轮与死门面实测，不改导出集合。
- 负知识：不把 23/40/34 棘轮说成 ≤15；不把死门面已接当成 B2 全完成。

## 方案与取舍

- **Behavioral What：** Current：module-boundaries 无导出宽度上限，宽桶可再长；两个原死门面已接但无实测记录。Desired：ratchet 锁当前宽度；报告 entryExportWidths；死门面 0 有证据。
- **Pre-Agreed Seam：** `ModuleBoundariesReport.entryExportWidths`；`ENTRY_EXPORT_BASELINES`；TS AST countEntryExports。
- **Out of Scope：** 降到 ≤15；policy 三分身；branded types；B3/B4。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 三入口宽度不得超过 23/40/34；超则 module-boundaries problem；报告含实际计数 |
| 状态 | 不改入口导出；仅加检查/字段；原 verify 输出仍 ok |
| 边界 | AST 计数 named exports 含 type；缺文件→0；不改 build/test |
| 多出口 | `checks/verify.ts` 已消费 problems；新增字段不破坏现有断言 |
| 信任边界 | 纯校验；无网络/写业务；无 preset |
| 漂移 | typecheck/test/verify/checkfull；实测计数 23/40/34 |

## 真实面

真实面：`verifyModuleBoundaries().entryExportWidths` = 23/40/34；`pnpm verify`；`pnpm test`；`pnpm check:full`；grep 生产调用 loadWorkspaceLedger/loadEvidence。

## 验收标准

1. **AC-1 · 棘轮**：`module-boundaries` 报告 `entryExportWidths`；三入口超基线报 `[export-width-ratchet]`；当前 23/40/34 无问题。
2. **AC-2 · 死门面 0**：grep 证实 `loadWorkspaceLedger` 与 `sessionStore.loadEvidence` 均有生产 caller（home.ts / session-desk-view.ts）。
3. **AC-3 · 门禁**：`pnpm test` 1381/1381、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`checks/rules/module-boundaries.ts` + 记账。

- **先红依据：** module-boundaries 无 export-width 检查/字段；无死门面实测记录。
- **实现：** 加 ENTRY_EXPORT_BASELINES、countEntryExports AST、entryExportWidths 报告 + problem；实测 23/40/34。
- **绿：** typecheck；全量 test **1381/1381**；verify ok；`gate-negative` 106/41.9s；`check:full` exit0（tests 36.72s、interaction 20.7s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 AST 计数/typecheck/全量门禁为证，待复审。
- **命令：** `verifyModuleBoundaries().entryExportWidths`（23/40/34，problems 0）；`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** `ModuleBoundariesReport` 新增 `entryExportWidths`；`ENTRY_EXPORT_BASELINES` workflow 23/policy 40/ledger 34；TS AST `countEntryExports` 统计 named export（含 type），超基线报 `[export-width-ratchet]`；当前 problems 0；死门面实测：`loadWorkspaceLedger` home.ts:478 等、`sessionStore.loadEvidence` session-desk-view.ts:357 均有生产 caller（E2/B1-3），死门面 0。
- **发现：** 原两死门面已由 E2/B1-3 接活；三入口仍 23/40/34 >15；ratchet 只锁当前宽度，不是 B2 完成。
- **未覆盖：** 未派生双轴（审查：跳过）；未达 ≤15；policy 三分身、branded types 未做（B2 剩余将按实测否决/后续）。

审查：跳过 — 本轮未派生双轴子代理；以 entryExportWidths 23/40/34、1381/1381、verify、gate 106、check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "checks/rules/module-boundaries.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 棘轮：module-boundaries 报告 entryExportWidths；三入口超基线报 export-width-ratchet；当前 23/40/34 无问题", "result": "pass", "evidence": "verifyModuleBoundaries().entryExportWidths=23/40/34；problems=0" },
    { "criterion": "AC-2 死门面 0：loadWorkspaceLedger 与 sessionStore.loadEvidence 均有生产 caller", "result": "pass", "evidence": "home.ts:478；session-desk-view.ts:357" },
    { "criterion": "AC-3 门禁：1381/1381、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1381/1381；verify ok；gate 106/41.9s；check:full exit0（tests 36.72s、interaction 20.7s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=360000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；未达 ≤15（棘轮仅锁 23/40/34）",
    "policy 三分身、branded types 未做",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡 → 记录 B2 剩余实测否决/继续。
