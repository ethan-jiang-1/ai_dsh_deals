---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-213：evidenceRouteCompatible 残余假阴性：默认 dataDir 在 workspace 子目录、显式 dataDir 是它的符号链接别名时路由 200 却标 false

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L3 路径别名差分：workspace=/ws，默认 dataDir=/ws/data/生意管家，/ws/link 指向它；deals_overview({dataDir:"link"}) → evidenceRouteCompatible=false 但同 chip 路由 200

## 症状

workspace=/ws，config dataDir=/ws/data/生意管家，/ws/link 是指向它的符号链接；deals_overview({dataDir:'link'}) → meta.dataDir 解析成真实路径，但 evidenceRouteCompatible=false，同 chip 的 /deals-butler/evidence 却返回 200。解析后是同一目录就应 true（EVIDENCE.md:25：只有非默认目录才标 false）。BUG-073/157 的解析式比较残留变体：此处 dirname(defaultDataDir) 不等于 workspace。

## 分诊与授权

- 严重级：P2 — 路由能开却隐藏回首页锚点胶囊/漂移入口（假阴性）。
- 表面 / 边界：tools presentation-meta / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node --experimental-strip-types /tmp/lane3/repro-L3-2-compat-nested-alias.ts（lead 复跑 exit 1）：

  meta.dataDir=/…/ws/data/生意管家 evidenceRouteCompatible=false chips=12
  同 chip evidence route status 200

期望：true。

## 根因（假设 → 已证）

presentation-meta.ts:65-91 只猜 resolve(req)、dirname(defaultDataDir)、dirname(resolvedDataDir) 三个候选，文本后缀 fallback 对 'link' 不中；tooling.ts:265-271 的 confine 结果已是 realpath。

## 牵出的失败类

evidence 兼容路径别名第 3 次｜BUG-073/157 残留｜处置：待用户决定修复。


## 修法

isEvidenceRouteCompatible 解析相对路径候选时逐级向上检查 defaultDataDir 祖先目录（覆盖嵌套子目录 + 工作区根符号链接别名）。

## 修复判据

defaultDataDir=/ws/data/生意管家 且显式 dataDir='link' 指向它时 evidenceRouteCompatible===true。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-213

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "tests/tools/evidence-route-verified.contract.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-213\"",
    "exit": 1,
    "output": "BUG-213 RED: Expected values to be strictly equal: false !== true"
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
