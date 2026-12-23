---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-259：标准中文商机表仍被数据源映射覆盖：金额放大10000倍或整表被拒

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane B（RE-31 Ch.02 跨报告与标准/映射表差分）

## 症状
目录内同时存在标准中文表头的 `销售/商机表.csv` 与合法 `数据源映射.json`（核心字段 `sourceColumn` 命中 `金额`/`阶段` 等标准列名）时，`loadTable(rootDir, 'opportunities')` 仍强制激活映射缩放与 `stageMap`，把 `120` 元放大为 `1200000.00` 元、把合法 `1200000` 元标准表按 `UNIT_MISMATCH_10000X` 拒读，或用 `stageMap` 改写标准阶段。

## 分诊与授权
- 严重级：P1 — 违背 DATA-CONTRACT「标准中文表头继续优先直读」，导致金额放大 10,000× 或合法表拒读
- 表面 / 边界：数据合同/引擎（`data.ts:195-205`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / 读取优先级
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-b/hunt2.ts`（及下方单行复现）
边界：`packages/dsh-deals-butler/src/engine/data.ts:195-205` — 实际输出：
```text
REPRO1_WAN: {"status":"read","mappingApplied":true,"amount":"1200000.00"}
REPRO1_ERR: {"status":"error","reason":"数据源映射.json 单位守卫拦截：检测到 10,000 倍单位错配：表头或量级像是「元」，当前却选了「万元」，已阻断保存。"}
```

## 根因（假设 → 已证）
`loadTable` 计算了 `missing = requiredHeaders(name).filter(...)`，但激活 `activeMapping` 时未检查 `missing.length > 0`。

## 牵出的失败类
合同优先级守卫缺失｜处置：本轮仅建卡。

## 修法

Guarded activeMapping activation in loadTable with missing.length > 0 so complete standard Chinese opportunity headers always take priority over 数据源映射.json.

## 修复判据

- Complete standard Chinese 商机表.csv is read directly without mappingApplied scaling or stageMap rewriting
- Tables missing required Chinese headers still activate 数据源映射.json when core mapped columns exist

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/data.ts",
    "tests/engine/data-contract-edge.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-259: standard Chinese opportunity headers take priority over 数据源映射.json (4.336208ms)\n  AssertionError [ERR_ASSERTION]: BUG-259: standard table must not be rejected by mapping: 数据源映射.json 单位守卫拦截：检测到 10,000 倍单位错配：表头或量级像是「元」，当前却选了「万元」，已阻断保存。\n  \n  'error' !== 'read'"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/data-contract-edge.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/data.ts",
    "tests/engine/data-contract-edge.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-259: standard Chinese opportunity headers take priority over 数据源映射.json (4.336208ms)\n  AssertionError [ERR_ASSERTION]: BUG-259: standard table must not be rejected by mapping: 数据源映射.json 单位守卫拦截：检测到 10,000 倍单位错配：表头或量级像是「元」，当前却选了「万元」，已阻断保存。\n  \n  'error' !== 'read'"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/data-contract-edge.contract.test.ts"
  }
}
```
