---
status: 已修
severity: P2
opened: 2026-12-25
source: gate
---

# BUG-350：改 schemaVersion 2.0.0→2.0.1 或删除即绕过全部 v2 校验，workflow 静默降级 v1（steps=[]）

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane H：/tmp 副本把 workflow.json schemaVersion 改成 2.0.1，verify（除 digest）全绿、wf:check 5 OK exit 0、loader v2=false steps=[] warnings 0

## 症状

把 `workflow.json` 的 `schemaVersion` 从 `"2.0.0"` 改成 `"2.0.1"`（或删除字段）即绕过全部 v2 校验：`checks/verify.ts:838` 与 `blueprint-loader.ts:225` 都只对字面量 `2.0.0` 走 v2 分支，于是当 legacy v1 加载（`steps=[]`、`v2=false`、`warnings=0`）；临时副本 `node checks/verify.ts` 除 sourceDigest 过期外无其它问题，`node tools/workflow-cli.ts check` 5 个 OK + exit 0（该 workflow 行消失）。DAG/门禁/上限/DSH schema 校验全部不再执行。

## 分诊与授权

- 严重级：P2（可辩 P1）— 门禁覆盖绕过；需编辑 workflow.json，影响是 v2 契约全部失效且静默降级为 steps=[]。
- 表面 / 边界：`checks/verify.ts` × `engine/blueprint-loader.ts` 的 schemaVersion 分支 / ② 行为（门禁）
- DSH 不变量：fail-loud（未知版本应拒绝）
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — 在 `/tmp/bughunt-r5/lead-h1/repo` 副本（见 BUG-321）把 01 的 `workflow.json` `"schemaVersion": "2.0.0"` 改成 `"2.0.1"`，跑 `node checks/verify.ts`（只剩 sourceDigest 一条）与 `node tools/workflow-cli.ts check`（5 OK，exit 0）；loader 输出 `v2? false steps [] warnings 0`。也可删除该字段（同路径）。

边界：`checks/verify.ts:838`；`blueprint-loader.ts:225`；契约 `DATA-CONTRACT.md:273`（`schemaVersion:"2.0.0"` 硬限）。

## 根因（假设 → 已证）

v2 分支条件为精确等于 `'2.0.0'`；其它版本值不报错，回落到只要求 id/title/stage/executor 的 v1 形状（v2 文件恰好都有）。

## 牵出的失败类

版本分支 fail-open，未知版本静默降级 v1（schema version fallthrough）｜处置：本轮仅建卡。

## 修法

`loadWorkflowDirSync`、Layer 2 companion loader（archetype-registry.ts）与 `checks/verify.ts` 对「存在但未知的 schemaVersion」显式警告/fail（显式 legacy 1.0.0 仍允许），不再落到 v1 形状分支静默降级（缺省 schemaVersion 的 legacy v1 仍允许）。

## 修复判据

schemaVersion 2.0.1 → verify 报 schemaVersion 不受支持且 exit !=0、wf:check exit !=0；4 个合法 legacy v1 workflow 仍可加载（现有测试绿）。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b2（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B2（首轮 5 P2 已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "packages/dsh-deals-butler/src/engine/archetype-registry.ts",
    "checks/verify.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-350' tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-350 新回归断言在 7ca0e82 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-350' tests/checks/gate-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  },
  "mistakeClass": "workflow-schema-version-fallthrough",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时校验/加载顺序与 CLI 行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
