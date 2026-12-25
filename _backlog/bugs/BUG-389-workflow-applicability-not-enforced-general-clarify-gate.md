---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-389：wf-general-clarify-gate applicableArchetypes 只有 general-fallback 却被 04/05/06a 挂成默认，verify 不校验

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane L：读 workflow.json 的 applicableArchetypes 与默认挂接，对照 verify 无 applicability 校验

## 症状

`wf-general-clarify-gate` 的 `applicableArchetypes` 只有 `general-fallback`，却被 04/05/06a 挂成默认流程；`verify` 不校验 applicability。

## 分诊与授权

- 严重级：P2 — 通用澄清流程被挂到不适用单型（工作流适用性校验缺口）。
- 表面 / 边界：`archetypes/**/workflows.json` 的 applicableArchetypes × `checks/verify.ts` / ② 行为
- DSH 不变量：applicableArchetypes 必须被校验/生效
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane L report L4（读 `wf-general-clarify-gate/workflow.json` applicableArchetypes 与 04/05/06a 的挂接；verify 无校验）。
