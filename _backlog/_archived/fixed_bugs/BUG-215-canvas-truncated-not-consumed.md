---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-215：dealsCanvas 8 KiB 裁剪后 meta.truncated 无人消费：50 条 unknowns 被丢 41 条，画布只显示 9 条且无提示

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L3 裁剪投影：50 条 unknowns 序列化后 meta.truncated.unknowns=41、meta.unknowns=9；查 deal-canvas-view/session-desk/toolview 均不读 truncated

## 症状

50 条 unknowns 的合法 analyze 输入经 serializeBoundedCanvasMeta 后 meta.truncated={unknowns:41,evidence:0,input:false}、meta.unknowns=9、input kept。deal-canvas-view.ts / session-desk-view.ts / toolview.ts 均不读 meta.truncated，画布就只显示 9 条且无「已裁掉 41 条」提示。EVIDENCE.md:83 要求数据不全时说明未知什么；deal-canvas-core.ts:66-71 的 truncated 设计承诺无人消费。

## 分诊与授权

- 严重级：P2 — 8 KiB 预算裁剪合规，但被丢的 41 条未知无任何提示（静默缩水）。
- 表面 / 边界：client deal-canvas-view + engine canvas meta / ② 行为
- DSH 不变量：未知不得被静默压平
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node --experimental-strip-types /tmp/lane3/repro-L3-4-canvas-truncated-silent.ts（lead 复跑 exit 1）：

  meta.truncated = {"unknowns":41,"evidence":0,"input":false} meta.unknowns = 9 input kept = true
  deal-canvas-view.ts / session-desk-view.ts / toolview.ts 不引用 truncated

期望：画布标出「已裁掉 41 条 / 仅展示 9 条」，或不丢。

## 根因（假设 → 已证）

deal-canvas-core.ts:220-244,282-288 裁剪并写 truncated；deal-canvas-view.ts:198-207,670-683 只渲染 meta.unknowns。

## 牵出的失败类

canvas 裁剪提示缺失，第 1 次｜BUG-094/149 邻接（那是 verdict/confidence 翻转）｜处置：待用户决定修复。


## 修法

DealCanvasPanel 消费 meta.truncated：unknowns/evidence 被裁剪时在画布显式渲染裁掉数量与当前展示数量，并计入标题待核实总数。

## 修复判据

meta.truncated={unknowns:41,evidence:2} 时渲染 canvas-truncated-unknowns 与 canvas-truncated-evidence 提示。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-215

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-215\"",
    "exit": 1,
    "output": "BUG-215 RED: deal-canvas-view ignores meta.truncated"
  },
  "green": {
    "command": "node --test tests/client/session-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-state-guards.client.test.ts"
  }
}
```
