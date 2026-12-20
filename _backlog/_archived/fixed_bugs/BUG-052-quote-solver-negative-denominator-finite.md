---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-052：报价价格求解器把“质保/税费分母 ≤ 0”一律判无有限解：舍入后可达的有限解被漏掉（BUG-015 残留变体）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 属性/蜕变/边界对拍：Q-A：88% 质保×1 年、VAT 9%、附加税 0.01% 时 denominator=-900，但 5 分报价的舍入后毛利率=2000 bps ≥ 底线 1200，底线价必存在（当前价 5 分就达标），不应返回 null；Q-B：88% 质保×1 年、VAT/附加税=0、直接成本 1 元时 denominator=0，1,994,880 分报价的毛利率=1200，应返回该有限价而不是“没有有限报价解”。用独立脚本跑 runtime/hunt/engine-math-quote/repro/02-solver-denominator-nonpositive.ts（exit 1 复现）

## 症状

Q-A：verdict=能接、trueMarginBps=2000，却 floorPriceCents=null、targetPriceCents=null，unknowns 写“在当前质保与附加税费假设下，要达到 12.00% 毛利没有有限报价解”。Q-B：floorPriceCents=null（“没有有限报价解”），但 computeQuoteCostsBig({...inputs, quoteAmountCents:1994880}).grossMarginBps=1200。

预期：Q-A：88% 质保×1 年、VAT 9%、附加税 0.01% 时 denominator=-900，但 5 分报价的舍入后毛利率=2000 bps ≥ 底线 1200，底线价必存在（当前价 5 分就达标），不应返回 null；Q-B：88% 质保×1 年、VAT/附加税=0、直接成本 1 元时 denominator=0，1,994,880 分报价的毛利率=1200，应返回该有限价而不是“没有有限报价解”。

## 分诊与授权

- 严重级：P2 — 分母≤0 需要 88% 级别质保假设（不常见），但会给出与自身 trueMargin/能接 结论矛盾的“无有限报价解”，同 BUG-015、BUG-013 类报价决策误判；依旧卡同级与触发条件给 P2。
- 表面 / 边界：数据合同 / 引擎算术与判断 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-math-quote/repro/02-solver-denominator-nonpositive.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#m5-报价算账（L225：“若无有限解…返回空…报价和结论必须使用同一舍入口径”；L223-L225 最低整数分报价）；旧卡 BUG-015（denominator===0 的 floor 无解误报）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/quote-core.ts:431-451（denominator<0 直接 return null；denominator===0 只穷举 0..1,000,000，未覆盖 fixedCosts>约50分时 20,000×fixedCosts 量级的真实门槛）

这是已归档 BUG-015 的实质新变体：BUG-015 修了 denominator===0 且 fixedCosts=0 的情况（暴力扫到 1,000,000），本卡的 <0 分支完全未处理舍入可达，==0 分支扫描上限仍漏 fixedCosts≥100 分的有限解（fixed=100 时真实门槛 1,994,880 分 > 1,000,000）。实测 5 组 fixed=0/1/10/50/100/1000 中，100/1000 两组返回 null 而 1994880/20006118 分毛利率=1200。查重 BUG-015 已归档，按新变体报；无 BUG-016..026 重题。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。 本卡是 BUG-015 / BUG-027（分母 0、fixedCosts>50 分）之外的负面分母分支。

## 修法

按合同的不变量修实现（不要按单例补），并补邻接边界回归。 注意 solvePriceAtMarginBig 在 denominator<0 时直接返回 null，忽略了舍入后可达的有限解；应与 denominator>0 同样基于 meetsMarginBig 搜索。

## 修复判据

- 复现命令 exit 0；预期：Q-A：88% 质保×1 年、VAT 9%、附加税 0.01% 时 denominator=-900，但 5 分报价的舍入后毛利率=2000 bps ≥ 底线 1200，底线价必存在（当前价 5 分就达标），不应返回 null；Q-B：88% 质保×1 年、VAT/附加税=0、直接成本 1 元时 denominator=0，1,994,880 分报价的毛利率=1200，应返回该有限价而不是“没有有限报价解”。
- 邻接与负控不回归；补永久守卫。

## 复现文件

- [02-solver-denominator-nonpositive.ts](../../../tests/repro/BUG-052/02-solver-denominator-nonpositive.ts)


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
    "command": "node --test --test-name-pattern \"BUG-052\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-052"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-052\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
