---
name: archetype-general-fallback
description: 通用收支底线兜底心法：严禁把未知成本填 0、锁定待核实主判与三项通用资金/对账/止损护栏。
disable-model-invocation: true
user-invocable: true
---

# 06b 通用收支底线（general-fallback）

## 识别边界
- 强特征：新业务探索、非标联营或缺少 #01–#05 专用字段的长尾单据。
- 兜底承诺：保证 100% 至少命中此类，绝不拒单或留空白。

## 必查坑位
- 只要存在关键未知成本/账期（`hasCriticalCostUnknown: true`）且已知上限未跌破底线，主判必须锁死 **`待核实`**，严禁冒充绿灯「能接」。
- 必须向老板亮出三项通用护栏：资金封顶（`general.fundingCap`）、对账口径（`general.reconciliationBasis`）、止损退出（`general.stopLossExit`）。
