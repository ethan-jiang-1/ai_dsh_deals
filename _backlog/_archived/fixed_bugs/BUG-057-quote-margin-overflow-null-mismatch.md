---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-057：合法大成本小额报价的真实毛利率超出安全整数后被置 null 并误称“不含税收入为 0”，与 quote-core/客户沙盒不一致

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 属性/蜕变/边界对拍：报价 0.01 元、直接成本 100 亿（1,000,000,000,000 分，均在 parseQuoteRecord 上限内）、VAT 0% 时，不含税收入=1 分、真实毛利=-999,999,999,999 分、真实毛利率=-9,999,999,999,990,000 bps（BigInt 可算）；应给出该真实毛利率或按溢出明确说不可用，不能谎称“不含税收入为 0”。用独立脚本跑 runtime/hunt/engine-math-quote/repro/09-quote-margin-overflow-null.ts（exit 1 复现）

## 症状

runQuotes → trueMarginBps=null，unknowns：“真实毛利率：不含税收入为 0，无法计算毛利率”，mustNegotiateText 说“真实毛利率无法计算”；而同一 inputs 调 quote-core.evaluateSingleQuote 得 grossMarginBps=-9999999999990000n（revenueExVatCents=1）、verdict=不能接。客户沙盒（quote-core）显示大负数毛利率，server 工具显示 null。

预期：报价 0.01 元、直接成本 100 亿（1,000,000,000,000 分，均在 parseQuoteRecord 上限内）、VAT 0% 时，不含税收入=1 分、真实毛利=-999,999,999,999 分、真实毛利率=-9,999,999,999,990,000 bps（BigInt 可算）；应给出该真实毛利率或按溢出明确说不可用，不能谎称“不含税收入为 0”。quote.ts 与 evaluateSingleQuote 对同一输入应一致。

## 分诊与授权

- 严重级：P2 — 需要 1 分钱收入与 100 亿元直接成本这种极端合法边界；verdict 两个出口同为不能接，错的是真实毛利率/mustNegotiateText 的可计算性与原因文案，P2。
- 表面 / 边界：数据合同 / 引擎算术与判断 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-math-quote/repro/09-quote-margin-overflow-null.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#m5-报价算账（L219 真实毛利率 = 真实毛利 ÷ 不含税收入；L221 除法和乘法用 BigInt）；#证据、来源与未知（L238 溢出记 null/不可用并写 unknown）；notes/implemented/architecture/2026-12-19-client-stateless-quote-sandbox.md（quote.ts 与浏览器共用同一套 quote-core 与舍入口径）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/quote.ts:34-38（toSafeNumberOrNull 把合法但超出安全整数的 grossMarginBps 置 null）与 quote.ts:267（null 一律写成“不含税收入为 0”）；quote-core.evaluateSingleQuote 保留 BigInt 毛利率 → 两出口分叉

实测。随机 8,000 组合法边界 fuzz（explore-core-vs-quote.ts）里 quote.ts 与 evaluateSingleQuote 的 235 处差异全部是这一类 grossMarginBps null vs BigInt 大数；verdict/floor/target/mustNegotiate keys 均一致。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同的不变量修实现（不要按单例补），并补邻接边界回归。

## 修复判据

- 复现命令 exit 0；预期：报价 0.01 元、直接成本 100 亿（1,000,000,000,000 分，均在 parseQuoteRecord 上限内）、VAT 0% 时，不含税收入=1 分、真实毛利=-999,999,999,999 分、真实毛利率=-9,999,999,999,990,000 bps（BigInt 可算）；应给出该真实毛利率或按溢出明确说不可用，不能谎称“不含税收入为 0”。quote.ts 与 evaluateSingleQuote 对同一输入应一致。
- 邻接与负控不回归；补永久守卫。

## 复现文件

- [09-quote-margin-overflow-null.ts](../../../tests/repro/BUG-057/09-quote-margin-overflow-null.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-057\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-057"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-057\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
