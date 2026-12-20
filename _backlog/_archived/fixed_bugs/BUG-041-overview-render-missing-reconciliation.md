---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-041：deals_overview 的模型可见 render 文本完全不包含 V2 刚交付的 collections.reconciliation（金蝶/2,450,000 只在首页结构里）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/design/DATA-CONTRACT.md#M1-生意总览（L183：可选财务应收对账，独立挂载在 collections.reconciliation）；docs/design/EVIDENCE.md#回放与审计（L88：工具结果是模型可见的文本，包含数字、风险、出处与未知；tests 与 src/tools/render.ts 保证推导所需字段进入结果文本）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-03 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

实测：`runOverview` 返回 `collections.reconciliation.items[0].accountingArCents === 245000000`（金蝶云星空），但 `renderOverview` 全文不包含 `2450000`、`2,450,000` 或 `金蝶`；只在「数据源：已读 …财务/应收对账.csv（1 行）」出现文件名。`src/tools/render.ts` 完全没有 reconciliation 分支。

预期：`deals_overview` 的 output 里有 `collections.reconciliation.items[].accountingArCents` 等；模型按 skill 调用 `deals_overview` 时应能从返回文本看到「金蝶云星空 2,450,000」与对应证据，否则会话内无法解释首页上刚出现的应收对账卡。

## 分诊与授权

- 严重级：P2 — P2：首页能展示但会话工具看不到同一事实；EVIDENCE 明确要求推导所需字段进入模型文本，EVIDENCE 还强调「首页路由与工具调用同一个引擎，避免两套数字」，现在模型无法引用这份数据。
- 表面 / 边界：合同与文档审计 / packages/dsh-deals-butler/src/tools/render.ts、packages/dsh-deals-butler/src/engine/overview.ts
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-03.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-03.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/design/DATA-CONTRACT.md#M1-生意总览（L183：可选财务应收对账，独立挂载在 collections.reconciliation）；docs/design/EVIDENCE.md#回放与审计（L88：工具结果是模型可见的文本，包含数字、风险、出处与未知；tests 与 src/tools/render.ts 保证推导所需字段进入结果文本）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-03 断言复跑；受影响文件：packages/dsh-deals-butler/src/tools/render.ts、packages/dsh-deals-butler/src/engine/overview.ts。
- 备注：自证伪：工具 structured output 对象确实带 reconciliation，但 DSH 模型看到的 `output.render` 文本只有 render.ts 的返回（EVIDENCE L88 自述「工具结果是模型可见的文本」）。模型理论上可 read CSV 自查，但 skill 从未提该文件且不得心算合计，不构成合同要求的工具输出。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-03 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-03.ts](../../../tests/repro/BUG-041/repro-AD-03.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-041/audit-repro-doc-drift.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/render.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-041\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-041"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-041\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
