---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-381：顶层自定义 kernel 生效但 presentationMeta/dealsCanvas 重算走内置核：tool 能接而 meta/画布 有条件接

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane J：注册合法 Layer2 trade-epc kernel → deals_analyze_deal tool 能接/clauses0，presentationMeta 与客户端 hydrate 重算 有条件接/clauseCount3；与 BUG-375 同族不同出口

## 症状

顶层 Layer 2 自定义 kernel 生效，但 `presentationMeta` / `dealsCanvas` 重算走内置核：注册合法 kernel 后 `deals_analyze_deal` 顶层得「能接 / clauses 0」，但 `buildDealCanvasMeta` 只拿 `canonicalInput`+`blueprintOverlay` 重新 `evaluateDealEconomics(...)`（无 kernel）→ 「有条件接 / clauseCount 3」；客户端 `hydrateCanvasInput` 后重算也有条件接。`probe-custom-kernel.ts`：tool `primaryValueBps 9929` vs meta 9928。与 BUG-375（同根：custom kernel 只在 analyze 顶层接线）同族，但 BUG-375 的调用点清单没有 presentationMeta/dealsCanvas，且 presentationMeta 没有 registry 通道（需把已算结果带入 meta）。

## 分诊与授权

- 严重级：P1 — 同一条单据 tool result / 画布 meta / 客户端重算三出口结论相反（能接 vs 有条件接），违反「全出口同口径」及 Layer 2 自定义算子契约。
- 表面 / 边界：`tools/presentation-meta.ts:383` × `engine/deal-canvas-core.ts:383-396,467-476` 的重算 / ② 行为
- DSH 不变量：同一事实同口径
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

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
