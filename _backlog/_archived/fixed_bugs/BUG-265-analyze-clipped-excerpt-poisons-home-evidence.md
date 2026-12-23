---
status: 已修
severity: P1
opened: 2026-12-23
source: runtime
---

# BUG-265：analyze写入截断摘录后永久污染首页已核验快照证据为verified:false

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane D（RE-51 Ch.04 Host↔Tools↔session-evidence 跨面污染演练）

## 症状
某份首页快照证据（原文 >700 字，带 `…` 截断）原本 `/deals-butler/evidence` 返回 `verified: true, hasHighlight: true`；任一会话调用 `deals_analyze_deal` 传入该截断摘录后，首页快照（无 `scope=session`）再次打开同一证据被永久污染为 `verified: false, hasHighlight: false, reason: '原文摘录在当前原文文件中找不到'`，直到 Host 进程重启。

## 分诊与授权
- 严重级：P1 — 会话级工具调用跨面/跨会话永久污染首页已核验证据
- 表面 / 边界：Host + Tools + `session-evidence`（`host/index.ts:288-295`、`tooling.ts:550-558`、`evidence.ts:13-22`） / ② 行为与跨组件状态
- DSH 不变量：跨面隔离 / 证据真实性
- 触及面：公共行为 / 证据核验路由
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-d/repro-check-all.mjs`
边界：`packages/dsh-deals-butler/src/host/index.ts:288-295` — 实际输出：
```text
=== FINDING 2: clipped-prefix home evidence poisoned to verified:false by deals_analyze_deal ===
evidenceId: ev_37047d7849b654a6c215 clipped: true
BEFORE: { ok: true, verified: true, hasHighlight: true }
AFTER : {
  ok: true,
  verified: false,
  hasHighlight: false,
  reason: '原文摘录在当前原文文件中找不到'
}
```

## 根因（假设 → 已证）
`evidenceIdOf` 不含 `verified` 与 `scope`，`deals_analyze_deal` 调用的 `checker.check()` 不支持 `allowClippedPrefix`，将截断摘录判为 `verified: false` 后写入进程级共享 `session-evidence` Map；而 `host/index.ts:295` 无条件让 `sessionEvidence.verified === false` 覆盖首页快照已核验记录（BUG-201 修复副作用）。

## 牵出的失败类
进程级共享缓存无 scope 隔离导致跨面状态污染（BUG-201 副作用）｜处置：本轮仅建卡。

## 修法

Scoped sessionEvidence override strictly to scope=session requests in host/index.ts so unverified/clipped session analyze excerpts never poison verified home-snapshot evidence; updated BUG-201 test to pass scope=session matching real client callers.

## 修复判据

- Home-snapshot request (no scope=session) returns verified:true with highlight even after clipped analyze call
- Session request (scope=session) returns verified:false with no highlight (BUG-201 preserved)
- BUG-095 ad-hoc verified analyze evidence still opens cleanly when snapshotEvidence is absent

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/host/index.ts",
    "tests/tools/evidence-route-verified.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-201: evidenceId includes verified flag so unverified analyze excerpt never collides with snapshot copy (367.844958ms)"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/evidence-route-verified.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/host/index.ts",
    "tests/tools/evidence-route-verified.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-201: evidenceId includes verified flag so unverified analyze excerpt never collides with snapshot copy (367.844958ms)"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/evidence-route-verified.contract.test.ts"
  }
}
```
