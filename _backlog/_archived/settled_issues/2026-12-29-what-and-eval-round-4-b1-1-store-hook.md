---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 B1-1：6 份 `useSyncExternalStore` 垫片收口到共享 `createStoreHook`

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) B1-余）

**授权：** 用户 2026-12-29 goal 直派（B1-余 结构债）。只改 `packages/dsh-deals-butler/src/client/store-hook.ts`（新增）、`session-store/index.ts`、`config-hub-view.ts`、`session-desk-view.ts`、`cockpit-dock.ts`、`index.ts` + 记账；不改行为/场景/工具。

**问题与期望结果：** B1-余 现状：6 份手写 `useSyncExternalStore` 垫片散在 `config-hub-view`（2）、`session-desk-view`（1）、`cockpit-dock`（1）、`index.ts`（2），每份都有 React 19 `useSyncExternalStore` 优先 + useState/useEffect 回退的重复逻辑；`session-store/index.ts` 里 `createSessionStoreHook` 是第 7 份。期望：抽 `store-hook.ts` 的 `createStoreHook<T>(React, store)` 共享 seam；`createSessionStoreHook` 委托它；6 处调用替换；不再有散落 `React.useSyncExternalStore`（只剩 store-hook 内部与 AGENTS 文档说明）。

**当前情况：** 新增 `store-hook.ts`（`ExternalStoreLike` + `createStoreHook`，保留 `useSyncExternalStore` 优先与 useState/useEffect 回退、同一 store 快照比较防 loop）；`createSessionStoreHook` 改为 `return createStoreHook(React, store)`；`config-hub-view` 两处、`session-desk-view`、`cockpit-dock`、`index.ts` 两处均改 `createStoreHook(React, ...)`；全仓 `React.useSyncExternalStore` 仅剩 `store-hook.ts:14-15`（及 AGENTS 文档）。全量 test **1381/1381**。

**未决问题：** B1-余 其余：`sessionStore.loadEvidence` 生产 0 调用、`evidence-load.ts` 直引、`pendingSeedPrompts` 双写。

**下一步：** verify/check:full + 收口；续 B1-2。

## 已知与未决

- 研究依据：卷五 / 卷四 §2.4 B1-余「6 份 useSyncExternalStore 垫片」。
- 不重复：E2 单源接线已做；此片只收口 store hook 重复；`session-store` 其它 state 不动。
- 负知识：无行为变化；`useSyncExternalStore` 优先/回退语义保持；不删 `session-store` 其它 API；不碰 preset。

## 方案与取舍

- **Behavioral What：** Current：7 份重复 hook 垫片；Desired：单一 `createStoreHook` seam，6 处替换，`createSessionStoreHook` 委托。
- **Pre-Agreed Seam：** `store-hook.ts`（`ExternalStoreLike<T>`、`createStoreHook<T>`）；调用点替换；无新外部行为。
- **Out of Scope：** evidence loader 直引、loadEvidence 接线、pendingSeedPrompts 双写、其它 B1-余。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 6 处散落垫片 → `createStoreHook`；`createSessionStoreHook` 委托；行为（React19 优先/回退/快照比较）保持 |
| 状态 | 无新 state；无新 store API；`React.useSyncExternalStore` 仅 store-hook 内 |
| 边界 | 不改任何 store 语义/订阅生命周期；useState/useEffect 回退原样搬运 |
| 多出口 | 6 调用点 + session-store hook 全走同一 helper；AGENTS 仍说明约定 |
| 信任边界 | 纯 client 订阅 refactor；无网络/写业务；无 preset |
| 漂移 | 全量 1381 回归；grep 确认无散落 `React.useSyncExternalStore` |

## 真实面

真实面：`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`pnpm check:full`；`grep React.useSyncExternalStore` 只余 store-hook。

## 验收标准

1. **AC-1 · 共享 hook**：新增 `store-hook.ts` 的 `createStoreHook<T>`；`createSessionStoreHook` 委托它；行为保持（useSyncExternalStore 优先/回退）。
2. **AC-2 · 6 垫片收口**：config-hub-view×2、session-desk-view、cockpit-dock、index×2 均用 `createStoreHook`；全仓 `React.useSyncExternalStore` 仅 store-hook（AGENTS 文档除外）；无行为回归。
3. **AC-3 · 门禁**：`pnpm test` 1381/1381、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：上述 6 文件 + 记账。

- **先红依据：** 6 处散落 `React.useSyncExternalStore` 重复 + `createSessionStoreHook` 第 7 份；grep 可证。
- **实现：** `store-hook.ts` 新 helper；`session-store/index.ts` 委托；5 个文件 6 处替换；import 补齐。
- **绿：** typecheck；全量 test **1381/1381**；verify ok；`gate-negative` 106/34.8s；`check:full` exit0（tests 28.20s、interaction 17.4s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以 grep/typecheck/全量门禁为证，待复审。
- **命令：** `grep -rn 'React.useSyncExternalStore' packages/dsh-deals-butler/src/client`（只剩 store-hook.ts:14-15 + AGENTS 文档）；`pnpm typecheck`；`pnpm test` 1381/1381；`pnpm verify`；`gate-negative` 106；`check:full` exit0。
- **结果：** 新增 `store-hook.ts` 的 `createStoreHook`；`createSessionStoreHook` 委托；6 处（config-hub×2、session-desk、cockpit-dock、index×2）全部替换；`React.useSyncExternalStore` 不再散落；原 React19 优先/useState+useEffect 回退/快照比较语义原样保留；全量 1381 通过。
- **发现：** 6 垫片都是同构的 store subscribe/getSnapshot 包装，可安全抽成泛型；`client-mods` 计数 61→62（新增 store-hook），client-scanned 122→123。
- **未覆盖：** 本轮未派生双轴（审查：跳过）；无专门针对 fallback 分支的新测试（旧行为未变）；B1-余 其余（evidence loader 直引/loadEvidence/pendingSeedPrompts 双写）未做。

审查：跳过 — 本轮未派生双轴子代理；以 grep/1381/1381/verify/gate 106/check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/store-hook.ts",
    "packages/dsh-deals-butler/src/client/session-store/index.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 共享 hook：store-hook.ts 的 createStoreHook<T>；createSessionStoreHook 委托；行为保持", "result": "pass", "evidence": "store-hook.ts 新增；session-store/index.ts 委托；typecheck ok" },
    { "criterion": "AC-2 6 垫片收口：6 处替换；全仓 React.useSyncExternalStore 仅 store-hook（AGENTS 文档除外）；无行为回归", "result": "pass", "evidence": "grep 仅剩 store-hook.ts:14-15；1381/1381；check:full exit0" },
    { "criterion": "AC-3 门禁：1381/1381、verify ok、gate 106、check:full exit0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1381/1381；verify ok；gate 106/34.8s；check:full exit0（tests 28.20s、interaction 17.4s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；无 fallback 分支新测试（原行为未变）",
    "B1-余 其余：evidence loader 直引/loadEvidence/pendingSeedPrompts 双写未做",
    "真实模型未重跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡并续 B1-2（evidence loader 直引/loadEvidence）。
