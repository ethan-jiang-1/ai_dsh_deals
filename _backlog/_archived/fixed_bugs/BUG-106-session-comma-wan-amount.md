---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-106：粘贴文本里的千分位金额（1,250 万）被正则截成逗号后的 250 万，Paste-to-Anchor 预演给出错误金额与结论

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 边界/属性：对 previewPastedQuote 的金额抽取做千分位边界输入，比对同 quote 的 quote-core 算账同源；正则只从 `(?:^|[^\d.-])` 起匹配，吞掉逗号后的尾数。

## 症状

文本「客户预算 1,250 万，质保 3 年、垫资 150 天」→ previewPastedQuote 的 wanMatch 匹配到逗号后的 `250`，simAmountLabel=`250 万`（应为 `1,250 万`）、simMarginBps=−20569 / simVerdict=不能接（正确 1250 万是另一结论）。`repro-comma-wan.ts` 实测：`simAmountLabel: 250 万`、`simMarginBps: -20569 simVerdict: 不能接`、`expected amount: 1,250万 / cents 1250000000`。

## 分诊与授权

- 严重级：P1 — Paste-to-Anchor 的报价预演拿错金额、给错 verdict，用户会把 1250 万当 250 万。
- 表面 / 边界：engine session-matter-core / ② 行为（previewPastedQuote 直接调用）
- DSH 不变量：同一事实单一 owner（预演与 quote-core 同源）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-106/repro-comma-wan.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/ARCHITECTURE.md:163（parseWanToCents / previewPastedQuote 是活动汇总同源 owner）；notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md §2「复用 quote-core.ts BigInt 算账实现 … previewPastedQuote」。

代码：packages/dsh-deals-butler/src/engine/session-matter-core.ts:412（regex `(?:^|[^\d.-])(\d+(?:\.\d{1,6})?)\s*万`）、:419-420,453。

## 根因（假设 → 待证）

金额抽取 regex 未支持千分位逗号（也未锚定独立数字边界），让 `1,250` 的 `250` 从逗号后起匹配。修法：允许千分位（或先去掉逗号）并以完整数字 token 边界匹配。

## 修法

previewPastedQuote 的万金额正则允许千分位分组 (\d{1,3}(?:,\d{3})+|\d+)，前缀排除类加逗号（不再从逗号后起匹配尾数）；parseWanToCents 前把逗号去掉。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-comma-wan.ts](../../../tests/repro/BUG-106/repro-comma-wan.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "tests/engine/session-matter.contract.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-106/repro-comma-wan.ts",
    "exit": 1,
    "output": "BUG: comma-form amount parsed as tail after comma (simAmountLabel 250 万)"
  },
  "green": {
    "command": "node tests/repro/BUG-106/repro-comma-wan.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/session-matter.contract.test.ts"
  }
}
```
