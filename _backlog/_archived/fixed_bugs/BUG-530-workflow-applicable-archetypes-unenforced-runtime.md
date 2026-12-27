---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-530：workflow applicableArchetypes 运行期未强制：trade-epc 专属伴生流程在 fixed-delivery 单据上跑出 completed/能接

> 严重级别：P1｜发现：2026-12-27｜状态：已修

## 抓法

只读审计 applicableArchetypes 只在 loader attach 校验，deals_audit_workflow 按 id 直取；repro 跨 archetype 跑出 completed 能接

## 症状

`workflow.json` 声明 `applicableArchetypes:['trade-epc']` 的 Layer 2 伴生流程，对 fixed-delivery 的 dealInput 仍 dry-run ready → live `status=completed, verdict=能接`（evaluation 缺失）。`deals_audit_workflow` 不检查适用性，verdict 被当成该单结论。

复现：`createArchetypeRegistry().register({id:'companion-template', archetypesDir:'packages/dsh-deals-companion-template/archetypes'})` → `loadArchetypeBlueprints(dataDir,{registry})` → wf `wf-companion-med-compliance-audit`（applicableArchetypes ['trade-epc']）；dealInput = 01-fixed-delivery sample（archetypeId fixed-delivery）；fake subagent 给 dealerAuthValid=true + 真原文；entry required-fields 只查 dealId 通过；aggregate-audit-verdict 全 pass → 能接。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test --test-name-pattern='HUNT-WF-5' /tmp/deals-hunt2-workflow/repro.test.ts
# mismatched archetype: dry predictedAction=ready → live status=completed verdict=能接 evaluation=absent
```

## 预期合同及出处

DATA-CONTRACT:278「Layer 2 … 编程/目录工作流（清洗并校验 `stage`/`executor`/`applicableArchetypes`）」；`workflow.json:11-13` 声明 `applicableArchetypes: ['trade-epc']`；已修 BUG-389/394 只修了挂接期校验。

## 根因（假设 → 已证）

applicableArchetypes 只在 loader 的 attach 时检查（blueprint-loader.ts:661-666）和静态 verify；`validateMultiRoleWorkflowSpec` 不校验该字段（甚至可为空）；`deals_audit_workflow` 按 workflowId 直取后直接 dry-run/live，不比对 dealInput.archetypeId（tooling.ts:1536-1645）。伴生模板 workflow 的 entry gate 只查 dealId，放大了影响。

已证：合同测试 BUG-530 两例均红；trade-epc 伴生流程跑 fixed-delivery 单据 dry-run ready；空 applicableArchetypes 仍校验通过。

## 修法

`validateMultiRoleWorkflowSpec` 要求 applicableArchetypes 为非空合法 id。dry-run、live runner、`deals_audit_workflow` 在派子角色前比对 `resolveArchetypeIdAlias(dealInput.archetypeId)`；不匹配则 clarify/block。缺或空白 archetypeId 也视为不匹配，避免伴生流程入口只查 dealId 时 fail-open。现有夹具与出厂 workflow 均已有该字段。

## 牵出的失败类

同机制第 1 次（BUG-389/394 只修挂接期）｜处置：类修。运行期必须强制 applicableArchetypes。相邻：BUG-520/524/525/529。

## 去重

已修 BUG-389/394 同族但不同层（运行期未强制）；无活跃卡。

## 修复判据

- `deals_audit_workflow` 在 dry-run/live 前校验 `wf.applicableArchetypes.includes(resolveArchetypeIdAlias(dealInput.archetypeId))`（不匹配 → clarify/block 附 question）；
- `validateMultiRoleWorkflowSpec` 要求 applicableArchetypes 为非空合法 id；
- 加跨 archetype 参数化测试。

授权：自授权（P1/P2 修理型）

去向：none

## 修复落地（2026-12-27）

`validateMultiRoleWorkflowSpec` 要求 applicableArchetypes 非空合法 id；dry-run 与 live runner 在派子角色前比对单型。缺或空白 archetypeId 不再交给入口门禁放行。验证：BUG-530 三例绿。lead 复跑 workflow-gate-invariants 14/14、workflow-gate-core 28/28 退出 0；独立探针 companion 缺/空白/不匹配 dry clarify、live clarified 待核实，matching trade-epc dry ready / live completed 能接。未跑 `pnpm test` / `pnpm check` / harness / 页面。

审查：通过 — review-workflow5, 2026-12-27, BUG-530/532 residual interrogate；530 PASS。lead 复跑 workflow-gate-invariants 14/14 与独立 companion 探针。P2：修复判据条目仍写 includes(alias)，缺/空白已在修法与测试覆盖。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "tests/engine/workflow-gate-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/workflow-gate-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-530 workflow applicableArchetypes=[trade-epc] ran on fixed-delivery deal: dry predictedAction=ready; later residual: companion missing/blank archetypeId dry-run ready"
  },
  "green": {
    "command": "node --test tests/engine/workflow-gate-invariants.contract.test.ts tests/engine/workflow-gate-core.contract.test.ts tests/tools/history-policy.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-invariants.contract.test.ts"
  },
  "mistakeClass": "declarative-workflow-gate-contract",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设挂接期校验 applicableArchetypes 足够；实测运行期仍可跨单型跑出 completed/能接，已在校验与 dry-run/live 派子角色前强制比对。"
}
```
