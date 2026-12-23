---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-270：deals_analyze_deal按JSON.stringify键序匹配报价：重排键序丢弃quote.unknowns

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane C 与 Lane D 交叉实证（RE-31 Ch.02 JSON 规范化 ParseGap）

## 症状
调用 `deals_analyze_deal`（`fixed-delivery`）时，若传入与工作区报价完全等价但对象键序重排（例如按键名排序）的 `quoteInput`，匹配失败并静默丢弃全部 `deals_quote` 未知项（如「历史偏差 · 实施人天」「历史偏差 · 计划工期」）。

## 分诊与授权
- 严重级：P1 — LLM 合法重排 JSON 键序即静默丢失历史偏差等关键未知项（BUG-207 退化）
- 表面 / 边界：Host 工具（`tooling.ts:622-623`） / ② 行为
- DSH 不变量：不适用（ParseGap / 证据降级）
- 触及面：公共行为 / 工具对账
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-c/03-schema-exec-diff.ts`
边界：`packages/dsh-deals-butler/src/tools/tooling.ts:622-623` — 实际输出：
```text
demo quote[0].unknowns: [ '历史偏差 · 实施人天', '历史偏差 · 计划工期' ]
original key order unknowns: [ '历史偏差 · 实施人天', '历史偏差 · 计划工期' ]
sorted   key order unknowns: []
```

## 根因（假设 → 已证）
`JSON.stringify(fixedDelivery.quoteInput) === JSON.stringify(q.inputs)` 对对象属性插入顺序敏感，应改用键序无关的规范化字段比对。

## 牵出的失败类
用 `JSON.stringify` 做语义相等判定（BUG-207 漏洞）｜处置：本轮仅建卡。

## 修法

Replaced key-order-sensitive JSON.stringify quote matching with deterministic sorted-key canonicalJson comparator helper in tooling.ts.

## 修复判据

- Sorted-key quoteInput matches workspace quote identically
- All quote.unknowns propagate regardless of key order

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
    "output": "✖ BUG-270: fixed-delivery quote matching ignores quoteInput object key order (34.879709ms)"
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
    "output": "✖ BUG-270: fixed-delivery quote matching ignores quoteInput object key order (34.879709ms)"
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
