---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-027：报价求解器 0 分母分支硬编码 1,000,000 分上限，合法输入误报没有有限报价解

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

读 DATA-CONTRACT M5 底线价条款与 quote-core solvePriceAtMarginBig；用边界脚本构造质保=88%收入、floor=12%、固定成本 5,000 分、分母为 0 的合法输入，发现只搜到 1,000,000 分就返回 null，而 99,999,999 分时舍入后毛利率已达 1200 bps

## 症状

`quote-core.ts` 的 `solvePriceAtMarginBig` 在解析分母为 0 时只从 0 到 1,000,000 分逐分搜索。存在合法输入：质保费率 44%、质保 2 年、底线毛利率 12%、直接成本 5,000 分、增值税率 0、附加税费率 0、其余成本 0。此时 `solvePriceAtMarginBig(input, 1200, 5000n)` 返回 `priceCents: null`（文案「没有有限报价解」），但同一输入在含税报价 99,999,999 分时舍入后的真实毛利率就是 1200 bps，在 1,000,000 分时只有 1150 bps。合同要求底线价是「使工具判定所用的舍入后毛利率不低于 floorMarginBps 的最低含税整数分报价」，只有没有有限解才返回空。

`quote.ts` 的 `computeQuote` 会把 `floor.priceCents` / `target.priceCents` 写为 null 并生成「没有有限报价解」的 unknown 与必须谈条款，导致谈判建议错误（本可提价到 99,999,999 分达到底线）。这是 BUG-015 修复后的残留：0 分母分支仍在用固定上限搜索，源码注释却写「never a hard-coded cap」。

## 分诊与授权

- 严重级：P2 — 合法但少见的质保费率/底线组合下，底线价与目标价误报无有限解，影响报价谈判建议价；不阻塞主路径。
- 表面 / 边界：数据合同 / 引擎 M5 报价算账（含税底线价/目标价） / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改源码）
- 授权：只报不修；P2 也不能在未获用户授权时顺手修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/BUG-027/repro-quote-solver-cap.ts
# exit 1
# solver result: null - 在当前质保与附加税费假设下，要达到 12.00% 毛利没有有限报价解。
# margin @1,000,000: 1150 bps; @99,999,999: 1200 bps; @100,000,000: 1200 bps
# FAIL: solver returned null although 99,999,999 cents meets the rounded 1200 bps floor
```

边界：纯 `quote-core.ts` 调用，无文件/网络/DSH。测算 `computeQuoteCostsBig({ ...input, quoteAmountCents })` 的舍入后 `grossMarginBps`。反向对照：把 `warrantyRateBps` 改为 4300 使分母非 0，求解器能正常返回有限价（说明不是所有高价都无解）。

## 根因（假设 → 已证）

- 已证：`solvePriceAtMarginBig`（`packages/dsh-deals-butler/src/engine/quote-core.ts` 约 440–451 行）在 `denominator === 0n` 时写死 `for (let p = 0n; p <= 1_000_000n; p += 1n)`，1,000,000 分之后即使 `meetsMarginBig` 为真也直接返回 null。
- 已证：`computeQuoteCostsBig` 对 99,999,999 分返回 1200 bps；对 1,000,000 分返回 1150 bps。
- 合同：DATA-CONTRACT「底线价与目标价」要求最低含税整数分报价；只有无有限解才返回空。`quote-core.ts` 文件头也写「never a hard-coded cap」。
- 未包含：负分母等距边界（分母 < 0 直接返回 null）本轮未写进本卡；修复时应顺带验证。

## 牵出的失败类

同机制第 1 次（BUG-015 的 0 分母退化分支修复后留下的固定搜索上限）｜处置：待用户授权后修求解函数本身，不按实例补丁。失败类是「无解题用有界枚举替代解析/单调二分，边界无判据」。

## 修法

不要保留 1,000,000 的固定上限：0 分母分支同样应按舍入后 `meetsMarginBig` 单调性做指数扩张 + 二分（从 0/1 分起，遇到 MAX_SAFE 或确认无解再停），或给出解析上界。要确保返回的是满足条件的最低整数分；并覆盖「固定成本为 0」「固定成本大」「target 无解」「floor 有解」的邻接。

## 修复判据

- `repro-quote-solver-cap.ts` exit 0：`solvePriceAtMarginBig(input, 1200, 5000n)` 返回非 null，返回价 `p` 满足 `meetsMarginBig(input, p, 1200)` 且 `p-1` 不满足（按舍入后 bps）。
- 反例：BUG-015 的原例（0 分母且固定成本 0）仍返回 0；质保/税费导致真正无有限解的输入仍返回 null 且不耗时。
- 加永久守卫：边界表覆盖 0 分母 + 非零固定成本；不能只把上限从 1e6 调大。

## 复现文件

- [repro-quote-solver-cap.ts](../../../tests/repro/BUG-027/repro-quote-solver-cap.ts)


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
    "command": "node --test --test-name-pattern \"BUG-027\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-027"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-027\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
