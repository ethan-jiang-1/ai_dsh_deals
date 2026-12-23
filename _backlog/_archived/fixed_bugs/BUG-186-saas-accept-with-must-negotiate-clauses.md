---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-186：recurring-saas 存在必须谈条款时仍判 能接（同一结果自相矛盾）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L1 种子属性：对 7 个单型跑固定种子输入，断言 verdict===能接 时 clauses 必须为空；recurring-saas 大量违反，trade-epc 已在 BUG-166 修好

## 症状

recurring-saas 在达到目标毛利率时仍会生成必须谈条款（例如 discountBps=2500 的 saas.discountCap），但 verdict 仍是 能接。同一条 deals_analyze_deal 结果同时给出字段 verdict=能接 与 mustNegotiateText=必须谈的条款：折扣上限与续费调价权…。种子扫描 725 个能接 recurring-saas 样本中 610 个带非空 clauses。trade-epc 已在 BUG-166 修复（有 clauses 即降为有条件接），其余单型没有同步。

## 分诊与授权

- 严重级：P1 — 同一结果「能接」+ 必须谈条款，老板可能按 能接 直接签约；违反 DATA-CONTRACT.md:244-245 的判定口径。
- 表面 / 边界：engine（deal-economics-core.ts evalRecurringSaas）/ ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l1econ/repro-B-accept-with-clauses.ts（lead 复跑 exit 0）打印：

  recurring-saas: verdict=能接 clauses=saas.discountCap
     mustNegotiateText=必须谈的条款：折扣上限与续费调价权（当前折让 25.00%，续费不得延续首年特价）。

期望：clauses.length > 0 时 verdict 不得为 能接（最多 有条件接）。

## 根因（假设 → 已证）

deal-economics-core.ts:846-861 的 evalRecurringSaas 只在毛利率/回本阈值处决定 verdict，没有 trade-epc 在 :655-657 的「if (verdict === '能接' && clauses.length > 0) verdict = '有条件接'」。buildDealMustNegotiateText（tools/render.ts:310-316）仍会把 clauses 输出为「必须谈的条款：…」。

## 牵出的失败类

verdict 与 must-negotiate 自相矛盾，第 2 次｜BUG-166（trade-epc）同规则残留｜处置：待用户决定修复；类级守卫：所有单型 verdict===能接 ⇒ clauses 为空。


## 修法

evalRecurringSaas 在生成 clauses 后补 `if (verdict === '能接' && clauses.length > 0) verdict = '有条件接'`。

## 修复判据

recurring-saas 存在必谈条款时 verdict 不得为 能接。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-186

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/economics-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-186: recurring-saas verdict=能接 但 clauses=saas.discountCap"
  },
  "green": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/economics-boundary.contract.test.ts"
  }
}
```
