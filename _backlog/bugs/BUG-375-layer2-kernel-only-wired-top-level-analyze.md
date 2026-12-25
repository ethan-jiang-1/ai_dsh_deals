---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-375：Layer 2 自定义 kernel 只在 deals_analyze_deal 顶层生效，composite 子包/workflow gate/MOQ/工作室 preview 全走内置核

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane M：注册 trade-epc 自定义 kernel 后跑 composite 顶层/子包与 direct trade-epc，marker 只出现在 direct；逐调用点核对 kernel 接线

## 症状

Layer 2 自定义 kernel 只接在 `deals_analyze_deal` 顶层（`tooling.ts:1074/1083`）；其余走同一经济核的出口全走内置核：composite 子包（`deal-economics-core.ts:2203`）、workflow runner 的 `evaluate-deal-with-audit` / reconcile（`workflow-gate-core.ts:1891`、`workflow-runner.ts:1015`）、MOQ sweep（`declarative-eval.ts:950`）、工作室 preview（`archetype-hub-view.ts:393/402`）。复现：注册一个 trade-epc 自定义 kernel 后，composite 顶层取不到 kernel、子包 marker=0；直接 trade-epc marker=1。同为「同一事实多出口不同源」，与 BUG-271（composite 子包忽略规则.json）和 BUG-322（composite 预览漏 blueprintById）同族但表面不同。

## 分诊与授权

- 严重级：P1 — 已注册的 Layer 2 自定义核算在 composite / workflow gate / MOQ / studio preview 全部静默失效（内置核顶上），同一单据在不同出口结论可不同。
- 表面 / 边界：`engine/deal-economics-core.ts` × `workflow-gate-core.ts` × `declarative-eval.ts` × `client/archetype-hub-view.ts` 的 custom kernel 接线 / ② 行为
- DSH 不变量：同一事实同口径；已注册 kernel 必须全出口生效
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-m/repro-composite-kernel.ts`
边界：`tooling.ts:1074,1083`（唯一接线）vs `deal-economics-core.ts:2203`、`workflow-gate-core.ts:1891`、`workflow-runner.ts:1015`、`declarative-eval.ts:950`、`archetype-hub-view.ts:393,402` — 实际输出：

```text
registered trade-epc kernel: true  composite kernel: false
top-level composite marker clause count: 0 verdict 不能接
composite child hw verdict: 不能接
direct trade-epc marker count: 1 verdict 不能接
```

## 根因（假设 → 已证）

自定义 kernel 的查表只加在 deals_analyze_deal 顶层 entry；composite 子包求解、workflow gate、MOQ sweep、studio preview 的调用点仍调用内置 `evaluateDealEconomics` / `evaluateDealWithBlueprint` 而没有 kernel 注入。

## 牵出的失败类

Layer 2 kernel 只在一条出口接线（kernel wiring only top-level）｜处置：本轮仅建卡。
