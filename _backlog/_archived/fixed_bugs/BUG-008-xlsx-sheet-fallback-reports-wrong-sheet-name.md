---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-008：xlsx 单工作表回退后，元数据与证据定位写成不存在的表名

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

xlsx 单表夹具：工作表名 Sheet1、文件 目标.xlsx，比较 readXlsxTable 的真实表名与 loadTable/evidence 元数据。

## 症状

`销售/目标.xlsx` 只有一张工作表 `Sheet1`，按合同单表回退应被读取（`docs/design/DATA-CONTRACT.md:67`）。`loadTable` 状态为 `read`，但元数据 `sheet` 与证据定位仍是按文件名推导的「目标」：`工作表「目标」第 2 行`；工作簿中不存在名为「目标」的工作表。用户据此在 Excel 里找不到证据行，数据与口径显示的表名也是错的。`docs/design/DATA-CONTRACT.md:72` 要求证据坐标含真实工作表。

## 分诊与授权

- 严重级：P2 — 数据能读，但证据定位/表名错误，影响人工核对。
- 表面 / 边界：engine/data（`loadTable`） + engine/xlsx（已返回真实表名） / ② 行为 + 证据元数据
- DSH 不变量：fail-loud / 证据坐标必须可核对
- 触及面：现有 xlsx 支持矩阵与证据坐标合同
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时 xlsx 夹具脚本

```sh
node /tmp/health-l1-xlsx-probe/case-sheet-fallback.ts
node /tmp/health-l1-xlsx-probe/case-sheet-fallback2.ts
```

观测：

```text
loadTable status/file/sheet: read 销售/目标.xlsx "目标" rows 1
evidence sheet: 目标 | locator: 工作表「目标」第 2 行
source entry: {"file":"销售/目标.xlsx","format":"xlsx","sheet":"目标",...}
```

第二个脚本确认 `readXlsxTable` 自身返回真实表名 `Sheet1`；`loadTable` 丢弃了它。

边界：只有单工作表且表名与文件不同时触发；按名命中的多表工作簿正常。

## 根因（已证）

`data.ts` 在 xlsx 分支把 `sheet: sheetName`（由 CSV 文件名 `sheetNameOf` 推导）写入元数据，没有采用 `readXlsxTable` 返回的 `xlsx.sheet`；证据/来源构造继续从该字段取值。

## 牵出的失败类

同一机制第 1 次：读取器已解析实际表名，但上层重新用文件名推断并覆盖。需要以解析结果为准。

## 修法（初步）

`loadTable` 使用 `xlsx.sheet` 作为返回与证据的表名；单表回退场景加真实证据定位断言。

## 修复判据

单表 xlsx 回退成功时，`table.sheet`、`sources` 与证据 `locator` 使用工作簿内真实表名（如 `Sheet1`），不用文件名派生的 `目标`；多表同名选择不变。

## 修复落地（2026-12-18）

`loadTable` 保留 `readXlsxTable` 返回的真实 `sheet` 到 parsed/table/evidence 元数据。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/data.ts",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-008' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-008' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
