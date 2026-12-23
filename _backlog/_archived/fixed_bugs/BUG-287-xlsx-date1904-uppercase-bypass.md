---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-287：xlsx的date1904="TRUE"大小写漏拦，所有日期静默偏移4年零1天

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04 XLSX 对抗 Fuzz）

## 症状
DATA-CONTRACT 明确要求拒绝 1904 日期系统工作簿。当 `workbookPr` 写为大写 `date1904="TRUE"`（或 `True`）时，校验被绕过，所有日期按 1900 纪元解码，静默前移 4 年零 1 天（`2026-12-01` 变成 `2022-11-30`）。

## 分诊与授权
- 严重级：P1 — 整表日期静默错偏 4 年零 1 天，直接扭曲季度归属与停滞天数
- 表面 / 边界：数据合同/引擎（`xlsx.ts:168-169`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / XLSX 兼容性边界
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/02-xlsx-fuzz.ts` 及 `05-deep-verify.ts`（第 3 节）
边界：`packages/dsh-deals-butler/src/engine/xlsx.ts:168-169` — 实际输出：
```text
[ERR ] date1904_1: Error: 不支持 1904 日期系统
[ERR ] date1904_true: Error: 不支持 1904 日期系统
[PASS] date1904_TRUE: {"format":"xlsx","sheet":"商机表","headers":["商机ID","日期"],"columnLetters":["A","B"],"records":[{"rowNumber":2,"values":["OPP-1","2022-12-01"]}],"warnings":[]}
date1904="TRUE" loadTable: {"status":"read","expectedClose":"2022-11-30"}
```

## 根因（假设 → 已证）
`if (date1904 === '1' || date1904 === 'true')` 大小写敏感。

## 牵出的失败类
XML 布尔属性大小写校验缺失｜处置：本轮仅建卡。

## 修法

Normalized workbookPr date1904 attribute with ?.trim().toLowerCase() before checking 1 or true.

## 修复判据

- date1904=TRUE, True, true, and 1 are all rejected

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
    "output": "✖ BUG-287: xlsx rejects date1904 regardless of letter casing (0.564417ms)\n  AssertionError [ERR_ASSERTION]: Missing expected exception: BUG-287: date1904=\"TRUE\" must be rejected\n      at TestContext.<anonymous> (file:///Users/bowhead/ai_dsh_deals/tests/engine/xlsx.test.ts:214:12)\n      at Test.runInAsyncScope (node:internal/test_runner/test:882:14)"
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
