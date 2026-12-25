---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-400：失败 audit 的 WorkflowAuditMeta 丢 error，dealsAudit 只剩空卡

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane J：ok:false 的 audit 结果 fold 后 meta 无 error 字段

## 症状

失败 audit 的 meta 丢 `error`（dealsAudit 空卡）：ok:false 的 workflow 结果仍产出可 fold 的 meta，但不带错误原因，卷宗只剩空卡。

## 分诊与授权

- 严重级：P2 — 失败态丢原因（dealsAudit/卷宗无法诊断）。
- 表面 / 边界：`tools/workflow-runner.ts` buildWorkflowAuditMeta / `engine/workflow-audit-core.ts` fold / ② 行为
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane J report J9。
