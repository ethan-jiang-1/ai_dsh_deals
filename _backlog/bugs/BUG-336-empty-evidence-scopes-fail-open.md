---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-336：allowedEvidenceScopes: [] 验证通过且三处等价无限制，空白名单变成全 dataDir 可读

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane E：空 scopes 的 step 调 isEvidencePathAllowedByScopes / 读 销售/商机表.csv，得到 ALLOWED；对照非空 scope 被 DENIED

## 症状

`allowedEvidenceScopes: []` 验证通过，且在 runner 的 scopedFiles、tooling guard、`isEvidencePathAllowedByScopes` 三处都等价「无限制」：`allowedEvidenceScopes.length === 0 || …` 全放行；于是一个空白名单变成整个 dataDir 可读（含 `销售/`）。验证器 `workflow-gate-core.ts:930-938` 只检查每个元素、不拒绝空数组。UI 只对非空 scopes 显示范围标签（`archetype-hub-view.ts:736`），可能暗示「空=不限」是有意——需按白名单语义判定。

## 分诊与授权

- 严重级：P2 — 配置语义 fail-open；当前没有出货 workflow 声明空数组，属新增/伴生 workflow 可触发的边界。
- 表面 / 边界：`tools/workflow-runner.ts` × `tools/tooling.ts` × `engine/workflow-gate-core.ts` 的 `allowedEvidenceScopes` 最小权限 / ② 行为
- DSH 不变量：最小权限（ARCHITECTURE.md:64「`ChildRolePolicyStore` 实施角色级最小权限…`allowedEvidenceScopes`…隔离」）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-e/e2-e6-e7.ts`
边界：`workflow-runner.ts:535-542`（`allowedEvidenceScopes.length === 0 || …`）、`tooling.ts:486,501`、`workflow-runner.ts:1126`（`if (allowedScopes.length === 0) return true`）— 实际输出：

```text
[E5] validate empty scopes ok= true
[E5] read 销售/商机表.csv with empty scopes -> ALLOWED
[E5] read 销售/商机表.csv with scoped policy -> DENIED
```

期望：若 `allowedEvidenceScopes` 是白名单，空数组应 fail-closed（拒绝读），或验证器应拒绝空数组并要求显式写法。

## 根因（假设 → 已证）

三处都用 `length === 0` 当「不限制」；验证器只校验元素不校验空数组。合同（EVIDENCE.md:34 / DATA-CONTRACT:273）称其为「相对目录前缀」白名单。

## 牵出的失败类

空 allowlist 被当作 no-limit 的 fail-open（empty allowlist fail-open）｜处置：本轮仅建卡。
