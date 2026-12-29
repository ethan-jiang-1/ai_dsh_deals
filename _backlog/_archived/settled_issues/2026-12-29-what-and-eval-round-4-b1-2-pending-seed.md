---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B1-2：`pendingSeedPrompt` 双写收口 — `pendingSeedPrompts` map 单源

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B1-余）

**授权：** 用户 2026-12-29 goal 直派（B1-余 结构债）。只改 `session-store/lib/types.ts`、`session-store/lib/session-slices.ts`、`tests/client/session-store.client.test.ts` + 记账；不改 preset/工具/其它行为。

**问题与期望结果：** B1-余：`pendingSeedPrompts` 双写 — `setPendingSeedPrompt` 同时写 `sessions[sid].pendingSeedPrompt` 与顶层 `pendingSeedPrompts[sid]`，consume/cancel 两处清理；消费方 `session-fusion.ts` 只读顶层 map。期望：删掉 slice 的 `pendingSeedPrompt` 字段与所有写入/清理/兜底，保留顶层 `pendingSeedPrompts` map 为单源；`pendingSeedDraftId` 仍留 slice（不在本片范围）；同步测试只断言 map。

**当前情况：** `SessionScopedState` 去掉 `pendingSeedPrompt`；`emptySessionSlice`/`setPendingSeedPrompt`/`consumePendingSeedPrompt`/`cancelPendingSeedPrompt` 只维护顶层 map；consume 取 `state.pendingSeedPrompts[sid] ?? null`；测试 `session-store.client.test.ts` 删除 slice 字段断言，保留 map 断言；全量 test **1381/1381**。

**未决问题：** B1-余 余：`sessionStore.loadEvidence` 生产 0 调用、`evidence-load.ts` 直引（session-desk-view / deal-brief-drawer）。

**下一步：** verify/check:full + 收口；续 B1-3 evidence loader。

## 已知与未决

- 研究依据：B1-余「`pendingSeedPrompts` 双写」。
- 不重复：B1-1 store hook；此片只 pendingSeedPrompt；不碰 draftId/evidence。
- 负知识：保留 `pendingSeedDraftIds`/`slice.pendingSeedDraftId`；`session-fusion.ts` 读 map 不变；不改变 consume/cancel 语义。

## 方案与取舍

- **Behavioral What：** Current：prompt 存两处；Desired：仅顶层 `pendingSeedPrompts` map 单源，slice 无 prompt 字段。
- **Pre-Agreed Seam：** `SessionScopedState` 去掉 `pendingSeedPrompt`；session-slices 读写只用 map；测试同步。
- **Out of Scope：** evidence loader/loadEvidence 接线；draftId；其它 B1-余。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | slice 不再有 pendingSeedPrompt；set/consume/cancel 只用顶层 map；session-fusion 读取不变 |
| 状态 | `pendingSeedDraftId` 仍按原逻辑；draft 关联/consume/cancel 原子性保持 |
| 边界 | set 空 prompt/无 sid 忽略；consume 返回 map 值；cancel 只删 map 与 slice draftId |
| 多出口 | 唯一写入点 setPendingSeedPrompt；consume/cancel 清理 map；无其它 reader of slice field |
| 信任边界 | 纯 client state；无网络/写业务；无 preset |
| 漂移 | 全量 1381；grep `pendingSeedPrompt` 无 slice 字段（仅 map 名） |

## 真实面

真实面：`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`pnpm check:full`；grep 确认无 `sessions.*pendingSeedPrompt`。

## 验收标准

1. **AC-1 · 单源**：`SessionScopedState` 无 `pendingSeedPrompt`；set/consume/cancel 只读写顶层 `pendingSeedPrompts` map；draftId 仍原样。
2. **AC-2 · 行为**：set/consume/cancel 跨会话行为不变；`session-fusion` 读 map 不变；测试更新只断言 map；全量 1381/1381。
3. **AC-3 · 门禁**：`pnpm test` 1381/1381、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：3 文件 + 记账。

- **先红依据：** `setPendingSeedPrompt` 同时写 slice 与 map；`SessionScopedState` 有重复字段；测试断言两处。
- **实现：** 删 slice 字段；set/consume/cancel 只用 map；测试删 slice 断言。
- **绿：** typecheck；全量 test **1381/1381**；verify ok；`gate-negative` 106/35.2s；`check:full` exit0（tests 29.09s、interaction 17.1s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 grep/typecheck/全量门禁为证，待复审。
- **命令：** `grep -rn 'pendingSeedPrompt' packages/dsh-deals-butler/src/client`（无 `sessions.*.pendingSeedPrompt` 字段读取）；`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** `SessionScopedState` 去掉 `pendingSeedPrompt`；`setPendingSeedPrompt`/`consumePendingSeedPrompt`/`cancelPendingSeedPrompt` 只维护顶层 `pendingSeedPrompts` map；`pendingSeedDraftId` 仍留 slice 原样；`session-fusion.ts` 读 map 不变；测试仅断言 map，全量 1381 通过。
- **发现：** 双写是 slice 字段与 map 同值冗余；消费方实际只读 map，可安全删 slice 副本；draftId 仍双份（slice + pendingSeedDraftIds）未在本片处理。
- **未覆盖：** 本轮未派生双轴（审查：跳过）；`pendingSeedDraftIds` 双份仍存在；B1-余 余 evidence loader 直引/loadEvidence 未做。

审查：跳过 — 本轮未派生双轴子代理；以 grep/1381/1381/verify/gate 106/check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-store/lib/types.ts",
    "packages/dsh-deals-butler/src/client/session-store/lib/session-slices.ts",
    "tests/client/session-store.client.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 单源：SessionScopedState 无 pendingSeedPrompt；set/consume/cancel 只读写顶层 pendingSeedPrompts map；draftId 原样", "result": "pass", "evidence": "types/session-slices 修改；grep 无 slice 字段" },
    { "criterion": "AC-2 行为：set/consume/cancel 跨会话行为不变；session-fusion 读 map 不变；测试只断言 map；1381/1381", "result": "pass", "evidence": "session-store test 更新；full test 1381/1381" },
    { "criterion": "AC-3 门禁：1381/1381、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1381/1381；verify ok；gate 106/35.2s；check:full exit0（tests 29.09s、interaction 17.1s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；pendingSeedDraftIds 双份未处理",
    "B1-余 余：evidence loader 直引/loadEvidence 未做",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡并续 B1-3（evidence loader 直引）。
