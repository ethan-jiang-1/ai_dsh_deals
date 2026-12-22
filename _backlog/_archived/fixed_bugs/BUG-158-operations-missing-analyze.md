---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-158：docs/operations/OPERATIONS.md 的「工具」表缺 deals_analyze_deal（注册 6 个只列 5 个）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 声明↔实现对拍：注册清单 6 工具与 OPERATIONS 工具表比对。

## 症状

docs/operations/OPERATIONS.md 的「工具」表缺 deals_analyze_deal：工具注册面 6 个、文档只列 5 个（deals_scan / overview / health / quote / snapshot）。

## 分诊与授权

- 严重级：P2 — 公共工具文档与注册清单不一致。
- 表面 / 边界：docs/operations（OPERATIONS.md）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/tools-host/repro-003-operations-missing-analyze.ts`（exit 1 = 缺陷复现）。

依据：packages/dsh-deals-butler/src/tools/AGENTS.md「新工具…同步 docs/operations/OPERATIONS.md 工具表」；tests/tools/tooling.test.ts 的注册清单含 deals_analyze_deal。

## 根因（假设 → 已证）

已证 — 加 deals_analyze_deal 时只更新了测试清单，没更新 OPERATIONS 工具表。

## 修法

OPERATIONS 工具表补 deals_analyze_deal 行；机械重算 CONTRACT-TEST-MAP 的 OPERATIONS 指纹。

## 牵出的失败类

同 BUG-044 类「文档/生成物计数漂移」。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（OPERATIONS 工具表列出 6 个工具与实现一致）；修前 exit 1。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "docs/operations/OPERATIONS.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "tests/tools/tool-boundary-edge.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/tools-host/repro-003-operations-missing-analyze.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/tools-host/repro-003-operations-missing-analyze.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/tool-boundary-edge.tooling.test.ts"
  }
}
```
