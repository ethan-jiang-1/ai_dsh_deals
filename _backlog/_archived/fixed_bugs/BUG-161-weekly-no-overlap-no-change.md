---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-161：有基线快照但与当前商机表无交集时，周环比 available=true / changes=[]，render 仍宣称「金额和阶段都没有变化」

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 无交集差分：基线 OPP-OLD、当前只有 OPP-NEW，看 weekOverWeek 与 render。

## 症状

有基线快照但与当前商机表无交集（基线 OPP-OLD，当前表只有 OPP-NEW）时，weekOverWeek={available:true, changes:[]}，render 仍宣称「金额和阶段都没有变化」——零条 Opp 被比较。

## 分诊与授权

- 严重级：P2 — 无交集时给出「没有变化」的确定口径（同 BUG-010 的缺表同型）。
- 表面 / 边界：engine（overview/snapshot 比较）→ tools/render
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-analysis/repro-weekly-no-overlap-no-change.ts`（exit 1 = 缺陷复现）。

依据：docs/design/DATA-CONTRACT.md:196「周环比：与最近更早快照比较金额与阶段」；tools/render.ts:88-90 的 changes.length===0 →「金额和阶段都没有变化。」

## 根因（假设 → 已证）

已证 — available 只看「有快照」不看交集是否为空，render 只看 changes.length。

## 修法

weeklyChanges 增加 comparedCount；零交集时写「周环比」unknown 且 render 不再宣称没有变化（有交集且无变化仍说没变化）。

## 牵出的失败类

同 BUG-010 周环比缺数据说「没有变化」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（无交集时 available=false 或输出未知，不说没变化）；修前 exit 1。
- 负控/邻接：有交集且无变化时仍说没变化。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "tests/engine/analysis-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-weekly-no-overlap-no-change.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-weekly-no-overlap-no-change.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
