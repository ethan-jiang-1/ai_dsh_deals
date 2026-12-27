---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-526：映射生效时源列名撞标准列名，table 证据摘录仍读映射前 raw（金额 120 vs amountCents 120000000，阶段 Negotiation）

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

只读审计 evidence.ts:128-132 的 raw 优先；repro canonical 同名列 + unit wan + stageMap 时 excerpt 与 fields 差 10,000×

## 症状

映射生效（mappingApplied）且源列名撞标准列名时，table 证据摘录仍优先读 `record.raw`（映射前原值），与同一对象的计算字段差 10,000×、阶段也没转换：

- health/dealBoard 的 `amountCents = 120000000`、`stage = 商务谈判`；
- 但 `evidence[0].excerpt = "…金额=120；阶段=Negotiation；预计签约日=2026-12-30"`，且 `verified: true`。

老板/模型按证据核对会被误导（120 元 vs 120 万元）。构造：数据源映射.json `unit:"wan"`, `stageMap:{Negotiation:"商务谈判"}`, `fields.amount.sourceColumn="金额"`, `fields.stage.sourceColumn="阶段"`（canonical 同名），商机表 CSV 金额=120、阶段=Negotiation、缺 已见决策人/已见预算口 等必需列（mappingApplied=true）；`loadTable.fields.amount="1200000.00"`, fields.stage="商务谈判"。

## 分诊与授权

- 严重级：P1 — 映射主路径上 health/dealBoard 证据摘录与计算字段不同源，金额差 10,000× 且阶段未转换，仍标 verified:true。
- 表面 / 边界：数据合同/引擎 evidence 投影（runHealth、buildHomeSnapshot.dealBoard） / ② 行为
- DSH 不变量：证据投影必须与计算字段同源；不适用 DSH 注册/安装不变量
- 触及面：none（恢复既有映射后证据摘录合同，不改公共 schema、门禁或已记录决定）
- 授权：P1 修理型；用户/父 agent 委派修复 BUG-526。不归档、不提交、不改共享索引。

## 复现

复现状态：稳定 — `node --test tests/engine/mapped-evidence-excerpt.contract.test.ts`（修前 exit 1）。

边界：engine 真实出口 `runHealth` 与 `buildHomeSnapshot().dealBoard`。修前 health 摘录为 `商机ID=OPP-526；商机名称=映射同名列；金额=120；阶段=Negotiation；预计签约日=2026-12-30`，同时 `amountCents=120000000`、`stage=商务谈判`、`fields.amount=1200000.00`。

## 根因（假设 → 已证）

假设：`tableEvidence.valueOf` 先读 `record.raw[header]`，只有 raw 取不到才回退 `record.fields`。映射 sourceColumn 与标准列名相同时 raw[header] 存在，摘录绕过映射。

已证：红测夹具 `mappingApplied=true`，raw 金额=`120`、阶段=`Negotiation`，fields 金额=`1200000.00`、阶段=`商务谈判`；health/dealBoard 计算字段已是映射后值，摘录仍是 raw。异构列邻接例（raw 无标准列名）修前已绿，说明 BUG-103 的「raw 取不到才回退 fields」只覆盖了缺列，没有覆盖同名列。

被保留的旧假设：无。根因与卡上假设一致。

## 牵出的失败类

同机制第 2 次（已修 BUG-103 只补了 raw 缺失回退）。`evidence-provenance-and-scope` 二次熔断已触发。共同隐含前提：「标准列名能在 record.raw 取到，摘录就是计算所用的那一行」。证伪观察：映射生效且源列名撞标准列名时，raw 仍是映射前单元格。处置：L1 类修——`mappingApplied` 时规范列摘录一律读 `record.fields`，与计算字段同源；不按单列名打补丁。

## 修法

`tableEvidence` 在 `table.mappingApplied` 且请求列为规范字段时，直接返回 `record.fields[canonicalKey]`；未映射路径仍优先 raw、缺列再回退 fields。这样同名列、异构列、金额缩放和 stageMap 都走同一计算字段源。不改 `data.ts` / `connector-mapping.ts` / `xlsx.ts` / `remote-cache.ts`。

## 修复判据

- 映射生效 + canonical 同名列 + unit wan + stageMap：health 与 dealBoard 摘录金额/阶段等于映射后 fields（含 1200000.00 / 商务谈判），不含 Negotiation；计算字段仍为 amountCents=120000000。
- 邻接：异构源列映射后摘录仍显示映射后金额/阶段，不退回占位串。
- 负控：未映射标准表、以及标准表头齐全时遗留 mapping 未激活，摘录保持原表金额/阶段，不按 wan 再缩放。

## 修复落地（2026-12-27）

红命令 `node --test tests/engine/mapped-evidence-excerpt.contract.test.ts` 修前 exit 1：health 摘录 `金额=120` 而期望 `1200000.00`。同命令修后 exit 0，4/4 通过。邻接 `connector-phase-b1`（含 BUG-103）、`connector-mapping`、`effective-mapping`、`ledger-evidence-invariants`、`health`、`deal-board`、`overview` 通过；`pnpm typecheck` exit 0。未跑全仓 build/check、真实 DSH 安装/会话/页面、独立 interrogate。未改共享索引、未归档、未提交。

审查：通过 — review-excerpt，2026-12-27；0 P0 / 0 P1。专属 4/4、邻接 53/53。P2 不阻塞：remote-cache.ts:588-591 冲突 remoteEvidence.excerpt 仍按原表 raw 拼接，不走 tableEvidence；HEAD 71aff21 同样存在，非本修回归，不在本卡 health/dealBoard 判据内。尚未归档。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/evidence.ts",
    "tests/engine/mapped-evidence-excerpt.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/mapped-evidence-excerpt.contract.test.ts",
    "exit": 1,
    "output": "health excerpt must use mapped amount, got: 商机ID=OPP-526；商机名称=映射同名列；金额=120；阶段=Negotiation；预计签约日=2026-12-30"
  },
  "green": {
    "command": "node --test tests/engine/mapped-evidence-excerpt.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/mapped-evidence-excerpt.contract.test.ts"
  },
  "mistakeClass": "evidence-provenance-and-scope",
  "leverageLayer": "L1",
  "premiseFalsified": "映射生效后 table 摘录仍可按标准列名直读 record.raw；同名列红测显示金额 120 对计算字段 1200000.00，前提被证伪。"
}
```
