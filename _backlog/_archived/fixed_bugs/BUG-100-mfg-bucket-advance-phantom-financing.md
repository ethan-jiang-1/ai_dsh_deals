---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-100：milestone-mfg 把整单预付拆桶各算缺口，忽略跨桶抵扣：订单无真实缺口仍收 493 分资金成本并把达标单判成不能接

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 不变量/差分：把「整单预付 50%」的合法 milestone 输入和它自己的现金流节点对拍；totalAdv 整单为 100000、实际最低累计 0，却按 fixedNreCashGap + unitCashGap×qty 收 financing。

## 症状

orderQty=2000、unitPriceCents=100、unitMaterialProcessCostCents=20、scrapRateBps=0、nreCostCents=50,000、customerNreShareBps=0、vatRateBps=0、surchargeRateBps=0、customerAdvanceBps=5000、prepayMaterialDays=60、annualCapitalRateBps=600、moqBindingClause=true、floorMarginBps=targetMarginBps=5500：整单 totalAdv=round((2000×100)×50%)=100000，T+60 付 nre 50000 + 批料 40000 后仍剩 +10000（现金流最低 0，无缺口）、financing 应为 0、margin=5500=floor → 能接。实际 fixedNreCashGap=50000（unit 桶 surplus 被丢）→ fixedBurden 50493、margin 5475 → 不能接。用 totalAdv 抵扣后 profit=110000 / margin=5500 → 能接。

## 分诊与授权

- 严重级：P1 — 无真实现金缺口却收 493 分资金成本，把恰好达标的单判成不能接（verdict 翻转）。
- 表面 / 边界：engine deal-economics-core / ② 行为（evaluateDealEconomics 直接调用）
- DSH 不变量：同一事实单一 owner（现金流与 peak 一致）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-100/repro-mfg-bucket-advance-phantom-financing.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:259（milestone-mfg 的现金流/资金成本语义）与 settled issue「真实现金流对账」。

代码：packages/dsh-deals-butler/src/engine/deal-economics-core.ts:1088-1096（fixedNreCashGap 与 unitCashGap 分别 max(0)）、:1108 `peakCashOut = fixedNreCashGap + unitCashGap*qtyBig`、:1110 totalAdv（整单 round）、:1113-1115 现金流、:1121-1126 verdict。

## 根因（假设 → 待证）

用 fixedNreAdv / unitAdv 分别 max(0) 相加，且同一函数已经算出了整单 totalAdv；客户预付是对整单的百分比，桶间 surplus 应抵扣（取 max(0, totalAdv − 总成本)）。

## 修法

milestone-mfg 资金成本改为按整单现金流缺口：peakCashOut = max(0, nreCost + effUnitCost*qty − totalAdv)；totalFinancing = capitalCost(peak, rate, days)；totalProfit 由 totalRevExVat 直接扣 totalBatchCost/unitSurcharge*qty/nreCost/nreSurcharge/totalFinancing 得出；breakEvenQty 改为对 profitAtQty(q)（按 q 算整单预付缺口与融资）二分求最小 q，保持与 base orderQty 无关；unitFinancing/fixedBurden 仅做 totalFinancing 的分配展示字段。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-mfg-bucket-advance-phantom-financing.ts](../../../tests/repro/BUG-100/repro-mfg-bucket-advance-phantom-financing.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics.contract.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-100/repro-mfg-bucket-advance-phantom-financing.ts",
    "exit": 1,
    "output": "BUG: 分桶缺口算资金成本与整单预付现金流对不上；无真实缺口仍收 493 分资金成本，判不能接"
  },
  "green": {
    "command": "node tests/repro/BUG-100/repro-mfg-bucket-advance-phantom-financing.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  }
}
```
