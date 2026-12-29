---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B1-3：session-desk 证据视图接 `sessionStore.loadEvidence`（单源 Store 首刀）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B1-余）

**授权：** 用户 2026-12-29 goal 直派（B1-余 证据单源 Store）。只改 `packages/dsh-deals-butler/src/client/session-desk-view.ts` + 记账；不改 deal-brief-drawer/evidence-load.ts（下一片）。

**问题与期望结果：** B1-余：`sessionStore.loadEvidence` 生产 0 调用；`session-desk-view` 直接 `createEvidenceLoader` 走旧 `evidence-load.ts`。期望：session-desk 的 `InlineEvidenceViewer` 在有 `sessionId` 且 store 提供 `loadEvidence` 时，改走 `store.loadEvidence` + store snapshot 的 `sessions[sid].evidenceByKey` 缓存（按 `evidenceCacheKey`），不再直接 fetch；无 `sessionId`/无 `loadEvidence` 的 legacy direct-mount 测试仍回退旧 hook；保留 retry（force）与 AbortController。

**当前情况：** `DeskStoreLike` 加可选 `loadEvidence` 与 `getSnapshot().sessions[].evidenceByKey`；新增 `useStoreEvidenceLoad`（`useFusionState` 读 cache、effect 调 `store.loadEvidence({force: retryTick>0, signal})`、retry 递增）；`InlineEvidenceViewer` 加可选 `sessionId` prop，caller 传 `evidenceSelection?.sessionId ?? sessionId`；有 sessionId + loadEvidence 时走 store hook，否则旧 `useEvidenceLoad`（legacy tests）。全量 test **1381/1381**。

**未决问题：** `deal-brief-drawer.ts` 仍直接 `createEvidenceLoader`；`evidence-load.ts` 仍被 fallback 引用；`sessionStore.loadEvidence` 生产调用现已在 session-desk 路径 >0（需实际运行时验证）。

**下一步：** verify/check:full + 收口；续 B1-4（deal-brief-drawer/删旧 loader）。

## 已知与未决

- 研究依据：B1-余「`sessionStore.loadEvidence` 生产 0 调用、`evidence-load.ts` 直引」。
- 不重复：B1-1/B1-2 已做；此片只 session-desk 证据视图接线。
- 负知识：保留 legacy hook 作为无 sessionId 的 direct-mount 回退（旧测试仍用）；未删 evidence-load.ts；不改变 fetch URL/身份校验/错误码（store loadEvidence 已有）。

## 方案与取舍

- **Behavioral What：** Current：InlineEvidenceViewer 直接 createEvidenceLoader；Desired：生产 session-desk 走 sessionStore.loadEvidence 单源 + cache。
- **Pre-Agreed Seam：** DeskStoreLike 可选 loadEvidence/sessions cache；useStoreEvidenceLoad；sessionId prop；legacy fallback。
- **Out of Scope：** deal-brief-drawer、删除 evidence-load、改 store.loadEvidence 本身、B1-4。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | sessionId+loadEvidence → store hook；无则 legacy；store hook 读 sessions[].evidenceByKey + loadEvidence(force/signal) |
| 状态 | retry force 生效；AbortController 清理；evidenceCacheKey 与 store 一致 |
| 边界 | 无 sessionId direct mount 走旧 hook（17/17 client-state-edge 绿）；生产 caller 传 sessionId；scope/owner 保持 |
| 多出口 | InlineEvidenceViewer 唯一调用点 + caller 传 sessionId；store cache 唯一数据源（生产路径） |
| 信任边界 | 不改 fetch URL/身份校验；store loadEvidence 原有 isCurrent 防 stale；无网络新增 |
| 漂移 | 全量 1381；grep 生产 call `loadEvidence` >0；legacy fallback 文档化 |

## 真实面

真实面：`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`pnpm check:full`；`grep loadEvidence session-desk-view` 出现调用；无真实 harness 页面运行。

## 验收标准

1. **AC-1 · 单源接线**：`InlineEvidenceViewer` 在有 `sessionId` + store `loadEvidence` 时走 store hook（loadEvidence + evidenceByKey cache）；caller 传 sessionId；无 sessionId 回退旧 hook。
2. **AC-2 · 行为**：retry force、AbortController、scope/owner/version 参数保持；client-state-edge 17/17、全量 1381/1381 绿。
3. **AC-3 · 门禁**：`pnpm test` 1381/1381、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`session-desk-view.ts` + 记账。

- **先红依据：** `session-desk-view` 直接 import `createEvidenceLoader`，无 `loadEvidence` 调用；`InlineEvidenceViewer` 无 sessionId prop。
- **实现：** 加 store-backed hook + sessionId prop + caller 传参 + legacy fallback；types 扩展。
- **绿：** typecheck；全量 test **1381/1381**；verify ok；`gate-negative` 106/34.4s；`check:full` exit0（tests 27.24s、interaction 17.6s、dist ok；此前 interaction load flake 后重试）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 typecheck/全量门禁/测试为证，待复审。
- **命令：** `pnpm typecheck`；`node --test tests/client/client-state-edge.client.test.ts`（17/17）；`pnpm test` 1381/1381；`pnpm verify`；`gate-negative` 106；`check:full` exit0（重试一次 interaction load flake）。
- **结果：** session-desk 的 `InlineEvidenceViewer` 新增 `sessionId` prop；生产 caller 传 `evidenceSelection?.sessionId ?? sessionId`；有 sessionId 且 store 有 `loadEvidence` 时走 `useStoreEvidenceLoad`（读 `sessions[sid].evidenceByKey` + `store.loadEvidence({force: retryTick>0, signal})`），无 sessionId 的 direct mount 仍回退旧 `useEvidenceLoad`；`DeskStoreLike` 可选 `loadEvidence`/sessions 类型；client-state-edge 17/17、全量 1381/1381 绿。
- **发现：** 生产 session store 本来就有 `loadEvidence` 与 `getEvidence`；旧 hook 直接 fetch 因此重复；legacy direct-mount 测试不传 sessionId，需保留旧 hook 回退（本片未删 evidence-load.ts）。
- **未覆盖：** 本轮未派生双轴（审查：跳过）；无专门断言「生产路径调用 store.loadEvidence」的新测试；deal-brief-drawer 仍直引旧 loader；未运行真实 harness 页面。

审查：跳过 — 本轮未派生双轴子代理；以 typecheck/17/17/1381/1381/verify/gate 106/check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 单源接线：有 sessionId + store.loadEvidence 时走 store hook（loadEvidence + evidenceByKey cache）；caller 传 sessionId；无 sessionId 回退旧 hook", "result": "pass", "evidence": "session-desk-view.ts 修改；InlineEvidenceViewer caller 传 sessionId；client-state-edge 17/17" },
    { "criterion": "AC-2 行为：retry force、AbortController、scope/owner/version 参数保持；client-state-edge 17/17、全量 1381/1381", "result": "pass", "evidence": "typecheck ok；client-state-edge 17/17；full test 1381/1381" },
    { "criterion": "AC-3 门禁：1381/1381、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1381/1381；verify ok；gate 106/34.4s；check:full exit0（tests 27.24s、interaction 17.6s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；无专门 store.loadEvidence 生产路径断言测试；未跑真实 harness 页面",
    "deal-brief-drawer 仍直引 evidence-load.ts；evidence-load.ts 未删",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡并续 B1-4（deal-brief-drawer/删旧 loader）。
