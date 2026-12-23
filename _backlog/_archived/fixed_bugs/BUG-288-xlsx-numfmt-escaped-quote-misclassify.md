---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-288：xlsx自定义数字格式含转义引号时误判为百分比或日期，篡改金额

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04 XLSX numFmt Fuzz）

## 症状
自定义 `formatCode` 含转义引号时，引号内字面量 `%` 或 `y` 被暴露出来，导致普通金额数字 `50000` 被静默改写为 `"5000000.00%"` 或日期 `"2036-11-21"`。

## 分诊与授权
- 严重级：P1 — 单元格数字类型误分类导致金额静默篡改
- 表面 / 边界：数据合同/引擎（`xlsx.ts:226-232`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / XLSX 解析
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/06-extra-repros.ts`（第 3 节）
边界：`packages/dsh-deals-butler/src/engine/xlsx.ts:226-232` — 实际输出：
```text
code=0.00"a\""% => 5000000.00%
code=0.00"\"%" => 5000000.00%
code=0.00"\"y\"" => 2036-11-21
```

## 根因（假设 → 已证）
`classifyNumberFormat` 先执行 `.replace(/"[^"]*"/g, '')` 再执行 `.replace(/\\./g, '')`，转义引号打断成对匹配。

## 牵出的失败类
词法转义顺序错误（与 `values.ts` 同族）｜处置：本轮仅建卡。

## 修法

Replaced chained regex strips in classifyNumberFormat with a single-pass scanner respecting backslash escapes inside and outside quoted and bracketed sections.

## 修复判据

- Escaped quotes containing % or y/m/d stay classified as number
- Escaped backslash before closing quote properly ends quote mode so trailing % classifies as percent

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/xlsx.ts",
    "tests/engine/xlsx.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-288: classifyNumberFormat respects escaped quotes inside formatCode (0.612583ms)\n  AssertionError [ERR_ASSERTION]: BUG-288: code=0.00\"\\\"%\"\n  + actual - expected"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/xlsx.test.ts"
  }
}
```
