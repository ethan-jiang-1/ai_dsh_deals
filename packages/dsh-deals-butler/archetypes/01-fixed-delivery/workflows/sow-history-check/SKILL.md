---
name: wf-fixed-sow-check
description: 范围边界与历史人天预审：算前检查交付范围排除项与历史同类工时偏差。
disable-model-invocation: true
user-invocable: true
---

# 范围边界与历史人天预审

1. 核对报价附件或需求清单是否写清接口范围与第三方排除项。
2. 调用 `deals_quote` 或 `deals_analyze_deal` 对照历史同类项目人天中位数。
3. 若估算明显偏低（低于当前生效的历史偏差阈值 `historyDeviationThresholdBps`），先提醒老板复核实施排期与成本，不直接当作低价优势。
