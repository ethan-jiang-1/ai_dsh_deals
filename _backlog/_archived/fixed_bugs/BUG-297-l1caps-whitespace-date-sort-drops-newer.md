---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-297：enforceL1FetchCaps按未去空白日期排序，丢弃较新文档保留更旧文档

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04 L1 封顶排序边界 Fuzz）

## 症状
当较新文档日期带前导空格（`' 2026-12-22'`）而较旧文档为 `'2026-12-01'` 时，`enforceL1FetchCaps` 在 `maxSegmentsPerDeal = 1` 下保留较旧的 `'2026-12-01'` 并丢弃较新的 `' 2026-12-22'`。

## 分诊与授权
- 严重级：P1 — 封顶截断保留旧文档、丢弃最新证据（邻接 BUG-038/136 空白日期类）
- 表面 / 边界：数据合同/引擎（`connector-mapping.ts:581`） / ② 行为
- DSH 不变量：不适用（封顶语义）
- 触及面：数据合同 / L1 双平面封顶
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/04-mapping-remote-fuzz.ts`
边界：`packages/dsh-deals-butler/src/engine/connector-mapping.ts:581` — 实际输出：
```text
whitespace_date_sort: {
  kept: [ { id: 'old', oppId: 'O1', date: '2026-12-01', byteLength: 10 } ],
  dropped: [ { id: 'new_ws', reason: '超出单商机最多 1 段封顶' } ]
}
```

## 根因（假设 → 已证）
`parseUtcDayMs` 对日期做了 trim，但第 581 行排序直接使用未 trim 的 `String(b.date ?? '').localeCompare(String(a.date ?? ''))`。

## 牵出的失败类
解析与排序使用不同归一化口径（BUG-038/136 同族）｜处置：本轮仅建卡。

## 修法

Sorted enforceL1FetchCaps candidates using parsed UTC day milliseconds (parseUtcDayMs) rather than raw untrimmed string localeCompare.

## 修复判据

- Newer document with leading whitespace in date beats older document when maxSegmentsPerDeal=1

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/connector-mapping.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-297: enforceL1FetchCaps sorts by parsed/trimmed date so leading-whitespace newer doc is kept (0.775875ms)\n  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:\n  + actual - expected"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-mapping.contract.test.ts"
  }
}
```
