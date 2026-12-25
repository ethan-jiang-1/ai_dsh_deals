---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-327：buildArchetypeOverrideFiles 导出 customClauses 丢 enabled，导出再读回把已停用条款变启用

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane A：对带 enabled:false 的 customClauses 做 buildArchetypeOverrideFiles→validateClauseRule 往返，字段丢失

## 症状

`buildArchetypeOverrideFiles()` 导出 `customClauses` 时只写 `id/label/severity/when/negotiationScript`，漏了 `enabled`；重读 `validateClauseRule` 时 `enabled` 缺省为 `true`，于是「导出定制叠加 JSON」→ 再读回会把已停在 `enabled:false` 的自定义条款重新启用。对照同函数导出 `costAdjusters` 时有 `enabled: a.enabled`，属漏字段。

## 分诊与授权

- 严重级：P2 — 仅当存在 `company-config` 且 `enabled:false` 的自定义条款时触发（UI 用 `disabledClauseIds`，但 Layer 1/2 可写 `enabled:false`，loader 保留）。
- 表面 / 边界：`engine/declarative-eval.ts` 的 override 导出/读回 / ② 行为
- DSH 不变量：同源；导出→读回同一状态
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-a/a-override-enabled.ts`
边界：`declarative-eval.ts:1016-1028`（customClauses 映射漏 `enabled`）、`:472-473`（缺省 true）— 实际输出：

```text
"id": "custom.off", ... "negotiationScript": "x"        （无 enabled）
roundtrip custom.off enabled in json= undefined -> validated enabled= true
```

## 根因（假设 → 已证）

`customClauses.map(c => ({ id, label, severity, when, negotiationScript }))`（`:1016-1028`）漏 `enabled`；`validateClauseRule` 的 `const enabled = raw.enabled === undefined ? true : raw.enabled`（`:472-473`）。

## 牵出的失败类

序列化漏字段导致导出→读回状态漂移（lossy serializer）｜处置：本轮仅建卡。
