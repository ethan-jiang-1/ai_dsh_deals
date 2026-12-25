---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-339：buildWorkflowAuditMeta MAX_META_ROLES=6 截 steps：合法 7 步 workflow 丢掉最后 host judge 判断关

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane E：构造合法 6 llm + 1 host 的 7 步 workflow，validate ok 后 buildWorkflowAuditMeta 得到 steps=6、host judge 缺失

## 症状

`buildWorkflowAuditMeta` 的 `MAX_META_ROLES=6` 截 steps：合法 7 步（6 个 llm step + 1 host-deterministic 判断步）的 workflow 通过验证（验证器只限 `llmStepCount ≤ maxTotalAgents ≤ 6`，host step 不计），但 `rawSteps.slice(0, MAX_META_ROLES)` 同时截 `stepsV2`，把最后的 host 判断关丢掉 —— final host judge 不在 meta steps/roles 中。

## 分诊与授权

- 严重级：P2 — 展示投影丢失最终判断关（verdict 仍保留）；若把 roles ≤ 6 当硬约束则验证器应拒绝 7 步。
- 表面 / 边界：`tools/workflow-runner.ts` buildWorkflowAuditMeta 的 MAX_META_ROLES / ② 行为
- DSH 不变量：投影不得丢最终判断关（DATA-CONTRACT:277 roles ≤ 6）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-e/e8-meta-steps.ts`
边界：`workflow-runner.ts:49`、`:1181`（`rawSteps.slice(0, MAX_META_ROLES)`）、`:1278-1286`；验证器 `workflow-gate-core.ts:901-902,983-989` — 实际输出：

```text
7-step workflow steps= 7 llm= 6
validate ok= true []
meta steps= 6 stepIds= [ scope-lock-audit, trade-subpkg-audit, delivery-ops-audit, trade-extra-1, trade-extra-2, trade-extra-3 ]
final host judge present in meta= false
```

期望：要么验证器拒绝 >6 步的 workflow，要么 meta 保留/换位展示 host judge；不能静默丢掉最后一步。

## 根因（假设 → 已证）

`MAX_META_ROLES=6` 的 `slice(0, 6)` 直接裁 steps，没优先保留 host judge；验证器又只数 llm step。

## 牵出的失败类

投影上限截断恰好丢掉最终裁决步（projection cap drops terminal judge）｜处置：本轮仅建卡。
