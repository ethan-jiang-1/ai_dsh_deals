---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-135：fixed-delivery 的 peakCashOutCents 仍可小于自身 cashflow 最低累计（亏损失败单报 0 垫资）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 不变量：同结果 cashflow 的 min(cumulativeCents) 与 peakCashOutCents 对拍（BUG-127 的守卫只在原例成立），PBT fuzz 四类 archetype。

## 症状

fixed-delivery 的 `peakCashOutCents` 可小于自身 cashflow 的最低累计：quote=1000 分 / vat=900 / directCost=950 / advance=10000bps 时，advIn=1000，cashflow 末点 grossProfit=-33 → 最低累计 -33；但 `peakCashOutCents = 0`。同结果自相矛盾（`-min(cumulativeCents) === peakCashOutCents` 不成立）。

## 分诊与授权

- 严重级：P1 — 核心 KPI「峰值净垫资」少算到 0，与同屏现金流图最低点矛盾；BUG-127 的修法把该等式写进永久断言，但只在原例成立。
- 表面 / 边界：engine（deal-economics-core.ts evalFixedDelivery）；fuzz 显示 time-material/milestone-mfg/general-fallback 也可复现
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-economics/repro-fixed-peak-understated.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:256「按时间序现金流节点对账…峰值净垫资」+ 独立 oracle：同结果 cashflow 的 min(cumulativeCents)（tests/engine/deal-economics.contract.test.ts:943-944 的 BUG-127 守卫）。

代码：`deal-economics-core.ts:454-459` 只把 peak 设为 `max(0, totalCost − advIn)`，末点 cumulative 用 grossProfit；当 grossProfit < −peak，真实最低点更低。

## 根因（假设 → 已证）

已证 — peak 只看回款前成本峰，不看亏损末点；repro 输出 peakCashOutCents=0 但 cashflow 最低累计=-33。

## 修法

峰值垫资覆盖自身 cashflow 最低点：fixed 取成本峰与亏损末点较大者；time-material/milestone 的亏损 trough 对 financing 做不动点；general-fallback peak 取 knownCostTotal 与 −upperBoundProfit 较大者。

## 牵出的失败类

同 BUG-127「峰值垫资口径」失败类（第 2 次，修法只覆盖原例）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（peak ≥ -min(cumulativeCents)，该例应为 33）；修前 exit 1。
- 负控/邻接：盈利单的 peak 原值不变；四类 archetype 的 min-cashflow 等式都成立。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-fixed-peak-understated.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-fixed-peak-understated.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
