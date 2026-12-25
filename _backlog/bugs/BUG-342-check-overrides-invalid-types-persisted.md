---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-342：checkOverrides.enabled/severity 无类型枚举校验：enabled:"false"、severity:"banana" 被持久化却不生效

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane C：saveArchetypeOverride 传 enabled:"false" / severity:"banana" / severity:123，ok:true 写盘，加载后门禁不变

## 症状

`checkOverrides.enabled` / `.severity` 没有类型/枚举校验：`enabled:"false"`、`severity:"banana"`、`severity:123` 全部 `ok:true` 写盘，但加载后门禁不变（`applyWorkflowOverride` 只认 `enabled===false` / `severity==='warn'|'blocker'`，其余静默忽略，也没有 warning）。非法值被持久化并"立即生效"。

## 分诊与授权

- 严重级：P2 — 非法值静默落盘且不生效（配置诚实性）。
- 表面 / 边界：`engine/archetype-override-store.ts` checkOverrides 校验 / ② 行为
- DSH 不变量：fail-loud（非法值应拒绝）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-c/c4-check-override-types.ts`
边界：`archetype-override-store.ts:600-603`（直接赋值，无 typeof 检查） — 实际：`enabled:"false"`、`severity:"banana"`、`severity:123` 均 `ok:true`；加载后门禁不变（合法 `enabled:false` 仍正常生效）。

## 根因（假设 → 已证）

store 对 checkOverrides 的 `enabled`/`severity` 只做字段白名单，未做 typeof / 枚举校验；`applyWorkflowOverride` 只按严格值匹配，其余静默忽略。

## 牵出的失败类

overlay 字段无类型校验被持久化（unvalidated override field persisted）｜处置：本轮仅建卡。
