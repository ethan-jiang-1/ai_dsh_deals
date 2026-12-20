---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-074：deals_overview 模型可见文本缺少 collections.items 的逐笔回款（合同 ID、客户、逾期天数、未回金额、证据）：模型无法回答哪笔逾期、逾期几天

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/跨出口等价 + RE-31 差分：deals_overview output.render text vs overview result collections.items；用独立 repro repro-04-overview-text-collections.ts 复现（exit 1）

## 症状

For the demo asOf 2026-12-17, result.collections.items has 3 items, including {contractId:'HT-2026-047', customer:'宁海化工', overdueDays:2, outstandingCents:75000000}. renderOverview only prints the aggregate line '回款：本季应回 ¥6,550,000，已回 ¥3,400,000，未回 ¥3,150,000，其中逾期 ¥750,000。出处：销售/回款计划.csv 第 2 行；…'; the text contains neither contractId, customer, nor overdueDays.

预期：The model-visible text should expose the per-contract receivable facts (at least contractId/customer, overdue days, outstanding amount and evidence) so the deals_overview answer can say which receivable is overdue and by how long.

## 分诊与授权

- 严重级：P2 — The homepage/structured result knows which receivable is overdue by how many days, but the model (which only sees output.render) cannot answer that follow-up or cite the matching row. Same-fact cross-exit drift between home JSON and model-visible text.
- 表面 / 边界：工具/Host/证据投影 / deals_overview output.render text vs overview result collections.items
- DSH 不变量：不适用（工具输出投影与证据路由的跨出口等价）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-04-overview-text-collections.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/design/DATA-CONTRACT.md:182 (回款计划…并输出结构化 collections.items[]：合同 ID、关联客户、逾期天数、未回金额、证据)
- docs/design/EVIDENCE.md:88 (工具结果是模型可见的文本…render.ts 保证推导所需字段进入结果文本)

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/tools/render.ts:99-101 — renderOverview prints only value.collections aggregate amounts + sourceLabels(evidence); no loop over value.collections.items.
- packages/dsh-deals-butler/src/engine/overview.ts:90-140, 337-346 — items carry contractId/customer/overdueDays/outstandingCents/evidence (and reconciliation separately); only the result object carries them.

未验证边界：Only demo fixture checked; same rendering path applies to any data. The separate reconciliation omission is BUG-041 and is NOT part of this candidate.

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同把同一事实的模型可见文本/元数据/证据路由对齐到同一 engine 来源；补跨出口等价断言，不要只补该例的字符串。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [repro-04-overview-text-collections.ts](../../../tests/repro/BUG-074/repro-04-overview-text-collections.ts)
- [lib.ts](../../../tests/repro/BUG-074/lib.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/render.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-074\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-074"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-074\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
