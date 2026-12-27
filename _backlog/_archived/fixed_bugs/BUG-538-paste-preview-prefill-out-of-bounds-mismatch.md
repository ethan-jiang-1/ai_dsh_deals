---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-538：Paste-to-Anchor 预演与预填不同源：超界质保 101 年被 clamp 成 100 出结论，沙盒拿 101 报错

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

只读审计 session-matter-core.ts:510-528 clamp 与 session-fusion prefill 原始字符串；repro 预演 100 年 verdict vs sandbox parseStrictInt 拒 101

## 症状

Paste-to-Anchor 预演与预填不同源：预演把超界条款静默 clamp 后仍出结论，沙盒拿到原始超界字符串直接报错：

- `质保 101 年` → preview `simWarrantyYears=100, verdict=不能接`；点「打开沙盒」后 `draft.warrantyYears='101'` 被 `parseStrictInt(…,100)` 拒绝（须在 0–100 之间）。
- `100000000 万` → preview `simAmountLabel=100,000,000 万, verdict=有条件接`；`parseWanInputToCents('100000000')` 报「含税报价须在 0–1,000,000 万元之间」。

同一粘贴文本，预演显示的结论不能兑现。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test /tmp/deals-hunt2-session/repro.test.ts
# [D] 质保 101 年 -> preview simWarrantyYears= 100 verdict= 不能接
# [D] 100000000 万 -> preview simAmountLabel= 100,000,000 万 verdict= 有条件接
# [D] sandbox would receive draft.warrantyYears = "101" which parseStrictInt(…,100) rejects
# ✔ D: preview shows a verdict for out-of-bounds pasted terms that Paste-to-Sandbox cannot reproduce
```

## 预期合同及出处

已修 BUG-140 卡「负控/邻接：超界时按 quote-core 的范围报错/截断，不静默改；合法域内值不再被压」；`tests/engine/session-matter.contract.test.ts:60`「previewPastedQuote delegates directly to quote-core.ts with exact BigInt parity」。预演与沙盒落点必须同一 parse 结果。

## 根因定位

`session-matter-core.ts:510-528` 用 `Math.min(SANDBOX_INPUT_BOUNDS.warrantyYearsMax, …)` 等 clamp（amount 完全没校验上限）；`session-fusion.ts:833-842` 把 `warMatch[1]` / `fundMatch[1]` 原始字符串写进 prefill；`sandbox-view.ts:256-259` 用 `parseStrictInt`、`parseWanInputToCents` 严格拒超界。preview 与 prefill 各自从同一 regex 文本重新解析。

## 根因

预演用静默 clamp 把超界质保/垫资压进合法域后仍出结论，金额只走 `parseWanToCents`（不检查 1,000,000 万上限）；首付解析失败时回退到原报价比例。预填则把原始捕获串交给沙盒的严格 parser。两条路径各自 regex，同一粘贴文本得到不同合法性。

## 修法

抽出与沙盒同源的 `parsePastedQuoteTerms`：金额走 `parseWanInputToCents`，质保/垫资走 `parseStrictInt` 加 `SANDBOX_INPUT_BOUNDS`，首付走 `parsePercentInputToBps`。任一粘贴字段超界或非法时 `previewPastedQuote` 返回 null，不再 clamp、不再回退。Paste-to-Sandbox 预填使用同一 parse 结果；预演为 null 时不展示打开沙盒按钮。合法上界（质保 100 年）仍可预演。同步更新 BUG-140 测试：超界从「截断后出结论」改为「拒绝预演」。

## 牵出的失败类

同机制第 1 次｜处置：类修。失败类是「预演与沙盒对同一粘贴条款使用不同合法域」。邻接变体：质保 101 年、垫资 36501 天、首付 150%、金额 >1,000,000 万。已修 BUG-140 修的是合法域被硬编码截断；本卡补上超界不静默改。

授权：自授权（P1/P2 修理型）；只改 preview/prefill 解析与专属测试，不改公开 schema 或共享索引。

## 去重

已修 BUG-140 修的是「合法域（≤100/36500）被硬编码 20/3650 截断」；本条是超界→预演/预填不同源（BUG-140 验收里也没做的残留）；无活跃卡。

## 修复判据

- 对 `质保 101 年 / 垫资 36501 天 / 首付 150% / 金额 >1,000,000 万` 断言 preview 要么 null/拒绝，要么其 simXxx 与「写入 prefill 后沙盒 validation 的 patch」逐值相等；
- preview 与 prefill 共享同一 parse 结果对象，而不是各自 regex 捕获。

## 修复落地（2026-12-27）

审查：通过 — review-session538, 2026-12-27, BUG-537/538 interrogate；lead 复跑 invariants 4/4、adjacent 32/32、fusion+isolation 11/11 退出 0。

`parsePastedQuoteTerms` 用沙盒同一套 parser 与 `SANDBOX_INPUT_BOUNDS`。任一粘贴字段超界时 `previewPastedQuote` 返回 null。Paste-to-Sandbox 预填改用同一 parse 结果。合法上界质保 100 年仍可预演并预填 `100`。BUG-140 超界断言改为拒绝预演。

红：`node --test tests/engine/session-matter-invariants.contract.test.ts` 修前退出 1；`质保 101 年` 预演出「不能接」，预填 `warrantyYears=101` 被沙盒 parser 拒绝。

绿：同一命令修复后退出 0。邻接 `session-matter.contract.test.ts` / `analysis-edge.contract.test.ts` / `session-fusion.client.test.ts` 联跑通过。已重建 `lib/client/index.js`。

未验证：真实 DSH 页面、`pnpm probe:page`、全仓 `pnpm check` / `pnpm test`、业务验收。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "tests/engine/session-matter-invariants.contract.test.ts",
    "tests/engine/analysis-edge.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/session-matter-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-538 质保 101 年 preview showed 不能接 while sandbox parser rejected prefill warrantyYears=101"
  },
  "green": {
    "command": "node --test tests/engine/session-matter-invariants.contract.test.ts tests/engine/session-matter.contract.test.ts tests/engine/analysis-edge.contract.test.ts tests/client/session-fusion.client.test.ts",
    "exit": 0,
    "output": "BUG-538 pass; legal 质保 100 年 still previewable and prefilled as 100"
  },
  "guard": { "path": "tests/engine/session-matter-invariants.contract.test.ts" },
  "mistakeClass": "dict-prototype-and-input-validation",
  "leverageLayer": "L1",
  "premiseFalsified": "预演 clamp 到合法域后仍可出结论；同一粘贴的沙盒预填拿到原始超界字符串并被严格 parser 拒绝。"
}
```
