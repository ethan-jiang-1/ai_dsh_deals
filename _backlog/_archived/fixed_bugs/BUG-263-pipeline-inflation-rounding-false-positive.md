---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-263：Pipeline虚高涨幅先四舍五入再比阈值，14.999999%误报已发现

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane B（RE-31 Ch.03 风险阈值边界 PBT）

## 症状
商机金额从 `¥1,000,000` 涨至 `¥1,149,999.99`（涨幅严格小于 15%，即 `14.999999%`），`evaluatePipelineInflation` 却判定 `state: "已发现"` 并展示 `+1500 bps`。

## 分诊与授权
- 严重级：P1 — 风险规则在严格低于合同阈值时产出假阳性「已发现」（若后续产品拍板按基点舍入口径则可降为说明项）
- 表面 / 边界：数据合同/引擎（`health.ts:226-240`） / ② 行为
- DSH 不变量：不适用（阈值判定精度）
- 触及面：公共行为 / 风险判定口径
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — 基线 1,000,000 元，当前 1,149,999.99 元，默认 `pipelineIncreaseBps = 1500`
边界：`packages/dsh-deals-butler/src/engine/health.ts:226-240` — 实际输出：
```text
REPRO5: {"state":"已发现","detail":"金额从 ¥1,000,000 变为 ¥1,149,999.99（+1500 bps），阶段从「商务谈判」到「商务谈判」。"}
```

## 根因（假设 → 已证）
先用 `roundedDivBig((curr - prev) * 10000n, prev)` 四舍五入为整数 bps，再比较 `increaseBps >= threshold`；若改用精确交叉乘法 `(curr - prev) * 10000n >= prev * BigInt(threshold)` 可消除假阳性。

## 牵出的失败类
舍入后再比阈值（与 Lane A `historyStress` 同族）｜处置：本轮仅建卡。

## 修法

Replaced rounded bps threshold comparison in evaluatePipelineInflation with exact BigInt cross-multiplication delta * 10000n >= prev * thresholdBps, and avoided printing +1500 bps in detail text when strictly below threshold.

## 修复判据

- 1,000,000.00 -> 1,149,999.99 (+14.999999%) evaluates to 未见异常
- Detail text does not falsely report +1500 bps when below threshold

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
    "output": "✖ BUG-263: pipelineInflation compares exact rational threshold without rounding false positive (5.134375ms)\n  AssertionError [ERR_ASSERTION]: BUG-263: 14.999999% must not flag 已发现: {\"id\":\"pipelineInflation\",\"label\":\"Pipeline 虚高\",\"state\":\"已发现\",\"confidence\":\"推断\",\"reasoning\":\"金额涨幅达到阈值，但阶段没有向前推进（或退缩）。\",\"evidence\":[{\"kind\":\"table\",\"file\":\"销售/商机表.csv\",\"locator\":\"第 2 行\",\"excerpt\":\"商机ID=OPP-1；金额=1149999.9"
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
    "output": "✖ BUG-263: pipelineInflation compares exact rational threshold without rounding false positive (5.134375ms)\n  AssertionError [ERR_ASSERTION]: BUG-263: 14.999999% must not flag 已发现: {\"id\":\"pipelineInflation\",\"label\":\"Pipeline 虚高\",\"state\":\"已发现\",\"confidence\":\"推断\",\"reasoning\":\"金额涨幅达到阈值，但阶段没有向前推进（或退缩）。\",\"evidence\":[{\"kind\":\"table\",\"file\":\"销售/商机表.csv\",\"locator\":\"第 2 行\",\"excerpt\":\"商机ID=OPP-1；金额=1149999.9"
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
