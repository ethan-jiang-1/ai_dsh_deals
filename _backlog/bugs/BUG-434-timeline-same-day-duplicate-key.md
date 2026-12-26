---
status: 排查中
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-434：同一合同同日多笔回款生成重复 cashTimeline id 触发 React 列表重复 key

> 严重级别：P2｜发现：2026-12-26｜状态：排查中

## 抓法

针对 deal-board.ts 同日多笔回款的 Node 定向探针（Probe AA）

## 症状

同一合同在同一天有多笔回款计划（例如两笔均为 `HT-1` 且 `dueDate = 2026-12-01`）时，`deal-board.ts` 生成的 `cashTimeline[].id` 完全相同（`['ov-HT-1-2026-12-01', 'ov-HT-1-2026-12-01', 'unscheduled-total']`），前端展开回款时间线直接触发 React 重复 `key` 冲突。

## 分诊与授权

- 严重级：P2 — React 重复 key 可能导致渲染错乱与点击时间线项不稳定
- 表面 / 边界：数据合同/引擎 + client 面板 / ② 行为
- DSH 不变量：不适用
- 触及面：none
- 授权：待分诊（本次只报不修）

## 复现

复现状态：稳定 — 临时目录写入 `HT-1` 合同与两行同日回款（`HT-1,2026-12-01,200000,0` 与 `HT-1,2026-12-01,300000,0`），调用 `buildHomeSnapshot`：实测 `cashTimeline.map(t => t.id)` 返回 `['ov-HT-1-2026-12-01', 'ov-HT-1-2026-12-01', 'unscheduled-total']`。

边界：引擎 `deal-board.ts`

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts` 约第 844 与 855 行拼接 `id` 为 `` `ov-${contract.id}-${dueDate}` `` 与 `` `up-${contract.id}-${dueDate}` ``，未纳入里程碑序号或源表行号。

## 牵出的失败类

同机制第 1 次｜mistakeClass: timeline-duplicate-key｜处置：建议类修（在时间线项 ID 中追加源行号或同日序号，并补唯一性断言）。

## 修复判据

1. 同合同同日多笔回款计划产出的 `cashTimeline[].id` 全局唯一；
2. 展开跨季时间线无 React 重复 key 警告。
