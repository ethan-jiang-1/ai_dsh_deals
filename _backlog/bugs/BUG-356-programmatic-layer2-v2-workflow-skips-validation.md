---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-356：编程式 Layer 2 v2 workflow 注册跳过 validateMultiRoleWorkflowSpec 且不重建 v2Summary，带环也被接受

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane D：registry.register 一个带环 v2 workflow，v2 present 但 v2Summary=false、0 warning；对照目录加载路径会校验

## 症状

编程式 Layer 2 v2 workflow 注册不调 `validateMultiRoleWorkflowSpec`、不重建 `v2Summary`（目录路径会）：H07 实测 `v2` present 但 `v2Summary=false`；带环的 v2 也被接受且 0 warning；`/deal` 与投影把它当 v1 轻流程。`archetype-registry.ts:778-810` vs `:425-431/499`。

## 分诊与授权

- 严重级：P2 — 编程式 Layer 2 的 v2 校验缺失（环也被接受），且投影认作 v1。
- 表面 / 边界：`engine/archetype-registry.ts` 注册校验 × `blueprint-loader.ts` v2Summary / ③ 注册
- DSH 不变量：fail-loud；注册期校验与目录路径同源
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/H07-v2-programmatic.ts`（见 lane D report D7）：v2 present 但 v2Summary=false，带环 v2 被接受、0 warning。

## 根因（假设 → 已证）

registry 的 workflow 注册分支不调 `validateMultiRoleWorkflowSpec`、不生成 `v2Summary`，只有目录加载路径有。

## 牵出的失败类

两个注册入口的校验不对称（programmatic vs directory validation gap）｜处置：本轮仅建卡。
