---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-174：两份同 capturedAt 的有效快照被静默取文件名字典序最后一份：周环比基线随文件名变而变，无 unknown

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 歧义输入：a.json/z.json 同 capturedAt 不同金额，看 latestSnapshotBefore 与 unknowns。

## 症状

两份同 capturedAt 的有效快照被静默取文件名字典序最后一份：快照/a.json 与 快照/z.json 同 capturedAt=2026-12-10、OPP-1 金额不同（1000000 vs 5000000）时，周环比基线取 z.json（baselineFile=快照/z.json，changes=[OPP-1 金额]），unknowns 无快照歧义项；把 z.json 改名 a0.json 结论就翻转。

## 分诊与授权

- 严重级：P2 — 未知/歧义升格为确定周环比结论（同 BUG-010/重复 ID 家族）。
- 表面 / 边界：engine（snapshot.ts latestSnapshotBefore）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/analysis-followup/repro-e-duplicate-snapshot-tie.ts`（exit 1 = 缺陷复现）。

合同依据：DATA-CONTRACT.md:183-185「比较只用严格早于 asOf 的最近一份快照」；:264 快照缺失/无效行进 unknowns；duplicate ID 的仓库惯例是保留第一行 + unknown。

## 根因（假设 → 已证）

已证 — snapshot.ts:133 sort by capturedAt then file；latestSnapshotBefore:148 candidates.at(-1)，同 capturedAt 按文件名 tie-break，不检测重复、不写 unknown。

## 修法

latestSnapshotBefore 检出同 capturedAt 并列时返回 snapshot=null + reason/skipped；overview 把 reason 传入周环比 unknown。

## 牵出的失败类

同「同 capturedAt 快照歧义未报 unknown」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（重复 capturedAt 基线报 unknown，不静默取最后一份）；修前 exit 1。
- 负控/邻接：正常唯一 capturedAt 的行为不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/snapshot.ts",
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "tests/engine/analysis-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/analysis-followup/repro-e-duplicate-snapshot-tie.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/analysis-followup/repro-e-duplicate-snapshot-tie.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
