---
status: 排查中
severity: P2
opened: 2026-12-25
source: gate
---

# BUG-350：改 schemaVersion 2.0.0→2.0.1 或删除即绕过全部 v2 校验，workflow 静默降级 v1（steps=[]）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane H：/tmp 副本把 workflow.json schemaVersion 改成 2.0.1，verify（除 digest）全绿、wf:check 5 OK exit 0、loader v2=false steps=[] warnings 0

## 症状

把 `workflow.json` 的 `schemaVersion` 从 `"2.0.0"` 改成 `"2.0.1"`（或删除字段）即绕过全部 v2 校验：`checks/verify.ts:838` 与 `blueprint-loader.ts:225` 都只对字面量 `2.0.0` 走 v2 分支，于是当 legacy v1 加载（`steps=[]`、`v2=false`、`warnings=0`）；临时副本 `node checks/verify.ts` 除 sourceDigest 过期外无其它问题，`node tools/workflow-cli.ts check` 5 个 OK + exit 0（该 workflow 行消失）。DAG/门禁/上限/DSH schema 校验全部不再执行。

## 分诊与授权

- 严重级：P2（可辩 P1）— 门禁覆盖绕过；需编辑 workflow.json，影响是 v2 契约全部失效且静默降级为 steps=[]。
- 表面 / 边界：`checks/verify.ts` × `engine/blueprint-loader.ts` 的 schemaVersion 分支 / ② 行为（门禁）
- DSH 不变量：fail-loud（未知版本应拒绝）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — 在 `/tmp/bughunt-r5/lead-h1/repo` 副本（见 BUG-321）把 01 的 `workflow.json` `"schemaVersion": "2.0.0"` 改成 `"2.0.1"`，跑 `node checks/verify.ts`（只剩 sourceDigest 一条）与 `node tools/workflow-cli.ts check`（5 OK，exit 0）；loader 输出 `v2? false steps [] warnings 0`。也可删除该字段（同路径）。

边界：`checks/verify.ts:838`；`blueprint-loader.ts:225`；契约 `DATA-CONTRACT.md:273`（`schemaVersion:"2.0.0"` 硬限）。

## 根因（假设 → 已证）

v2 分支条件为精确等于 `'2.0.0'`；其它版本值不报错，回落到只要求 id/title/stage/executor 的 v1 形状（v2 文件恰好都有）。

## 牵出的失败类

版本分支 fail-open，未知版本静默降级 v1（schema version fallthrough）｜处置：本轮仅建卡。
