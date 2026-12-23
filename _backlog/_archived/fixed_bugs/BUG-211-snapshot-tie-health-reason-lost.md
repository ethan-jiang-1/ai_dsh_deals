---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-211：deals_health 的 Pipeline 虚高 unknown 不接 snapshot tie 原因：仍说 没有早于当天的快照

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L2 同快照两出口：两份同 capturedAt 的合法快照让 overview 正确写 capturedAt 相同；health 却仍写 没有早于当天的快照（丢 reason）

## 症状

两份同 capturedAt 的有效快照：overview 周环比 unknown 写「快照 capturedAt 相同（2026-12-10）：快照/a.json、快照/z.json；无法确定周环比基线」；health 仍写「没有早于当天的快照，无法比较金额与阶段变化」且风险 detail 同样。skipped 里有 tie reason，但 health.ts:519 只解构 {snapshot, skipped} 丢掉 reason。

## 分诊与授权

- 严重级：P2 — 同一事实两出口对同一缺失给出不同原因（BUG-174 只接到 overview）。
- 表面 / 边界：engine health / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l2-snapshot-tie-health.ts（lead 复跑 exit 0）：

  overview snapshot unknown：快照 capturedAt 相同（2026-12-10）：快照/a.json、快照/z.json；无法确定周环比基线
  health：没有早于当天的快照，无法比较金额与阶段变化

期望：health 也说明 capturedAt 相同导致无法比较。

## 根因（假设 → 已证）

health.ts:519 只解构 {snapshot, skipped}；health.ts:345-347,223 硬编码「没有早于当天的快照」。

## 牵出的失败类

snapshot tie 原因丢失第 2 次｜BUG-174 残留｜处置：待用户决定修复。


## 修法

runHealth 将 latestSnapshotBefore 返回的 reason 透传给 computeHealth / evaluatePipelineInflation。

## 修复判据

同 capturedAt 并列快照时 deals_health 的 Pipeline 虚高 unknown 包含 capturedAt 相同 原因。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-211

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/health.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-209|BUG-210|BUG-211|BUG-212\" tests/engine/intake-boundary.contract.test.ts",
    "exit": 1,
    "output": "BUG-211: expected tie reason, got 没有早于当天的快照"
  },
  "green": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/intake-boundary.contract.test.ts"
  }
}
```
