---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-007：xlsx 额外列/空表头列里的不支持单元格会让整张表失败

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

xlsx 夹具：在额外列放 t="e" 错误值，跑 loadTable/readXlsxTable 对照「额外列忽略」支持矩阵。

## 症状

合同承诺额外列会被忽略、空表头列忽略（`docs/design/DATA-CONTRACT.md:40`、`:69`）。实测 商机表.xlsx 的必需列全部合法，但多出一个表头为「辅助列」的列，M2 含 `t="e"` 的 `#N/A` 错误值，`loadTable` 返回 `status: error`、`xlsx 读取失败：单元格 M2 含错误值 #N/A`，整表无法用于三问。无表头列内的错误/无缓存公式/无效日期等同样会在选中表头列前被解析并拒绝整表。

## 分诊与授权

- 严重级：P2 — 只影响带额外列的工作簿，但会让本应可读的表整表消失，且与支持矩阵承诺冲突。
- 表面 / 边界：engine/xlsx（`readWorksheet` / `cellValue`） / ② 行为
- DSH 不变量：fail-loud 与支持边界需一致（被忽略列不应触发整表拒绝）
- 触及面：现有 xlsx 支持矩阵与表读取行为
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时 xlsx 夹具脚本

```sh
node /tmp/health-l1-xlsx-probe/case-xlsx-extra-error.ts
```

关键观测：

```text
status: error | reason: xlsx 读取失败：单元格 M2 含错误值 #N/A
sources-ish format: xlsx 商机表
```

边界：xlsx 读取器直接调用；同表 CSV 不受影响。额外列内容仍应被忽略，而不是成为整表拒绝条件。

## 根因（已证）

`readWorksheet` 遍历每一行的所有 `<c>` 并先调用 `cellValue`，之后才按表头列挑出所需值；不支持的单元格类型在过滤阶段之前就 throw。合同要求只读取表头列，额外列和空表头列不参与判定。

## 牵出的失败类

同一机制第 1 次：行解析与列选择顺序反了；任何被忽略列里出现错误值、日期/百分比转换失败或公式无缓存都会升级成整表错误。

## 修法（初步）

先用表头行确定有效列，再只对有效列的单元格执行类型/日期/百分比解析；额外列/空表头列完全跳过。补错误值、公式无缓存、坏日期三类邻接断言。

## 修复判据

xlsx 额外列（含非合同列）或空表头列中出现错误值/公式/日期等单元格时不否决整表；只对当前表的合同列进行类型解析，必需列的错误和缺列仍拒绝；CSV 额外列忽略不变。

## 修复落地（2026-12-18）

`readXlsxTable` 接受当前表合同列 allowlist（`loadTable` 传入），表头/数据只解析合同列；额外列不再被 `cellValue` 抛错。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/xlsx.ts",
    "packages/dsh-deals-butler/src/engine/data.ts",
    "docs/design/DATA-CONTRACT.md",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-007' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-007' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
