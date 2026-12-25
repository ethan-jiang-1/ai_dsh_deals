---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-378：v2 入口 Gate required-fields 不覆盖 analyze 必填字段：dry-run 判 ready，live 宿主算子抛 vatRateBps 必须是安全整数

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane L：01/trade/composite workflow 的 entryGate 对残缺输入 pass；dry-run predictedAction ready + estimatedLlmCalls 2；live 宿主算子 THREW

## 症状

v2 入口 Gate 的 `required-fields` 不覆盖 analyze 必填字段：01 fixed workflow.json:80,199 只查 quoteAmountCents/directCostCents/advanceRatioBps/warrantyYears（quoteInput.required 12 个只覆盖 4 个，缺 vatRateBps/personDaysHundredths/dayRateCents/warrantyRateBps/avgFundedCents/annualCapitalRateBps/fundingDays/surchargeRateBps）；trade 缺 10 个；composite 只查 subPackages 数组。复现：`predictedAction ready estimatedLlmCalls 2 issues 0`（各 gate pass）；live 宿算子无 try/catch（workflow-runner.ts:976-987）→ `THREW: vatRateBps 必须是安全整数` / `trade-epc 缺少 tradeEpc 载荷`。合同 DATA-CONTRACT:275「入口 Gate … 在派出子角色前拦截残缺输入」。

## 分诊与授权

- 严重级：P1 — 残缺输入 dry-run 判 ready 并计划 2 次子角色，live 时宿主算子直接抛错（不是结构化 block/clarify），入口门禁没有拦截它承诺要拦的输入。
- 表面 / 边界：`archetypes/**/workflow.json` 的 entryGate × `workflow-gate-core.ts` / `workflow-runner.ts` / ② 行为
- DSH 不变量：fail-loud；入口门禁应在派生之前拦截残缺输入
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-l/check-entry-gate-coverage.ts` 与 `check-host-crash.ts`
边界：`workflow-runner.ts:976-987`（宿主算子无 try/catch）；`tools/analyze-schema.ts` 的 quoteInput.required 12 字段 — 实际输出：

```text
predictedAction ready estimatedLlmCalls 2 issues 0
  sow-scope-audit pass true
  delivery-payment-review pass true
  host-economics-judge pass true
THREW: vatRateBps 必须是安全整数
```

期望：入口 required-fields 覆盖 analyze 的必填字段（或 host 算子抛错前由 entry gate block/clarify）；dry-run 不应判 ready。

## 根因（假设 → 已证）

`workflow.json` 的 required-fields 检查项只列了 4/12 个 quoteInput 必填字段；runner 的 host operator 调用未包 try/catch，残缺输入直接抛。

## 牵出的失败类

入口门禁的 required-fields 覆盖不全（entry gate coverage gap）｜处置：本轮仅建卡。

## 修法

5 个 leaf v2 workflow 的 entry required-fields paths 补齐 analyze-schema 全量必填（fixed 的 quoteInput 及 12 子字段等）；6 个 workflow 的 required-fields 都加 params.analyzeRequired:true（同时保留显式 paths）：gate 侧 analyzeRequiredMissingPaths 用 validateDshSubsetValue(ANALYZE_PAYLOAD_SCHEMAS[key]) 对 payload 全量校验（含嵌套 object 必填、数组 items.required、enum、oneOf/nullable），并补 time-material roles≥1、composite subPackages 2..6 的基数校验、各 subPackage 必须匹配 archetypeId 的 payload 段。

## 修复判据

fixed 残缺 quoteInput → predictedAction 非 ready 有 clarify；composite 最小 subPackages（无 payload）→ 非 ready；tm roles[0] 缺 count/roles 空 → clarify；composite 1/7 个完整子包或 archetypeId=bogus → clarify；general-fallback knownFundingDays=null 不被误报（仍 ready）。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-e1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch E1（首轮 2 P1 → 修 → 复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/archetypes/01-fixed-delivery/workflows/fixed-delivery-sow-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/02-trade-epc/workflows/trade-compliance-cashflow-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/03-recurring-saas/workflows/saas-retention-sla-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/04-time-material/workflows/tm-utilization-rate-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/05-milestone-mfg/workflows/mfg-moq-tooling-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json",
    "tests/tools/multi-role-workflow-runner.tooling.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-378' tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "exit": 1,
    "output": "BUG-378 新回归断言在 699accf 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-378' tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/multi-role-workflow-runner.tooling.test.ts"
  },
  "mistakeClass": "entry-gate-required-fields-gap",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时证据归一化/门禁覆盖与策略生命周期；无编译期类型或集中门禁可直接捕获"
}
```
