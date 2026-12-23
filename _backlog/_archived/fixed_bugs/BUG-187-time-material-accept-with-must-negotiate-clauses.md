---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-187：time-material 存在必须谈条款时仍判 能接（同一结果自相矛盾）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L1 种子属性：对 time-material 跑固定种子，断言 verdict===能接 时 clauses 为空；748/748 个能接样本都带 clauses

## 症状

time-material 达到目标毛利率并给出 verdict=能接 时，clauses 仍含 tm.monthlyTimesheet、tm.handoverBuffer 两项，mustNegotiateText 输出「必须谈的条款：月度工时单确认即结算…；替补与交接缓冲期…」。种子扫描 748 个能接 time-material 样本全部 clauses 非空。违反 DATA-CONTRACT.md:244-245「能接：真实毛利率 ≥ 目标毛利率且没有必须谈的条款」。

## 分诊与授权

- 严重级：P1 — 同一结果「能接」+ 必须谈条款，是错误商业结论。
- 表面 / 边界：engine（deal-economics-core.ts evalTimeMaterial）/ ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l1econ/repro-B-accept-with-clauses.ts（lead 复跑 exit 0）打印：

  time-material: verdict=能接 clauses=tm.monthlyTimesheet,tm.handoverBuffer

期望：clauses 非空时 verdict 不得为 能接。

## 根因（假设 → 已证）

evalTimeMaterial（deal-economics-core.ts:1048-1053）只按 marginBps 与 overtimeCappedFree 决定 verdict，没有「clauses 非空 → 降为有条件接」的收口。同样的遗漏存在 recurring-saas / milestone-mfg / general-fallback / composite（同批另立卡）；trade-epc 已在 BUG-166 修复（:655-657）。

## 牵出的失败类

verdict 与 must-negotiate 自相矛盾，第 3 次｜BUG-166 同规则残留｜处置：待用户决定修复；类级守卫同上。


## 修法

evalTimeMaterial 在生成 clauses 后补 `if (verdict === '能接' && clauses.length > 0) verdict = '有条件接'`；同步修正 2 处断言旧矛盾状态的测试。

## 修复判据

time-material 存在必谈条款时 verdict 不得为 能接。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-187

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/economics-boundary.contract.test.ts",
    "tests/engine/deal-economics.contract.test.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-187: time-material verdict=能接 但 clauses=tm.monthlyTimesheet,tm.handoverBuffer"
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
