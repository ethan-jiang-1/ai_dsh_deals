---
status: 已修
severity: P2
opened: 2026-12-20
source: audit
---

# BUG-040：V2 新增的 财务/应收对账.csv 与 原始资料/L1/来源状态.json 没有进入模型唯一的数据合同 skill（也未进 DATA-CONTRACT 输入格式表），模型不知道这两项输入

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/design/DATA-CONTRACT.md#M1-生意总览（L183–L184 声明两个 V2 可选输入）；packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md#L1 本地只读导出（全文）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-02 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

`grep -n '应收对账\|来源状态' .../deals-data-contract/SKILL.md` 无输出；整个 skill 的目录清单只列 `销售/`、`报价/`、`快照/`、`规则.json`、`原始资料/`、`原始资料/L1/`。DATA-CONTRACT 的「目录与读取面」目录树与「输入格式」表也未列 `财务/应收对账.*` 或 `来源状态.json`（只在 M1 的正文 bullet 与 L1 段里一句话）。在 deals 会话里 `read` 被 workspace guard 限制，仓库 docs 通常不在工作区，模型拿不到这两项的唯一说明。

预期：deals-data-contract 号称解释生意管家的 L0 数据目录、表头、证据来源字段、规则文件与缺失处理；V2 落地的 `财务/应收对账.csv`、`原始资料/L1/来源状态.json` 及对应字段应在目录/输入说明里出现，至少让模型在解释「为什么读不到/为什么有滞后」时知道它们存在。

## 分诊与授权

- 严重级：P2 — P2：V2 已把这两项输入当已交付能力写进合同与首页，但模型可见的数据合同没有同步；用户问「为什么有滞后标识/应收对账」时模型只能按旧 skill 回答读不到或误说未接入。
- 表面 / 边界：合同与文档审计 / packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md、docs/design/DATA-CONTRACT.md
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-02.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-02.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/design/DATA-CONTRACT.md#M1-生意总览（L183–L184 声明两个 V2 可选输入）；packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md#L1 本地只读导出（全文）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-02 断言复跑；受影响文件：packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md、docs/design/DATA-CONTRACT.md。
- 备注：自证伪：这两项不是必须文件（可选、缺文件静默）；但合同把它们列为 V2 正式口径能力，且 skill 自称「解释 L0 数据目录、表头…缺失处理」，遗漏它们就是 skill 与合同漂移。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-02 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-02.ts](../../../tests/repro/BUG-040/repro-AD-02.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-040/audit-repro-doc-drift.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、合同指纹更新、verify 通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "docs/design/DATA-CONTRACT.md",
    "packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md",
    "tests/checks/hunt-doc-fixes.contract.test.ts",
    "docs/verification/CONTRACT-TEST-MAP.md"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-040\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-040"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-040\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  }
}
```
