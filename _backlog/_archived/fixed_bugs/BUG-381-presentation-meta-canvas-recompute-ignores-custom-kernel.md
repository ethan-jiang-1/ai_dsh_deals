---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-381：顶层自定义 kernel 生效但 presentationMeta/dealsCanvas 重算走内置核：tool 能接而 meta/画布 有条件接

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane J：注册合法 Layer2 trade-epc kernel → deals_analyze_deal tool 能接/clauses0，presentationMeta 与客户端 hydrate 重算 有条件接/clauseCount3；与 BUG-375 同族不同出口

## 症状

顶层 Layer 2 自定义 kernel 生效，但 `presentationMeta` / `dealsCanvas` 重算走内置核：注册合法 kernel 后 `deals_analyze_deal` 顶层得「能接 / clauses 0」，但 `buildDealCanvasMeta` 只拿 `canonicalInput`+`blueprintOverlay` 重新 `evaluateDealEconomics(...)`（无 kernel）→ 「有条件接 / clauseCount 3」；客户端 `hydrateCanvasInput` 后重算也有条件接。`probe-custom-kernel.ts`：tool `primaryValueBps 9929` vs meta 9928。与 BUG-375（同根：custom kernel 只在 analyze 顶层接线）同族，但 BUG-375 的调用点清单没有 presentationMeta/dealsCanvas，且 presentationMeta 没有 registry 通道（需把已算结果带入 meta）。

## 分诊与授权

- 严重级：P1 — 同一条单据 tool result / 画布 meta / 客户端重算三出口结论相反（能接 vs 有条件接），违反「全出口同口径」及 Layer 2 自定义算子契约。
- 表面 / 边界：`tools/presentation-meta.ts:383` × `engine/deal-canvas-core.ts:383-396,467-476` 的重算 / ② 行为
- DSH 不变量：同一事实同口径
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-j/probe-custom-kernel.ts`、`probe-custom-kernel-verdict.ts`
边界：`tooling.ts:1074,1083`（唯一 kernel 接线）、`presentation-meta.ts:383`（`evaluateDealEconomics(value.canonicalInput, {}, value.blueprintOverlay)` 无 kernel）、`deal-canvas-core.ts:383-396,467-476` — 实际输出：

```text
tool summary.primaryValueBps: 9929   meta summary.primaryValueBps: 9928
tool verdict: 能接 clauses: 0        meta verdict: 有条件接 meta clauseCount: 3
canvas client rehydrate verdict: 有条件接
```

期望：presentationMeta 的 verdict/summary 与 tool result 同值；若 kernel 无法在浏览器重算，至少 meta 应携带已算结果并标不可重算，而不是用内置核重算出另一个结论。

## 根因（假设 → 已证）

`buildDealCanvasMeta` 重算只传 canonicalInput+blueprintOverlay，不传 kernel；client hydrate 同样只调内置核。BUG-375 修调用点清单时此出口不在列。

## 牵出的失败类

Layer 2 kernel 出口清单漏 presentationMeta/画布重算（kernel wiring gap）｜处置：本轮仅建卡（BUG-375 同族，不同出口）。

## 修法

buildDealCanvasMeta 接 customKernels（tooling getCustomKernels）并用它 evaluateDealEconomics；evaluateDealEconomics 的 topKernel 走 assertValidEvaluationResult（结构+会计不变量+finalize，同 evaluateDealWithBlueprint）；结果带 kernelApplied=true（value 有 customKernelFallbackReason 时 false）；client deal-canvas-view 在 kernelApplied 时不本地 hydrate/重算（走 summary-only 展示），不再用内置核重新得出另一个 verdict。

## 修复判据

注册 trade-epc kernel 后 deals_analyze_deal value.verdict == presentationMeta.verdict、summary.clauseCount == value.clauses.length、meta.kernelApplied=true 且 isDealCanvasMeta 为 true。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-g1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch G1（三轮 PASS；P1 均已修）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "packages/dsh-deals-butler/src/engine/deal-canvas-core.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/deal-analyze.tooling.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-381' tests/tools/multi-role-workflow-runner.tooling.test.ts tests/client/archetype-studio.client.test.ts tests/tools/deal-analyze.tooling.test.ts",
    "exit": 1,
    "output": "BUG-381 新回归断言在 0fb5815 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-381' tests/tools/multi-role-workflow-runner.tooling.test.ts tests/client/archetype-studio.client.test.ts tests/tools/deal-analyze.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/deal-analyze.tooling.test.ts"
  },
  "mistakeClass": "presentation-meta-kernel-wiring-gap",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "多出口接线 / 测试墙钟阈值属于运行时行为一致性，无编译期类型或集中门禁可直接捕获"
}
```
