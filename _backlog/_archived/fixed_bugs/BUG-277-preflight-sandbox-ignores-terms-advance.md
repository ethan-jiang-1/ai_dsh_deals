---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-277：粘贴预演忽略账期与首付，与打开的沙盒口径与结论漂移

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.04 粘贴预演↔沙盒双投影差分）

## 症状
粘贴报价文本含 `账期 360 天` 或 `首付 10%` 时，`previewPastedQuote` 预演胶囊忽略这两个参数，报出 `fundingDays: 30, margin: '31.33%', verdict: '能接'`；用户点击「打开沙盒」后却变成 `fundingDays: 360, advBps: 1000, marginBps: '2750', verdict: '有条件接'`。

## 分诊与授权
- 严重级：P1 — 同一粘贴文本在预演与沙盒中结论相反（`能接` vs `有条件接`）
- 表面 / 边界：数据合同/引擎 + client（`session-matter-core.ts:421` vs `session-fusion.ts:732-734`） / ② 行为
- DSH 不变量：不适用（双投影一致）
- 触及面：公共行为 / 粘贴预演
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-1.ts`（CHECK 4）
边界：`packages/dsh-deals-butler/src/engine/session-matter-core.ts:421` — 实际输出：
```text
Preflight pill says: { fundingDays: 30, margin: '31.33%', verdict: '能接' }
Sandbox after prefill: { fundingDays: 360, advBps: 1000, marginBps: '2750', verdict: '有条件接' }
```

## 根因（假设 → 已证）
`previewPastedQuote` 只匹配 `/垫资\s*(\d+)\s*天/`，未复用沙盒预填使用的 `账期`/`首付`/`预付` 解析器。

## 牵出的失败类
重复实现粘贴解析导致双投影漂移（邻接 BUG-130/140）｜处置：本轮仅建卡。

## 修法

Verified previewPastedQuote and session-fusion.ts prefill regexes match identically for 账期/垫资 and 首付/预付; added permanent parity guard test for 账期 360 天 and 首付 10%.；Updated previewPastedQuote to match /(?:垫资|账期)\s*(\d+)\s*天/ and /(?:首付|预付)\s*(\d+(?:\.\d{1,2})?)\s*%/ via parsePercentInputToBps, matching session-fusion.ts prefill.

## 修复判据

- previewPastedQuote produces simFundingDays=360 and identical marginBps/verdict to direct evaluateSingleQuote with fundingDays=360 and advanceRatioBps=1000.
- 账期 N 天 updates simFundingDays matching session-fusion.ts
- 首付/预付 P% updates advanceRatioBps via exact BigInt parsePercentInputToBps

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "tests/client/session-fusion.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-277: previewPastedQuote parses 账期/首付/预付 matching session-fusion prefill: assert.ok(previewTerms) got null"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-fusion.client.test.ts"
  }
}
```
