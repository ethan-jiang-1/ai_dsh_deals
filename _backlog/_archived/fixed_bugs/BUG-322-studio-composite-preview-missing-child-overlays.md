---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-322：规程工作室 composite 对照试算漏传 blueprintById，忽略子单型 Layer 1 定制（预览≠落地）

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane G（RE-51 双投影 × 多 Runner）：同一份 trade-epc Layer1 costAdjuster 分别喂 studio 预览 evaluateDealWithBlueprint(trialDeal,bpRec,{}) 与真实工具路径，比较净利润

## 症状

后台「审单规程工作室」的实时对照试算在 composite 上忽略子单型的 Layer 1 定制：`archetype-hub-view.ts:389-406` 调 `evaluateDealWithBlueprint(trialDeal, bpRec, {})`，没有传 `blueprintById`，而真实 `deals_analyze_deal` / `workflow-gate-core` 路径会传（`tools/tooling.ts:1078-1084`）。给 `trade-epc` 加一个 Layer 1 costAdjuster 后，composite 的预览净利润 34,933,663 分，真实工具 32,933,663 分（差 2,000,000 分）。老板据此试算会看到错误结论（预览 ≠ 落地）。

## 分诊与授权

- 严重级：P1 — V7.2 后台工作室的核心「实时 BigInt 对照预览」（V7.2 Note:21、ARCHITECTURE.md:161）在 composite + 子单型 Layer 1 定制时给出与真实 `evaluateDealWithBlueprint` 不同数值；不写账本，故非 P0。
- 表面 / 边界：`client/archetype-hub-view.ts` 的 studio 试算 × engine composite 叠加 / ② 行为（双投影：预览 vs 真实工具）
- DSH 不变量：同一事实单一 owner、同源；预览必须等于落地
- 触及面：none（本轮只报不修）
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-g/probe-composite-custom.ts`
边界：`archetype-hub-view.ts:389-406`（未传 `blueprintById`）；真实路径 `tools/tooling.ts:1078-1084`、`tools/workflow-runner.ts:1015`、`engine/workflow-gate-core.ts:1891`；`declarative-eval.ts:742-760`（只有 `blueprint.id==='composite' && blueprintById` 才构造 childOverlays）— 实际输出：

```text
trade slug 02-trade-epc composite slug 06a-composite
trade costAdjusters 1 composite costAdjusters 0
composite preview 不能接 34933663 tool 不能接 32933663
sub has tradeEpc? true
```

对照：`node /tmp/bughunt-r5/lane-g/probe-preview-vs-tool.ts` 在未定制时两者相同，证明差异只在子单型定制后出现。
期望：工作室预览的 `baseEval`/`customEval` 与真实 `evaluateDealWithBlueprint(..., {blueprintById})` 同值（应显示 32933663），并体现子单型 Layer 1 costAdjusters。

## 根因（假设 → 已证）

client 预览调用只传 `(trialDeal, bpRec, {})`，没有传 `blueprintById`，也没有做 `hydrateCompositeSubPackageThresholds`；引擎 `extractBlueprintOverlay` 仅在 `blueprint.id==='composite' && blueprintById` 时构造 `childOverlays`，真实工具路径有传。

## 牵出的失败类

多 Runner 同事实但漏传上下文（preview path missing blueprintById）｜处置：本轮仅建卡。

## 修法

archetype-hub-view 预览构造 previewBlueprintById（全部 projection item → toEvalBlueprintRecord）并传入 evaluateDealWithBlueprint(..., { blueprintById })（baseEval 与 customEval 两处）→ composite 子单型 Layer1 子 overlay 生效。

## 修复判据

临时 dataDir 加 trade-epc Layer1 costAdjuster 后，studio 预览净利 = 真实 evaluateDealWithBlueprint(..., {blueprintById}) 的 formatCentsBig 值，不再显示旧值。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-d1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch D1（首轮 3 P1 → 修 → 复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "tests/client/archetype-studio.client.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-322' tests/client/archetype-studio.client.test.ts",
    "exit": 1,
    "output": "BUG-322 新回归断言在 cc44c22 基线 worktree 复跑失败（红；8 个新测试全红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-322' tests/client/archetype-studio.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/archetype-studio.client.test.ts"
  },
  "mistakeClass": "composite-preview-missing-blueprint-map",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "client React 状态/可见性与 DSH 运行时字段契约；无编译期类型或集中门禁可直接捕获"
}
```
