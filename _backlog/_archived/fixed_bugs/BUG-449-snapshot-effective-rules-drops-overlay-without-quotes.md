---
status: 已修
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-449：buildHomeSnapshot 在缺失或空 报价单.csv 时从 effectiveRules.quote 丢失 Layer-1 01-fixed-delivery 阈值叠加

> 严重级别：P2｜发现：2026-12-26｜状态：已修

去向：none — 消除绕道回抄样本的影子路径，直接读取已加载 `archetypes` 真源。

## 抓法

读 home.ts:313-322 后在无报价单目录下写入 01 阈值叠加复现

## 症状

在只有 `销售/商机表.csv`（没有 `报价/报价单.csv` 或无有效报价行）但配置了 `定制叠加/archetypes/01-fixed-delivery/economics.override.json`（如 `floorMarginBps: 1600, targetMarginBps: 2400`）时，`snapshot.archetypes` 显示 `1600 / 2400`，但 `snapshot.effectiveRules.quote` 仍停留在 `1200 / 1800`，导致依赖它的 V8 粗算估算沙盒使用过时底线。

## 复现

1. 临时目录仅写 `销售/商机表.csv` 与 `定制叠加/archetypes/01-fixed-delivery/economics.override.json`（`floorMarginBps: 1600, targetMarginBps: 2400`）。
2. 调用 `buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })`。
3. 实测输出：`effectiveRules.quote.floorMarginBps=1200, archetypes.floorMarginBps=1600`。

## 根因定位

`packages/dsh-deals-butler/src/engine/home.ts:313-322` 仅从 `quotes.quotes[0]?.quoteRules` 拷贝叠加阈值，未直接读取同一 `Promise.all` 中已经加载好的 `archetypes.blueprints.find(b => b.id === 'fixed-delivery')?.thresholds`。

## 根因

同上（已证）。

## 修法

在 `home.ts` 改为直接从 `archetypes.blueprints.find(b => b.id === 'fixed-delivery')?.thresholds` 提取 5 项安全整数 `QuoteRules` 键并经不可变拷贝合并入 `effectiveRules.quote`，不再依赖报价单样本存在。

授权：用户 2026-12-26 /goal 授权（Wave 1 W1-C）

## 预期合同

无论 `报价单.csv` 是否存在，`snapshot.effectiveRules.quote` 应与 `snapshot.archetypes` 中的 `01-fixed-delivery` 有效阈值保持一致。

## 牵出的失败类

mistakeClass: v8-cross-module-seam-drift

`home.ts` 绕道从第一条报价样本回抄配置，而非直接读取已加载的原型真源，导致空表/无报价场景口径分裂（系已归档 `BUG-380` 修复仅覆盖有报价样本路径后的残余复发）。

## 证据面与未验证边界

- 已证：`buildHomeSnapshot` 引擎定向脚本复现。
- 未证：未在浏览器内截图验证无报价表时的估算沙盒底线数字。

## 修复判据

1. 上述复现中 `effectiveRules.quote.floorMarginBps === 1600` 且 `targetMarginBps === 2400`。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-C/2026-12-26/Round 1（缺失/空表/坏行 CSV 及 Layer 1/2 叠加与下游隔离全通，0 P0/P1）

- 变更：`home.ts` 直接从已加载 `archetypes` 真源回填 `effectiveRules.quote`。
- 未验证边界：浏览器无报价表估算沙盒底线截图未跑。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/home.ts",
    "tests/engine/home.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/archetype-override-store.contract.test.ts tests/engine/session-matter.contract.test.ts tests/engine/home.test.ts",
    "exit": 1,
    "output": "BUG-449: 1200 !== 1600"
  },
  "green": {
    "command": "node --test tests/engine/archetype-override-store.contract.test.ts tests/engine/session-matter.contract.test.ts tests/engine/home.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/home.test.ts"
  },
  "mistakeClass": "v8-cross-module-seam-drift",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设可通过 quotes.quotes[0].quoteRules 回填首页 effectiveRules.quote，实测无报价行时丢失 Layer-1 01-fixed-delivery 阈值，已改为直接消费已加载 archetypes 真源。"
}
```
