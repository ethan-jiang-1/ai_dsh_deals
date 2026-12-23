---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-244：deals_analyze_deal 用了工作区 规则.json，但 sources.read 为空、无 rulesSource/rulesWarnings

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L8 同事实差分：规则.json quote.floorMarginBps=5000 时 quote 有 rulesSource 与 sources.read 含 规则.json；analyze 用了同规则但 sources.read 为空、无 rulesSource/rulesWarnings

## 症状

把 规则.json 的 quote.floorMarginBps 设为 5000：deals_quote verdict 不能接 floor 5000、rulesSource「规则.json read」、sources.read 有 规则.json；deals_analyze_deal 同规则也生效（verdict 不能接、floorVal 5000、targetVal 6000）但 sources.read 为空（无证据时），没有 rulesSource / rulesWarnings（非法规则 json 时 quote 带 warning，analyze 静默回退默认）。BUG-164 只修「读没读规则」，没有来源清单/告警出口。ARCHITECTURE.md:144 每个分析结果带 sources（已读/跳过/原因）、unknowns 与 assumptions；DATA-CONTRACT.md:129 规则警告不得静默。

## 分诊与授权

- 严重级：P2 — analyze 的规则来源/警告出口缺失（同口径两工具不同）。
- 表面 / 边界：tools tooling analyze / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l8/analyze-rules-sources.ts：

  quote verdict 不能接 floor 5000 rulesSource 规则.json read
  analyze verdict 不能接 floorVal 5000 targetVal 6000，但 sources read 空、无 rulesSource / rulesWarnings

期望：analyze sources 含 规则.json，非法时带 rulesWarnings。

## 根因（假设 → 已证）

tools/tooling.ts:562-571 loadRules 与 :631 sources 只放 evidence checker 的 sourceEntries；没有把规则来源并入。

## 牵出的失败类

analyze 规则来源不可见第 1 次｜BUG-164 邻接｜处置：待用户决定修复。


## 修法

deals_analyze_deal 读取 规则.json 后把规则文件写入 sources.read/skipped，并透传 rulesSource 与 rulesWarnings。

## 修复判据

工作区存在 规则.json 时 fixed-delivery 返回 rulesSource.status==='read'、sources.read 含 规则.json、且有 rulesWarnings 数组。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-244

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-244\"",
    "exit": 1,
    "output": "BUG-244 RED: missing rulesSource/规则.json in sources.read"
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
