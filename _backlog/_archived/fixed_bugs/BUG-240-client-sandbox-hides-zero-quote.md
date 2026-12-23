---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-240：合法 0 元 / 0 人天报价在客户端沙盒里整块消失（normalizeQuoteCalcInput 用 isPosInt）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L8 跨出口边界：quote.ts 允许 quoteAmount=0、personDaysHundredths=0（BUG-150），但客户端 normalizeQuoteCalcInput 用 isPosInt 判非法 → 沙盒整块不渲染

## 症状

quote.ts:70,73 允许 quoteAmount=0、personDaysHundredths=0（BUG-150 已确认 0 元合法）。但客户端 normalizeQuoteCalcInput 用 isPosInt 把这两个判成非法 → sandbox-view.ts:253 返回 null，QuoteSandboxPanel 连 base 都不渲染，sessionAction（带入会话）也没了。复现中 BJ-NOPD verdict 能接 margin 10000 inputs.quoteAmountCents 10000000 personDays 0 → normalizeQuoteCalcInput -> null、computeSandboxPresets -> 0；BJ-ZERO 同理。

## 分诊与授权

- 严重级：P2 — 合法 0 值报价在客户端的沙盒面板整块消失（首页/会话侧仍能算）。
- 表面 / 边界：client cockpit-seams / sandbox-view / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l8/sandbox-zero.ts：

  quote BJ-NOPD verdict 能接 margin 10000 quoteAmountCents 10000000 personDays 0
  normalizeQuoteCalcInput -> null (sandbox hidden)
  computeSandboxPresets -> 0

期望：合法 0 值仍能进沙盒（或至少不整块消失）。

## 根因（假设 → 已证）

cockpit-seams.ts:209 的 isPosInt 判定；sandbox-view.ts:188-190,253 的返回 null。BUG-150 只修 engine fixed-delivery 的 0 元。

## 牵出的失败类

合法 0 值被客户端判非法第 2 次｜BUG-150 邻接｜处置：待用户决定修复。


## 修法

normalizeQuoteCalcInput 对 quoteAmountCents 与 personDaysHundredths 改用 isNonNegInt，与 quote.ts/BUG-150 合法域一致。

## 修复判据

合法 0 元报价与 0 人天报价不再返回 null。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-240

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-240\"",
    "exit": 1,
    "output": "BUG-240 RED: normalizeQuoteCalcInput rejects legal 0 quote/personDays"
  },
  "green": {
    "command": "node --test tests/client/session-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-state-guards.client.test.ts"
  }
}
```
