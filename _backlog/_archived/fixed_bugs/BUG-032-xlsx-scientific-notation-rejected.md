---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-032：xlsx 数值/百分比单元格的合法指数写法（1.2E+6、1.3E-1）无法解析，百分比会让整表跳过

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 边界/属性：xlsx 数值单元格词法使用合法指数写法 1.2E+6 / 1.3E-1，对 parseScaledDecimal 与 readXlsxTable 做定向探测

## 症状

parseScaledDecimal 的正则只接受 `\d+(?:\.\d+)?`；1.2E+6 让 parseMoneyToCents 返回 ok:false；1.3E-1 经 percentFromNumber 抛出 `单元格 B2 的百分比无法解析：无法解析为数字`，readXlsxTable/loadTable 整表失败。

预期：OOXML 数值 <v> 使用数值词法，1.2E+6 表示 1200000 → 120000000 分；百分比 1.3E-1 加 percent 格式表示 13% → 1300 bp，表应可读并得到 13.00%/13%。

## 分诊与授权

- 严重级：P2 — 合法 xlsx 数值因写法被判为坏数据：百分比列会整表跳过，普通数值列会让该行进入 unknown/金额不可用；不是显式支持的拒绝项。P2。
- 表面 / 边界：数据合同 / 引擎数据读取与解析 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-parsers/repros/03-xlsx-scientific-notation.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#同名-xlsx-工作簿 (L69: 支持数字、百分比数字格式，未列为不支持)

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/money.ts:63-90（L81 正则）；packages/dsh-deals-butler/src/engine/xlsx.ts:308-315,358

科学计数法是 xsd:double 合法词法；如产品决定不支持应在支持矩阵写明。复现同时覆盖 money（行级失败）和 percent（整表失败）两个出口。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫。

## 修法

xlsx 数值 `<v>` 是 xsd:double 词法，`1.2E+6`、`1.3E-1` 应被解析；若决定不支持，必须写入 DATA-CONTRACT 支持矩阵并整表/行级明确跳过，而不是把合法数字当坏值。可给 parseScaledDecimal 增加指数写法或用十进制定点解析。

## 修复判据

- 复现命令 exit 0，且OOXML 数值 <v> 使用数值词法，1.2E+6 表示 1200000 → 120000000 分；百分比 1.3E-1 加 percent 格式表示 13% → 1300 bp，表应可读并得到 13.00%/13%。
- 负控：相邻合法写法/旧行为不回归；补永久守卫（见修法）。

## 复现文件

- [03-xlsx-scientific-notation.ts](../../../tests/repro/BUG-032/03-xlsx-scientific-notation.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/money.ts",
    "packages/dsh-deals-butler/src/engine/xlsx.ts",
    "tests/engine/hunt-parser-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-032\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-032"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-032\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-parser-fixes.contract.test.ts"
  }
}
```
