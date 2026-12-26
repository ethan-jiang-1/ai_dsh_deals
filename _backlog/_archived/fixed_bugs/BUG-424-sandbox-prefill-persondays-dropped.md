---
status: 已修
severity: P1
opened: 2026-12-26
source: e2e
---

# BUG-424：V8 L1 抽屉「人天砍掉 1/6」顺口问点「套入沙盒」静默失效

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 恢复 `QuoteSandboxPrefill` 既有字段合并契约并补充缺失 `blueprintOverlay` 传递。

## 抓法

US-V8-02 真实页面 E2E（inline-ask-prefill-sandbox 步骤）与 QuoteSandboxPanel 单测复现

## 症状

在 V8.2 L1 单子抽屉（`DealBriefDrawer`）中打开正式报价单 `OPP-1101`（`BJ-2026-1201`，初始人天 `1200`），在「顺口问管家」点击预设筹码「人天砍掉 1/6」（生成估算结果 `1000` 人天），再点击「套入沙盒」后，`QuoteSandboxPanel` 的人天输入框仍停留在 `1200`，预填静默丢失且 `onPrefillConsumed()` 已将 `prefill` 清空。

## 分诊与授权

- 严重级：P1 — 顺口问预设→沙盒联动的两条预设筹码之一静默失效，老板可能误以为沙盒已按「砍掉 1/6 人天」重算毛利
- 表面 / 边界：client 面板 / ② 行为与真实页面交互
- DSH 不变量：fail-loud
- 触及面：none
- 授权：待分诊（本次只报不修）

## 复现

复现状态：稳定 — `pnpm e2e:run --scenario US-V8-02`（查看 `inline-ask-prefill-sandbox` 步骤报告）

边界：client 面板 — 独立运行 `node` 直接挂载 `QuoteSandboxPanel` 传入 `prefillParams: { quoteId: 'BJ-2026-1201', personDays: '1000' }` 后，`draft.personDays` 仍为 `'1200'`；真实页面 `US-V8-02` 同源复现。

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/client/deal-brief-drawer.ts` 的 `runInlinePreset` 构造 `prefill.personDays` 字段并传给 `QuoteSandboxPanel`；但 `packages/dsh-deals-butler/src/client/sandbox-view.ts` 的 `useEffect`（约第 207-215 行）仅合并了 `quoteWan` / `warrantyYears` / `fundingDays` / `advancePct`，漏读 `prefillParams.personDays` 并直接调用 `onPrefillConsumed()`。

## 根因

同上（已证）。

## 修法

在 `sandbox-view.ts` 导出共享字段表 `SANDBOX_PREFILL_FIELDS` 驱动 `QuoteSandboxPanel` 的 prefill 合并（含 `personDays`）；`deal-brief-drawer.ts` 同步传递 `personDays` 与 `formalQuote?.blueprintOverlay` 给 `evaluateQuoteSandbox`。

授权：用户 2026-12-26 /goal 授权（Wave 2 W2-A）

## 牵出的失败类
同机制第 1 次｜mistakeClass: sandbox-prefill-field-drop｜处置：建议类修（统一 `QuoteSandboxPrefill` 共享类型并用字段表驱动 `useEffect` 合并，禁止 `deal-brief-drawer.ts` 与 `sandbox-view.ts` 各自手抄字段集合）。

## 修复判据

1. `OPP-1101` 点击「人天砍掉 1/6」→「套入沙盒」后，沙盒 `[data-sandbox-field="personDays"]` 变为 `'1000'`，毛利实时重算且与顺口问回复一致；
2. 既有「首付提到 35%、账期压到 90 天」预填仍为 `35` / `90`；
3. 补单测与 `US-V8-02` 真实页面回归守卫。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W2-A/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：在 `sandbox-view.ts` 导出共享字段表 `SANDBOX_PREFILL_FIELDS` 驱动 `QuoteSandboxPanel` 的 prefill 合并（含 `personDays`）；`deal-brief-drawer.ts` 同步传递 `personDays` 与 `formalQuote?.blueprintOverlay` 给 `evaluateQuoteSandbox`。
- 未验证边界：真实远端 LLM 多轮改价建议未验证；隔离浏览器 US-V8-02 已实跑 PASS。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 1,
    "output": "SANDBOX_PREFILL_FIELDS undefined; inline preset returned 13.31% instead of 8.31% (blueprintOverlay dropped)"
  },
  "green": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-v8-modal-and-board.client.test.ts"
  },
  "mistakeClass": "sandbox-prefill-field-drop",
  "leverageLayer": "L1"
}
```
