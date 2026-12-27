---
status: 已修
severity: P1
opened: 2026-12-27
source: gate
---

# BUG-542：dry-run 单型不匹配提前返回空波次：harness-smoke auditDryRunOk=false

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

pnpm check:full 后 pnpm build && node probes/dsh/harness-smoke.ts 失败：auditDryRunOk=false；独立调用 dryRunMultiRoleWorkflow(wf-composite-parallel-audit, {}) 得 waves=0 predictedAction=clarify

## 症状

`deals_audit_workflow` 默认 `mode: "dry-run"` 在缺少 `dealInput`/`archetypeId` 时返回 `waves=[]`，破坏零模型预演波次合同。`harness-preset-probe` 以 `{ workflowId: 'wf-composite-parallel-audit', mode: 'dry-run' }` 调用并要求 `ok===true`、`dryRun.valid===true`、`waves.length>=1`、`predictedAction` 为 `clarify|ready|approval-required`。实测：`valid=true`、`predictedAction=clarify`、`waves=0`、`estimatedLlmCalls=0`，问句为「工作流 wf-composite-parallel-audit 仅适用于 composite，当前单据缺少 archetypeId」。live 仍应 fail-closed。

## 分诊与授权

- 严重级：P1 — 真实 harness 门禁失败，且 dry-run 预演波次是 `deals_audit_workflow` 公开合同
- 表面 / 边界：引擎 dry-run + Host 工具 `deals_audit_workflow` / ④ 真挂载（harness-smoke）
- DSH 不变量：fail-loud
- 触及面：none（修复既有预演合同，不改工具 schema/字段）
- 授权：自授权（P1/P2 修理型）

## 复现

复现状态：稳定

```sh
cd /Users/bowhead/ai_dsh_deals
node --input-type=module-typescript <<'EOF'
import { loadArchetypeBlueprints } from './packages/dsh-deals-butler/src/engine/blueprint-loader.ts'
import { dryRunMultiRoleWorkflow } from './packages/dsh-deals-butler/src/engine/workflow-gate-core.ts'
import { join } from 'node:path'
const loaded = await loadArchetypeBlueprints(join(process.cwd(), 'deals-workspace', '生意管家'))
const wf = loaded.workflows.find((w) => w.id === 'wf-composite-parallel-audit')
const dry = dryRunMultiRoleWorkflow(wf.v2, {}, { sourceFiles: [] })
console.log({ valid: dry.valid, predictedAction: dry.predictedAction, waves: dry.waves.length })
EOF
# { valid: true, predictedAction: 'clarify', waves: 0 }
```

边界：引擎 dry-run + harness-smoke `auditDryRunOk`

## 根因（假设 → 已证）

BUG-530 在 `dryRunMultiRoleWorkflow` 里对 `workflowDealArchetypeMismatch` 提前返回，把 `waves` 写成 `[]`。缺失或空白 `archetypeId` 被视为不匹配，所以 harness 探针不带 `dealInput` 的 dry-run 必然空波次。探针注释仍按 BUG-378：无 dealInput 时入口门禁 clarify，但 dry-run 本身应仍规划至少一波。

已证：`wf-composite-parallel-audit.applicableArchetypes=['composite']`；`{}` 触发 mismatch；dry-run 返回 waves=0。BUG-331 只断言 `predictedAction !== 'ready'` 与 `estimatedLlmCalls===0`，未断言波次，所以单测未拦住。

## 牵出的失败类

同机制第 1 次（BUG-530 运行期强制的副作用）｜处置：类修。dry-run 必须在单型不匹配/缺失时仍预演波次，同时 predictedAction 不得 ready、estimatedLlmCalls=0；live 仍在派子角色前 clarify。相邻：BUG-530/378/331。

## 修法

`dryRunMultiRoleWorkflow` 不再因单型不匹配提前返回空波次：照常规划波次与入口门禁，再把 `predictedAction` 置为 `clarify`、`estimatedLlmCalls` 置 0，并把单型不匹配问句放在 `clarifyQuestions` 前面。live runner 不改。不改探针去传 dealInput，因为合同是 dry-run 预演而不是探针绕过。

## 修复判据

- 无 dealInput 的 `wf-composite-parallel-audit` dry-run：`valid===true`、`waves.length>=1`、`predictedAction==='clarify'`、`estimatedLlmCalls===0`、问句含 `archetypeId`
- 邻接：完整但单型不匹配的单据同样预演波次且不得 ready；匹配 composite 样例仍可 ready
- live 缺失/不匹配 archetypeId 不得 completed/能接
- `deals_audit_workflow` dry-run 无 dealInput 与引擎同口径
- harness-smoke `auditDryRunOk===true`

授权：自授权（P1/P2 修理型）

## 修复落地（2026-12-27）

`dryRunMultiRoleWorkflow` 不再因单型不匹配提前返回空波次：照常规划波次与入口门禁后，再将 `predictedAction` 置为 `clarify`、`estimatedLlmCalls` 置为 `0`，并把 `workflow_archetype_mismatch` 问句置于 `clarifyQuestions` 首位。live runner 保持派子角色前 fail-closed（`status=clarified`、`verdict=待核实`、`spawned=0`）。`BUG-331` 单测补充 `waves.length>=1` 断言；新增 `BUG-542` 守卫覆盖缺失/不匹配/匹配单型、工具 dry-run 与 live fail-closed。

审查：通过 — interrogate-542 / 2026-12-27 / workflow-gate-core dry-run、workflow-runner live fail-closed、BUG-542/530/331 守卫（P0=0、P1=0；P2 的 harness-smoke 随后已实跑通过，BUG-542 索引状态随归档同步）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "tests/engine/workflow-gate-core.contract.test.ts",
    "tests/engine/workflow-gate-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --input-type=module-typescript dryRunMultiRoleWorkflow(wf-composite-parallel-audit, {})",
    "exit": 1,
    "output": "{ valid: true, predictedAction: 'clarify', waves: 0 } (harness-smoke auditDryRunOk=false)"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-542|BUG-530|BUG-331' tests/engine/workflow-gate-invariants.contract.test.ts tests/engine/workflow-gate-core.contract.test.ts && pnpm build && node probes/dsh/harness-smoke.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-invariants.contract.test.ts"
  },
  "mistakeClass": "declarative-workflow-gate-contract",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设单型不匹配时 dry-run 可提前返回空波次；实测破坏零模型预演波次合同并导致 harness-smoke auditDryRunOk=false，现改为先规划波次再覆写为 clarify 且 estimatedLlmCalls=0。"
}
```
