---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-346：roleSummaryByStepId ≤512B 可击穿：lone surrogate 583B、NUL 1693B（JSON 转义膨胀）

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane D：构造 Layer 2 role markdown 含 lone surrogate / NUL，buildArchetypeProjection 的 roleSummaryByStepId 实测超 512B

## 症状

`roleSummaryByStepId` 的「≤ 512 UTF-8 bytes」保证可被击穿：L2 的 role markdown 含 lone surrogate（实测 583B）或 NUL（实测 1693B）。原因：`clipUtf8` 按 UTF-16 code unit 逐字删可能产生 lone surrogate；字节预算循环之后最后一次 `duty = clipUtf8(duty, 100)` 不再复查 JSON 大小；`Buffer.byteLength('\u0000')===1` 而 `JSON.stringify` 输出 `\u0000` 6 字节（lone surrogate 3 vs 6），按 raw UTF-8 估算后序列化超限。`stripRoleJargonLine` 不清控制字符。

## 分诊与授权

- 严重级：P2 — 数值/投影边界合同被破；需 Layer 2 role markdown 含控制字符或 lone surrogate。
- 表面 / 边界：`engine/blueprint-loader.ts` roleSummaryByStepId / ② 行为
- DSH 不变量：≤ 512B 硬预算
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/D03-role-summary-512.ts`、`D03b-role-summary-nul.ts`
边界：`blueprint-loader.ts:1089-1129`（`summarizeRoleMarkdown`）、`:1107-1113`（clipUtf8）、`:1118-1126` — 实际：lone surrogate → 583B；NUL → 1693B。

## 根因（假设 → 已证）

clipUtf8 按 UTF-16 截断可造 lone surrogate；预算按 raw UTF-8 而非 JSON 序列化后字节；最后一次 clip 后不复查。

## 牵出的失败类

预算按 raw 字节不算 JSON 转义膨胀（byte budget vs JSON escape inflation）｜处置：本轮仅建卡。
