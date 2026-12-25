---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-377：子角色 teardown 后删 policy，DSH continuable 续接回落未登记默认分支 → allowedEvidenceScopes 失效可读整个工作区

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane N（DSH 源码 × 最小权限合同）：真跑 runMultiRoleWorkflow 后 store.size=0，删 policy 的 childId 续接 guard 读 销售/ 快照/ 规则.json 全 ALLOWED，policy 存在时 DENIED

## 症状

workflow 子角色 teardown 后 `ChildRolePolicyStore` 条目被删（`workflow-runner.ts:755` finally `policyStore.delete(childId)`），但该子会话在 DSH 里是 **continuable**；续接后回落为「未登记子角色」默认分支 → `allowedEvidenceScopes` 全部失效，`read/glob/grep` 可读整个工作区（含 `销售/`、`快照/`、`规则.json`），`allowedTools` 也回落为 read/glob/grep。复现：真实 `runMultiRoleWorkflow`（wf-composite-parallel-audit，fake spawn）→ 6 个 policy 创建、run 后 `store.size: 0`；取 `trade-subpkg-auditor` 的 policy（allowedEvidenceScopes ['原始资料/','报价/']）删后读 `销售/secret-pipeline.csv` / `快照/2026-12-10.json` / `规则.json` 全 ALLOWED；对照 policy 存在时同读 DENIED。`probe-visibility.ts` 另证 agent/created 续接时允许列表回落 ['glob','grep','read']。

## 分诊与授权

- 严重级：P1 — 角色级最小权限（ARCHITECTURE.md:64 ChildRolePolicyStore / allowedEvidenceScopes）在 teardown 后一次续接即失效，子角色可从受限目录越界读整个工作区（含 销售/、快照/、规则.json）。
- 表面 / 边界：`tools/workflow-runner.ts` × `tools/tooling.ts` × `engine/guard-policy.ts` 的子角色策略生命周期 / ② 行为
- DSH 不变量：最小权限 / fail-closed；DSH SUBAGENT_DELEGATION_CONTEXT「permission scope was fixed when started and cannot be widened」
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-n/probe-continuation2.ts`（另有 `probe-visibility.ts`）
边界：`workflow-runner.ts:755`、`tooling.ts:464,488-497`、`guard-policy.ts:415-433`；DSH `dsh-subagent/src/manager.ts` startLocalNamed（本地 child 记 mode:'continuable'）、`dsh-subagent-spawn-in-process/src/index.ts:43`、`finishDisposal` 只 resident.delete（catalog 条目保留）、`dsh-subagent/src/index.ts:470+` subagent.prompt 可冷续接、`dsh-client-ui-subagent/src/client/index.ts:46-51` 仅 one-shot/unknown 锁 composer — 实际输出：

```text
status: degraded | policies created: 6 | store.size after run: 0
first step role policy: {"roleId":"trade-subpkg-auditor","allowedTools":["read","glob","grep","structured_output"],"allowedEvidenceScopes":["原始资料/","报价/"]}
AFTER teardown read {"file_path":"销售/secret-pipeline.csv"} -> ALLOWED
AFTER teardown read {"file_path":"快照/2026-12-10.json"} -> ALLOWED
AFTER teardown read {"file_path":"规则.json"} -> ALLOWED
AFTER teardown glob {"path":"销售","pattern":"**"} -> ALLOWED
```

期望：续接仍受原 role policy 约束（或无法续接）；至少不能回落为未登记默认分支的 read/glob/grep 全工作区。

## 根因（假设 → 已证）

runner 在每个 attempt 的 finally 删 policy（`:755`），而 DSH 的本地 spawn child 是 continuable、catalog 条目保留；`isDelegatedSubagent` 靠 header.origin 仍为 'subagent'，但 `rolePolicy` 缺失 → `tooling.ts:488-497` / `guard-policy.ts:415-433` 的「未登记子角色」默认分支只允许 read/glob/grep 且不查 scope。policy 的生命周期短于 child 会话的续接寿命。

## 牵出的失败类

权限策略生命周期短于子会话续接寿命（policy TTL vs continuable child）｜处置：本轮仅建卡。

## 修法

workflow-runner step finally 不再 policyStore.delete(childId)：DSH spawn 子会话 continuable，teardown 后仍可能续接；role policy 保留（store 随 session 生命周期）→ 续接继续受 allowedTools/allowedEvidenceScopes 约束。

## 修复判据

run 后 policyStore.size>0，childId policy 存在；准续接 child 对 销售/secret csv 的 read 被 guard 拒绝。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-e1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch E1（首轮 2 P1 → 修 → 复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "tests/tools/multi-role-workflow-runner.tooling.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-377' tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "exit": 1,
    "output": "BUG-377 新回归断言在 699accf 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-377' tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/multi-role-workflow-runner.tooling.test.ts"
  },
  "mistakeClass": "child-policy-teardown-too-early",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时证据归一化/门禁覆盖与策略生命周期；无编译期类型或集中门禁可直接捕获"
}
```
