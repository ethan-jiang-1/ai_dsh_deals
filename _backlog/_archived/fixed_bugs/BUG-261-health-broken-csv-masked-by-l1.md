---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-261：信号或互动态CSV损坏但有L1文件时，单商机健康度仍判健康且未见异常

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane B（RE-31 Ch.02 损坏表×L1 组合差分）

## 症状
当 `销售/信号.csv` 与 `销售/互动态.csv` 表头损坏（`status: 'error'`），只要 `原始资料/L1/` 下存在任意 1 份合法 Markdown（哪怕 0 条信号、1 条无关键词互动），`runHealth` 就把单商机的全部风险标成「未见异常」，健康度判为 `{ label: "健康", flaggedCount: 0, unknownCount: 0 }`。

## 分诊与授权
- 严重级：P1 — 损坏数据源被掩盖成「健康/未见异常」，违背硬约束 3
- 表面 / 边界：数据合同/引擎（`health.ts:15-22, 485-496`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：公共行为 / 风险降级
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — 见 Lane B 最小复现（坏表头 `信号.csv` + `互动态.csv` + 1 份无关键词 L1 + 有效快照）
边界：`packages/dsh-deals-butler/src/engine/health.ts:15-22, 485-496` — 实际输出：
```text
REPRO3: {"health":{"label":"健康","flaggedCount":0,"unknownCount":0},"states":[["stagnation","未见异常"],["competitor","未见异常"],["keyContact","未见异常"],["promiseBubble","未见异常"],["pipelineInflation","未见异常"],["decisionChain","未见异常"]],"unknownCount":2}
```

## 根因（假设 → 已证）
`mergeL1Table` 在存在任意 L1 记录时把 `status: 'error'` 覆盖为 `status: 'read'`，且不向单商机 `computeHealth` 传递 CSV 失败标志（BUG-055 只保留了顶层 `unknowns`）。

## 牵出的失败类
合并层吞掉单表错误态（BUG-055 残留面）｜处置：本轮仅建卡。

## 修法

Preserved csvError/csvFile/csvErrorReason in mergeL1Table when base CSV status is error, and propagated those flags through computeHealth to evaluateStagnation, evaluateSignalRisk, and evaluatePromiseBubble so broken CSV tables degrade dependent risks to 待核实 instead of 未见异常/健康.

## 修复判据

- When 信号.csv and 互动态.csv fail to read and keywordless L1 exists, stagnation/competitor/keyContact/promiseBubble all degrade to 待核实
- Opportunity health label is 待核实 instead of 健康
- Missing CSV (status=missing) with L1-only workspace keeps existing behavior

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/health.ts",
    "tests/engine/health.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-261: broken signal/interaction CSV masked by keywordless L1 still degrades risks to 待核实 (82.393959ms)\n  AssertionError [ERR_ASSERTION]: BUG-261: broken CSV must not show 健康: {\"label\":\"健康\",\"flaggedCount\":0,\"unknownCount\":0}\n  \n  '健康' !== '待核实'"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/health.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/health.ts",
    "tests/engine/health.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-261: broken signal/interaction CSV masked by keywordless L1 still degrades risks to 待核实 (82.393959ms)\n  AssertionError [ERR_ASSERTION]: BUG-261: broken CSV must not show 健康: {\"label\":\"健康\",\"flaggedCount\":0,\"unknownCount\":0}\n  \n  '健康' !== '待核实'"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/health.test.ts"
  }
}
```
