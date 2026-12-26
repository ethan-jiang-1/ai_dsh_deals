---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-496：xlsx 1900 日期系统 serial 60（2-29 伪闰日）整表拒绝，与日期序列号≥1 合同冲突

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

probe-serial60：日期样式 serial=60 → 单元格 A2 的日期值无法转换，loadTable 整表 skip

## 症状

xlsx 日期系统 serial 60（Excel 的 1900-02-29 伪闰日）被当无效日期，整表拒绝：构造日期样式单元格 serial=60 的 xlsx，`readXlsxTable` 抛 `单元格 A2 的日期值无法转换`，`loadTable` 会把整张 xlsx 记 error 并跳过。serial 60 是 1900 日期系统中的显示值（≥1）。

## 复现

```sh
node /tmp/deals-hunt-data-evidence/probe-serial60.ts
# ERROR: 单元格 A2 的日期值无法转换
```

## 预期合同及出处

DATA-CONTRACT.md:73「常见日期与百分比数字格式（1900 日期系统；日期序列号 ≥ 1）」；若选择不支持该伪闰日，至少要在合同注明 serial 60 例外，不应整表报错拒绝。

## 根因（已证）

`engine/xlsx.ts:350` `if (days < 1 || days === 60) return null`。

## 去重

archive 无 serial 60 / 1900-02-29 命中。


## 修法

`excelSerialToDate` 对 days===60 返回 "1900-02-28"（伪闰日按 02-28 读入），days<1 仍拒绝；DATA-CONTRACT 注明该映射，59/61 邻接保持原值。

## 牵出的失败类

同机制再次发生｜mistakeClass: dict-prototype-and-input-validation｜处置：L1 类修——日期序列号转换对合同内全部 serial≥1 值给确定结果，不再因单格拒整表。

## 修复判据

serial 59/60/61 分别读成 1900-02-28 / 1900-02-28 / 1900-03-01；readXlsxTable 不抛；DATA-CONTRACT 有 serial 60 映射。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：新增 xlsx serial 59/60/61 测试通过；xlsx.test 12/12；DATA-CONTRACT 更新；pnpm test 1074/1074。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/xlsx.ts",
    "docs/design/DATA-CONTRACT.md",
    "tests/engine/xlsx.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/xlsx.test.ts",
    "exit": 1,
    "output": "旧 readXlsxTable(serial=60) → 单元格 A2 的日期值无法转换（整表失败）"
  },
  "green": {
    "command": "node --test tests/engine/xlsx.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/xlsx.test.ts"
  },
  "mistakeClass": "dict-prototype-and-input-validation",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 1900 日期系统 serial 60 不可表示、返回 null 让整表跳过即可；实测 serial≥1 的合同下整表拒绝，已映射为可表示日期并在合同记录。"
}
```
