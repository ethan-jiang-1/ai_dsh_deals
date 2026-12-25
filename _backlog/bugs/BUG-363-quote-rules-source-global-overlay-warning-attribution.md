---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-363：runQuotes 的 rulesSource 仍用全局 overlayStatus 提 warning，trade-epc 的坏 JSON 告警串到 fixed-delivery

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane F：fixed 合法 Layer1 + trade-epc 坏 JSON，runQuotes 得 fixed rulesSource.status=warning 且告警来自 02-trade-epc；analyze 路径为 read

## 症状

`runQuotes()` 的 `rulesSource` 仍用**全局** `loadedBlueprints.overlayStatus` 提 warning：fixed-delivery 自己只有合法 Layer 1 叠加（floor 1300，overlayWarningCount=0），而 trade-epc 有一个坏 JSON 的 Layer 1 文件 → fixed 的 `rulesSource.status='warning'`、file=`规则.json + archetypes/01-fixed-delivery`，`rulesWarnings` 里是 02-trade-epc 的坏 JSON 告警。analyze 路径用 active-only 计数会保持 `read`，两出口不一致。这是 2026-12-24 settled「rulesSource 跨单型误归属」的 quote 分支残余。

## 分诊与授权

- 严重级：P2 — 只影响告警归属（金额不错）。
- 表面 / 边界：`engine/quote.ts` runQuotes 的 rulesSource/warning 归属 / ② 行为
- DSH 不变量：warning 归属单型隔离；同事实同口径
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-f/repro-f4-quote-warning-attribution.ts`
边界：`quote.ts:487/499/514/529`；对照 `tooling.ts:1184-1187`（activeOverlayWarningCount，只算 active）— 实际：fixed `rulesSource.status=warning` + trade-epc 的坏 JSON 告警；analyze 路径为 `read`。

## 根因（假设 → 已证）

runQuotes 用全局 `loadedBlueprints.overlayStatus` / 全量 warning 判定，而不是当前单型 active 的 warning 计数。

## 牵出的失败类

跨单型 warning 归属再次泄漏到 rulesSource（warning attribution leakage）｜处置：本轮仅建卡。
