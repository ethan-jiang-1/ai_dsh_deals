---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-076：显式空串/空白 opportunityId、quoteId、asOf 被 optionalString 静默当成省略：deals_health({opportunityId:''}) 返回全部 7 单而非报错/未找到

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/跨出口等价 + RE-31 差分：deals_* tool argument validation (optionalString) -> selected engine filter；用独立 repro repro-07-blank-optional-args.ts 复现（exit 1）

## 症状

deals_health({asOf:'2026-12-17', opportunityId:''}) returns 7 opportunities, filter=null, requestedOpportunityFound=null; the control opportunityId='OPP-1102' returns 1/filter set. deals_quote({quoteId:'   '}) returns the quote with requestedQuoteId=null. deals_overview({asOf:''}) returns today (2026-12-20) while asOf:'bad' throws.

预期：An explicitly supplied empty/whitespace opportunityId or quoteId should be rejected as an argument error (or resolve to 'not found'/'no rows'), not silently widen to the full dataset. asOf:'' should behave like the other malformed asOf values (throw).

## 分诊与授权

- 严重级：P2 — A model filling an ID template from a previous answer with an empty value gets the whole unfiltered result and may report it as the scoped deal. Moderate: it needs an explicit blank argument, so confidence is medium; the contract does not spell out empty-string handling.
- 表面 / 边界：工具/Host/证据投影 / deals_* tool argument validation (optionalString) -> selected engine filter
- DSH 不变量：不适用（工具输出投影与证据路由的跨出口等价）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-07-blank-optional-args.ts
# exit 1 = 缺陷复现
```

合同依据：
- packages/dsh-deals-butler/src/tools/tooling.ts:289 (opportunityId 可选。只评估指定的商机ID)
- packages/dsh-deals-butler/src/tools/tooling.ts:320 (quoteId 可选。只评估指定的报价ID)
- docs/design/DATA-CONTRACT.md:59 (空/未知不默认为——same spirit for missing optional filters)

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/tools/tooling.ts:152-158 — optionalString trims and maps '' -> undefined for every optional string parameter.
- packages/dsh-deals-butler/src/tools/tooling.ts:302, 333, 274-275 — opportunityId/quoteId/asOf are passed through optionalString, so the engine never sees the explicit blank value.

未验证边界：Whether DSH schema validation might pre-coerce empty strings is not checked; the tool's own execute contract (and schema string type) accepts ''. No real model call tested.

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同把同一事实的模型可见文本/元数据/证据路由对齐到同一 engine 来源；补跨出口等价断言，不要只补该例的字符串。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [repro-07-blank-optional-args.ts](../../../tests/repro/BUG-076/repro-07-blank-optional-args.ts)
- [lib.ts](../../../tests/repro/BUG-076/lib.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/hunt-tool-fixes.tooling.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-076\" tests/tools/hunt-tool-fixes.tooling.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-076"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-076\" tests/tools/hunt-tool-fixes.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-tool-fixes.tooling.test.ts"
  }
}
```
