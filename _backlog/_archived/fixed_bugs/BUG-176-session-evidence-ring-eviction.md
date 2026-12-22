---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-176：会话级 evidence 512 ring 淘汰（或重启）后，早先 analyze 的 verified 芯片 evidenceRouteCompatible=true 却 404 EVIDENCE_NOT_FOUND

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 有界 registry：第 513 条 evidence 登记后查第 1 条 evidenceId 的 host evidence 路由。

## 症状

会话级 evidence 512 条 ring 淘汰（或进程重启）后，早先 deals_analyze_deal 的 verified 证据芯片 evidenceRouteCompatible=true 却 404 EVIDENCE_NOT_FOUND（文案称「数据可能已变化」）：第 513 条 analyze 证据登记后，第 1 条 evidenceId 的 GET 返回 404；进程重启同样清空 registry（仅进程内 Map），而会话日志里的 chip 与 evidenceRouteCompatible=true 是持久的。

## 分诊与授权

- 严重级：P2（边缘）— 触发需同一进程 513 条 evidence 或一次重启；EVIDENCE.md/OPERATIONS 未写 512 上限，也没告知「会话级证据仅本次进程内有效」。
- 表面 / 边界：engine（session-evidence.ts）+ host（/deals-butler/evidence）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/tools-followup/repro-002-session-evidence-ring-eviction.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:25（evidenceRouteCompatible:true 时 chip 才可打开）；BUG-095 已交付「session-level analyze evidence opens through the host evidence route」；session-evidence.ts 注释承诺同上。

## 根因（假设 → 已证）

已证 — session-evidence.ts:20-41 的 MAX_SESSION_EVIDENCE=512 ring（store.delete 最旧）；tooling.ts:556 rememberSessionEvidence(root, ev) 逐条登记；host/index.ts:279 findSessionEvidence 落空后直接 404。

## 修法

session-evidence 去掉 512 ring 淘汰（in-process registry 保留本进程全部证据），旧证据芯片不再 404。

## 牵出的失败类

同「有界内存 registry 淘汰后旧证据芯片 404」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（淘汰后 chip 仍能打开原文，或明确标「已过期，不可用」而非「数据已变」）；修前 exit 1。
- 负控/邻接：正常 200 路径不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-evidence.ts",
    "tests/tools/tool-boundary-edge.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/tools-followup/repro-002-session-evidence-ring-eviction.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/tools-followup/repro-002-session-evidence-ring-eviction.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/tool-boundary-edge.tooling.test.ts"
  }
}
```
