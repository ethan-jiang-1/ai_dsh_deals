---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-360：phase:start 关卡骨架读 DSH 不存在的 block.startedAt，startedAt 恒 null 所有 step 永不点亮

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane B：按 DSH 0.3.0-rc.4 StartedToolCall 真实 shape（只有 time）构造 start block 调 toolview/workflow-audit-core，startedAt=null → 全部 waiting

## 症状

`phase:'start'` 的 live 关卡骨架读的是 DSH 不存在的 `block.startedAt`：`toolview.ts:480` `typeof block?.startedAt === 'number' ? block.startedAt : null` → 恒 null。DSH `0.3.0-rc.4` 的 `StartedToolCall` 只有 `time`（`dsh-client-ui-conversation/src/client/contract/records.ts:264-282`；`ToolCallTree.tsx:38-53` 的 owner props 无 startedAt）。`startedAt=null` 使 `matchLiveWorkflowSubagents` 在 `workflow-audit-core.ts:490` 直接早退 → 所有 step 永远 `waiting`、永不点亮。把同一 block 的 `time` 当 startedAt + 合法 running 条目 → `running`。本合同是 V7.2 主推「实时关卡骨架」（Note:20「解析 argsRaw 与 subagentCatalog 实时渲染关卡骨架」）。

## 分诊与授权

- 严重级：P1 — 合同点名的「phase:start 解析 argsRaw + subagentCatalog 实时渲染关卡骨架」在真实 DSH 下用错字段（`time` 被当 `startedAt`），有状态的 catalog 条目也永远点不亮；两个 lane（B、G）独立复现。结果态 v2 不受影响，故非 P0。
- 表面 / 边界：`client/toolview.ts` × `engine/workflow-audit-core.ts` / ② 行为
- DSH 不变量：真实 DSH 字段名一致；live 骨架可用
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-b/repro-b1-startedAt.ts`（lane G 独立：`node /tmp/bughunt-r5/lane-g/test-toolview-live-skeleton.ts`，3 个「待核查」+ block.time=1000000 对照）
边界：`toolview.ts:480`；DSH `records.ts:264-282`/`ToolCallTree.tsx:38-53`；`workflow-audit-core.ts:490-492` — 实际：真实 start block（`{phase:'start', argsRaw, time}`，无 startedAt）→ startedAt=null → 全部 waiting；把 `time` 当 startedAt + 合法 running 条目 → running。

## 根因（假设 → 已证）

读的是不存在的 `block.startedAt`，应为 `block.time`；phase:'start' 的测试只传 `block:{}`，没覆盖真实 block 形状。

## 牵出的失败类

对 DSH 记录字段名臆造（non-existent DSH field）｜处置：本轮仅建卡。
