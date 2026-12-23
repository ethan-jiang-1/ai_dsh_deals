---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-289：xlsx内联字符串inlineStr未剥离rPh注音，与sharedStrings结果不一致

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.02/Ch.04 inlineStr vs sharedStrings 差分 Fuzz）

## 症状
同一含 `<rPh>` 日文/拼音注音的单元格，走 `sharedStrings` 返回 `"上海"`，走 `inlineStr` 却返回 `"上海シャンハイ"`，导致客户名/商机ID 匹配与归属失败。

## 分诊与授权
- 严重级：P1 — 同一逻辑 XLSX 两种编码路径读取结果不一致，破坏文本标识匹配
- 表面 / 边界：数据合同/引擎（`xlsx.ts:297-303` vs `212`） / ② 行为
- DSH 不变量：不适用（解析路径等价性）
- 触及面：数据合同 / XLSX 解析
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/02-xlsx-fuzz.ts`
边界：`packages/dsh-deals-butler/src/engine/xlsx.ts:297-303` — 实际输出：
```text
[PASS] inlineStr_with_rPh_phonetic: {"format":"xlsx","sheet":"商机表","headers":["商机ID","客户"],"columnLetters":["A","B"],"records":[{"rowNumber":2,"values":["OPP-1","上海シャンハイ"]}],"warnings":[]}
[PASS] sharedStrings_with_rPh_phonetic: {"format":"xlsx","sheet":"商机表","headers":["商机ID","客户"],"columnLetters":["A","B"],"records":[{"rowNumber":2,"values":["OPP-1","上海"]}],"warnings":[]}
```

## 根因（假设 → 已证）
`readSharedStrings` 第 212 行剥离了 `<rPh>...</rPh>`，而 `inlineStr` 复用的 `extractTextRuns` 直接收集了所有 `<t>`（含 `<rPh>` 内部）。

## 牵出的失败类
同概念双解析路径漂移｜处置：本轮仅建卡。

## 修法

Moved <rPh>...</rPh> stripping into shared extractTextRuns helper and reused it from readSharedStrings so inlineStr and sharedStrings return identical visible text.

## 修复判据

- inlineStr and sharedStrings both return 上海 without シャンハイ phonetic run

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
    "output": "✖ BUG-289: inlineStr strips rPh phonetic runs identically to sharedStrings (0.475958ms)\n  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:\n  \n  '上海シャンハイ' !== '上海'"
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
