---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-141：互动态里无法归属的坏行（商机ID 为空）不降级停滞风险：仍按更早的有效接触判「已发现」

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 未知降级：互动态一行 oppId 为空（date 较新），看 evaluateStagnation 是否如约降为「待核实」（信号路径有同类降级）。

## 症状

互动态表有 1 行无法解析（商机ID 为空，date=2026-12-20）时，OPP-1 的 stagnation 仍判「已发现」（按 2026-12-01 的旧有效接触算 24 天 > 21 天），只把坏行写进 unknowns。无法归属的坏行可能是一条更晚的实质接触；信号路径有 malformedRelevant 降级，互动态路径没有。

## 分诊与授权

- 严重级：P1 — 未知的、可能更晚的实质接触被当不存在，输出确定的「已发现」风险结论（同 BUG-002 的 unknown 升格为结论家族）。
- 表面 / 边界：engine（health.ts evaluateStagnation）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-analysis/repro-stagnation-unattributed-interaction.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:130「坏信号/互动行只影响相关风险并降为待核实」；docs/design/EVIDENCE.md:67「若互动态缺失、日期无效或含未知『是否实质』，停滞判断降为待核实」；DATA-CONTRACT.md:218 已对信号写明「或无法归属到具体商机」的先例。

代码：evaluateStagnation 的 own 只 filter(item.oppId === opportunity.id)，对 oppId==='' 的坏互动态没有任何降级分支；interactionProblems 只写 unknowns。

## 根因（假设 → 已证）

已证 — 信号路径有 malformedRelevant，互动态路径没有。

## 修法

evaluateStagnation 对 oppId === "" 的坏互动态行降为待核实（与信号路径对齐）。

## 牵出的失败类

同 BUG-002「坏行不降级风险」失败类（第 2 次，互动态这一路漏）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（stagnation 为「待核实」）；修前 exit 1。
- 负控/邻接：无坏行时 已发现 不变；仅 oppId 为空的行触发降级。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/health.ts",
    "tests/engine/analysis-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-stagnation-unattributed-interaction.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-stagnation-unattributed-interaction.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
