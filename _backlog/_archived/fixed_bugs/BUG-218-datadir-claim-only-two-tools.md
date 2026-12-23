---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-218：DATA-CONTRACT 说 deals_* 返回的数据目录可用于核对，但 overview/health/quote/snapshot 都不返回 dataDir

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L3 合同逐字对拍：DATA-CONTRACT.md:37 说文档与 deals_* 返回的数据目录可用于核对；实测只有 deals_scan 与 deals_analyze_deal 有 dataDir 字段

## 症状

DATA-CONTRACT.md:37 写「文档与 deals_* 返回的数据目录可用于核对」，但 deals_overview / deals_health / deals_quote / deals_snapshot 的返回值都没有 dataDir 字段（deals_scan 与 deals_analyze_deal 有）。当 Host preset 与 tools 读取面可能不一致时，合同指定的核对手段在 4/6 个工具里缺失。

## 分诊与授权

- 严重级：P2 — 合同声明与工具返回值不符（核对手段缺失）。
- 表面 / 边界：tools dataDir 返回面 / ④ 文档合同
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node --experimental-strip-types /tmp/lane3/repro-L3-7-datadir-claim.ts（lead 复跑）：

  deals_scan: true, deals_analyze_deal: true
  deals_overview / deals_health / deals_quote: false（deals_snapshot 亦无）

期望：四问工具至少能核对 dataDir，或文档改成只说 scan/analyze。

## 根因（假设 → 已证）

tooling.ts:374-381,403-411,434-442,654-657 直接返回 runOverview/runHealth/runQuotes/captureSnapshot 的结果，无 dataDir；对照 scan.ts:39。

## 牵出的失败类

dataDir 合同声明漂移，第 1 次｜处置：待用户决定修复。


## 修法

deals_overview、deals_health、deals_quote、deals_snapshot 四个工具返回值补齐 dataDir: root，与 deals_scan/deals_analyze_deal 及 DATA-CONTRACT.md:37 对齐。

## 修复判据

四个工具返回值均为非空字符串 dataDir。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-218

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/analyze-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-218\"",
    "exit": 1,
    "output": "BUG-218 RED: deals_overview missing dataDir"
  },
  "green": {
    "command": "node --test tests/tools/analyze-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/analyze-boundary.contract.test.ts"
  }
}
```
