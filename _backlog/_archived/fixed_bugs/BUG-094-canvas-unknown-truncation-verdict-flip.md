---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-094：画布 hydration 只保留前 8 条 unknowns，客户端重算把 9 个未知项的 general-fallback 从「待核实」静默变成「能接」

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 差分/属性：同一输入在 host `evaluateDealEconomics` 与 `hydrateCanvasInput(meta)` 后客户端重算对拍，9 条 unknown（第 9 条为经济未知）时 verdict 从 待核实 翻 能接。

## 症状

`serializeBoundedCanvasMeta` 把 unknowns 截到 `MAX_CANVAS_UNKNOWNS = 8`（证据也截到 8），客户端用 `evaluateDealEconomics(hydrateCanvasInput(meta), patch)` 重算并显示其结果。构造 9 条 unknowns、前 8 条 `impactsEconomics:false`、第 9 条未标（按默认算经济未知）的 general-fallback：host 判 待核实 / confidence 缺失 / uncertainUpperBoundOnly=true；hydrate 后重算得到 能接 / 推断 / uncertainUpperBoundOnly=false，画布 VerdictBadge 变绿「能接」，与 tool result 相反。同根第二症状：9 条 evidence 只有第 9 条 verified 时 host 已证实 → hydrate 后 推断。8 KiB 预算循环丢 unknowns 时同类。

## 分诊与授权

- 严重级：P1 — 画布把「待核实」静默升格为「能接」，违反 general-fallback 的反自欺硬约束与跨出口同事实。
- 表面 / 边界：engine deal-canvas-core + client deal-canvas-view / ② 行为（hydrate+evaluate 直接调用）
- DSH 不变量：同一事实单一 owner；不可把未知升格为结论
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-094/repro-canvas-unknown-truncation-flip.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:260「`general-fallback` 在存在关键未知成本/口径时主判定锁死「待核实」…压力预留滑块永不将「待核实」静默升格为「有条件接/能接」」；docs/design/ARCHITECTURE.md:146-148 同一 owner + :166 跨出口等价。

代码：src/engine/deal-canvas-core.ts:108-116（sanitizeUnknowns slice 8）、:131-132、:188-195；src/client/deal-canvas-view.ts:142-149,291,635（用重算值渲染）；src/engine/deal-economics-core.ts:1244-1263（unknowns 守门）。

## 根因（假设 → 待证）

压缩后拿截断输入重算，却没携带原判定或「被截断/降级」标记；MAX_CANVAS_UNKNOWNS=8 的 slice 丢掉第 9 条经济未知。修法需保留原 verdict（不靠重算覆盖）或把 truncation 显式降级为待核实并提示。

## 修法

serializeBoundedCanvasMeta 不再无条件 slice 到 8 条：按 8 KiB 预算先裁 evidence（verified 排前，先保已证实）再裁 unknowns；裁掉经济未知时把保留的 unknown 标 impactsEconomics:true，保住反自欺语义。9 条 unknowns / 9 条 evidence 的合法输入现在原样保留，hydrate 后 verdict/confidence 与 host 一致。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-canvas-unknown-truncation-flip.ts](../../../tests/repro/BUG-094/repro-canvas-unknown-truncation-flip.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-canvas-core.ts",
    "tests/engine/deal-economics.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-094' tests/engine/deal-economics.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: hydration must keep 待核实 for the truncated unknowns (能接 !== 待核实)"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-094' tests/engine/deal-economics.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics.contract.test.ts"
  }
}
```
