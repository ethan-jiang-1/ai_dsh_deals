---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-095：deals_analyze_deal 的原文证据芯片标了可打开（evidenceRouteCompatible:true），但 /deals-butler/evidence 只在首页快照里找，必定 404 EVIDENCE_NOT_FOUND

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 入口链审计：用真实 demo 原文 + 摘录调 deals_analyze_deal，拿到 verified evidenceId；再走 Host EVIDENCE_PATH 的 resource handler（buildHomeSnapshot + findEvidenceById）实测 404。

## 症状

用 demo 的 `原始资料/2026-12-12-江北机场-标前沟通.md` + 摘录「江北机场」调用 deals_analyze_deal：evidence[0].verified=true、evidenceId=`ev_934d1e5b6294cce8026b`，canvas meta 标 `evidenceRouteCompatible=true` 且 evidenceRefs 含该 id（工具视图/证据芯片会变成可点击）。随后 GET `/deals-butler/evidence?id=ev_934d1e5b6294cce8026b&asOf=2026-12-21` 返回 404 `{"ok":false,"code":"EVIDENCE_NOT_FOUND","message":"当前快照里没有这条证据；数据可能已变化，请重新读取后再试。"}`。会话级 evidence 只存在于本次 tool args/result，永远不在 findEvidenceById 的首页快照搜索集里；所有 deals_analyze_deal 的证据芯片点了都 404。

## 分诊与授权

- 严重级：P1 — 新工具 verified 证据可点击却全部 404，用户无法看原文，还被告知「数据可能已变化」。
- 表面 / 边界：tools evidenceId ↔ host /deals-butler/evidence 路由 / ② 行为（Host resource handler 直接调用）
- DSH 不变量：证据可打开（原文路径同一入口）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-095/repro-canvas-evidence-route-404.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:25（`tool.call.toolview` 仅在 `evidenceRouteCompatible: true` 时通过 `sidebarRight.openContent` 打开右栏证据标签，按当前 dataDir 重算同一份首页快照解析 ID）；docs/design/DATA-CONTRACT.md:260（原文摘录经 createEvidenceChecker 校验）。

代码：src/host/index.ts:233-282（EVIDENCE_PATH 只 buildHomeSnapshot + findEvidenceById）；src/engine/home.ts:15-40；src/tools/presentation-meta.ts:214-230（evidenceRouteCompatible=true）；src/client/toolview.ts:266-283；src/client/session-desk-view.ts:119-130。

## 根因（假设 → 待证）

/deals-butler/evidence 的解析集合只有 home snapshot；deals_analyze_deal 的 evidence 只存在会话级 args/result，没有进入这个集合（路由也没有 analyze 证据解析通道）。需加会话级证据路由或把 evidenceRouteCompatible 标 false（并明示无法打开）。

## 修法

新增有界进程内 session-evidence registry（key=dataDir+evidenceId，512 条 ring）；deals_analyze_deal 的 run 把 verifiedEvidence 登记；/deals-butler/evidence 在首页快照 findEvidenceById 落空后回退查 registry，再走 readOriginalEvidence 打开原文。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-canvas-evidence-route-404.ts](../../../tests/repro/BUG-095/repro-canvas-evidence-route-404.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-evidence.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "tests/host/host-route.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-095' tests/host/host-route.test.ts",
    "exit": 1,
    "output": "AssertionError: analyze evidence route returned 404"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-095' tests/host/host-route.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/host/host-route.test.ts"
  }
}
```
