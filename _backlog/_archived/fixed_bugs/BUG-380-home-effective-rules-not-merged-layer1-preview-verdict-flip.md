---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-380：buildHomeSnapshot.effectiveRules 未合并 fixed-delivery Layer 1：粘贴预检 950 万显示有条件接，真实 quote 是不能接

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane J：写 Layer1 floor 2200/target 2800，buildHomeSnapshot 的 effectiveRules 仍 1200/1800；previewPastedQuote 950万 有条件接 vs evaluateSingleQuote(quote.quoteRules) 不能接

## 症状

`buildHomeSnapshot.effectiveRules` 未合并 01-fixed-delivery Layer 1：同一次快照里 `quotes[].quoteRules` 与 `archetypes.blueprints[fixed-delivery].thresholds` 是 Layer 1 后的 2200/2800，但 `snapshot.effectiveRules.quote` 仍是旧值 1200/1800；`previewPastedQuote`（`session-matter-core.ts:431,440`）读的是后者。实测：客户粘贴「压到 950 万」时，意图启动器卡片 `simMarginBps 1516 / simVerdict 有条件接`，而按实际生效阈值（quote.quoteRules）是「不能接」。违反 DATA-CONTRACT:268「`01-fixed-delivery` Layer 1 叠加同时作用于 … buildHomeSnapshot」。

## 分诊与授权

- 严重级：P1 — 常用的粘贴预检路径给出与真实 quote 相反的 verdict（有条件接 vs 不能接）。
- 表面 / 边界：`engine/home.ts` effectiveRules × `engine/quote.ts` quoteRules × `engine/session-matter-core.ts` previewPastedQuote / ② 行为
- DSH 不变量：同一事实同口径；Layer 1 阈值必须作用到首页与预检
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-j/probe-preview-layer1.ts`
边界：`home.ts:322`（`effectiveRules: loadedRules.rules` 只来自 规则.json+默认，未合并 fixed-delivery 蓝图）、`quote.ts:478-485,434-439`、`session-matter-core.ts:431,440`、`session-fusion.ts:725,787-792` — 实际输出：

```text
quote quoteRules floor/target: 2200 2800 verdict 不能接
snapshot effectiveRules floor/target: 1200 1800
snapshot.archetypes fixed thresholds floor: 2200
preview at 950万: { simMarginBps: 1516, simVerdict: '有条件接' }
actual with quote.quoteRules: 不能接 1516
```

期望：`snapshot.effectiveRules.quote` 与 `quotes[].quoteRules` / `archetypes` 的 Layer 1 阈值一致，preview 与 `evaluateSingleQuote(…, quote.quoteRules)` 同判。

## 根因（假设 → 已证）

`buildHomeSnapshot` 的 `effectiveRules` 用 `loadedRules.rules`；fixed-delivery 的 Layer 1 阈值只在 `runQuotes` 内部的另一份 `effectiveRules` 合并并写入 `quoteRules`。`previewPastedQuote` 读 snapshot.effectiveRules.quote（旧的）。

## 牵出的失败类

Layer 1 阈值只合到 quote 出口、未回写首页 effectiveRules（effectiveRules stale）｜处置：本轮仅建卡。

## 修法

buildHomeSnapshot 的 effectiveRules 合并 runQuotes 算出的 quoteRules（01-fixed-delivery Layer1 阈值）到 effectiveRules.quote；previewPastedQuote 从而读同源。

## 修复判据

Layer1 floor 2200/target 2800 → effectiveRules 与 quoteRules 相等且 2200；950 万 preview.simVerdict == evaluateSingleQuote(..., effectiveRules.quote).verdict。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-c1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch C1（三轮：首轮 4 P1+2 P2 → 修 → 复审 2 P1 → 修 → PASS；收尾修 1 P2 Intl trim）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/home.ts",
    "tests/engine/home.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-380' tests/engine/home.test.ts",
    "exit": 1,
    "output": "BUG-380 新回归断言在 76fbb79 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-380' tests/engine/home.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/home.test.ts"
  },
  "mistakeClass": "home-effective-rules-stale",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时数值/校验/分支行为断言；无编译期类型或集中门禁可直接捕获"
}
```
