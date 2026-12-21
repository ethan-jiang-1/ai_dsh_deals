---
status: 已修
severity: P0
opened: 2026-12-21
source: contract
---

# BUG-092：deals_analyze_deal 结果挂不可枚举的 _evaluated，DSH lossless-JSON 校验拒绝每一次合法调用

> 严重级别：P0｜发现：2026-12-21｜状态：已修

## 抓法

DSH 0.3.0-rc.4 真实输出契约审计（createSuccessResult → snapshotToolValue → snapshotJsonValue）+ 合法 trade-epc 调用脚本：直接 execute 正常，但 DSH snapshot 判 value 非 lossless JSON。

## 症状

`deals_analyze_deal` 的 run 用 `Object.defineProperty(result, '_evaluated', { value: evaluated, enumerable: false })` 把 BigInt 评估结果藏在不可枚举自有属性上供 presentationMeta 使用。DSH 0.3.0-rc.4 的 `createSuccessResult → snapshotToolValue → snapshotJsonValue` 用 `Reflect.ownKeys(value)` 并要求每个自有 key 都可枚举（`enumerableStringKeys`，dsh-util-values/lib/index.js:770-773）；存在不可枚举自有属性时 `snapshotJsonValue(value) === undefined`，随即抛 `ToolOutputError: value is not lossless JSON`，render/presentationMeta 都不会执行。合法 trade-epc 实测：`tool.execute` 返回 verdict=不能接，`snapshotJsonValue(value)` 为 undefined。现有 359 测试直接调 execute / presentationMeta，没有走 DSH snapshot，因此全绿。

## 分诊与授权

- 严重级：P0 — V6.1 新增的 `deals_analyze_deal` 全部合法调用在真实 DSH 0.3.0-rc.4 会话中必然变成工具错误，6 类单型主路径不可用。
- 表面 / 边界：tools / DSH tool output 契约 / ② 行为（真实 DSH snapshotJsonValue + 工具 execute 返回值）
- DSH 不变量：lossless-JSON 输出；fail-loud
- 触及面：none（只报告，未改产品源码/门禁）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-092/repro-analyze-nonenumerable-evaluated.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md §多单型经济研判（V6.1 `deals_analyze_deal`）L251-260；DSH 0.3.0-rc.4 `docs/cookbook/adding-a-tool.md`「Declare and return one canonical JSON value … the registry snapshots it as lossless JSON」。

关键代码：packages/dsh-deals-butler/src/tools/tooling.ts:597-599（非枚举 `_evaluated`），src/tools/presentation-meta.ts:228-229（读 `value._evaluated`）；DSH dsh-tools/lib/shared-DQyaYz78.js:1791-1799,1876-1886；dsh-util-values/lib/index.js:770-773。

## 根因（假设 → 待证）

非枚举自有属性违反 DSH lossless-JSON 的 own-keys 全可枚举约束；同时 DSH 在 presentationMeta 前会 detach value，`_evaluated` 这种 identity 传递也拿不到。需改走契约允许的 presentationMeta 输入路径（例如 value 只带可 JSON 化的摘要，presentationMeta 从 args/canonicalInput 重算，或让 client 重算）。

## 修法

不再把不可枚举的 `_evaluated` 挂在工具结果上：`deals_analyze_deal` 只返回可 JSON 化的 `canonicalInput` 与摘要；`buildDealCanvasMeta` 在 presentationMeta 阶段用 `evaluateDealEconomics(value.canonicalInput)` 从 detached 快照重算同一纯函数结果，再序列化有界 canvas meta。这样 value 通过 DSH `snapshotJsonValue` 的 own-keys 全可枚举检查，presentationMeta 也不再依赖 identity/隐藏属性。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-analyze-nonenumerable-evaluated.ts](../../../tests/repro/BUG-092/repro-analyze-nonenumerable-evaluated.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "tests/tools/deal-analyze.tooling.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-092' tests/tools/deal-analyze.tooling.test.ts",
    "exit": 1,
    "output": "AssertionError: non-enumerable own key _evaluated"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-092' tests/tools/deal-analyze.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/deal-analyze.tooling.test.ts"
  }
}
```
