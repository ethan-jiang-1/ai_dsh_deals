---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-157：指向默认数据目录的符号链接别名作为 dataDir 时 evidenceRouteCompatible 误判 false（BUG-073 残留变体）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 路径形状：默认目录的符号链接别名 dataDir，evidence 200 但 compatible=false。

## 症状

指向默认数据目录的符号链接别名 dataDir 被 evidenceRouteCompatible 误判 false，但同一 evidenceId 的 evidence 路由实测 200（BUG-073 残留变体）。

## 分诊与授权

- 严重级：P2 — 证据路由能开却隐藏「回首页锚点」入口（假 false）。
- 表面 / 边界：tools（presentation-meta.ts evidenceRouteCompatible）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/tools-host/repro-002-symlink-alias-compat.ts`（exit 1 = 缺陷复现）。

依据：docs/design/EVIDENCE.md:25 只在非默认目录标 evidenceRouteCompatible:false；BUG-073 已修「用解析后的路径而不是字符串形状判定」。

## 根因（假设 → 已证）

已证 — presentation-meta.ts:73-79 先做字符串形状过滤，未走到 realpath 比较。

## 修法

evidenceRouteCompatible 改 realpath 解析比较（显式 args.dataDir 按 dirname(defaultDataDir) 解析），symlink alias 不再误判 false。

## 牵出的失败类

同 BUG-073「evidenceRouteCompatible 路径形状」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（别名 dataDir 的 compatible 应为 true）；修前 exit 1。
- 负控/邻接：真非默认目录仍 false。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "tests/tools/tool-boundary-edge.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/tools-host/repro-002-symlink-alias-compat.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/tools-host/repro-002-symlink-alias-compat.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/tool-boundary-edge.tooling.test.ts"
  }
}
```
