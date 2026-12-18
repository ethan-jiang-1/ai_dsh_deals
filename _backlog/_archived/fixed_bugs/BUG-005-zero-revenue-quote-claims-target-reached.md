---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-005：零收入报价的 mustNegotiateText 声称已达到目标毛利，与「不能接」矛盾

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

报价边界脚本：含税报价 0 的合法报价行跑 runQuotes，对比 verdict、unknowns 与 mustNegotiateText。

## 症状

一笔合法报价的含税报价为 `0`、其他条款都满足时，`deals_quote` 给出 `verdict: 不能接`、`trueMarginBps: null`，但 `mustNegotiate` 为空，`mustNegotiateText` 却是：

```text
必须谈的条款：无（按当前条款和假设，已达到目标毛利）
```

同一段输出还说「真实毛利率无法计算」；最终一句与判断、未知互相矛盾。工具描述要求有可计算报价时回答最后一句使用 `mustNegotiateText`，因此模型可能把「无必须谈」当作可接依据。

## 分诊与授权

- 严重级：P2 — 报价为 0 是边界输入，但输出直接给出不成立的谈判结论，影响 M5 的回答可信度。
- 表面 / 边界：engine/quote（`computeQuote` / `mustNegotiateFor`） + tool render / ② 行为
- DSH 不变量：fail-loud（无法计算毛利率时不能宣称达到目标）
- 触及面：现有 M5 判断与必须谈条款文案
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时数据目录仅有 `报价/报价单.csv`：

```csv
报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期
Q-ZERO,零报价,客户A,工程,0,9%,0,0,0,0,0%,0,0%,0,0%,30%,是,0,2026-12-08
```

用 `runQuotes(dataDir, { asOf: '2026-12-18' })` 读取后观测到：`verdict: 不能接`、`trueMarginBps: null`、`mustNegotiate: []`、`unknowns` 含「真实毛利率：不含税收入为 0，无法计算毛利率」，而 `mustNegotiateText` 为上面的「已达到目标毛利」。

边界：引擎 + 工具渲染（`renderQuotes`）；真实页面会显示 `cannot accept` 与「Must-negotiate：无」，但根因在引擎文本。

## 根因（已证）

`mustNegotiateFor` 只在 `check.grossMarginBps !== null && check.grossMarginBps < targetMarginBps` 时生成报价水平条款；当毛利率为 `null` 时没有生成任何项，`computeQuote` 又把空数组渲染成「已达到目标毛利」的固定文案，没有区分「没有条款因为达标」和「无法计算」。

## 牵出的失败类

同一机制第 1 次：`mustNegotiateText` 把空条款数组一律翻译成达标；毛利率不可计算也是空数组来源之一。

## 修法（初步）

毛利率不可计算时不得输出「已达到目标毛利」；至少生成明确的未知/不可判定文案或把该情形排除为不可计算，并补零收入与目标价无解两类负控。

## 修复判据

零收入报价仍为 `不能接` 且真实毛利率为 null；`mustNegotiate` 必须给出无法算价/补金额的价格项，`mustNegotiateText` 不得声称已达到目标毛利；普通低毛利报价的目标价建议不变。

## 修复落地（2026-12-18）

`mustNegotiateFor` 在毛利率为 null 时补价格项，并让空条款文案在 null 时不再宣称达到目标。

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
    "command": "node --test --test-name-pattern='BUG-005' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-005' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
