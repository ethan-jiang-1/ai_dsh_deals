---
status: 已修
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-444：DealsSessionDeskView 对首页快照标签页无条件传 scope=session 到 /deals-butler/evidence，回归 BUG-265

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 恢复 BUG-265 快照证据与会话证据 scope 分离契约。

## 抓法

读 session-desk-view.ts:989-997 与 host/index.ts:533-548 并对照 BUG-265 契约复现

## 症状

在 `DealsSessionDeskView` 中查看基于首页快照的报价、商机或回款标签页（并非 `audit:` 核查档案也并非 `canvas:` 会话画布）并点击证据芯片时，组件仍无条件向 `/deals-butler/evidence` 传递 `scope=session`。这直接翻转了 Host 端 `snapshotEvidence ?? sessionEvidence` 的查找优先级，导致若曾有会话级裁剪/未核验摘录共享同一 `evidenceId`，首页已核验快照证据会被污染降级为 `verified: false` 且丢高亮（回归 `BUG-265`），或在快照变更时错报 `SESSION_EVIDENCE_EXPIRED`。

## 复现

1. 检查 `packages/dsh-deals-butler/src/client/session-desk-view.ts:989-997`：`h(InlineEvidenceViewer, { ..., scope: 'session', ... })` 无条件硬编码 `scope: 'session'`。
2. 对照 `packages/dsh-deals-butler/src/host/index.ts:533-548`：传入 `scope=session` 时强制走 `sessionEvidence ?? snapshotEvidence`。
3. 静态/契约检查实测：`unconditionalScopeSession=true`。

## 根因定位

修复 `BUG-421` 时为让纯 `audit:` 档案能走 `scope=session`，将 `session-desk-view.ts:994` 从按 `activeCanvas` 条件判断改成了无条件硬编码 `scope: 'session'`，误伤了同一组件渲染的首页快照标签页（Quote/Deal/Collection）。（附带观察：第 990 行 `asOf: snapshot?.asOf ?? activeCanvas?.asOf ?? ''` 在纯 `audit:` 场景还漏掉了 `activeAudit?.asOf`。）

## 预期合同

严格遵守 `BUG-265` 与 `host/index.ts:538-539` 注释：只有 `activeAudit` 或 `activeCanvas` 会话级视图才传 `scope: 'session'`；首页快照标签页不传 `scope`。

## 根因

同上（已证）。

## 修法

`session-desk-view.ts` 改为仅在 `activeAudit || (activeCanvas && DealCanvasPanel)` 会话标签页传 `scope: "session"`（并回退 `activeAudit?.asOf`）；Quote/Deal/Collection 首页快照标签页保持 `scope: undefined`，同时新增静态守卫禁止无条件 `scope="session"`。

授权：用户 2026-12-26 /goal 授权（Wave 2 W2-B）

## 牵出的失败类
mistakeClass: evidence-scope-regression

修复一个视图的 `scope` 时改为全局硬编码，破坏了共享查看器在另一数据源上的 `BUG-265` 隔离防线。

## 证据面与未验证边界

- 已证：源码精确行号核对 + Host `host/index.ts` 行为与 `BUG-265` 契约测试对照。
- 未证：未在浏览器内同时构造同 ID 冲突的 session + snapshot 证据双写场景。

## 修复判据

1. `session-desk-view.ts:994` 改为 `scope: (activeAudit || (activeCanvas && typeof deps.DealCanvasPanel === 'function')) ? 'session' : undefined`，且 `asOf` 回退链补上 `activeAudit?.asOf`。
2. 增加单测覆盖 Quote/Deal/Collection 标签页不发送 `scope=session`、Audit/Canvas 标签页发送 `scope=session`。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W2-B/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：`session-desk-view.ts` 改为仅在 `activeAudit || (activeCanvas && DealCanvasPanel)` 会话标签页传 `scope: "session"`（并回退 `activeAudit?.asOf`）；Quote/Deal/Collection 首页快照标签页保持 `scope: undefined`，同时新增静态守卫禁止无条件 `scope="session"`。
- 未验证边界：跨重启会话证据过期提示的人工复核未执行；单测与静态守卫已锁定。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "tests/client/wave2-session-desk-and-dock.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/session-desk.client.test.ts tests/client/wave2-session-desk-and-dock.client.test.ts",
    "exit": 1,
    "output": "BUG-444: InlineEvidenceViewer unconditionally passed scope=\"session\" on Quote/Deal/Collection snapshot tabs"
  },
  "green": {
    "command": "node --test tests/client/session-desk.client.test.ts tests/client/wave2-session-desk-and-dock.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-session-desk-and-dock.client.test.ts"
  },
  "mistakeClass": "evidence-scope-regression",
  "leverageLayer": "L1"
}
```
