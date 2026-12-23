---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-262：合同表重复合同ID静默累加双算已签金额，缺口被无警告抹平

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane B（RE-31 Ch.02 重复 ID 跨表不变量检测）

## 症状
`销售/合同.csv` 中出现两行相同 `合同ID=C-1`（各 400,000 元）时，`runOverview` 静默累加为 `signedCents = 80000000`（80 万），`gapCents` 直接缩水为 `20000000`（20 万），无任何 `unknowns` 警告且 `confidence.signed` 仍为「已证实」。

## 分诊与授权
- 严重级：P1 — 重复合同 ID 静默双算已签金额，直接篡改老板首页缺口数字
- 表面 / 边界：数据合同/引擎（`overview.ts:23-49`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / M1 总览算账
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — 目标 100 万 + 两行 `C-1,2026-11-01,400000`
边界：`packages/dsh-deals-butler/src/engine/overview.ts:23-49` — 实际输出：
```text
REPRO4: {"signedCents":80000000,"gapCents":20000000,"contractUnknowns":[]}
```

## 根因（假设 → 已证）
`parseContracts` 遍历 `table.rows` 时直接 `signedBig += BigInt(amount.value)`，未像商机/目标/报价/快照路径那样做重复 ID 去重与记 `unknowns`。

## 牵出的失败类
重复 ID 处理缺口（对比 BUG-003）｜处置：本轮仅建卡。

## 修法

Deduplicated 合同ID in parseContracts (keeping the first row before date/amount/quarter filtering), flagged duplicates in unknowns, and set result.partial=true so figureConfidence.signed degrades to 推断.

## 修复判据

- Duplicate 合同ID rows are ignored instead of double-counted
- unknowns includes a 合同表 entry naming the duplicate ID and row numbers
- figures.confidence.signed degrades to 推断 when duplicates exist

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "tests/engine/overview.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-262: duplicate 合同ID rows are deduplicated, flagged in unknowns, and downgrade signed confidence (4.33525ms)\n  AssertionError [ERR_ASSERTION]: BUG-262: duplicate 合同ID must not double count signed amount\n  + actual - expected"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/overview.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "tests/engine/overview.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-262: duplicate 合同ID rows are deduplicated, flagged in unknowns, and downgrade signed confidence (4.33525ms)\n  AssertionError [ERR_ASSERTION]: BUG-262: duplicate 合同ID must not double count signed amount\n  + actual - expected"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/overview.test.ts"
  }
}
```
