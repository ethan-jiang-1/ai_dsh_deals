---
status: 已修
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-441：previewPastedQuote 忽略 blueprintOverlay，导致会话预检毛利与 deals_quote 及沙盒偏离 10%

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 收口 `session-matter-core.ts` 单一叠加透传入口，恢复与 `DATA-CONTRACT.md` 同口径要求。

## 抓法

读 session-matter-core.ts 后在临时目录写入 10% costAdjuster 覆盖并对比 snapshot 与 previewPastedQuote

## 症状

当企业在 `定制叠加/archetypes/01-fixed-delivery/economics.override.json` 中配置了成本调节项（`costAdjusters`）、自定义条款或禁用条款时，`snapshot.quotes.quotes[0]`（及 `deals_quote` / 报价沙盒）按叠加后口径计算，而会话内「粘贴报价即算」预检函数 `previewPastedQuote` 完全忽略 `blueprintOverlay`，展示虚高毛利率。

## 复现

1. 复制演示数据目录，写入 `定制叠加/archetypes/01-fixed-delivery/economics.override.json`，添加 10% `cost` 调节项（`basis: 'revExVat', rateBps: 1000, enabled: true`）。
2. 调用 `buildHomeSnapshot` 获取 `BJ-2026-1201`（`hasOverlay=true`），再调用 `previewPastedQuote('质保 2 年', snap, q.quoteId)`。
3. 实测输出：`snapshotTrueMarginBps=-114 (不能接)`，而 `previewBaseMarginBps=886 (不能接)`（虚高整整 **10.00%**！）。

## 根因定位

`packages/dsh-deals-butler/src/engine/session-matter-core.ts:461-495` 中三处调用 `evaluateSingleQuote(..., rules)`（约第 469、477、492 行）均漏传第 3 个参数 `q.blueprintOverlay`。

## 根因

同上（已证）。

## 修法

在 `session-matter-core.ts` 抽取单一强类型封装 `evaluateSnapshotQuote(quote, input, rules)` 统一透传 `quote.blueprintOverlay`，替换 `previewPastedQuote` 内全部 3 处裸调用（base/sim/stress），消除影子默认口径。

授权：用户 2026-12-26 /goal 授权（Wave 1 W1-C）

## 预期合同

严格遵守 `DATA-CONTRACT.md` 单一口径要求：同一张报价在首页、沙盒、`deals_quote` 与会话粘贴预检中的基准毛利与结论必须完全一致。

## 牵出的失败类

mistakeClass: override-layer-precedence-loss

`blueprintOverlay` 叠加参数未在所有 `evaluateSingleQuote` 调用点透传，形成影子默认算账口径。

## 证据面与未验证边界

- 已证：`buildHomeSnapshot` + `previewPastedQuote` 引擎实测复现。
- 未证：真实浏览器会话内粘贴框端到端截图。

## 修复判据

1. `previewPastedQuote` 全部 `evaluateSingleQuote` 调用透传 `q.blueprintOverlay`，上述复现中 `previewBaseMarginBps === snapshotTrueMarginBps === -114`。
2. 增加回归单测覆盖 `costAdjusters` 与自定义条款叠加。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-C/2026-12-26/Round 1（`costAdjusters` / `customClauses` / `disabledClauseIds` / `stressLow` 均与 `buildHomeSnapshot` 精确相等，0 P0/P1）

- 变更：`session-matter-core.ts` 新增 `evaluateSnapshotQuote` 统一透传 `quote.blueprintOverlay`。
- 未验证边界：真实浏览器会话内粘贴框端到端截图未跑。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "tests/engine/session-matter.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/archetype-override-store.contract.test.ts tests/engine/session-matter.contract.test.ts tests/engine/home.test.ts",
    "exit": 1,
    "output": "BUG-441: 886 !== -114"
  },
  "green": {
    "command": "node --test tests/engine/archetype-override-store.contract.test.ts tests/engine/session-matter.contract.test.ts tests/engine/home.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/session-matter.contract.test.ts"
  },
  "mistakeClass": "override-layer-precedence-loss",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 previewPastedQuote 可裸调 evaluateSingleQuote(input, rules) 复现首页结论，实测遗漏 blueprintOverlay 导致虚高 10%，已收口为单一 evaluateSnapshotQuote 封装强制透传叠加参数。"
}
```
