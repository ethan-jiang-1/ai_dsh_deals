---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-243：deals_overview presentationMeta 的 evidenceChips 漏掉周环比/应收对账证据（未达 12 上限也漏）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L8 投影覆盖：最小 fixture 下周环比 changes[].evidence 与 reconciliation.items[].evidence 共 8 条，chips 只有 4，3 条未进 chips（未达 12 上限）

## 症状

最小 fixture（目标/合同/回款/1 商机/2 快照/应收对账）的 deals_overview presentationMeta：changes 1、recon 1、chips 4，8 条 evidence 里 3 条不在 chips —— 销售/商机表.csv（周环比行）、快照/2026-12-10.json、财务/应收对账.csv。presentation-meta.ts:145 只收 figureEvidence / gapCoverage.deals / collections.evidence，weekOverWeek.changes[].evidence 与 collections.reconciliation.items[].evidence 从不进 chips。未达 12 上限时也漏。

## 分诊与授权

- 严重级：P2 — 未满上限仍漏证据芯片，toolview 里周环比/应收对账的原文没有入口。
- 表面 / 边界：tools presentation-meta / ② 行为
- DSH 不变量：证据完整投影
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l8/chips-missing.ts：

  changes 1、recon 1、chips 4；8 条 evidence 中 3 条不在 chips

期望：chips 覆盖这些证据（EVIDENCE.md:25 复用 evidenceIdOf，芯片 ≤ 12）。

## 根因（假设 → 已证）

presentation-meta.ts:145 的 collectChips 没遍历 weekOverWeek.changes[].evidence 与 reconciliation.items[].evidence。

## 牵出的失败类

投影证据漏收第 2 次｜BUG-074/160 邻接（不同出口）｜处置：待用户决定修复。


## 修法

buildOverviewMeta 的 collectChips 额外收录 value.weekOverWeek.changes 与 value.collections.reconciliation.items。

## 修复判据

未达 12 芯片上限时周环比与应收对账证据均出现在 evidenceChips。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-243

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "tests/tools/evidence-route-verified.contract.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-243\"",
    "exit": 1,
    "output": "BUG-243 RED: missing weekly/recon chips"
  },
  "green": {
    "command": "node --test tests/tools/evidence-route-verified.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/evidence-route-verified.contract.test.ts"
  }
}
```
