---
status: 已修
severity: P1
opened: 2026-12-23
source: gate
---

# BUG-306：checks/backlog.ts的fixEvidence硬编码REPO_ROOT且允许guard.path越界

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 门禁可重入与路径越界测试）

## 症状
`verifyBacklog({ root: copy })` 检查 `fix-evidence.guard.path` 时硬编码了仓库根 `REPO_ROOT` 而非传入的 `root`，且不拦截 `../../../../../../../../etc/hosts` 等越界路径（0 条 `guard.path` 错误）。

## 分诊与授权
- 严重级：P1 — 隔离测试仓误读真实仓且守卫路径可穿越出仓根
- 表面 / 边界：门禁（`checks/backlog.ts:469`） / ② 门禁
- DSH 不变量：fail-closed
- 触及面：门禁合同
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/probe-3-4-build-bugs.ts`（用例 `4c`, `4c-2`）
边界：`checks/backlog.ts:469` — 实际输出：
```text
=== 4c: verifyBacklog({ root: copy }) with valid guard.path in copy ===
["_backlog/_archived/fixed_bugs/BUG-999-root-mismatch.md: fix-evidence.guard.path 不存在：tests/only-in-copy.unit.test.ts", ...]
=== 4c-2: verifyBacklog with guard.path = ../../../../etc/hosts ===
["_backlog/_archived/fixed_bugs/README.md: 索引没有列出卡片 _backlog/_archived/fixed_bugs/BUG-999-root-mismatch.md"]
```

## 根因（假设 → 已证）
`fixEvidence()` 调用 `existsSync(resolve(REPO_ROOT, guard.path))`，既未传入 `root` 也未验证 `isPathInside`。

## 牵出的失败类
门禁硬编码全局根 + 缺少包含性校验｜处置：本轮仅建卡。

## 修法

Passed root through verifyBugCard to fixEvidence() in checks/backlog.ts (replacing hardcoded REPO_ROOT) and enforced lexical containment rejecting absolute paths and ../ escapes outside root while preserving symlinked test fixture roots required by BUG-129.

## 修复判据

- verifyBacklog({ root: copy }) resolves guard.path relative to copy instead of REPO_ROOT
- Traversal guard.path like ../../../../../../../../etc/hosts is rejected with 越界 error
- BUG-129 repro-archive-not-atomic.ts remains green

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "checks/backlog.ts"
  ],
  "red": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-306: traversal guard.path must be rejected: []"
  },
  "green": {
    "command": "node --test tests/checks/backlog.test.ts && node --test tests/checks/gate-integrity-edge.contract.test.ts (BUG-129 pass)",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/backlog.test.ts"
  }
}
```
