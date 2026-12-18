---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-017：证据来源只排除中间表/快照，`规则.json` 等非原始资料文件也能被当成已证实原文

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

在信号表的来源文件指向 规则.json，调用 runHealth 检查风险是否仍被标为已发现/已证实。

## 症状

商机表 + 互动态表（空）+ 快照/信号可以构造一条信号的 `来源文件=规则.json`、`原文摘录=竞品提及`；数据目录内的 `规则.json` 实际含该字符串。`runHealth` 把 `competitor` 判为 `已发现`、`confidence: 已证实`，evidence 为 `{kind:'document', file:'规则.json', locator:'第 1 段', excerpt:'竞品提及', verified:true}`。但 `docs/design/DATA-CONTRACT.md:62` 规定证据来源「相对于数据目录，必须是原始资料」；`规则.json` 不是原始资料，也不是原文。

## 分诊与授权

- 严重级：P2 — 需要构造数据；但证据可信度边界被绕过，可把配置/数据文件当作原文支持风险。
- 表面 / 边界：engine/evidence（`readSourceFile` 的路径白名单只含扩展名和排除表/快照）+ health 证据校验 / ② 行为
- DSH 不变量：fail-loud / 只读证据边界
- 触及面：现有数据合同写明的来源范围
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时数据目录的直接引擎调用

```text
数据目录/销售/商机表.csv：OPP-A,项目甲,客户甲,张三,1000000,方案报价,2026-12-30,是,是
数据目录/销售/互动态.csv：仅表头
数据目录/销售/信号.csv：S1,OPP-A,2026-11-20,竞品提及,友商出现,规则.json,第 1 段,竞品提及
数据目录/规则.json：{"note":"竞品提及"}
```

调用 `runHealth(dataDir, { asOf: '2026-12-18' })`，`opportunities[0].risks` 的 `competitor` 为 `已发现`/`已证实`，证据如上。同目录其他非 `原始资料/` 的自定义 `.txt`/`.json` 也按同一检查路径可被验证。

边界：来源文件由信号/互动表提供；中间合同表与快照已被代码拒绝（`hardening.test.ts` 有回归），本缺陷是更宽的白名单遗漏。

## 根因（已证）

`readSourceFile` 只做数据目录 containment、扩展名、排除 `INTERMEDIATE_SOURCE_FILES` 与快照路径；没有要求来源路径位于 `原始资料/` 下（或等价 allowlist）。因此 `规则.json` 与任意数据目录内的 `.txt`/`.json` 都可作为 document evidence。

## 牵出的失败类

同一机制第 1 次：证据来源用 denylist 而非 allowlist，漏掉所有非原始资料数据文件。修复边界应同时保留下载/测试夹具在 `原始资料/` 的合法文件。

## 修法（初步）

将 document 证据来源限定在 `原始资料/`（保留 L1 子目录、符号链接/大小限制）；无法归属的路径返回明确的「不是原始资料」原因；补 `规则.json`、根目录自定义文本、合法原始资料三类测试。

## 修复判据

原文来源必须位于 `原始资料/` 下；将 `规则.json` 等根目录/数据文件放在信号来源时，证据校验失败且风险降为 `待核实`；`原始资料/...` 的合法原文仍能验证。

## 修复落地（2026-12-18）

`readSourceFile` 在非中间表模式要求 realpath 后的相对路径以 `原始资料/` 开头（含 L1）；表格/快照读取仍使用 allowIntermediate 例外。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/evidence.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/design/EVIDENCE.md",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-017' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-017' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
