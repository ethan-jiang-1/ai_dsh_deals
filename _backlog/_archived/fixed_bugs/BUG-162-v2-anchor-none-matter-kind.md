---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-162：schemaVersion 2 deal-canvas 的 anchorType=none（默认）折叠成 matterKind=quote：无锚定通用单据分析在侧栏显示「报价」字标

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 状态折叠：anchorType=none 的 canvas event 走 session-matter-core fold 看 matterKind。

## 症状

schemaVersion 2 deal-canvas 的 anchorType='none'（deals_analyze_deal 默认）被折成 matterKind='quote'：无锚定的通用单据分析在侧栏显示「报价」字标。

## 分诊与授权

- 严重级：P2 — 语义标签错（matterKind 仅锚定和 kind 的反推）——同 BUG-121 的残余默认路径。
- 表面 / 边界：client/engine（session-matter-core.ts fold）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-analysis/repro-v2-anchor-none-matter-kind.ts`（exit 1 = 缺陷复现）。

依据：BUG-121（P2）修了 opportunity 锚定的 deal-canvas；session-matter-core.ts:205 `const nextMatterKind: MatterKind = anchorType === 'opportunity' ? 'deal' : 'quote'`。

## 根因（假设 → 已证）

已证 — anchorType none 被当作 quote，无锚定通用单据也是 quote。

## 修法

schemaVersion 2 deal-canvas 仅 anchorType === "quote" 折 quote，其余（含 none）折 deal；并更新旧行为断言。

## 牵出的失败类

同 BUG-121「anchor → matterKind」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（anchorType=none 应为 deal）；修前 exit 1。
- 负控/邻接：anchorType=quote 仍是 quote，opportunity 仍是 deal。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "tests/tools/deal-analyze.tooling.test.ts",
    "tests/engine/analysis-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-v2-anchor-none-matter-kind.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-v2-anchor-none-matter-kind.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
