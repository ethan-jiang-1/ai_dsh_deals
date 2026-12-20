---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-033：xlsx 表头行在列过滤前解析全部单元格：空表头列的错误值仍让整表失败（BUG-007 在表头行复发）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 差分：把 BUG-007 的“额外列不参与校验”负控搬到表头行；空表头列 C1 的 #N/A 仍被 rowCells(1) 解析并否决整表（BUG-007 同失败类复发）

## 症状

`readWorksheet` 的 `rowCells(1)` 不带 headerColumns 过滤，cellValue 先对 C1 抛错，loadTable 返回 status=error，reason=`xlsx 读取失败：单元格 C1 含错误值 #N/A`。数据行额外列已有 BUG-007 的过滤修复，但表头行仍有同一“先解析后过滤”的问题。

预期：C1 是空表头列（没有合法表头文本）里的 #N/A，按合同应被忽略；目标表应 status=read、target=100。

## 分诊与授权

- 严重级：P2 — 合同明确承诺被忽略列中的错误值不否决整表；这是已归档 BUG-007 的同一失败类在表头行的复发，导致可读表整表消失。P2。
- 表面 / 边界：数据合同 / 引擎数据读取与解析 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-parsers/repros/04-xlsx-header-extra-column.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#同名-xlsx-工作簿 (L69: 空表头列忽略；额外列/空表头列中的错误值、公式或日期单元格不参与校验)

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/xlsx.ts:402（rowCells(1) 无过滤）；407-410 的过滤发生在解析之后

复发旧卡 BUG-007（旧修复只覆盖数据行的 columnFilter；表头行仍先对全部 cell 执行 cellValue）。同一路径也会被空表头列里的无缓存公式、坏日期/百分比触发。

## 牵出的失败类

同机制第 2 次（BUG-007 数据行修复后，表头行仍先解析后过滤）｜处置：待授权后做类修，表头/数据行共用先过滤再解析的路径。

## 修法

表头行也必须先按列过滤/表头名筛选，再解析单元格：先读 header 文本确定契约列的位置，再用该列集合调 rowCells(1)；空表头列、额外列中的错误值/无缓存公式/坏日期/百分比都不参与校验（与 BUG-007 的数据行修复一致）。

## 修复判据

- 复现命令 exit 0，且C1 是空表头列（没有合法表头文本）里的 #N/A，按合同应被忽略；目标表应 status=read、target=100。
- 负控：相邻合法写法/旧行为不回归；补永久守卫（见修法）。

## 复现文件

- [04-xlsx-header-extra-column.ts](../../../tests/repro/BUG-033/04-xlsx-header-extra-column.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/xlsx.ts",
    "tests/engine/hunt-parser-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-033\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-033"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-033\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-parser-fixes.contract.test.ts"
  }
}
```
