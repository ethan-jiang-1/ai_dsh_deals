---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-292：L1把代码围栏内的#注释误当标题，导致误归属商机并破坏首段摘录

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04 L1 Markdown 代码围栏对抗测试）

## 症状
L1 文档中 ```bash 代码块内的 `# 讨论甲公司竞品` 注释被识别为 Markdown 一级标题，触发商机归属（`OPP-1`）并令互动摘录变成无意义的 `"```bash"`。

## 分诊与授权
- 严重级：P1 — 代码注释污染文档标题、商机归属与原文摘录（与 BUG-016/018/196 不同）
- 表面 / 边界：数据合同/引擎（`l1.ts:86-92, 94-117`） / ② 行为
- DSH 不变量：不适用（证据真实性）
- 触及面：数据合同 / L1 解析
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/05-deep-verify.ts`（第 1 节）
边界：`packages/dsh-deals-butler/src/engine/l1.ts:86-92, 94-117` — 实际输出：
```text
  {
    "file": "原始资料/L1/2026-12-10-code.md",
    "opp": "OPP-1",
    "date": "2026-12-10",
    "sub": "是",
    "summary": "讨论甲公司竞品",
    "excerpt": "```bash"
  },
  {
    "file": "原始资料/L1/2026-12-10-OPP-1-code2.md",
    "opp": "OPP-1",
    "date": "2026-12-10",
    "sub": "是",
    "summary": "deploy script",
    "excerpt": "```bash"
  },
```

## 根因（假设 → 已证）
`firstHeading` 与 `paragraphsOf` 均未跟踪 fenced code block 状态。

## 牵出的失败类
Markdown 块状态机缺失（与 `checks/agent-notes.ts` 同族）｜处置：本轮仅建卡。

## 修法

Added fenced code block tracking (``` and ~~~) in both firstHeading and paragraphsOf (switched paragraphsOf to line-by-line scanning so blank lines inside fences stay inside the fence).

## 修复判据

- # lines inside fenced code blocks are not treated as headings or used for opp attribution
- Opening code fence lines do not become paragraph excerpts

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "tests/engine/l1.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-292: # comments inside fenced code blocks are ignored by heading and paragraph extraction (4.147291ms)\n  AssertionError [ERR_ASSERTION]: BUG-292: code comment must not become title\n  + actual - expected"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/l1.test.ts"
  }
}
```
