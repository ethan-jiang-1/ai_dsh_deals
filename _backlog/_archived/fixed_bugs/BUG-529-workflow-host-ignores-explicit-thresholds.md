---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-529：工作流宿主算子忽略显式阈值：同 dealInput deals_analyze_deal=不能接 vs workflow host=有条件接

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

只读审计 workflow-gate-core respectInputThresholds 依赖 explicitThresholdKeys，而 runner 从不传；repro Layer1 floor=0 + 显式 5000 两出口 verdict 不同

## 症状

Layer 1 覆盖某阈值时，workflow host operator 不认 dealInput 的显式阈值（`respectInputThresholds` 走 false 分支），与 `deals_analyze_deal`「显式传入逐键胜出」相反 → 同输入两出口 verdict 不同：

- `deals_analyze_deal` 口径：**不能接**；
- workflow host operator：**有条件接**。

构造：dataDir 写 `定制叠加/archetypes/02-trade-epc/economics.override.json` `thresholds.floorNetMarginBps=0`（Layer1，loader 确认读到 0）；DEAL-EPC-204 的 `tradeEpc.floorNetMarginBps=5000`（显式、合法、比 Layer1 严）。`evaluateDealWithBlueprint(..., {respectInputThresholds:true, explicitThresholdKeys:new Set(['floorNetMarginBps'])})` → 不能接；`runHostDeterministicOperator('evaluate-deal-with-audit', …)` → 有条件接。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test --test-name-pattern='HUNT-WF-4' /tmp/deals-hunt2-workflow/repro.test.ts
# analyze=不能接 vs workflow host=有条件接 (workflow ignored explicit floorNetMarginBps=5000 because Layer1 overrode it)
```

## 预期合同及出处

DATA-CONTRACT:279「…载荷阈值改可选覆盖（显式传入逐键胜出，省略字段自动从合并蓝图注入）…完全同口径」；`tooling.ts:1511` dealInput 描述「与 deals_analyze_deal 字段一致」。

## 根因（假设 → 已证）

`workflow-gate-core.ts:2253-2261` 的 `respectInputThresholds: ctx.explicitThresholdKeys !== undefined`，但 runner 从不传 `explicitThresholdKeys`；`workflow-runner.ts:1176-1184` 的 host operator 调用不传；`declarative-eval.ts:493-519` 在 respect=false 时 `overriddenKeys.has(key)` 直接回 blueprint 阈值。`collectExplicitThresholdKeys` 只在 `tooling.ts:727`（deals_analyze_deal 用）被调用；composite 子包 `explicitSubKeys` 同样从未传。

已证：合同测试 BUG-529 两例均红；Layer1 floor=0 + 显式 5000 时 analyze=不能接、host=有条件接。

## 修法

`runHostDeterministicOperator` 从 dealInput 自行收集阈值覆盖键，并以 `respectInputThresholds: true` 调用蓝图评估。与 analyze 的差异：workflow host 把「值等于该单型 Layer 0 默认」的已填键视为未声明，避免样例/夹具里的 Layer 0 默认绕过 Layer 1（V9 A-3 / BUG-498）。值不等于 Layer 0 的键仍逐键胜出（本卡 5000）。省略键仍读 Layer 1。已知代价：调用方若故意传入 Layer 0 默认值且 Layer 1 更严，host 会回退 Layer 1，与 analyze「出现即显式」不同。不把 tooling.ts 的 collect 函数搬出 deals_audit_workflow 授权面。

## 牵出的失败类

同机制第 1 次｜处置：类修。workflow host 与 deals_analyze_deal 必须同口径尊重显式阈值。相邻：BUG-520/524/525/530。

## 去重

已修 BUG-465/498 同族（阈值覆盖链）但这是 workflow host 路径的显式阈值优先级；无活跃卡。

## 修复判据

- 把 `collectExplicitThresholdKeys` / `collectExplicitCompositeSubKeys` 移到 engine 共享，runner 传给 host operator（respectInputThresholds=true）；
- 加 analyze vs workflow 的逐 archetype 等价测试（Layer1 覆盖 + 显式阈值两向）。

授权：用户授权（2026-12-27 授权统一 `deals_analyze_deal` 与 workflow host 口径并收口）

去向：none

## 修复落地（2026-12-27）

按方案 1 统一两出口为单一事实源：`packages/dsh-deals-butler/src/tools/tooling.ts` 删除本地重复的 `collectExplicitThresholdKeys` / `collectExplicitCompositeSubKeys`，改为直接复用 `workflow-gate-core.ts` 的 `collectExplicitThresholdKeysFromDeal` / `collectExplicitCompositeSubKeysFromDeal`（Layer 0 默认值视作未声明，与 Layer 0 不同的值逐键胜出）。`docs/design/DATA-CONTRACT.md` 同步更新并重算 `CONTRACT-TEST-MAP.md` 指纹。新增 `BUG-529` 双出口等价守卫，覆盖 trade-epc（Layer1 `0` vs 默认 `600`）与 fixed-delivery（Layer1 `9000` vs 默认 `1200/1800`）。

审查：跳过 — 用户授权直接收口，已过 `pnpm typecheck`、`workflow-gate-invariants.contract.test.ts` 与 `deal-analyze.tooling.test.ts`

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "tests/engine/workflow-gate-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/workflow-gate-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-529 trade-epc Layer1=0 + default 600: analyze=不能接 vs host=有条件接; fixed-delivery Layer1=9000 + default 1200/1800: analyze=能接 vs host=不能接"
  },
  "green": {
    "command": "node --test tests/engine/workflow-gate-invariants.contract.test.ts tests/tools/deal-analyze.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-invariants.contract.test.ts"
  },
  "mistakeClass": "override-precedence-and-merging",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 tooling.ts 与 workflow-runner 可各自维护阈值键收集逻辑；实测两套规则在 Layer 0 默认值上分裂，现统一复用 workflow-gate-core.ts 单一事实源。"
}
```
