---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-316：aggregate-audit-verdict 对 skipped/pending/无回执/entry degrade 返回「能接」（汇总算子 fail-open）

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane A（RE-31 状态机/差分）：直接调用 aggregate-audit-verdict，喂 skipped/pending/空回执/entry degrade 等状态，对照测试注释与 fail-closed 合同

## 症状

`runHostDeterministicOperator('aggregate-audit-verdict', ...)` 在以下状态都返回 `verdict:'能接'`（未升级、未注入 unknown）：上游 step `status:'skipped'`（`runWhen:false` / 被跳过）、`status:'pending'`、无任何 GateReceipt、或只有 entry 阶段的 `degrade` 回执 / 只有 exit 阶段的 `retry` 回执。`badUpstreamSteps` 的过滤集合是 `error|aborted|blocked|degraded|clarified`，**不含 `skipped`**；`injectedUnknowns` 只认 exit 的 `escalate-boss|downgrade-unverified|block`，entry `degrade` 被忽略。现有测试注释自己写着 "aggregate-audit-verdict fails closed when an upstream step errored **or was skipped**"（`tests/engine/workflow-gate-core.contract.test.ts:565`），但实际只测了 error。

## 分诊与授权

- 严重级：P1 — 汇总算子是闭集宿主裁判算子、供伴生包零改 TS 复用（DATA-CONTRACT:277）；上游被跳过 / entry 门禁 degrade / 无回执时它仍写"全部审查角色与门禁均通过"并给 `能接`，是 fail-open。内置 6 类流程里 live runner 会另改 finalVerdict（`workflow-runner.ts:1064-1066`），但算子本身结果与 Layer 2/`deals_audit_workflow` 直接复用仍 fail-open。
- 表面 / 边界：`engine/workflow-gate-core.ts` 的 `aggregate-audit-verdict` host operator / ② 行为
- DSH 不变量：fail-loud；不把未知/跳过升格为"能接"
- 触及面：none（本轮只报不修）
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-a/a-aggregate-failopen.ts`
边界：`workflow-gate-core.ts:1596-1598`（badUpstreamSteps 集合缺 `skipped`）、`:1610-1620`（只认 exit escalate/downgrade/block，不认 entry degrade）、`:1629-1631` — 实际输出：

```text
no receipts, no statuses: verdict=能接 escalated=false injected=0
status skipped: verdict=能接 escalated=false injected=0
status clarified: verdict=待核实 escalated=false injected=1
status error: verdict=待核实 escalated=false injected=1
entry degrade receipt only: verdict=能接 escalated=false injected=0
exit retry receipt only: verdict=能接 escalated=false injected=0
status pending: verdict=能接 escalated=false injected=0
```

期望：`skipped`/`pending`、entry `degrade` 回执、无回执至少不能判 `能接`；与 error/clarified 同处理（待核实或 escalated）。

## 根因（假设 → 已证）

`badUpstreamSteps` 过滤 `error|aborted|blocked|degraded|clarified` 遗漏 `skipped`（`workflow-gate-core.ts:1596-1598`）；`latestList` 里的 entry `degrade` 不进入 injectedUnknowns（`:1610-1620` 只匹配 exit 的 `escalate-boss|downgrade-unverified|block`）；最后只有 `hasBlock` 或 `hasEscalation || injectedUnknowns.length > 0` 才挡 `能接`（`:1629-1631`）。

## 牵出的失败类

汇总算子对"跳过/未完成/降级"状态的 fail-open（aggregate fail-open）｜处置：本轮修复（aggregate-fail-open）。

## 修法

`badUpstreamSteps` 改为「状态不是 completed 即异常」；aggregate-audit-verdict 对 `action !== 'pass'` 的所有回执注入 unknown（含 entry degrade / exit retry），无任何回执也注入 unknown → `待核实`；干净的 completed+pass 集合仍 `能接`。

## 修复判据

skipped / pending / 无回执 / entry degrade / exit retry → verdict != 能接；completed + exit pass → 能接（负控）。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-a（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch A（首轮 1 P1 同波 block 计数已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "tests/engine/workflow-gate-core.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-316' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-316 新回归测试在修复前失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-316' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "aggregate-fail-open",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态校验/行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
