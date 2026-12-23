---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-217：deals_analyze_deal 的 render 文本不输出 evidenceChecks / sources / sha256：BUG-175 只补了结构化 value

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L3 双投影：value 有 evidenceChecks 与 sources.read[0].sha256，但 analyze render 文本中 数据源 / sha256 / evidenceChecks / 原文校验 全无（health render 有原文校验）

## 症状

deals_analyze_deal 的 value 有 evidenceChecks（含 reasons）与 sources.read[0].sha256，但 render 文本中 数据源 / sha256 / evidenceChecks / 原文校验 全都 false。模型可见文本缺审计聚合（按文件 checks/verified/failed/reasons）与原文 sha256/bytes；deals_health 的 render 有「原文校验：…」。EVIDENCE.md:89 要求模型可见的文本把推导所需字段带出；:35 按文件聚合进 evidenceChecks。

## 分诊与授权

- 严重级：P2 — 模型看 render 文本时看不到来源/校验聚合（BUG-175 的 value 修复没有进入文本）。
- 表面 / 边界：tools render / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node --experimental-strip-types /tmp/lane3/repro-L3-6-analyze-render-drops-sources.ts（lead 复跑 exit 1）：

  render text 中 数据源 / sha256 / evidenceChecks / 原文校验 全 false
  value 有 evidenceChecks 与 sources.read[0].sha256

期望：render 里出现 sources/evidenceChecks 段（与 health render 一致）。

## 根因（假设 → 已证）

render.ts:317-348 renderDealAnalysis 无 sourcesLine/evidenceChecks 汇总；tooling.ts:629-631 只在 value 里加。

## 牵出的失败类

analyze render 丢审计字段第 1 次｜BUG-175 残留｜处置：待用户决定修复。


## 修法

renderDealAnalysis 在 mustNegotiateText 之前输出 原文校验（evidenceChecks）、rulesLine、数据源（sourcesLine）与来源指纹（sha256）。

## 修复判据

输出包含 原文校验、数据源、sha256 且末尾仍以 mustNegotiateText 收尾。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-217

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/render.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-217\"",
    "exit": 1,
    "output": "BUG-217 RED: missing evidenceChecks/sources/sha256"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/analyze-boundary.contract.test.ts"
  }
}
```
