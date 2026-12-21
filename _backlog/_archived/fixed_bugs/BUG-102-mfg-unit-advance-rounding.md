---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-102：milestone-mfg 单台预付先四舍五入再 × 批量，与整单 totalAdv 差 500,000 分：peakCashOut 报 0 但现金流 T+60 为 −500,000

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 舍入/不变量：将 milestone 单台预付先 round 再乘 qty；与同一函数用整单 totalAdv 生成的现金流对拍，明显不一致。

## 症状

orderQty=1,000,000、unitPriceCents=100001、unitMaterialProcessCostCents=50001、scrap=0、nre=0、customerNreShareBps=0、vat=0、surcharge=0、customerAdvanceBps=5000、prepayMaterialDays=60、annualCapitalRateBps=600、moqBindingClause=true、floor=target=0：结果是 peakCashOutCents=0、unitFinancingCents=0、fixedBurdenCents=0，但 cashflow T+0=50,000,500,000 | T+60d=−500,000 | T+105d=50,000,000,000。unitAdv=round(50000.5)=50001（half away）→ unitCashGap=0；整单 totalAdv=round(100001×1e6×0.5)=50,000,500,000，而批料 50,001,000,000 → 真缺口 500,000 分。

## 分诊与授权

- 严重级：P1 — 峰值净垫资报 0 但自己的现金流是负的（500,000 分缺口），并向未扣资金成本的 margin 下 verdict。
- 表面 / 边界：engine deal-economics-core / ② 行为（evaluateDealEconomics 直接调用）
- DSH 不变量：BigInt 舍入口径一致；同一事实单一 owner
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-102/repro-mfg-unit-advance-rounding.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:236「除法与大额乘法用 BigInt 完成，最后按四舍五入（half away from zero）进入整数」；:259 milestone-mfg。

代码：packages/dsh-deals-butler/src/engine/deal-economics-core.ts:1093（unitAdv=round(unitPrice×bps)）、:1094-1095（unitCashGap/unitFinancing）、:1108（peakCashOut）、:1110（totalAdv=整单 round）、:1114（现金流用 totalAdv）。

## 根因（假设 → 待证）

先对单台金额做 half-away 舍入再乘 qty，qty 大时误差被放大（最坏 qty/2 分），与整单 totalAdv 的 round 口径不一致。应与整单同一次 BigInt 舍入。

## 修法

与 BUG-100 同一修法：删除 unitAdv/unitCashGap 的逐台先舍入路径，peakCashOut 直接取整单 totalAdv 与 nreCost + totalBatchCost 的缺口，因此不再存在单台 round × qty 与整单 round 的口径差。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-mfg-unit-advance-rounding.ts](../../../tests/repro/BUG-102/repro-mfg-unit-advance-rounding.ts)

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
    "command": "node tests/repro/BUG-102/repro-mfg-unit-advance-rounding.ts",
    "exit": 1,
    "output": "BUG: 单台先四舍五入再×qty 与整单 totalAdv 差 500000 分，峰值净垫资报 0 但现金流为负"
  },
  "green": {
    "command": "node tests/repro/BUG-102/repro-mfg-unit-advance-rounding.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  }
}
```
