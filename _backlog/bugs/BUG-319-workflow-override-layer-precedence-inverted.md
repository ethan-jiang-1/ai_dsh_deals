---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-319：Layer 1 workflowOverrides 在 Layer 2 之后才应用，合并优先级被反转（L2 后层不赢）

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane D（RE-51 多 Runner/来源顺序对拍）：L1 override 与 L2 companion 改同一 workflow check severity，读回最终值仍为 L1 的 blocker，违反 Layer0→规则→L1→L2 合并顺序

## 症状

同一 workflow 的 `workflowOverrides` 合并优先级被反转：合同写死 `Layer 0 → 规则.json → Layer 1 → Layer 2`（DATA-CONTRACT:267；Phase 2 Note:21），但 `loadArchetypeBlueprints` 把 Layer 1 的 `l1WorkflowOverrides` 收集后放到 **Layer 2 块之后** 才 `applyWfOverrideToMerged`，导致 Layer 1 的旧覆盖压过管理员安装的 Layer 2 伴生包。复现：L1 把 policy 检查 `fixed-sow-entry-sources` 设 `blocker`，随后 L2 改回 `warn`（按顺序应 L2 胜）→ 最终仍是 `blocker`，且 warnings 为空。

## 分诊与授权

- 严重级：P1 — 合同明文规定的层叠顺序错误，最终生效的配置/门禁值错（不是文案）；其他字段（thresholds/costAdjusters/attach/detach）顺序正确，只有 workflowOverrides 被反转。
- 表面 / 边界：`engine/blueprint-loader.ts` 层叠合并 / ② 行为
- DSH 不变量：fail-loud；声明顺序必须等于生效顺序
- 触及面：none（本轮只报不修）
- 授权：本轮只报不修（用户 2026-12-25 直派）；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/D01-precedence.ts`
边界：`blueprint-loader.ts:1034-1041`；L2 块 `:945-1032`（`:1015-1024` 应用 L2 workflowOverrides）在 L1 的 apply 之前 — 实际输出：

```text
L0 base severity = warn
L1 only severity (L1 sets blocker) = blocker
L1+L2 severity (L2 later should win => warn) = blocker
warnings: []
```

脚本做法：temp dataDir 写 `<dataDir>/定制叠加/archetypes/01-fixed-delivery/workflows.override.json`；`createArchetypeRegistry().register({ id:'l2-warn-bundle', overrides:{ 'fixed-delivery': { workflowOverrides: { ... severity:'warn' } } } })`；`loadArchetypeBlueprints(d,{registry})` 读回。期望：L2 后应用 → 最终 `warn`。

## 根因（假设 → 已证）

`l1WorkflowOverrides` 在 L1 循环中只收集不应用，等 Layer 2 块跑完（`:1015-1024` 已应用 L2 workflowOverrides）才在 `:1034-1041` 调用 `applyWfOverrideToMerged`；其余字段的顺序正确，只有它被反转。

## 牵出的失败类

层叠合并顺序只对一类字段出错（layer precedence inversion）｜处置：本轮仅建卡。
