---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-119：previewPastedQuote 的 history stressLow 写死 15%（≤ 中位数 85%），忽略 rules 的 quote.historyDeviationThresholdBps

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 同源对拍（预演 vs canonical quote-core 的 historyStress）：把 thresholdBps 设 3000（30%），人天偏差 −2500 bps 未达阈值，canonical null 但 preview stressLow=true。

## 症状

把阈值改成 3000 bps（30%）、人天偏差 −2500 bps（未达阈值）时，canonical evaluateQuoteSandbox(...).historyStress === null，但 previewPastedQuote('质保 3 年', snap, quoteId).stressLow === true 并显示 stressMargin −0.06%。代码写死 `baseInput.personDaysHundredths * 100 <= medianHundredths * 85`，未读 q.historyDeviation.thresholdBps / snapshot.effectiveRules.quote.historyDeviationThresholdBps（thresholdBps 也在快照里自带）。

## 分诊与授权

- 严重级：P2 — 预演与 quote-core 的同一压力规则不一致，阈值自定义后误报/漏报历史人天压力。
- 表面 / 边界：engine session-matter-core / ② 行为（previewPastedQuote 直接调用）
- DSH 不变量：同一事实单一 owner
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-119/repro-stress-threshold.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:248「历史同类偏差：…绝对偏差 ≥ historyDeviationThresholdBps 才标明显偏差」；ARCHITECTURE.md:163 previewPastedQuote 同源。

代码：session-matter-core.ts:436-446。

## 根因（假设 → 待证）

preview 写死 15% 阈值，未读 quote 的 thresholdBps。修法：复用同一 thresholdBps 判定。

## 修法

previewPastedQuote 的 stressLow 改用 q.historyDeviation.thresholdBps（回退 snapshot.effectiveRules.quote.historyDeviationThresholdBps）：(median − current)*10000 ≥ threshold*median 才触发，与 quote-core 的 historyStress 同阈值。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-stress-threshold.ts](../../../tests/repro/BUG-119/repro-stress-threshold.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "tests/engine/session-matter.contract.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-119/repro-stress-threshold.ts",
    "exit": 1,
    "output": "BUG: preview hardcodes 15% (<=85% median) and ignores quote.historyDeviation.thresholdBps=3000"
  },
  "green": {
    "command": "node tests/repro/BUG-119/repro-stress-threshold.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/session-matter.contract.test.ts"
  }
}
```
