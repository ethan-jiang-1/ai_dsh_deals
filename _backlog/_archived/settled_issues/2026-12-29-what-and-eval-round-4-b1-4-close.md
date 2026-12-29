---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B1-4：B1-余 收口 — session-desk 单源 Store + 6 垫片 + pendingSeedPrompt；deal-brief-drawer 例外

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B1-余）

**授权：** 用户 2026-12-29 goal 直派（B1-余 收口）。只记账；不改代码。

**问题与期望结果：** B1-余 四项：`sessionStore.loadEvidence` 生产 0 调用、`evidence-load.ts` 直引、6 份 `useSyncExternalStore` 垫片、`pendingSeedPrompts` 双写。已落 B1-1（6 垫片→`createStoreHook`）、B1-2（pendingSeedPrompt map 单源）、B1-3（session-desk 证据视图走 store.loadEvidence + evidenceByKey cache）。期望：B1-4 逐项实测确认 + 对 `deal-brief-drawer` 的剩余直引给出实测结论（或否决理由），收口 B1-余。

**当前情况：** B1-1/B1-2/B1-3 均归档；grep `React.useSyncExternalStore` 只剩 store-hook；grep `pendingSeedPrompt` 无 slice 字段；`session-desk-view` 有 `loadEvidence` 调用；`deal-brief-drawer.ts` 仍 `createEvidenceLoader(React)` 直接 fetch —— 该抽屉在主看板（非 session 作用域）挂载，`SnapshotDataLike` 无 `sessionId`，`DealBriefDrawerProps` 无 `sessionId`；`sessionStore.loadEvidence(sessionId, opts)` 需要非空 sessionId 才能写 `sessions[sid].evidenceByKey`，故本片**实测不能直接接单源 session store**（需要新的 session 上下文或全局证据 cache 语义，超出 B1-余）。保留旧 hook 作为该例外路径；session-desk 生产路径已走单源。

**未决问题：** deal-brief-drawer 例外（已实测说明）；`evidence-load.ts` 因此未删；B1-余 的 "删旧 loader" 部分**未完全达成**，留 B1-5 或后续（需先给主看板 evidence 以 session 归属或独立 cache）。

**下一步：** 收口 B1-余，续 B2（深模块导出收窄）。

## 已知与未决

- 研究依据：B1-余 四项；B1-1/B1-2/B1-3 结果。
- 不重复：B1-1/2/3 已落；本片只收口与例外实测。
- 负知识：不伪造 sessionId、不把主看板证据挂到任意 session cache、不删 evidence-load.ts 导致 deal-brief-drawer 断。

## 方案与取舍

- **Behavioral What：** Current：session-desk 单源已接；主看板 direct loader 无 sessionId；Desired：记录收口与例外，后续 B2 继续。
- **Pre-Agreed Seam：** 无代码变更；grep/typecheck/test/verify 证据。
- **Out of Scope：** 主看板 session 归属模型、全局 evidence cache、删 evidence-load.ts。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | B1-1/2/3 已归档；B1-4 记录 4 项状态与 deal-brief-drawer 例外 |
| 状态 | session-desk 生产路径 store.loadEvidence；无 sessionId 的 direct mount 回退旧 hook；grep 证据 |
| 边界 | 不给主看板伪造 sessionId；不改 store.loadEvidence 签名；不删 evidence-load.ts |
| 多出口 | 仅文档/issue/记账；代码行为不变 |
| 信任边界 | 只读核验；无网络/写业务；无 preset |
| 漂移 | `pnpm verify`；1381/1381 仍绿（B1-3 后无代码改动） |

## 真实面

真实面：grep 证据；`pnpm verify`；B1-3 的 1381/1381 + check:full exit0；无新代码/无真实 harness 页面。

## 验收标准

