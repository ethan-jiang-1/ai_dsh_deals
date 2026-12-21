---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-096：合法但较大的 time-material payload（100 个 roles，全部过校验）让 serializeBoundedCanvasMeta 直接 throw「超出 8192 字节预算」，presentationMeta 失败令整次工具结果报错

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 边界/属性：对 time-material 合法 roles 数组递增（每项均通过 assertSafeInt），evaluateDealEconomics 成功但 serializeBoundedCanvasMeta 抛错；RE-51 硬上限 8 KiB 投影合同反向探针。

## 症状

100 个 role（每项 count=1/months=12/monthlyRateCents=3,000,000/monthlyCostCents=1,800,000；scaleBps=10000 等全合法）的 time-material 输入：`evaluateDealEconomics` 正常返回 verdict=能接，但 `serializeBoundedCanvasMeta` 抛 `dealsCanvas meta 超出 8192 字节预算`。DSH 会把 presentationMeta 的 throw 包成 `output.presentationMeta failed` 的 ToolOutputError。预算循环只丢 evidenceRefs→unknowns，`input` 本身（roles 数组等）不动然后按硬上限抛错；roles 数量无上限，22 个 role / 长角色名等组合也能触发。demo 的 6 子包 composite 样例 3797 字节正常，不是所有 composite 都中。

## 分诊与授权

- 严重级：P1 — 工具自己校验通过的合法输入，被画布投影的 8 KiB 硬上限打成工具错误。
- 表面 / 边界：engine deal-canvas-core ← tools presentationMeta / ② 行为（evaluate + serialize 直接调用）
- DSH 不变量：hard cap 契约（≤8 KiB）必须仍返回有效投影，不能 throw
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-096/repro-canvas-8kb-valid-input-throw.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:251-260（deals_analyze_deal 支持 time-material）；notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md:14（`DealCanvasMeta` schemaVersion 2 硬上限 8 KiB）；docs/design/ARCHITECTURE.md:61（≤8 KiB 有界契约）。

代码：src/engine/deal-canvas-core.ts:187-198（预算循环只丢 evidenceRefs→unknowns，input 不动，然后 throw）；src/engine/deal-economics-core.ts:886-898,903-913（roles 无数量上限）；src/tools/tooling.ts:487-492（presentationMeta 被 DSH 调用）。

## 根因（假设 → 待证）

预算收缩只对 evidenceRefs/unknowns 做 slice，`input` 的数组（roles / knownCosts / composite 子包 / 未限长 label）无界且不裁，最后按硬上限 throw。修法需在预算内裁剪/降级 canonical input（例如 roles 摘要或明确上限校验），保证合法输入仍产出 ≤8 KiB meta。

## 修法

预算裁剪仍超限时先 compact time-material 同 months/rate/cost 的 roles（合并 count 且总和 ≤10,000，保留合计与 maxMonths），再序列化；仍超限则降级为无 input 的 summary-only meta（truncated.input=true），client 渲染宿主 verdict/confidence 摘要并禁用滑块推演，不再 throw。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-canvas-8kb-valid-input-throw.ts](../../../tests/repro/BUG-096/repro-canvas-8kb-valid-input-throw.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-canvas-core.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "tests/engine/deal-economics.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-096' tests/engine/deal-economics.contract.test.ts",
    "exit": 1,
    "output": "Error: dealsCanvas meta 超出 8192 字节预算"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-096' tests/engine/deal-economics.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  }
}
```
