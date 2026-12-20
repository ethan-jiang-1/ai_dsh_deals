---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-036：xlsx 的 CDATA 文本在取文后被再次解码实体：字面 `A &amp; B` 静默变 `A & B`

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 差分：xlsx CDATA 文本 `A &amp; B` 的字面值 vs XML 1.0 语义；decodeXmlText 先替换 CDATA 再 decodeXml，实体被二次解码成 `A & B`

## 症状

decodeXmlText 先把 CDATA 段替换成内部文本，再把替换结果交给 decodeXml 做实体解码，读到 `A & B`。同一函数用于 sharedStrings、inlineStr 与 <v>，可改变业务文本/标识/摘录。

预期：XML 1.0 规定 CDATA 内容不展开实体；<![CDATA[A &amp; B]]> 的单元格值必须是字面 `A &amp; B`。

## 分诊与授权

- 严重级：P2 — 合法 XML 文本被静默改写，值不再是原文；可造成证据摘录校验失败或名称错配。P2（生产用 CDATA 的写出器相对少）。
- 表面 / 边界：数据合同 / 引擎数据读取与解析 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-parsers/repros/08-xlsx-cdata-double-decode.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#同名-xlsx-工作簿 (L69: sharedStrings 与 inline 字符串支持)

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/xlsx.ts:42-44（decodeXml 24-39）

不是合同明示不支持的形态；CDATA 应在不展开实体的前提下拼接。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫。

## 修法

CDATA 段必须原样拼接后再只对非 CDATA 段做实体解码（解析成 token 而不是先 replace 再 decode）；补 CDATA 中含 `&amp;`/`&#x...;` 的往返断言。

## 修复判据

- 复现命令 exit 0，且XML 1.0 规定 CDATA 内容不展开实体；<![CDATA[A &amp; B]]> 的单元格值必须是字面 `A &amp; B`。
- 负控：相邻合法写法/旧行为不回归；补永久守卫（见修法）。

## 复现文件

- [08-xlsx-cdata-double-decode.ts](../../../tests/repro/BUG-036/08-xlsx-cdata-double-decode.ts)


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
    "command": "node --test --test-name-pattern \"BUG-036\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-036"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-036\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-parser-fixes.contract.test.ts"
  }
}
```
