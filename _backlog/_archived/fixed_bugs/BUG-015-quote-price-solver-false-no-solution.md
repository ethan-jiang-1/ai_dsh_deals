---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-015：报价价格求解器在分母为 0 且固定成本为 0 时误报无有限解

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

质保 88%×1 年、固定成本 0 的边界报价：对比 solvePriceAtMargin 的无解结论与对价格穷举的 computeQuoteCosts。

## 症状

默认规则下，一笔质保费率 88%、质保 1 年、其余成本/费率均为 0 的报价，`floorPriceCents` 返回 `null`，unknowns 写「在当前质保与附加税费假设下，要达到 12.00% 毛利没有有限报价解」。但同一输入直接用 `computeQuoteCosts` 计算时，含税报价 5 分对应真实毛利率 2000 bps（≥ 1200 bps 底线），100 分对应 1200 bps；底线解明明存在。`docs/design/DATA-CONTRACT.md` 的底线价定义要求找出最低的、使舍入后毛利率不低于底线的整数分报价；只有确实不存在时才能返回空。

## 分诊与授权

- 严重级：P2 — 边界报价的可解性错误，会让底线价/目标价和谈判文本失真。
- 表面 / 边界：engine/quote（`solvePriceAtMargin`） / ② 行为
- DSH 不变量：fail-loud（不能把可解判定成无解）
- 触及面：现有 M5 底线价求解语义
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时引擎脚本

```sh
node /tmp/engine-core-probe/quote-100pct-degenerate.ts
node /tmp/engine-core-probe/q100-min.ts
```

观测：

```text
floorPriceCents: null targetPriceCents: null
unknowns: 报价底线：...要达到 12.00% 毛利没有有限报价解。
computeQuoteCosts at 5 -> 2000
computeQuoteCosts at 100 -> 1200
first price meeting floor: 5 margin 2000
```

边界：质保与底线毛利之和正好 100%（分母为 0）且固定成本为 0；不改变其他输入的求解结果。

## 根因（已证）

`solvePriceAtMargin` 用 `denominator = 10000 * (10000 - W - marginBps) - vatRateBps * surchargeRateBps`，见到 `denominator <= 0` 就直接返回无解。分母等于 0 时若固定成本也为 0，仍可能有满足门槛的有限价格（且舍入后的低分位并非单调，存在 5 分即达标的点）。

## 牵出的失败类

同一机制第 1 次：用线性不等式的一次判定排除边界解，忽略固定成本为 0 的退化情况；应验证最低整数解的搜索在边界上完整。

## 修法（初步）

重新推导/处理 `denominator === 0` 且 `fixedCosts === 0` 的退化分支，并保持「最低整数分」定义；用独立的穷举/单调性测试加 ENUM 邻接（含门槛上下一分）守卫。

## 修复判据

当质保/税率使分母为 0 且固定成本为 0 时，仍能求得最低整数分底线价：该价格满足底线，floor-1 不满足；原 denominator>0 的求解结果不变，denominator<0 仍无有限解。

## 修复落地（2026-12-18）

`solvePriceAtMargin` 对 denominator===0 分支扫描最低满足底线的整数分价格，不再把仍可达成的边界误判为无解。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-015' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-015' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
