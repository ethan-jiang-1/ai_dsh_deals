---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-285：deal-canvas裁剪unknowns后同屏KPI显示1、待核实列表显示5

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.03 双投影一致性测试，BUG-215 残留）

## 症状
当 `dealsCanvas` 因 8 KiB 预算裁剪了 `unknowns`（保留 1 条、`truncated.unknowns = 4`）时，同屏 KPI 卡片 `canvasKpiUnknownCount` 显示 `"1"`，下方待核实列表标题显示 `"待核实 (5)"`，前后自相矛盾。

## 分诊与授权
- 严重级：P1 — 同屏未知项计数不一致，低报待核实数量
- 表面 / 边界：client 面板（`deal-canvas-view.ts:256` vs `680`） / ② 行为
- DSH 不变量：不适用（双投影一致）
- 触及面：公共行为 / 画布 KPI
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-1.ts`（CHECK 2）
边界：`packages/dsh-deals-butler/src/client/deal-canvas-view.ts:256` — 实际输出：
```text
KPI card shows: "1"
Unknowns box heading shows: "待核实 (5)"
```

## 根因（假设 → 已证）
第 256 行直接使用 `String(meta.unknowns.length)`，漏加 `meta.truncated?.unknowns ?? 0`（第 680 行已加）。

## 牵出的失败类
裁剪总数未统一消费（BUG-215 残留）｜处置：本轮仅建卡。

## 修法

Added (meta.truncated?.unknowns ?? 0) to canvasKpiUnknownCount and degraded unknowns box heading in deal-canvas-view.ts.

## 修复判据

- With unknowns.length=1 and truncated.unknowns=4, both KPI card '待核实缺口' and heading '待核实 (5)' display 5.

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "tests/client/deal-canvas.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/deal-canvas.client.test.ts",
    "exit": 1,
    "output": "AssertionError [ERR_ASSERTION]: KPI unknown count must include truncated.unknowns (1+4=5)"
  },
  "green": {
    "command": "node --test tests/client/deal-canvas.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/deal-canvas.client.test.ts"
  }
}
```
