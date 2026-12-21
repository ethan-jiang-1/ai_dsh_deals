---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-103：数据源映射生效后商机证据仍按标准中文列名拼摘录，全部变成「（该行无文字内容）」（verified:true）

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 差分前后（映射路径 vs 标准表头路径）+ RE-51 证据投影完备性：异构列映射成功后比对 tableEvidence 的 excerpt。

## 症状

按 connector-phase-b1 的合法异构映射（`deal_code,deal_title,account_name,amount_wan,deal_stage…`，unit=wan，stageMap Negotiation→商务谈判）加载后 mappingApplied=true、amount=9605000.00、stage=商务谈判、highConfidenceCents=960500000 都算对了；但 figureEvidence.highConfidence[0] = {kind:'table',file:'销售/商机表.csv',locator:'第 2 行',excerpt:'（该行无文字内容）',verified:true}；health 的商机证据只剩「预计签约日=2026-12-28」。deals_overview/deals_health 的 presentationMeta evidenceChips 也只拿到占位串。原因：data.ts 的映射只改了 record.fields，record.raw 仍是异构原表头，而 overview.ts:289,323 / health.ts:395 传给 tableEvidence 的是写死标准中文列名。

## 分诊与授权

- 严重级：P1 — 数据映射这个主新路径的所有表格证据摘录退化为占位串（还 verified:true），老板点开看不到金额/商机ID/阶段。
- 表面 / 边界：engine data/evidence 投影（overview、health） / ② 行为（runHealth/runOverview 直接调用）
- DSH 不变量：证据投影必须保留真实值（有损 Printer 假绿）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-103/repro-mapped-evidence-excerpt.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:1-17（老板只相信能点回原文的话；table 证据 excerpt/verified；读取该表即直接证据）；docs/design/DATA-CONTRACT.md:111（按映射确定性缩放金额并转换阶段…证据坐标不变）。

代码：packages/dsh-deals-butler/src/engine/evidence.ts:54-80（excerpt 只从 record.raw[columns] 取，取不到 clip 成「（该行无文字内容）」）；overview.ts:289,323；health.ts:395；data.ts:243-258（raw 未按映射归一）。

## 根因（假设 → 待证）

映射只回填 record.fields，没有同步 evidence 的列名选择（应按 mapping sourceColumn 走）或把映射值写回 raw；evidence.ts tableEvidence 未感知 mappingApplied。

## 修法

tableEvidence 在 record.raw[header] 取不到时，按 TABLE_SPECS[table.name].fields 把规范中文列名反查为 canonical field key，回退读 record.fields[key]；映射后的商机证据摘录恢复为 商机ID/商机名称/金额/阶段 等真实值，不再退化为占位串。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-mapped-evidence-excerpt.ts](../../../tests/repro/BUG-103/repro-mapped-evidence-excerpt.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/evidence.ts",
    "tests/engine/connector-phase-b1.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-103' tests/engine/connector-phase-b1.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: excerpt must include mapped id: 预计签约日=2026-12-28"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-103' tests/engine/connector-phase-b1.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-phase-b1.contract.test.ts"
  }
}
```
