---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-398：deals_archetypes workflow/workflow-dry-run 忽略 disabledByOverride（已停用流程仍 ok:true）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane J：override 停用流程后 deals_archetypes workflow 仍 ok:true，而 deals_audit_workflow blocked

## 症状

`deals_archetypes` 的 `workflow` / `workflow-dry-run` 忽略 `disabledByOverride`：已停用流程仍 `ok:true`；而 `deals_audit_workflow` 对同一流程 blocked。

## 分诊与授权

- 严重级：P2 — 同一停用状态两出口结论不同（workflow 工具仍说 ok）。
- 表面 / 边界：`tools/tooling.ts` deals_archetypes workflow / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane J report J7。
