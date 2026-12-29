---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B2-3：`ledger` 入口导出 71→34（删无调用宽桶，Expand–Contract 第三步）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B2）

**授权：** 用户 2026-12-29 goal 直派（B2 宽桶收窄）。只改 `packages/dsh-deals-butler/src/engine/ledger/index.ts` + 记账；不改 caller、不 deep import。

**问题与期望结果：** 卷一：`ledger/` 入口 68/71 导出槽宽桶（漏出大量 lib 符号）。期望：全仓 import 使用名（含动态 `computeLedgerSignature`）实测后，删掉无调用 re-export，71→**34**；不新增 deep import、不改 caller、不改变别名；目标 ≤15 留后续。

**当前情况：** `ledger/index.ts` 71→**34** 导出槽（保留 EVIDENCE_ID_PATTERN、MISSING_EXPECTED_CLOSE_ERROR、clipUtf16Safe、computeLedgerSignature、createEvidenceChecker、decorateEvidenceIds、dedupeById、disambiguateEntityIds、documentEvidence、evidenceIdOf、loadContext、loadHybridIntakeConfig、loadTable、loadWorkspaceLedger、parseInteractionRecord、parseSignalRecord、readSourceFile、resolveQuoteOpportunityId、sliceLoadedContext、snapshotEvidence、summarizeContractRecords、summarizeOpportunityRecords、summarizeReceivableRecords、tableEvidence、validateEvidenceLocator、withLedgerReadAudit + types EvidenceLike/LoadedContext/LoadedTable/ParsedOpportunityRecord/SummarizedValidReceivable/TableRowRecord/TableSourceEntry/WorkspaceLedger）。删 37 个无调用 re-export。全量 test **1381/1381**；typecheck ok；module-boundaries 仍过。

**未决问题：** 三入口仍 23/40/34，均 >15；死门面、三分身、品牌类型未做。

**下一步：** verify/check:full + 收口；续 B2-4（≤15 调用迁移或死门面/三分身）。

## 已知与未决

- 研究依据：卷一 ledger 68 槽；B2 行。
- 不重复：B2-1 workflow 63→23；B2-2 policy 64→40；此片 ledger 71→34。
- 负知识：不 deep import；不改 caller；保留动态 computeLedgerSignature；不删仍 import 名字。

## 方案与取舍

- **Behavioral What：** Current：ledger 71 导出槽，37 个无 import；Desired：仅 34 使用名；≤15 留后续。
- **Pre-Agreed Seam：** 仅 ledger/index.ts；按静态+动态使用名过滤 re-export。
- **Out of Scope：** 三入口 ≤15；branded types；三分身；死门面。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | ledger 入口 71→34；全部 import 使用名（含动态）保留；module-boundaries 过；无 deep import |
| 状态 | 仅 ledger/index.ts；行为/别名不变；无测试改动 |
| 边界 | 删 37 无调用名；typecheck+1381 tests 证无 caller 断 |
| 多出口 | 入口仍唯一 public 面；callers 经入口；无 caller 改动 |
| 信任边界 | 纯结构收窄；无网络/写业务；无 preset |
| 漂移 | 全量 1381；typecheck；verify；check:full |

## 真实面

真实面：`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`pnpm check:full`；静态/动态 import 扫描。

## 验收标准

1. **AC-1 · 宽桶收窄**：ledger/index.ts 导出 71→34；仅保留实际使用名（含动态 computeLedgerSignature）与 types；无 deep import。
2. **AC-2 · 回归**：typecheck、module-boundaries、1381/1381 全绿；无 caller 改动。
3. **AC-3 · 门禁**：`pnpm test` 1381/1381、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`ledger/index.ts` + 记账。

- **先红依据：** ledger index 71 exports；静态+动态使用名 34；37 个无调用 re-export。
- **实现：** 按使用名过滤重写 index（34）；未改 callers；未 deep import；全量 1381/typecheck 绿。
- **绿：** typecheck；全量 test **1381/1381**；verify ok；`gate-negative` 106/38.0s；`check:full` exit0（tests 32.80s、interaction 24.0s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 typecheck/全量门禁为证，待复审。
- **命令：** 静态+动态 import 扫描；`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** ledger/index.ts 71→34 导出槽；保留 26 个值名 + 8 个 type（EvidenceLike/LoadedContext/LoadedTable/ParsedOpportunityRecord/SummarizedValidReceivable/TableRowRecord/TableSourceEntry/WorkspaceLedger）；保留动态 import 的 computeLedgerSignature；删 37 个无调用 re-export；未改 caller、未 deep import；module-boundaries 过；全量 1381 绿。
- **发现：** ledger 入口 71 槽中仅 34 个被 import；三入口仍 23/40/34，均高于 ≤15；后续需迁移调用方或调整公共 API，否则只能算收窄进展而非 B2 完成。
- **未覆盖：** 未派生双轴（审查：跳过）；未达 ≤15；死门面、policy 三分身、品牌类型未做。

审查：跳过 — 本轮未派生双轴子代理；以 typecheck/1381/1381/verify/gate 106/check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/ledger/index.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 宽桶收窄：ledger/index.ts 71→34；仅保留实际使用名（含动态）与 types；无 deep import", "result": "pass", "evidence": "ledger/index.ts 重写 34 槽；静态+动态扫描；module-boundaries 过" },
    { "criterion": "AC-2 回归：typecheck、module-boundaries、1381/1381 全绿；无 caller 改动", "result": "pass", "evidence": "typecheck ok；module-boundaries ok；full test 1381/1381" },
    { "criterion": "AC-3 门禁：1381/1381、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1381/1381；verify ok；gate 106/38.0s；check:full exit0（tests 32.80s、interaction 24.0s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=360000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；未达 ≤15（34）；无导出宽度棘轮",
    "死门面、policy 三分身、品牌类型未做",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡并续 B2-4。
