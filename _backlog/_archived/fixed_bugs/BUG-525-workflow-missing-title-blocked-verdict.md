---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-525：入口门禁不要求 title，isDealAnalyzeInput 硬要求：dry-run ready → live blocked 不能接（BUG-466 修复不完整）

> 严重级别：P1｜发现：2026-12-27｜状态：已修

## 抓法

只读审计 normalizeWorkflowDealInput 未补 title、inputContract.requiredKeys 无 title；repro 删 title 后 dry-run ready、live blocked 不能接

## 症状

按 workflow 自己 `inputContract.requiredKeys`（6 条 v2 全部只有 archetypeId/dealId/payload，无 title）给 dealInput，去掉 `title` 后：

- dry-run：`predictedAction=ready, estimatedLlmCalls=2`；
- live：派出 3 次子角色后 `status=blocked, verdict=不能接`，unknowns 为「单据输入缺失 / 未传入 dealInput」。

`isDealAnalyzeInput` 硬要求 `title`，而 `normalizeWorkflowDealInput` 补齐了 BUG-466 点名的 customer/asOf/unknowns/evidence 却没补 title；缺 title 被当成不能接，而不是 clarify/待核实。BUG-466 修复不完整。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test --test-name-pattern='HUNT-WF-3' /tmp/deals-hunt2-workflow/repro.test.ts
# missing title: dry predictedAction=ready estimatedLlmCalls=2 → live status=blocked verdict=不能接 (expected clarify/待核实)
# probe: unknowns [{"item":"单据输入缺失","reason":"未传入 dealInput",...}]; calls 3
```

构造：wf-trade-compliance-cashflow-audit + DEAL-EPC-204 sample，`delete deal.title`。

## 预期合同及出处

DATA-CONTRACT:286（入口 Gate 在派生之前拦截残缺输入）；`tooling.ts:1511` dealInput 描述「与 deals_analyze_deal 字段一致」；已修 BUG-466 卡「deals_analyze_deal 仅 dealId/title/archetypeId 必填…可选字段」。

## 根因（假设 → 已证）

`workflow-runner.ts:462-483` 的 `normalizeWorkflowDealInput` 没补 title；`workflow-gate-core.ts:1211-1246` required-fields 只按 paths 查；`deal-economics-core.ts:517-528` 的 `isDealAnalyzeInput` 硬要求 `typeof title === 'string'`；`archetypes/02-trade-epc/.../workflow.json:25-29` 的 inputContract 无 title（六条同）。→ typedDealInput=undefined → host operator 走「未传入 dealInput」早退 → exit accounting-conserved 缺 evaluation 而 block。

已证：合同测试 BUG-525 两例均红；缺 title 时 dry-run ready，live blocked/不能接。

## 修法

`normalizeWorkflowDealInput` 在 title 缺失或空白时用 dealId（否则「未命名单据」）补齐，使 dry-run ready 的输入能通过 `isDealAnalyzeInput`。不改 workflow JSON requiredKeys，也不改 `isDealAnalyzeInput`。

## 牵出的失败类

同机制第 2 次（BUG-466 修复不完整）｜处置：类修。workflow 输入归一化必须覆盖 analyze 硬要求的顶层字段。相邻：BUG-520/524/529/530。

## 去重

已修 BUG-466 同族/修复不完整（该卡称必填只有 dealId/title/archetypeId，normalize 只补了可选字段）；无活跃卡。

## 修复判据

- `normalizeWorkflowDealInput` 补 title（或把 title 加进 6 条 workflow 的 required-fields 并写进 inputContract）；
- 加「删 title 各 workflow → dry-run 必须 clarify 或 live 不得 blocked 不能接」参数化测试。

授权：自授权（P1/P2 修理型）

去向：none

## 修复落地（2026-12-27）

`normalizeWorkflowDealInput` 在 title 缺失或空白时用 dealId（否则「未命名单据」）补齐。验证：BUG-525 两例绿。未跑 `pnpm test` / `pnpm check` / harness / 页面。

审查：通过 — review-workflow4, 2026-12-27, BUG-520/524/525/529/530/532 interrogate；525 PASS。lead 复跑 workflow-gate-invariants 13/13 退出 0，并对 6 条 v2 workflow 缺 title 探针：dry-run ready、live 未 blocked、无「单据输入缺失」。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "tests/engine/workflow-gate-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/workflow-gate-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-525 missing title: dry predictedAction=ready → live status=blocked verdict=不能接"
  },
  "green": {
    "command": "node --test tests/engine/workflow-gate-invariants.contract.test.ts tests/engine/blueprint-overlay-and-id-alias.contract.test.ts tests/engine/e2e-hunt-known-bugs.contract.test.ts tests/tools/history-policy.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-invariants.contract.test.ts"
  },
  "mistakeClass": "dict-prototype-and-input-validation",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设补齐 customer/asOf 即满足 analyze 输入合同；实测缺 title 使 isDealAnalyzeInput 失败并 blocked 不能接，已在归一化补齐 title。"
}
```
