---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-266：工具视图打开研判证据未传scope=session，重启后仍返EVIDENCE_NOT_FOUND

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane D（RE-51 Ch.04 多出口契约对拍，BUG-214 残留排查）

## 症状
在主 `tool.call.toolview` 表面（`DealsAnalyzeToolView` → `EvidenceSidebarTab`），点击研判证据打开右侧栏时未向 `/deals-butler/evidence` 传递 `scope=session`，Host 重启后仍返回 `EVIDENCE_NOT_FOUND` 而非 BUG-214 要求的 `SESSION_EVIDENCE_EXPIRED` 及重启过期提示。

## 分诊与授权
- 严重级：P1 — BUG-214 契约在主工具视图出口未生效，误导用户排查原文丢失
- 表面 / 边界：client 面板（`toolview.ts:124-148, 272-286`） / ② 行为
- DSH 不变量：跨组件契约一致
- 触及面：公共行为 / 证据路由调用
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — 代码走查 + 对比 `session-desk-view.ts:124` 与 `host/index.ts:288-300`
边界：`packages/dsh-deals-butler/src/client/toolview.ts:124-148, 272-286` — `DealsAnalyzeToolView` 调用 `sidebarRight.openContent(EVIDENCE_TAB_KIND, ...)` 未传 `scope: 'session'`，`EvidenceSidebarTab` 构造 `/deals-butler/evidence?${query.toString()}` 时从未追加 `scope`。

## 根因（假设 → 已证）
BUG-214 修复仅更新了 `session-desk-view.ts` 的 `InlineEvidenceViewer`，漏改 `toolview.ts` 的主证据侧栏出口。

## 牵出的失败类
多出口只修一处（BUG-214 残留）｜处置：本轮仅建卡。

## 修法

Passed scope: "session" from DealsAnalyzeToolView to sidebarRight.openContent(EVIDENCE_TAB_KIND, ...) and forwarded params.scope in EvidenceSidebarTab /deals-butler/evidence query (including effect deps).

## 修复判据

- DealsAnalyzeToolView passes scope: session
- EvidenceSidebarTab appends scope=session when present and omits it when absent
- Snapshot toolviews do not attach scope=session

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "tests/tools/toolview-contract.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-266: DealsAnalyzeToolView passes scope=session and EvidenceSidebarTab forwards scope to /deals-butler/evidence — AssertionError: undefined !== \"session\""
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/toolview-contract.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "tests/tools/toolview-contract.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 1,
    "output": "✖ BUG-266: DealsAnalyzeToolView passes scope=session and EvidenceSidebarTab forwards scope to /deals-butler/evidence — AssertionError: undefined !== \"session\""
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts tests/tools/tool-contract.contract.test.ts tests/tools/mcp-readonly-guard.tooling.test.ts tests/tools/read-boundary.tooling.test.ts tests/tools/presentation-meta-fusion.contract.test.ts tests/engine/projection-coverage.contract.test.ts tests/host/host-route.test.ts tests/tools/evidence-route-verified.contract.test.ts tests/tools/toolview-contract.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/toolview-contract.contract.test.ts"
  }
}
```
