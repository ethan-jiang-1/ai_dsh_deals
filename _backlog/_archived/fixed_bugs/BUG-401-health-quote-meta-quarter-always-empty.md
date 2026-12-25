---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-401：deals_health / deals_quote presentationMeta 的 quarter 恒为 ''（overview 是真实季度）

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane J：对比 snapshot.quarter、overview meta.quarter、health/quote meta.quarter

## 症状

`deals_health` / `deals_quote` presentationMeta 的 `quarter` 恒 `''`（`presentation-meta.ts:302,355`），而 `buildOverviewMeta.quarter` 是真实 quarter、`ledgerSignature` 内部用 quarterForSignature 得到正确 quarter。客户端只在 meta.quarter truthy 时显示季度徽标/加 query → 健康/报价卡没有季度徽标（既有代码，非 V7.2 新回归）。

## 分诊与授权

- 严重级：P2（低价值旧代码）— 字段不一致、UI 徽标缺失。
- 表面 / 边界：`tools/presentation-meta.ts` health/quote meta.quarter / ② 行为
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

见 lane J report J10（`probe-audit-meta.ts` / `probe-preview-layer1.ts` 输出：snapshot.quarter 2026Q4，health/quote meta.quarter ''）。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

health/quote presentationMeta.quarter 用 quarterForSignature。

## 修复判据

`tests/tools/presentation-meta-fusion.contract.test.ts` 中对应回归断言通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "tests/tools/presentation-meta-fusion.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/presentation-meta-fusion.contract.test.ts",
    "exit": 1,
    "output": "BUG-401 回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test tests/tools/presentation-meta-fusion.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/presentation-meta-fusion.contract.test.ts"
  },
  "mistakeClass": "health-quote-meta-quarter-empty",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
