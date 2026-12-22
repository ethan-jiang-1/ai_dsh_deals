---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-152：analyze-schema 的 historyBaseline 没有 required：schema-valid 的部分对象让 fixed-delivery 在 BigInt(undefined) 抛错

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 schema↔实现：按发布 schema 传 { personDaysHundredths: 160000 } 走 fixed-delivery。

## 症状

analyze-schema 的 historyBaseline 只有 properties 没有 required：按发布 schema 合法的部分对象 `{ personDaysHundredths: 160000 }` 进入 fixed-delivery 后，evaluateQuoteSandbox 在 BigInt(historyBaseline.thresholdBps) 处抛 `Cannot convert undefined to a BigInt`（同一 payload 其他字段都通过校验）。

## 分诊与授权

- 严重级：P2 — schema-valid 输入让工具报错（模型按 schema 填也会撞），属校验/健壮性缺口。
- 表面 / 边界：tools schema → engine（quote-core evaluateQuoteSandbox）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-economics/repro-fixed-historybaseline-partial-throw.ts`（exit 1 = 缺陷复现）。

依据：analyze-schema.ts:48-60 的 historyBaseline 无 required；quote-core.ts:634 直接 BigInt(historyBaseline.thresholdBps)。

## 根因（假设 → 已证）

已证 — schema 与实现要求的字段不一致，缺 required。

## 修法

quote-core 只在 personDaysHundredths/thresholdBps 是安全整数时跑历史压力（partial baseline 不再 BigInt(undefined)）；schema 的 historyBaseline 补全 required。

## 牵出的失败类

同「schema 与实现要求不一致」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（部分 historyBaseline 不抛，或 schema 在入口先拒）；修前 exit 1。
- 负控/邻接：完整 historyBaseline 继续触发 stress。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "packages/dsh-deals-butler/src/tools/analyze-schema.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-fixed-historybaseline-partial-throw.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-fixed-historybaseline-partial-throw.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
