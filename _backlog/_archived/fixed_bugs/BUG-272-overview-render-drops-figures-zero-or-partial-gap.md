---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-272：renderOverview在gapCents为0或null时丢弃已签/高置信/目标金额

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane C（RE-51 Ch.03 有损 Printer 审计）

## 症状
`renderOverview` 从不显式输出 `value.figures.{targetCents,signedCents,highConfidenceCents,gapCents}`，只依赖 `headline`。当 `gapCents === 0` 时丢弃 `signedCents` 与 `highConfidenceCents`；当 `gapCents === null` 时丢弃所有非空金额（如目标与高置信在途），模型可见文本无法回答已知分项金额。

## 分诊与授权
- 严重级：P1 — 模型可见投影有损丢弃核心经营金额（现有 `projection-coverage` 测试只查带证据数组）
- 表面 / 边界：Host 工具 render（`render.ts:64-72`、`overview.ts:388-404`） / ② 行为
- DSH 不变量：model-visible 完整性（EVIDENCE.md:89）
- 触及面：公共行为 / 模型可见投影
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-c/02-lossy-printers.ts` 及 `node /tmp/round4-lane-c/04-deep-verify.ts`
边界：`packages/dsh-deals-butler/src/tools/render.ts:64-72` — 实际输出：
```text
gapCents=0 figures: {
  targetCents: 100000000, signedCents: 60000000, highConfidenceCents: 40000000, gapCents: 0
}
render has 600,000? false | render has 400,000? false
headline: 本季目标 ¥1,000,000 已刚好被已签与高置信在途覆盖。

figures: {
  targetCents: 100000000, signedCents: null, highConfidenceCents: 40000000, gapCents: null
}
render has 1,000,000 (target)? false | has 400,000 (highConf)? false
headline: 本季缺口暂时算不出来：缺少已签。
```

## 根因（假设 → 已证）
`renderOverview` 仅透传一句话 `headline` 作为全部数字投影，未单独渲染非空分项金额行。

## 牵出的失败类
有损 Printer（RE-51 Ch.03）｜处置：本轮仅建卡。

## 修法

Added explicit 核心金额 line in renderOverview printing 目标/已签/高置信在途/缺口 via money() so neither gapCents === 0 nor gapCents === null drops known figures.

## 修复判据

- gapCents=0 prints target, signed, highConfidence, and gap
- gapCents=null prints all non-null figures and （缺失） for nulls
- Existing projection-coverage oracle stays green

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
    "output": "✖ BUG-272: renderOverview explicitly prints all non-null core figures when gapCents is 0 or null (0.571334ms)"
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
    "output": "✖ BUG-272: renderOverview explicitly prints all non-null core figures when gapCents is 0 or null (0.571334ms)"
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
