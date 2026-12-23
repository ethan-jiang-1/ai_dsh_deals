---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-191：general-fallback 的 knownFundingDays=null 经画布杠杆 patch fundingDays=0 从 待核实 升格 能接

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L1 状态机序列：先测 knownFundingDays=null 的 待核实，再模拟画布杠杆 patch fundingDays=0，看 verdict 是否被洗成 能接

## 症状

general-fallback 的 knownFundingDays=null 时基础判定为 待核实、confidence 缺失、uncertainUpperBoundOnly=true（BUG-168 已修）。但 evaluateDealEconomics(input, { fundingDays: 0 }) 会把 fundingDays 当成已知 0 → hasEconomicUnknown 变 false → verdict 变 能接、confidence 推断、uncertainUpperBoundOnly=false。客户端杠杆滑块对 null 的现值用 (gf.knownFundingDays ?? 0)，默认显示 0 天，一拖就触发 patch。DATA-CONTRACT.md:260 明确「压力预留滑块永不将 待核实 静默升格为 有条件接/能接」。

## 分诊与授权

- 严重级：P1 — 关键未知口径被标注「0 天」的杠杆静默升格为 能接（unknown → 结论，违反反自欺红线）。
- 表面 / 边界：engine + client canvas lever / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l1econ/repro-G-gf-funding-lever.ts（lead 复跑 exit 0）：

  base: 待核实 缺失 uncertainUpperBoundOnly= true
  patch fundingDays=0: 能接 推断 uncertainUpperBoundOnly= false
  client slider default when knownFundingDays===null: (gf.knownFundingDays ?? 0) = 0

期望：关键未知未被真正补证前仍 待核实。

## 根因（假设 → 已证）

deal-economics-core.ts:1324-1326 让 patch.fundingDays 覆盖 base.knownFundingDays；:1356-1358 的 hasEconomicUnknown 只看覆写后的 fundingDays === null。client deal-canvas-view.ts:497 用 gf.knownFundingDays ?? 0 把 null 展示/回填为 0。

## 牵出的失败类

general-fallback 未知口径被杠杆洗白，第 2 次｜BUG-168 邻接残留｜处置：待用户决定修复；类级守卫：任何 patch 不得让 待核实 变成能接（只可反向）。


## 修法

evalGeneralFallback 的 hasEconomicUnknown 同时检查 base.knownFundingDays === null（沙盒滑块试算不算补证）；deal-canvas-view 在未 patch 且基值为 null 时显示缺失。

## 修复判据

knownFundingDays=null 经 patch fundingDays=0 后仍为 待核实、confidence=缺失、uncertainUpperBoundOnly=true。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-191

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "tests/engine/economics-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-191: knownFundingDays=null 经 patch fundingDays=0 升格 能接"
  },
  "green": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/economics-boundary.contract.test.ts"
  }
}
```
