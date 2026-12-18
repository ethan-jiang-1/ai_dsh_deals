---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-019：CSV 表头前有空行时，数据行逻辑行号从 3 开始而不是 2

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

带前导空行的 CSV 调用 loadTable，检查数据行 rowNumber 是否仍以表头为第 1 行。

## 症状

CSV 文件以空行开头：

```text

商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口
OPP-A,项目甲,客户甲,张三,1000000,方案报价,2026-12-30,是,是
```

`loadTable` 能读取，但第一行数据的 `rowNumber` 是 3。合同规定 CSV 证据使用逻辑行号「表头为第 1 行」（[docs/design/EVIDENCE.md](../../../docs/design/EVIDENCE.md) 与 [docs/design/DATA-CONTRACT.md:62](../../../docs/design/DATA-CONTRACT.md) 的行号说明）；表头在第二个物理行时，第一条数据应是第 2 行。证据定位、行号未知信息都会错位。

## 分诊与授权

- 严重级：P2 — 只影响表头前有空行的 CSV，但会让原文定位指错行。
- 表面 / 边界：engine/csv（`parseCsv` 的 `recordNumber`） / ② 行为
- DSH 不变量：fail-loud / 证据坐标必须可核对
- 触及面：现有 CSV 逻辑行号合同
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时 CSV + `loadTable`

```text
loadTable(data, 'opportunities') -> { status: 'read', rowNumbers: [3] }
```

输入是第一行空行、第二行表头、第三行数据（见上）。表头选为 `records[1]` 后，`recordNumber` 仍按从 1 开始的物理记录计数，没有跳过前导空记录重新对齐。

边界：前导空行/空白记录；空行位于表头前时触发。引号内换行不影响（已有测试）。

## 根因（已证）

`parseCsv` 在找到 `headerIndex` 前已经把所有记录（含空记录）编号；`records.slice(headerIndex+1)` 保留了原始 `rowNumber`。合同要求「空白记录被跳过、表头为第 1 行」，需要从表头重新编号。

## 牵出的失败类

同一机制第 1 次：逻辑行号把表头前的空白记录也算进去；所有依赖 `rowNumber` 的证据/未知都受影响。空行位于数据中间时也需确认口径。

## 修法（初步）

确定表头记录后按它重新构造逻辑行号（表头 1、每条非空数据依次递增），或彻底跳过空记录再编号；补前导空行、中间空行、引号内换行三类测试。

## 修复判据

CSV 有前导空行时表头仍归一为逻辑第 1 行，首个数据行 rowNumber=2；表头之后空行仍占逻辑行号（现有中间空行=4 的行为保持）。

## 修复落地（2026-12-18）

`parseCsv` 用表头记录号计算 offset，并从数据行号减去它；保留表头后空行计数。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/csv.ts",
    "docs/design/DATA-CONTRACT.md",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-019' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-019' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
