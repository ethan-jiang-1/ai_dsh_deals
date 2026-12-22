---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-166：trade-epc 的 danger 级必须谈条款不进 verdict：背靠背账期差 31 天或质保金>0 仍判 能接

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 同结果自洽：danger 级 must-negotiate 条款与 verdict 对拍。

## 症状

trade-epc 的 danger 级必须谈条款不进 verdict：customerPayDays−supplierPayDays=61−30=31 > 30，生成 danger 级 trade.backToBackTerms；retentionBps=1000 生成 trade.arrivalAcceptance——但 netMargin 5883 bps ≥ target 2000、peak 40,000,000 ≤ cap，仍 verdict=能接。工具在同一结果里同时给「能接」和 danger 级必须谈条款。

## 分诊与授权

- 严重级：P1 — 同一结果「能接」+ danger 级必须谈条款 = 否掉自己列出的必谈条件；老板可能按 能接 直接签约。
- 表面 / 边界：engine（deal-economics-core.ts evalTradeEpc）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/econ-followup/repro-trade-danger-clause-still-can-accept.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:244-245「能接：真实毛利率 ≥ 目标毛利率且没有必须谈的条款；…或仍有必须谈的条款 → 有条件接」；:256、:249。

## 根因（假设 → 已证）

已证 — deal-economics-core.ts:612-621 的 verdict 只判 netMargin/peakCashCap/!rebateLocked；:627-631 生成 cashTrapDays>30 与 retentionBps>0 的必须谈 clause 却从未回灌 verdict。

## 修法

trade-epc 一旦生成 must-negotiate clauses 就把 能接 降为 有条件接（含 retention 的 warn 条款）。

## 牵出的失败类

同「must-negotiate 条款不回灌 verdict」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（出现 danger 级必谈条款时 verdict=有条件接）；修前 exit 1。
- 负控/邻接：无必谈条款且达目标时仍 能接；严重级档位不误伤。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-trade-danger-clause-still-can-accept.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/econ-followup/repro-trade-danger-clause-still-can-accept.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
