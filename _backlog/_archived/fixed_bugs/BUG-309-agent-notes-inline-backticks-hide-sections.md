---
status: 已修
severity: P1
opened: 2026-12-23
source: gate
---

# BUG-309：agent-notes把单行反引号当围栏开头，屏蔽后续违禁节

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 Agent Notes 门禁元变异探针）

## 症状
在 `implemented` Agent Note 中写一行闭合反引号 ```` ```inline``` ```` 后，后续的违禁标题 `## Proposal` 和重复 `Status: proposed` 全部被当作代码块内部而跳过检查（0 报错）。

## 分诊与授权
- 严重级：P1 — Agent Notes 必填/禁填结构门禁被单行反引号静默关闭（BUG-226 同族）
- 表面 / 边界：门禁（`checks/agent-notes.ts:21-40`） / ② 门禁
- DSH 不变量：fail-closed
- 触及面：门禁合同
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/verify-clean.ts`（`agent-note inline ```inline``` hides banned ## Proposal & Status:` 产生 0 条 `verifyAgentNotes` 问题）。
边界：`checks/agent-notes.ts:21-40`。

## 根因（假设 → 已证）
`linesOutsideFences` 只用 `/^(`{3,}|~{3,})/` 判断围栏开启，未检查同一行是否已闭合（对比 `checks/backlog.ts:222`）。

## 牵出的失败类
围栏状态机缺陷（BUG-226 兄弟）｜处置：本轮仅建卡。

## 修法

Updated linesOutsideFences() in checks/agent-notes.ts to ignore backtick lines that close on the same line (trimmed.slice(len).includes("`")), preventing inline code spans like ```inline``` from opening a fenced block and hiding subsequent banned headings or duplicate Status lines.

## 修复判据

- Single-line closed backtick spans do not suppress subsequent headings or Status lines
- Real multi-line backtick and tilde fences continue to be stripped properly

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "checks/agent-notes.ts"
  ],
  "red": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-309: missing required section ## Decision/## Consequences/## Alternatives considered after ```inline``` (banned ## Proposal and duplicate Status: proposed hidden)"
  },
  "green": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts tests/checks/package-manifest.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/agent-notes.test.ts"
  }
}
```
