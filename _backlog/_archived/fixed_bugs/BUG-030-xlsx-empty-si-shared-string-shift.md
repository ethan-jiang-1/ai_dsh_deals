---
status: 已修
severity: P1
opened: 2026-12-20
source: contract
---

# BUG-030：xlsx sharedStrings 的合法空 `<si/>` 被跳过，后续字符串索引整体前移，静默读错金额

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 差分/变形：构造含合法空 `<si/>` 的 xlsx（重复共享字符串让表头错位后仍可读）并与期望值对拍；readSharedStrings 跳过自闭合 `<si/>` 让后续索引前移，loadTable 静默 read 错值

## 症状

`readSharedStrings` 的 siRe 只匹配成对 `<si>...</si>`，遇到 `<si/>` 不 push 空串，导致之后所有索引前移一位。同一工作簿实际读为 quarter=9999、target=8888，status=read 且无 warning，未报错。

预期：`<si/>` 占用一个 shared string 索引（空字符串），后续索引保持不变。示例工作簿按 XML 语义应读为 quarter=2026Q4、target=100，loadTable status=read。

## 分诊与授权

- 严重级：P1 — 合法 xlsx 被静默读成另一个金额，且表状态为 read、可继续作为「已证实」表格证据进入总览/报价；错算无告警，P1。
- 表面 / 边界：数据合同 / 引擎数据读取与解析 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-parsers/repros/01-xlsx-shared-string-index.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#同名-xlsx-工作簿 (L69: 支持 sharedStrings；L40: 表以同名 .xlsx 读取；值必须正确)

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/xlsx.ts:200-208

复现夹具故意放置重复共享字符串，让表头在错位后仍命中必需列，因此失败是静默错值而非显式拒绝；不含这些重复串时同一根因会表现为表头缺列、整表跳过。`<si/>` 是 CT_Rst 的合法空内容写法；非 BUG-007。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫。

## 修法

`readSharedStrings` 的 `<si>` 扫描要支持自闭合 `<si/>`（含任意属性、命名空间前缀），每个 `<si>` 元素都 push（空内容 push 空串），不能跳过 XML 元素导致索引错位；补 self-closing / 多 run / rPh 邻接回归。

## 修复判据

- 复现命令 exit 0，且`<si/>` 占用一个 shared string 索引（空字符串），后续索引保持不变。示例工作簿按 XML 语义应读为 quarter=2026Q4、target=100，loadTable status=read。
- 负控：相邻合法写法/旧行为不回归；补永久守卫（见修法）。

## 复现文件

- [01-xlsx-shared-string-index.ts](../../../tests/repro/BUG-030/01-xlsx-shared-string-index.ts)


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
    "command": "node --test --test-name-pattern \"BUG-030\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-030"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-030\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-parser-fixes.contract.test.ts"
  }
}
```
