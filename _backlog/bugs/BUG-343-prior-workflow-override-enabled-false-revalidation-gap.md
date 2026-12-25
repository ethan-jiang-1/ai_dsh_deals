---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-343：手写 enabled:false 的 workflowOverrides 经 prior 原样保留，studio 后续保存再落盘也不被拒

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane C：先手写 enabled:false → studio 无关保存 ok:true 且磁盘仍 enabled:false（disabledByOverride=true）；直接发 enabled:false 则被拒

## 症状

prior 不重校：手写 `enabled:false` 的 workflowOverrides 后，studio 任何无关保存（例如改 humanApprovalBeforeStart）→ `ok:true`，磁盘仍 `enabled:false`，loader 得 `disabledByOverride=true`；而直接发 `enabled:false` 会被拒（「不允许停用核心多角色核查流程」）。`:705-714` 对 prior workflowOverrides 只按 v2/归属过滤后直接赋值，不经 `validateAndMergeWorkflowEntry`；`applyWorkflowOverride` 对 `enabled:false` 不产生 warning。

## 分诊与授权

- 严重级：P2 — prior 绕过「拒停用核心 v2 流程」的规则（需先有手写文件）。
- 表面 / 边界：`engine/archetype-override-store.ts` 的 prior 合并 / ② 行为
- DSH 不变量：fail-loud（不可停用核心 v2）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-c/c5-prior-enabled-false.ts`
边界：`archetype-override-store.ts:705-714` — 实际：直接发 `enabled:false` 被拒；prior 已有则后续无关保存 `ok:true` 且磁盘仍 `enabled:false`、`disabledByOverride=true`。与 owner Note:18 的「拒停用 v2 流程」冲突。

## 根因（假设 → 已证）

prior workflowOverrides 直接看不经 `validateAndMergeWorkflowEntry`；`applyWorkflowOverride` 对 `enabled:false` 不 warning。

## 牵出的失败类

prior 状态不复核绕过校验（prior bypasses validation）｜处置：本轮仅建卡。
