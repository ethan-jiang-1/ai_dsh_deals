---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-524：入口门禁只做结构校验：trade 跨字段越界 dry-run ready，live 派生 3 个子角色后宿主算子抛错

> 严重级别：P1｜发现：2026-12-27｜状态：已修

## 抓法

只读审计入口门禁只跑 validateDshSubsetValue；repro 把 tradeEpc advance 6000 + retention 5000，dry-run ready、live 派 3 子角色后抛 10000 bps 异常

## 症状

入口门禁只做结构校验，不做数值范围/跨字段语义校验：`tradeEpc.customerAdvanceBps=6000 + retentionBps=5000`（>10000）通过入口门禁，dry-run 说 `predictedAction=ready, estimatedLlmCalls=2`；live 派出 3 个子角色后，宿主算子 `evaluateDealEconomics` 抛 `customerAdvanceBps + retentionBps 不能超过 100% (10000 bps)`，整个 `deals_audit_workflow` 调用 reject（不是结构化 clarify/block）。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test --test-name-pattern='HUNT-WF-2' /tmp/deals-hunt2-workflow/repro.test.ts
# dry predictedAction=ready estimatedLlmCalls=2; live THREW: customerAdvanceBps + retentionBps 不能超过 100% (10000 bps) (after 3 subagent activations)
```

探针另证 dry-run 三步 entry 全 pass（evidence-collect:pass, cashflow-risk-review:pass, host-economics-verdict:pass）。构造：wf-trade-compliance-cashflow-audit + DEAL-EPC-204 sample，改这两个字段。

## 预期合同及出处

DATA-CONTRACT:286「入口 Gate … 在派出子角色前拦截残缺输入（clarify 返回 askUserQuestions，0 次子角色派生）」；:279「全出口同口径」；`workflow-gate-core.ts:1060-1063` 自述「entry required-fields checks must cover the same fields that deals_analyze_deal's payload schema declares required」。入口 pass 之后宿主算子不应抛未捕获异常。

## 根因（假设 → 已证）

`workflow-gate-core.ts:1065-1103` 的 `analyzeRequiredMissingPaths` 只调 `validateDshSubsetValue` + `analyzeArrayCardinalityErrors`；数值范围/跨字段约束（advance+retention≤10000）只在 `evaluateDealEconomics` 的 assert/if 里。`workflow-runner.ts:1176-1184` 调宿主算子无 try/catch。抛错点 `deal-economics-core.ts:1091-1093`。

已证：合同测试 BUG-524 三例均红；advance=6000+retention=5000 时 dry-run ready，live 在 3 次子角色后抛错。

## 修法

在 `analyzeRequiredMissingPaths` 结构校验通过后，对省略的可选阈值填入合法占位再调 `evaluateDealEconomics`；内核抛错则记入入口缺失路径，派子角色前 clarify/block。宿主算子调用再包 try/catch，避免 live 未捕获异常。不把省略可选阈值当成语义非法（蓝图注入仍合法）。

## 牵出的失败类

同机制第 1 次｜处置：类修。入口门禁必须覆盖内核会抛的范围/跨字段语义，且 dry-run ready ⇒ live 不抛。相邻：BUG-520/525/529/530。

## 去重

已修 BUG-378（入口 required-fields 覆盖洞）是同族但新变体：语义（跨字段/范围）而非结构；无活跃卡。

## 修复判据

- 入口 `analyzeRequired` 后调用同一份 analyze 语义校验（或把 host operator 调用包 try/catch → 结构化 block）；
- 加 `dry-run ready ⇒ live 不抛` 的样例变异属性测试（每个 example 的每个数值字段越界）。

授权：自授权（P1/P2 修理型）

去向：none

## 修复落地（2026-12-27）

入口在结构校验后对省略可选阈值填合法占位再调 `evaluateDealEconomics`；宿主算子包 try/catch。验证：BUG-524 三例绿，含 dry-run ready ⇒ live 不抛的数值变异。未跑 `pnpm test` / `pnpm check` / harness / 页面。

审查：通过 — review-workflow4, 2026-12-27, BUG-520/524/525/529/530/532 interrogate；524 PASS。lead 复跑 workflow-gate-invariants 13/13 退出 0。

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
    "output": "BUG-524 semantic-invalid trade payload (advance=6000 + retention=5000) dry-run ready; live threw after subagents"
  },
  "green": {
    "command": "node --test tests/engine/workflow-gate-invariants.contract.test.ts tests/engine/blueprint-overlay-and-id-alias.contract.test.ts tests/engine/e2e-hunt-known-bugs.contract.test.ts tests/tools/history-policy.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-invariants.contract.test.ts"
  },
  "mistakeClass": "declarative-workflow-gate-contract",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设入口结构校验足够拦住宿主算子；实测跨字段越界 dry-run ready 后 live 抛错，已在入口对内核语义做同一份探测并包住宿主算子。"
}
```
