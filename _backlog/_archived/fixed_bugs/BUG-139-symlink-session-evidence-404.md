---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-139：config.dataDir 经符号链接时 deals_analyze_deal 证据芯片 evidenceRouteCompatible=true 但 /deals-butler/evidence 404

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 路径规范形 + Host 路由：config.dataDir 走符号链接，调用 analyze 拿 evidenceId 再走 host evidence 路由，看 session-evidence registry key 是否同形。

## 症状

config.dataDir 经符号链接时（如 macOS `/tmp`→`/private/tmp`、用户把数据目录挂成链接），`deals_analyze_deal` 结果里 `evidenceRouteCompatible=true` 的 evidence 芯片，GET `/deals-butler/evidence?id=<evidenceId>&asOf=...` 返回 404 `EVIDENCE_NOT_FOUND`（「当前快照里没有这条证据；数据可能已变化，请重新读取后再试。」）。

tools 的 dataRoot 是 realpath，Host 的 dataDir 是 resolve 后的未 realpath 路径；session-evidence registry 的 key 不同 → miss。

## 分诊与授权

- 严重级：P1 — analyze 的 verified 原文证据在所有经符号链接配置的数据目录下永远打不开，用户还被告知「数据可能已变化」；BUG-095 的 session evidence registry 回归面。
- 表面 / 边界：tools → host（evidence route）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/tools-host/repro-001-symlink-session-evidence.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:25（evidenceRouteCompatible:true 时 toolview 才打开右栏证据标签）；docs/design/ARCHITECTURE.md:59（/deals-butler/evidence 按 evidenceId 解析）；BUG-095 已交付「deals_analyze_deal verified evidence opens through the host evidence route」。

代码：src/tools/tooling.ts:276 绝对 config dataDir 走 realpathIfExists 得 realpath，并以此为 session-evidence registry key（session-evidence.ts:23-25；tooling.ts:556 rememberSessionEvidence(root, ev)）；src/host/index.ts:258 的 dataDir=resolveDataDir(config) 未 realpath，index.ts:279 findSessionEvidence(dataDir, id) 用该 key 必 miss。presentation-meta.ts 的 evidenceRouteCompatible 用 realpath 比较判 true（BUG-071/073 修法）。

## 根因（假设 → 已证）

已证 — registry key 一侧 realpath 一侧 resolve，key 不一致。

## 修法

session-evidence registry 的 key 统一为 canonical(realpath) dataDir（host 与 tool 走同一 key），符号链接配置下证据芯片的 evidence 路由不再 404。

## 牵出的失败类

同「同一路径的两种规范形（realpath vs resolve）做 Map key」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（evidence route 200）；修前 exit 1。
- 负控/邻接：普通绝对/相对 dataDir 的 evidence route 继续 200；同 dataDir 不同写法（别名）要共用 key。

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
    "command": "node tests/helpers/hunt2/tools-host/repro-001-symlink-session-evidence.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/tools-host/repro-001-symlink-session-evidence.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/tool-boundary-edge.tooling.test.ts"
  }
}
```
