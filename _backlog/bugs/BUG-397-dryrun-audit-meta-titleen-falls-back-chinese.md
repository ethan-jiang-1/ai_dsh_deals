---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-397：dry-run audit meta 的 steps[].titleEn 回退中文（tooling dry-run steps 无 titleEn），EN 卷宗出中文

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane J：deals_audit_workflow EN dry-run 的 meta steps[].titleEn 是中文 titleZh 兜底

## 症状

dry-run audit meta 的 `steps[].titleEn` 回退中文：tooling dry-run steps 无 titleEn，`workflow-runner.ts:1264` 用 titleZh 兜底，EN 卷宗出现中文。

## 分诊与授权

- 严重级：P2 — EN 零中文门禁在 dry-run 卷宗被破。
- 表面 / 边界：`tools/workflow-runner.ts:1264` buildWorkflowAuditMeta 的 titleEn 回退 / ② 行为（EN 文案）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

见 lane J report J6（`probe-dryrun` 的 steps titleEn 含中文）。