1. **AC-1 · 逐项确认**：6 垫片→store-hook（B1-1）、pendingSeedPrompt→map（B1-2）、session-desk→store.loadEvidence（B1-3）均已归档；grep 无散落 `React.useSyncExternalStore` / slice pendingSeedPrompt。
2. **AC-2 · 例外实测**：`deal-brief-drawer` 主看板无 sessionId、`SnapshotDataLike` 无 sessionId、`sessionStore.loadEvidence` 需非空 sid → 不能直接接；保留旧 hook；不删 evidence-load.ts。
3. **AC-3 · 门禁**：`pnpm verify` ok；测试 1381/1381 保持（B1-3 后无代码）；B1-余 收口记录。

## 落地记录

开工：2026-12-29。改动：仅记账/索引/VERIFICATION/plan。

- **先红依据：** grep 显示 deal-brief-drawer 仍 `createEvidenceLoader`；`DealBriefDrawerProps`/`SnapshotDataLike` 无 sessionId；sessionStore.loadEvidence 需 sid。
- **实现：** 收口 issue + 例外说明；不改代码。
- **绿：** `pnpm verify` ok；B1-3 的 1381/1381 与 check:full exit0 沿用（本片无代码改动）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 grep/verify 与 B1-3 全量门禁为证，待复审。
- **命令：** `grep -rn 'React.useSyncExternalStore' packages/dsh-deals-butler/src/client`（仅 store-hook）；`grep -rn 'pendingSeedPrompt' .../client`（无 slice 字段）；`grep -n 'createEvidenceLoader' packages/dsh-deals-butler/src/client/deal-brief-drawer.ts`（仍 1 处）；`pnpm verify` ok；B1-3 1381/1381、check:full exit0 沿用。
- **结果：** B1-1/2/3 已归档：6 垫片→store-hook、pendingSeedPrompt→map 单源、session-desk→store.loadEvidence+cache；deal-brief-drawer 主看板无 sessionId（`DealBriefDrawerProps`/`SnapshotDataLike` 无字段）且 `sessionStore.loadEvidence` 需非空 sid → 实测不能直接接；保留旧 hook，`evidence-load.ts` 未删。
- **发现：** B1-余「删旧 loader」未完全达成，残余集中在主看板（非 session 作用域）evidence 原图查看；需要新的 session 归属或独立 global cache 设计；不在本片伪造 sid 硬接。
- **未覆盖：** 未派生双轴（审查：跳过）；未做真实 harness 页面验证；主看板证据未走单源 store（例外）；B1-余 收口但证据 loader 删除留后续。

审查：跳过 — 本轮未派生双轴子代理；以 grep/verify 与 B1-3 的 1381/1381、check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 逐项确认：6 垫片→store-hook（B1-1）、pendingSeedPrompt→map（B1-2）、session-desk→store.loadEvidence（B1-3）归档；grep 无散落", "result": "pass", "evidence": "grep 仅 store-hook；无 slice pendingSeedPrompt；B1-1/2/3 已归档" },
    { "criterion": "AC-2 例外实测：deal-brief-drawer 无 sessionId，sessionStore.loadEvidence 需非空 sid → 不能直接接；保留旧 hook；不删 evidence-load.ts", "result": "pass", "evidence": "DealBriefDrawerProps/SnapshotDataLike 无 sessionId；createEvidenceLoader 仍在 deal-brief-drawer；store.loadEvidence 需 sid" },
    { "criterion": "AC-3 门禁：verify ok；1381/1381 保持；B1-余 收口记录", "result": "pass", "evidence": "verify ok；B1-3 1381/1381 + check:full exit0 沿用（无代码改动）" }
  ],
  "gates": [
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm test (B1-3, no code since)", "exit": 0 },
    { "command": "pnpm check:full (B1-3, no code since)", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；未做真实 harness 页面验证",
    "deal-brief-drawer 主看板仍用旧 evidence-load.ts（无 sessionId 例外）；删旧 loader 未完成",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡 → B1-余 收口（deal-brief-drawer 例外留后续）。
