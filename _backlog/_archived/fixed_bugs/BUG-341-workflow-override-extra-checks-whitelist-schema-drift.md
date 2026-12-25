---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-341：studio 接受 workflow 级 extraEntryChecks/extraExitChecks 并写盘却不生效；schema 允许的 step 级 extras 反被拒

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane C：saveArchetypeOverride 发 workflow 级 extras → ok:true 但加载后门禁数不变；发 step 级 extras → VALIDATION_FAILED；对照 workflow-override.schema.json 与 applyWorkflowOverride

## 症状

studio 的 `workflowOverrides` 白名单与 `workflow-override.schema.json` 不一致：workflow 级 `extraEntryChecks`/`extraExitChecks` 被 store 接受并写盘（返回 `ok:true`「立即生效」），但 `applyWorkflowOverride` 只消费 **step 级** extras → 加载后门禁数不变、warnings 为空；反过来 schema 允许的 step 级 extras 被 store 拒 `stepOverrides 包含未允许的字段：extraEntryChecks`。`ALLOWED_STEP_OVERRIDE_KEYS` 也缺 `maxRetries`/`disabledCheckIds` 等 schema 键。

## 分诊与授权

- 严重级：P2 — 无越权/无数据丢失，但「保存成功」与「生效」不同源（保存 ok:true 却零效果）。
- 表面 / 边界：`engine/archetype-override-store.ts` × `engine/workflow-gate-core.ts` applyWorkflowOverride / ② 行为
- DSH 不变量：同一事实同源（schema vs store whitelist）
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-c/c1-workflow-extra-checks.ts`
边界：`archetype-override-store.ts:45-54`（ALLOWED_WF_OVERRIDE_KEYS 含 extras；ALLOWED_STEP_OVERRIDE_KEYS 只有 enabled/checkOverrides）、`:540-547`、`:636`；`workflow-gate-core.ts:1441-1555`（只读 step 级 extras，`:1552-1553`）— 实际输出：

```text
BEFORE entry checks 2 exit checks 4
SAVE workflow-level extra*: {"ok":true,"message":"规矩已保存并立即生效",...}
AFTER entry checks 2 exit checks 4
AFTER extra ids present: []
load warnings: []
SAVE step-level extra*: {"ok":false,"code":"VALIDATION_FAILED","message":"stepOverrides 包含未允许的字段：extraEntryChecks"}
```

期望：按 DATA-CONTRACT:276「追加闭集 predicate」应走 schema 的 step 级字段并真正出现在 `workflow.v2.steps[*].exitGate.checks`；workflow 级 extras 要么被拒，要么被消费。

## 根因（假设 → 已证）

store 的 `ALLOWED_WF_OVERRIDE_KEYS` 多了 workflow 级 extras，`ALLOWED_STEP_OVERRIDE_KEYS` 又缺 schema 的 4 个 step 键；`applyWorkflowOverride` 的 `WorkflowOverrideEntry` 类型与消费点都只有 step 级 extras。

## 牵出的失败类

store 白名单与 schema/消费端三处漂移（whitelist consumer drift）｜处置：本轮仅建卡。

## 修法

store 白名单与 workflow-override schema 对齐：移除 workflow 级 extraEntryChecks/extraExitChecks（schema 不允许），step 级补齐 maxRetries / extraEntryChecks / extraExitChecks / disabledCheckIds，checkOverrides 补 params，并在 step 合并里真正写入这些字段、交 applyWorkflowOverride 校验。

## 修复判据

workflow-level extras 被拒；step-level extras 写盘且加载后的 entryGate.checks 出现；maxRetries=0 生效。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B1（首轮 P1 反代 origin 回归已回退，P2 快照上限/修剪已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/archetype-override-store.ts",
    "tests/engine/archetype-override-store.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-341' tests/engine/archetype-override-store.contract.test.ts",
    "exit": 1,
    "output": "BUG-341 新回归断言在修复前失败（红；已在 e390b30 worktree 复跑）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-341' tests/engine/archetype-override-store.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/archetype-override-store.contract.test.ts"
  },
  "mistakeClass": "override-whitelist-schema-drift",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态与安全信号校验；无编译期类型或集中门禁可直接捕获"
}
```
