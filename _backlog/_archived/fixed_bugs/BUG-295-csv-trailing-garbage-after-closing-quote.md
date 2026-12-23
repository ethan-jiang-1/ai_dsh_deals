---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-295：CSV闭合引号后拼接尾随字符与字段内裸引号被静默吞并成合法数据

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04 RFC 4180 CSV 对抗 Fuzz）

## 症状
畸形 CSV 如 `OPP-1,"100"000` 或 `foo"bar` 不抛 `CsvError`，而是把闭合引号后的尾随字符静默拼接进同一字段（`"100"000` 变成 `"100000"` 并通过 `loadTable`）。

## 分诊与授权
- 严重级：P1 — 畸形 CSV 被静默拼接成错误金额且无警告
- 表面 / 边界：数据合同/引擎（`csv.ts:58-60, 67-70, 84`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / CSV 解析
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/03-csv-l1-fuzz.ts` 及 `05-deep-verify.ts`（第 6 节）
边界：`packages/dsh-deals-butler/src/engine/csv.ts:58-60, 67-70, 84` — 实际输出：
```text
[PASS] quote_in_middle_of_unquoted: {"headers":["a","b"],"records":[{"rowNumber":2,"values":["foo\"bar","baz"]}]}
[PASS] garbage_after_closing_quote: {"headers":["商机ID","金额"],"records":[{"rowNumber":2,"values":["OPP-1","100000"]}]}
[PASS] garbage_after_closing_quote_2: {"headers":["商机ID","金额"],"records":[{"rowNumber":2,"values":["OPP-1","1,000extra"]}]}
garbage_after_closing_quote loadTable: {"status":"read","amount":"100000",...}
```

## 根因（假设 → 已证）
`csv.ts:58` 关闭引号（`inQuotes = false`）后未校验下一字符必须为 `,`、`\r`、`\n` 或 EOF。

## 牵出的失败类
RFC 4180 状态机宽松吞错｜处置：本轮仅建卡。

## 修法

Enforced strict RFC 4180 quote rules in parseCsv: after a closing quote the next character must be comma, CR, LF, or EOF; bare quotes inside unquoted fields throw CsvError.

## 修复判据

- Trailing characters after closing quote throw CsvError
- Bare quotes inside unquoted fields throw CsvError
- Valid doubled quotes and quoted newlines continue to parse

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/csv.ts",
    "tests/engine/csv.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-295: rejects trailing garbage after closing quote and bare quotes inside unquoted fields (0.449334ms)\n  AssertionError [ERR_ASSERTION]: Missing expected exception (CsvError).\n      at TestContext.<anonymous> (file:///Users/bowhead/ai_dsh_deals/tests/engine/csv.test.ts:31:10)\n      at Test.runInAsyncScope (node:internal/test_runner/test:882:14)"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/csv.test.ts"
  }
}
```
