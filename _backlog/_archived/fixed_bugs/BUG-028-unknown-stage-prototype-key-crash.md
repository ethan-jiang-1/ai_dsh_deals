---
status: 已修
severity: P1
opened: 2026-12-20
source: contract
---

# BUG-028：未知阶段名命中 Object 原型键（constructor）绕过阶段校验，deals_overview 渲染抛错

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

读 DATA-CONTRACT 输入格式/异常隔离与 records.ts 阶段概率查找；用 engine 边界脚本把商机阶段写成 constructor，发现 errors 为空、probabilityBps 变成 Object 构造函数，进入缺口候选后 renderOverview 的 formatBps 抛「比例必须是安全整数基点」

## 症状

商机表的「阶段」写成 `constructor`（或其它 Object 原型成员名，如 `toString`）时，`parseOpportunityRecord` 用普通对象下标 `rules.stageProbabilitiesBps[fields.stage]` 查询，结果拿到继承的 Object 构造函数而不是 `undefined`：不报「阶段不在规则中」，该行的 `errors` 为空，`probabilityBps` 变成 **function** 并进入 M1 计算。

在 `deals_overview`/首页快照中，这行会作为低置信缺口候选被选中；`tools/render.ts` 的 `renderOverview` 调 `formatBps(function)` 抛出 `比例必须是安全整数基点`，整条 `deals_overview` 工具结果渲染失败（首页同源字段也会出现不可序列化的函数）。复现样本中缺口 1,000,000 分、`candidateCount` 含 2 行、`unknowns` 里没有阶段错误；`renderOverview` 抛错。合同把未知阶段视为无法解析的行（进入 `unknowns` 而非参与计算），「异常隔离」要求坏行只影响相关风险，不应让整个回答失败。

## 分诊与授权

- 严重级：P1 — 一个坏阶段行绕过异常隔离与「阶段不在规则中」校验，混入缺口候选；`deals_overview` 主工具渲染直接抛错，整条 M1 回答不可用。同一原型的查找也存在于 `health.ts` 的 `stageProbability`。
- 表面 / 边界：数据合同 / 引擎 M1 + 工具渲染 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/BUG-028/repro-stage-prototype.ts
# exit 1
# OPP-1 gap candidate? true probabilityBps type: function
# unknowns mention stage error? false
# renderOverview threw: 比例必须是安全整数基点
# FAIL: unknown stage bypassed validation and crashed deals_overview rendering
```

脚本在临时目录构造最小三表数据（目标 1,000,000 分、合同空、商机 OPP-1 金额 500,000 分阶段 `constructor`；OPP-2 正常阶段，用于确认正常数据），调用 `runOverview` 后再调 `renderOverview`；不写仓库夹具。

边界：`constructor`/`toString` 是 JS 内置原型键，不是「合法阶段」；本卡针对的是**未知阶段的隔离与报错**，不是给某类业务阶段背书。未知且不在原型上的阶段（例如「不存在」）会被正常报错，可作为负控。

## 根因（假设 → 已证）

- 已证：`packages/dsh-deals-butler/src/engine/records.ts:19` `const probability = rules.stageProbabilitiesBps[fields.stage]` 用普通对象下标查询，`constructor` 返回 `Object` 函数，`=== undefined` 分支不触发；`probabilityBps: probability ?? null` 写入该函数。
- 已证：`overview.ts` 的 highConfidence 循环对函数做比较均为 false，所以落入 `coverageCandidates`；`gapGap` > 0 时 `topDeals` 带 `probabilityBps` 函数进入渲染，`render.ts:75` → `money.ts:203 formatBps` 抛错。
- 已证：`health.ts:209-211` 的 `stageProbability` 同样使用下标，可被同一行污染 `evaluatePipelineInflation` 的判断。
- 已证：`parseOpportunityRecord` 对普通未知阶段字符串会报「阶段不在规则中」并进入 `opportunityProblems`/unknowns；本例 `unknowns` 没有该文本。

## 牵出的失败类

同机制第 1 次｜处置：修「用户可写字符串用作普通对象键」这一类查找（`Object.hasOwn`/`Map`/`Object.create(null)`），并检查所有 open map（阶段概率等）的同类位置。失败类是「对象原型链被当成数据表，坏行绕过异常隔离」。

## 修法

- `parseOpportunityRecord` 用 `Object.hasOwn(rules.stageProbabilitiesBps, fields.stage)` 判断后再取值，并且仅接受 0–10000 的有限整数（不是 function）。
- `health.ts` 的 `stageProbability` 与 `home.ts`/客户端任何以阶段名取概率的地方复用同一安全查找 helper，避免多处重复。
- 阶段概率映射本身建议用 `Object.create(null)`/Map 构造，或在合并规则时拒绝 `__proto__`/`constructor` 等键（当前 `mergeRules` 写入 `__proto__` 也会静默失效）。
- 回归：未知阶段（含原型键）必须进入 `errors`/`unknowns`，不得进入 `coverageCandidates`/`topDeals`/`highConfidence`。

## 修复判据

- `repro-stage-prototype.ts` exit 0：OPP-1 不在 `gapCoverage.deals`，`unknowns` 出现「阶段不在规则中」，`renderOverview(result)` 不抛错。
- 负控：正常「方案报价」仍被纳入计算；未知普通阶段「不存在」仍进入 unknown；`constructor`/`toString`/`__proto__` 都拒绝。
- 永久守卫：引擎测试覆盖原型键阶段 → 不崩溃且入 unknown；`deals_overview` 工具渲染覆盖。

## 复现文件

- [repro-stage-prototype.ts](../../../tests/repro/BUG-028/repro-stage-prototype.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/records.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-028\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-028"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-028\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
