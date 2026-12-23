---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-273：renderQuotes将null偏差渲染为+（缺失）；renderHealth健康单丢信息及待核实证据

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane C（RE-51 Ch.03 全工具 Printer 审计）

## 症状
1) `renderQuotes` 在 0 元/溢出报价（`deltaBps === null`）上渲染为 `+（缺失）`（误加正号）；
2) `renderHealth` 仅打印 `attention` 与 `needsVerification`，过滤查询单笔健康商机时模型可见文本丢失全部商机字段（ID/名称/金额/阶段/逐项风险），且对 `待核实` 风险从不输出未核验原文摘录与定位。

## 分诊与授权
- 严重级：P1 — 模型可见投影误加符号且丢失受询商机信息与待核实证据
- 表面 / 边界：Host 工具 render（`render.ts:132-151, 196`） / ② 行为
- DSH 不变量：model-visible 完整性
- 触及面：公共行为 / 模型可见投影
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-c/04-deep-verify.ts` 及 `node /tmp/round4-lane-c/02-lossy-printers.ts`
边界：`packages/dsh-deals-butler/src/tools/render.ts:132-151, 196` — 实际输出：
```text
rendered sensitivity line: [ '敏感性：人天加一成 （缺失）（+（缺失））；账期拖三十天 （缺失）（+（缺失））；质保多一年 （缺失）（+（缺失））。' ]

Healthy single deal O-OK: health= { label: '健康', flaggedCount: 0, unknownCount: 0 } attention= 0 needsVerification= 0
renderHealth(O-OK):
【哪单要出事】截至 2026-12-17
已读材料中未发现风险；覆盖 1 单商机。

Unverified signal evidence on needsVerification deal O-BAD:
  renderHealth contains "虚假摘录"? false
```

## 根因（假设 → 已证）
`renderQuotes:196` 计算 `item.deltaBps >= 0 ? '+' : ''`（JS 中 `null >= 0` 为 `true`）；`renderHealth` 未对单商机查询兜底打印 `opportunities` 详情，也未在 `待核实` 分支调用 `riskEvidenceLines(risk)`。

## 牵出的失败类
`null >= 0 === true` 符号污染 + 有损 Printer（RE-51 Ch.03）｜处置：本轮仅建卡。

## 修法

Guarded null/undefined deltaBps in renderQuotes sensitivity formatting to avoid +（缺失）; added single-deal/healthy opportunities summary section in renderHealth when attention and needsVerification are empty; added riskEvidenceLines(risk) to 待核实 risk branches in renderHealth.

## 修复判据

- null deltaBps renders （缺失） without leading +
- Healthy queried single deal prints ID/name/amount/stage/health/risks
- 待核实 risks print unverified excerpts and locators

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/render.ts",
    "tests/engine/projection-coverage.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-273: renderQuotes guards null deltaBps and renderHealth preserves healthy single-deal details and unverified risk evidence (0.45225ms)"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/projection-coverage.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/render.ts",
    "tests/engine/projection-coverage.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-273: renderQuotes guards null deltaBps and renderHealth preserves healthy single-deal details and unverified risk evidence (0.45225ms)"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/projection-coverage.contract.test.ts"
  }
}
```
