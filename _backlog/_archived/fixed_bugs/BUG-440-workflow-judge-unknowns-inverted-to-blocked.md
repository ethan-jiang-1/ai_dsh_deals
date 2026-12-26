---
status: 已修
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-440：runHostDeterministicOperator 未对 dealInput.unknowns 降级能接，触发出口门禁将盈利单反转为 blocked 不能接

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 收口主法官算子与出口门禁的同源判定函数，无新增持久取舍。

## 抓法

读 workflow-gate-core.ts 与 workflow-runner.ts 后构造上游通过但含经济未知项的单据复现

## 症状

当上游子代理审查步骤全部通过（`injectedUnknowns === 0`）、测算本身达标（`clauses.length === 0`），但调用方在 `dealInput.unknowns` 中带入 1 项影响经济口径的未知项（`impactsEconomics: true`）时，主机确定性法官算子仍返回 `verdict: '能接'`，随即被出口门禁 `verdict-matches-clauses`（`onFail: 'block'`）当场拦死并反转为 `blocked / 不能接`。

## 复现

1. 加载 `wf-trade-compliance-cashflow-audit` 的 `v2` 工作流与 `trade-epc` 原型。
2. 构造盈利且无必谈条款的 `tradeEpc` 输入，并附带 `unknowns: [{ item: '运费波动', reason: '承运商未出最终报价', needed: '核对书面运价', impactsEconomics: true }]`。
3. 模拟上游步骤 `evidence-collect`（`rebateLockEvidenceFound: true`）与 `cashflow-risk-review` 全部通过（`downgradedPaths: []`），调用 `runHostDeterministicOperator(judgeStep.hostOperator, ...)` 后将结果交给 `evaluateExitGate(judgeStep, ...)`。
4. 实测输出：`{"opVerdict":"能接","evalVerdict":"能接","clausesCount":0,"injectedUnknowns":0,"exitAction":"block","failureDiffs":["epc-judge-verdict-clauses: 违反不变式：存在必谈条款或阻塞缺口时禁止标为「能接」"]}`。

## 根因定位

- `packages/dsh-deals-butler/src/engine/workflow-gate-core.ts:2165-2169` 仅在 `injectedUnknowns.length > 0` 时把 `能接` 降级为 `待核实`，忽略了 `reconciled.unknowns` / `dealInput.unknowns` 中 `impactsEconomics !== false` 的未知项。
- 紧接着 `workflow-gate-core.ts:1601-1616` 的 `verdict-matches-clauses` 检查包含了 `inputUnknowns.length > 0`，导致 `workflow-runner.ts:1063-1107` 将结果硬翻成 `blocked / 不能接`。

## 根因

同上（已证，且 Round 1 审查发现同函数内的 `moq-stress-sweep` 亦漏掉 `hasBlock` 与 `hasBlockingEconomicUnknowns`）。

## 修法

在 `workflow-gate-core.ts` 抽取并导出单一共享 helper `hasBlockingEconomicUnknowns(dealInput, evaluation, injectedUnknowns)`，统一接入 `evaluateExitGate`（`verdict-matches-clauses`）、`evaluate-deal-with-audit` / `reconcile-composite-locks-and-evaluate`、`aggregate-audit-verdict` 及 `moq-stress-sweep`。

授权：用户 2026-12-26 /goal 授权（Wave 1 W1-B）

## 预期合同

主法官算子与出口门禁对「经济未知项」必须同源判定：存在 `impactsEconomics !== false` 的 `dealInput.unknowns` 时，算子输出应为 `待核实` 而非 `能接`，出口门禁放行。

## 牵出的失败类

mistakeClass: workflow-judge-gate-mismatch

同一不变式在算子与出口门禁各写了一份口径不一致的判断条件，导致合格但信息不全的单据被误杀为「不能接」。

## 证据面与未验证边界

- 已证：`runHostDeterministicOperator` + `evaluateExitGate` 引擎契约复现。
- 未证：真实模型驱动的多角色工作流端到端运行（因需远端 LLM）。

## 修复判据

1. 上述输入调用 `runHostDeterministicOperator` 返回 `verdict === '待核实'`，`evaluateExitGate` 返回 `action: 'pass'`。
2. 抽取共享 helper `hasBlockingEconomicUnknowns` 供算子与门禁复用。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-B/2026-12-26/Round 2（已补齐 `moq-stress-sweep` 的 `hasBlock` 与 `hasBlockingEconomicUnknowns` 守卫，0 P0/P1 残留）

- 变更：`workflow-gate-core.ts` 抽出共享 `hasBlockingEconomicUnknowns` 并贯通全部 4 个闭集宿主算子及 `verdict-matches-clauses` 出口门。
- 未验证边界：真实模型驱动的多角色工作流端到端运行未跑（无远端凭据）。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "tests/engine/workflow-gate-core.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "hasBlockingEconomicUnknowns must be exported; Round 2 moq-stress-sweep '能接' !== '待核实'"
  },
  "green": {
    "command": "node --test tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "workflow-judge-gate-mismatch",
  "leverageLayer": "L1"
}
```
