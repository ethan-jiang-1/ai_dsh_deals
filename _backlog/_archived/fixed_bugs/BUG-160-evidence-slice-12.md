---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-160：deals_analyze_deal 静默截断 evidence 数组到前 12 条：第 13 条起不校验、不返回、也无 unknowns/truncated 提示

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 静默截断：给 deals_analyze_deal 传 13 条合法 evidence，看返回是否 12 条且无提示。

## 症状

deals_analyze_deal 静默截断 evidence 数组到前 12 条：输入 13 条合法已核验摘录，结果只回 12 条，第 13 条不校验、不返回、无 unknowns/truncated 提示（schema 也无 maxItems）。

## 分诊与授权

- 严重级：P2 — 输入证据静默丢失（无未知、无提示）——模型/用户不知道少了证据。
- 表面 / 边界：tools（tooling.ts deals_analyze_deal args.evidence 处理）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/tools-host/repro-005-evidence-slice-12.ts`（exit 1 = 缺陷复现）。

依据：tooling.ts:489-502 的 evidence schema 无 maxItems；工具说明与 docs 说「原文摘录自动做工作区校验」；EVIDENCE.md「未知不静默丢」。

## 根因（假设 → 已证）

已证 — 代码有 `rawEvidence.slice(0, 12)` 且被截断的条目不记 unknowns；schema 未声明上限。

## 修法

deals_analyze_deal 去掉 evidence.slice(0,12)，逐条校验并返回全部证据。

## 牵出的失败类

同「静默截断不记未知」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（13 条要么都校验并返回，要么在第 13 条起给明确 unknown/truncated）；修前 exit 1。
- 负控/邻接：≤12 条时完全不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/tool-boundary-edge.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/tools-host/repro-005-evidence-slice-12.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/tools-host/repro-005-evidence-slice-12.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/tool-boundary-edge.tooling.test.ts"
  }
}
```
