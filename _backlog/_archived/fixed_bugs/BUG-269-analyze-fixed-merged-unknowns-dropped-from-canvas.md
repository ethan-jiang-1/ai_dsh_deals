---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-269：deals_analyze_deal自动合并的fixed-delivery未知项未回写画布且仍标已证实

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane C 与 Lane D 交叉实证（RE-51 Ch.03 有损投影 + Ch.04 跨组件漂移）

## 症状
`deals_analyze_deal` 的 `fixed-delivery` 路径把 `范围边界`、`历史同类项目偏差` 等自动推导未知项放进了 `result.unknowns`，但 `result.confidence` 仍保持「已证实」，且 `canonicalInput.unknowns` 为空数组 `[]`——导致 `dealsCanvas` 的 `presentationMeta.unknowns` 为 `[]`、`presentationMeta.confidence` 也为「已证实」。

## 分诊与授权
- 严重级：P1 — 工具返回值与 `dealsCanvas` 会话投影事实分裂，且存在未知项却报「已证实」
- 表面 / 边界：Host 工具（`tooling.ts:575-637, 677, 692, 699`、`presentation-meta.ts:250-270`） / ② 行为
- DSH 不变量：model-visible ⟺ logged / 硬约束 3 证据与降级
- 触及面：公共行为 / 工具投影
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-c/03-schema-exec-diff.ts` 及 `node /tmp/round4-lane-d/repro-check-all.mjs`
边界：`packages/dsh-deals-butler/src/tools/tooling.ts:575-637` — 实际输出：
```text
value.unknowns: [{"item":"范围边界","reason":"报价单没有写明范围边界是否明确","needed":"确认范围上限与排除项"}]
value.confidence: 已证实
canonicalInput.unknowns: []
presentationMeta.unknowns: []
presentationMeta.confidence: 已证实
```
（Lane D 亦复现：`result.unknowns: [ '范围边界', '历史同类项目偏差' ]` vs `meta.unknowns: []`。）

## 根因（假设 → 已证）
`evaluateDealEconomics(canonicalInput, {})` 先用原始 `args.unknowns` 计算完毕，之后才生成 `mergedUnknowns` 挂到 `result.unknowns`，未回写 `canonicalInput.unknowns` 或重算置信度，而 `buildDealCanvasMeta` 只消费 `value.canonicalInput`。

## 牵出的失败类
有损投影 / 双源不一致（BUG-207 残留）｜处置：本轮仅建卡。

## 修法

Merged derived fixed-delivery and matched quote unknowns back into finalCanonicalInput.unknowns and re-evaluated evaluateDealEconomics(finalCanonicalInput, {}) so result.unknowns, result.confidence, canonicalInput.unknowns, and dealsCanvas presentationMeta share a single source of truth.

## 修复判据

- canonicalInput.unknowns matches result.unknowns
- confidence is never 已证实 when mergedUnknowns is non-empty
- presentationMeta.unknowns and presentationMeta.confidence match result

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-269: fixed-delivery mergedUnknowns sync into canonicalInput, confidence, and dealsCanvas presentationMeta (37.407209ms)"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/analyze-boundary.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-269: fixed-delivery mergedUnknowns sync into canonicalInput, confidence, and dealsCanvas presentationMeta (37.407209ms)"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/analyze-boundary.contract.test.ts"
  }
}
```
