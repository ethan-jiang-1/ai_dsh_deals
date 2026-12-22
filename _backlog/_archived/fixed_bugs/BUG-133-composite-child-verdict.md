---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-133：composite 顶层忽略锁约子包的 verdict 与 must-negotiate 条款：子包不能接仍判 能接、漏「范围边界」

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 跨出口/合同：构造锁约 recurring-saas 子包（payback 超红线）的 composite，对比 childEval.verdict 与 composite.verdict / clauses。

## 症状

`evaluateDealEconomics` 的 composite 顶层只按聚合 margin + 子包「待核实」判 verdict：锁约 recurring-saas 子包的 payback=143 十分之一月 > maxPaybackMonthsTenths=120，子包 verdict='不能接'；锁约 fixed-delivery 子包 scopeDefined=false 的子包 verdict='有条件接'。composite 顶层仍返回 verdict='能接'（margin 6076 bps），subPackages 里却是不能接/有条件接；顶层 clauses 只有 composite.slaBoundary，`mustNegotiateText` 里没有「范围边界」等子包必谈条款。

## 分诊与授权

- 严重级：P1 — 锁约子包明确不能接（回本超红线）仍给出 能接；子包必谈条款从 mustNegotiateText 消失，是错误商业结论 + 判断面假绿。
- 表面 / 边界：engine（deal-economics-core.ts evalComposite）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-economics/repro-composite-child-verdict.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:260「`composite` 递归调用 #1–#5 子包算子，凡含未合同锁约子包，判定与核心毛利强制按「实锁保证口径」守门消除交叉补贴跳变」；:249「`mustNegotiateText` … 应包括全部项」。

代码：`deal-economics-core.ts:1519-1556` 只把 `childEval.verdict === '待核实'` 当 `hasUncertainChild`；`1577-1589` 只用 margin 判 verdict；`1610-1617` 的 clauses 只有 composite.*；`childEval.clauses` 与 不能接/有条件接 verdict 从未参与。

## 根因（假设 → 已证）

已证 — 子包 verdict 与 clauses 未传入顶层（除 待核实 外的状态被丢弃）。repro 输出：顶层 verdict=能接 而 saas 子包 verdict=不能接。

## 修法

composite 汇总锁约子包的 verdict（不能接/有条件接不再被整体「能接」吞掉），并把子包 must-negotiate clauses 去重并入顶层 clauses。

## 牵出的失败类

同「composite 递归聚合丢掉子包判定/条款」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（锁约子包 verdict 不能接 → 顶层不得 能接；子包条款进入顶层 mustNegotiateText）；修前 exit 1。
- 负控/邻接：全包正常时已有 verdict 不回归；unlocked 子包的「实锁保证口径」不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-composite-child-verdict.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-composite-child-verdict.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
