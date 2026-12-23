---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-214：Host 重启后持久化 evidenceRouteCompatible:true 的 analyze 证据芯片永久 404（BUG-176 只修了 512 ring）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L3 进程重启差分：进程 A analyze 持久化 evidenceRouteCompatible=true 的 meta；子进程（模拟重启）走同一 evidenceId → EVIDENCE_NOT_FOUND

## 症状

进程 A 的 deals_analyze_deal 返回并持久化 evidenceRouteCompatible:true 的 meta 与 evidenceId ev_934d1e5b6294cce8026b（verified true）；重启（新进程）后同 evidenceId 走 /deals-butler/evidence → 404 EVIDENCE_NOT_FOUND「当前快照里没有这条证据；数据可能已变化，请重新读取后再试。」。重启是常规操作（pnpm start / 升级），会话日志里 chip 与 meta 仍在，点开即 404。BUG-176 标题写「或重启」但修法只删了 512 ring，session-evidence.ts 仍是进程内 Map。

## 分诊与授权

- 严重级：P2 — 持久化提示可打开（evidenceRouteCompatible:true）的证据在重启后永久 404。
- 表面 / 边界：engine session-evidence + host route / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node --experimental-strip-types /tmp/lane3/repro-L3-3-restart-evidence-404.ts（lead 复跑 exit 1）：

  进程 A：persisted meta evidenceRouteCompatible=true, evidenceId ev_934d…
  新进程：fresh-process route 404 {"ok":false,"code":"EVIDENCE_NOT_FOUND",…}

期望：200，或明显「已过期（重启失效）不可用」的 code/提示（BUG-176 判据原文）。

## 根因（假设 → 已证）

session-evidence.ts:25,46-57 是模块级 new Map；host/index.ts:288-291；tooling.ts:557 登记。

## 牵出的失败类

重启后 evidence 404，第 2 次｜BUG-176 残留｜处置：待用户决定修复。


## 修法

坚守只读边界（不在 快照/ 外落盘）；InlineEvidenceViewer 在画布模式带 scope=session，路由对缺失的会话级证据明确返回 404 SESSION_EVIDENCE_EXPIRED 与「已随服务重启失效」提示，普通 EVIDENCE_NOT_FOUND 亦补充说明。

## 修复判据

scope=session 且进程内存无该记录时返回 404 code=SESSION_EVIDENCE_EXPIRED 且 message 含「重启失效」。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-214

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "tests/tools/evidence-route-verified.contract.test.ts"
  ],
  "red": {
    "command": "node --experimental-strip-types /tmp/lane3/repro-L3-3-restart-evidence-404.ts",
    "exit": 1,
    "output": "fresh-process route 404 {\"ok\":false,\"code\":\"EVIDENCE_NOT_FOUND\"}"
  },
  "green": {
    "command": "node --test tests/tools/evidence-route-verified.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/evidence-route-verified.contract.test.ts"
  }
}
```
