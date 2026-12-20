---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-051：报价底线价/目标价求解不保证最低：舍入让毛利率非单调，目标价高 3 分且 verdict=能接 时 priceVsTargetCents 为负

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 属性/蜕变/边界对拍：solvePriceAtMarginBig 返回满足舍入后毛利率 ≥ 目标阈值的最低整数分价。用独立脚本跑 runtime/hunt/engine-math-quote/repro/01-solver-not-minimal.ts（exit 1 复现）

## 症状

evaluateSingleQuote / computeQuote 对同一输入返回 targetPriceCents=76515853；76515850 分时 grossMarginBps=1800、verdict=能接、mustNegotiate=[]，但 priceVsTargetCents=-3。反推 76515852 分（solver 的 p-1）毛利率=1799 只是舍入抖动（76515851=1800、76515850=1800），现有“减 1 分必低于门槛”断言因此漏检。

预期：solvePriceAtMarginBig 返回满足舍入后毛利率 ≥ 目标阈值的最低整数分价。对 quoteAmountCents=76515850 的报价，该价自身舍入后毛利率=1800 bps（目标 1800）、无必谈条款，所以 verdict=能接 时 priceVsTargetCents 不应为负，目标价应为 76515850 而非更大的 76515853。

## 分诊与授权

- 严重级：P2 — 主 verdict 仍按当前真实毛利率计算且正确；实际错误是目标价/底线价多 2-5 分钱与 priceVsTargetCents 负值这类边界输出，未把常见输入的主结论翻错，按“罕见边界/小偏差”给 P2。
- 表面 / 边界：数据合同 / 引擎算术与判断 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-math-quote/repro/01-solver-not-minimal.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#m5-报价算账（L223-L225：底线/目标价是“最低含税整数分报价”，结论用同一舍入口径）；notes/implemented/architecture/2026-12-17-numbers-run-in-code.md（“报价是满足对应毛利率门槛的最小整数分”）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/quote-core.ts:462-478（先取解析价再对 [0,high] 二分，假设 meetsMarginBig 单调；实际 revenue/warranty/surcharge/grossProfit 逐项取整并四舍五入后毛利率会 1199→1200 波动）

实测（非猜测）。除该例外，随机 2,433 组（600 组输入 × 5 个阈值，见 explore-solver-brute.ts）有 23 组、另 3,000 组（explore-solver-large.ts）有 30 组返回价高于真实最低价，最大差 5 分（explore-solver-large 扫描 ±3000 分）。与 BUG-015 不同：BUG-015 是 denominator===0 误报无解，本卡是 denominator>0 的二分单调性假设。查重 BUG-001..026 无同症状卡。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同的不变量修实现（不要按单例补），并补邻接边界回归。

## 修复判据

- 复现命令 exit 0；预期：solvePriceAtMarginBig 返回满足舍入后毛利率 ≥ 目标阈值的最低整数分价。对 quoteAmountCents=76515850 的报价，该价自身舍入后毛利率=1800 bps（目标 1800）、无必谈条款，所以 verdict=能接 时 priceVsTargetCents 不应为负，目标价应为 76515850 而非更大的 76515853。
- 邻接与负控不回归；补永久守卫。

## 复现文件

- [01-solver-not-minimal.ts](../../../tests/repro/BUG-051/01-solver-not-minimal.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-051\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-051"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-051\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
