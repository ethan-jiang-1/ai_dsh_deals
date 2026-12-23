---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-278：合法0元与不足100元报价在报价沙盒首开即脏且禁用带入会话

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane E（RE-51 Ch.04 沙盒边界与引擎准入差分）

## 症状
BUG-240 已使 `normalizeQuoteCalcInput` 接受合法 0 元报价，但 `QuoteSandboxPanel` 的 `parseWanInputToCents` 仍以 `quoteAmountYuanMin = 100` 拒绝 `0` 与 `0.005`（50 元），导致首开即显示错误横幅并禁用「带入会话」按钮。

## 分诊与授权
- 严重级：P1 — 引擎合法报价在沙盒无法正常打开或带入会话（BUG-058/240 残留）
- 表面 / 边界：引擎 + client（`quote-core.ts:117,286`、`sandbox-view.ts:198`） / ② 行为
- DSH 不变量：不适用（客户端↔引擎边界一致）
- 触及面：公共行为 / 报价沙盒
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-e/repro-1.ts`（CHECK 3）
边界：`packages/dsh-deals-butler/src/engine/quote-core.ts:117, 286` — 实际输出：
```text
normalizeQuoteCalcInput(zeroQuote) ok: true
parseWanInputToCents("0"): { ok: false, reason: '含税报价须在 0.01–1,000,000 万元之间' }
parseWanInputToCents("0.005") [50 yuan]: { ok: false, reason: '含税报价须在 0.01–1,000,000 万元之间' }
0-yuan quote dirty banner present: true | insertDraft disabled: true
```

## 根因（假设 → 已证）
`SANDBOX_INPUT_BOUNDS.quoteAmountYuanMin = 100` 未与引擎合法下界 `0` 对齐。

## 牵出的失败类
输入校验下界窄于引擎合法域（BUG-058/240 残留）｜处置：本轮仅建卡。

## 修法

Verified QuoteSandboxPanel opens legal 0-yuan and 50-yuan (0.005 wan) quotes cleanly with no dirty error banner and insertDraft enabled; added permanent guard test.；Set SANDBOX_INPUT_BOUNDS.quoteAmountYuanMin = 0 and quoteAmountWanMin = 0 so parseWanInputToCents('0') and parseWanInputToCents('0.005') succeed with error bounds message '0–1,000,000 万元'.

## 修复判据

- Both quoteAmountCents=0 and quoteAmountCents=5000 render without sandbox-dirty/error banner and without disabled attribute on sandbox-insert-draft-btn.
- SANDBOX_INPUT_BOUNDS.quoteAmountYuanMin === 0 and quoteAmountWanMin === 0
- parseWanInputToCents('0') returns { ok: true, value: 0 }
- parseWanInputToCents('0.005') returns { ok: true, value: 5000 }

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "tests/client/v2-brief-sandbox.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 1,
    "output": "input parsers reject invalid formats, 7-decimal wan, and use pure BigInt yuan parsing: actual { ok: false, reason: '含税报价须在 0.01–1,000,000 万元之间' } expected { ok: true, value: 0 }"
  },
  "green": {
    "command": "node --test tests/engine/deal-economics-invariants.contract.test.ts tests/engine/deal-economics-edge.contract.test.ts tests/engine/money.test.ts tests/engine/session-matter.contract.test.ts tests/engine/quote-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/v2-brief-sandbox.client.test.ts"
  }
}
```
