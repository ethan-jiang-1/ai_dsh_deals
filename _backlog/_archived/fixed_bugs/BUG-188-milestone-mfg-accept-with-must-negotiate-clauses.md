---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-188：milestone-mfg 存在必须谈条款时仍判 能接（同一结果自相矛盾）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L1 种子属性：对 milestone-mfg 跑固定种子，断言 verdict===能接 时 clauses 为空；1148/1148 个能接样本都带 mfg.yieldStandard 等条款

## 症状

milestone-mfg 达到目标毛利率后 verdict=能接，但 clauses 仍含 mfg.yieldStandard，mustNegotiateText 输出「必须谈的条款：良率与验收标准…」。种子扫描 1148 个能接 milestone-mfg 样本全部 clauses 非空。违反 DATA-CONTRACT.md:244-245。

## 分诊与授权

- 严重级：P1 — 同一结果「能接」+ 必须谈条款，是错误商业结论。
- 表面 / 边界：engine（deal-economics-core.ts evalMilestoneMfg）/ ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l1econ/repro-B-accept-with-clauses.ts（lead 复跑 exit 0）打印：

  milestone-mfg: verdict=能接 clauses=mfg.yieldStandard

期望：clauses 非空时 verdict 不得为 能接。

## 根因（假设 → 已证）

evalMilestoneMfg（deal-economics-core.ts:1228-1238）只按 marginBps 决定 verdict，没有 clauses 非空 → 降级收口。同批另立 recurring-saas / time-material / general-fallback / composite 四张同规则卡；trade-epc 已在 BUG-166 修复。

## 牵出的失败类

verdict 与 must-negotiate 自相矛盾，第 4 次｜BUG-166 同规则残留｜处置：待用户决定修复。


## 修法

evalMilestoneMfg 在生成 clauses 后补 `if (verdict === '能接' && clauses.length > 0) verdict = '有条件接'`；同步修正 BUG-100 测试断言。

## 修复判据

milestone-mfg 存在必谈条款时 verdict 不得为 能接。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-188

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/economics-boundary.contract.test.ts",
    "tests/engine/deal-economics.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-188: milestone-mfg verdict=能接 但 clauses=mfg.yieldStandard"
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
