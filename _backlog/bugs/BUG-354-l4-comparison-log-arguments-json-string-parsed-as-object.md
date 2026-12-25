---
status: 排查中
severity: P2
opened: 2026-12-25
source: toolchain
---

# BUG-354：L4 对比探针把 v4 tool/call arguments JSON 字符串当对象读，firstTurnArchetypeHit 恒 false

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane H：用真实 DSH v4 日志 shape 调 parseSimpleLogToComparisonRecord，routedArchetypeFirstTurn 为 null；对象 shape 才得到 trade-epc

## 症状

L4 对比探针 `parseSimpleLogToComparisonRecord`（`probes/l4/archetype-comparison-core.ts:214-223`）把 DSH v4 `tool/call.data.arguments`（JSON **字符串**，同仓 `probes/l4/transcript-probe.ts:365` 已强制）当对象读 → 真实日志 `routedArchetypeFirstTurn` 恒 `null` → `firstTurnArchetypeHit` 恒 false。真实 shape 输入得到 null，只有对象 shape 才得到 trade-epc。

## 分诊与授权

- 严重级：P2 — L4 对比指标从真实日志恒为 false（虚假未命中）；`void expectedArchetype` 也没用。
- 表面 / 边界：`probes/l4/archetype-comparison-core.ts` 的日志解析 / ② 行为（探针）
- DSH 不变量：真实日志解析正确
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `/tmp/bughunt-r5/lane-h/repro-h7.ts`：真实 shape（arguments 为 JSON 字符串）→ null；对象 shape → trade-epc。

## 根因（假设 → 已证）

`:214-223` 直接读 `arguments` 对象字段，没有 `JSON.parse` / 类型分支；与 `transcript-probe.ts:365` 的 v4 强制解析不一致。

## 牵出的失败类

日志解析按旧 shape 读 v4 字符串字段（log shape mismatch）｜处置：本轮仅建卡。
