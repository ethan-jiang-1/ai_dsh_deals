---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-466：live deals_audit_workflow 要求 schema 可选字段，删 customer 即 blocked

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

假 subagent live 跑 wf-composite-parallel-audit：全量 sampleDeal completed，删 customer 或只留 requiredKeys 即 blocked/无 evaluation

## 症状

`deals_audit_workflow`（wf-composite-parallel-audit, live）的 `dealInput` 合同自称「与 deals_analyze_deal 字段一致」，但入口用 `isDealAnalyzeInput()` 要求 schema 可选字段（customer / asOf / unknowns / evidence 等）全部存在：同一个合法 sampleDeal 只删 `customer` 一个字段（或只留 inputContract.requiredKeys 的最小输入）就变成 `status: blocked, evaluation 缺失, unknowns: 单据输入缺失, notes: 未提供 dealInput，无法执行确定性核算。`；完整 sampleDeal 则 completed + 有 evaluation。`dry-run` 对同一输入仍为 ready，live 却 blocked。

## 复现

```sh
node /tmp/deals-hunt-host-tools/probe-live-min.ts
# LIVE full → ok true status completed verdict 不能接 hasEval true
# LIVE noCustomer → ok true status blocked verdict 不能接 hasEval false
# LIVE minimal(no customer/asOf/unknowns/evidence) → status blocked ... 未提供 dealInput
```

## 预期合同

`deals_audit_workflow.dealInput`「与 deals_analyze_deal 字段一致」（tooling.ts:1460）；`deals_analyze_deal` 仅 dealId/title/archetypeId 必填，customer/unknowns/evidence/asOf 均可选；wf 的 inputContract.requiredKeys 只有 archetypeId/dealId/composite.subPackages；dry-run 对同输入 ready。

## 根因（已证）

`workflow-runner.ts:1146` 把 isDealAnalyzeInput(dealInput) 当硬门；`deal-economics-core.ts:516-528` 该类型守卫同时要求 customer/asOf/unknowns/evidence 与 canonical archetypeId → host operator 的 dealInput 被设 undefined（`workflow-gate-core.ts:1958`）→ blocked。

## 去重

无同条（BUG-440 是另一问题）。


## 修法

`workflow-runner.ts` 新增并导出 `normalizeWorkflowDealInput(raw, fallbackAsOf)`：缺 customer/asOf/unknowns/evidence 时补空/默认、并归一并名；`runMultiRoleWorkflow` 与 tooling 的 dry-run 入口统一先调用它，再进 `isDealAnalyzeInput`/host operator。

## 牵出的失败类

同机制再次发生｜mistakeClass: dsh-contract-and-schema-parity｜处置：L1 类修——workflow 入口在类型守卫前补齐与 analyze 同 schema 的可选字段。

## 修复判据

删除 customer/asOf/unknowns/evidence 的 fixed-delivery sampleDeal 经 normalizeWorkflowDealInput 后 isDealAnalyzeInput 为 true 且字段为 ""/fallback/[]；live 不再因「未提供 dealInput」blocked。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：normalize 后 isDealAnalyzeInput 通过，optional 字段补齐；W2 tool 测试 6/6；pnpm test 1074/1074。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/input-contract-hardening.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 1,
    "output": "旧入口：isDealAnalyzeInput(删 customer 的 sampleDeal) === false → typedDealInput undefined → blocked / 未提供 dealInput，无法执行确定性核算"
  },
  "green": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/input-contract-hardening.tooling.test.ts"
  },
  "mistakeClass": "dsh-contract-and-schema-parity",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 deals_audit_workflow.dealInput 与 deals_analyze_deal 同 schema，入口用 isDealAnalyzeInput 当硬门没问题；实测删 customer 即 blocked，已按同合同在 workflow 入口补齐可选字段后再做类型守卫。"
}
```
