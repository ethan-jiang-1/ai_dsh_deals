---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-175：deals_analyze_deal 结果缺合同要求的 evidenceChecks（按文件 checks/verified/failed/reasons）与原文 sha256 指纹

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 投影完整性：带 1 命中 1 失败 evidence 调 analyze，检查 evidenceChecks/sources。

## 症状

deals_analyze_deal 结果缺合同要求的 evidenceChecks（按文件聚合的 checks/verified/failed/reasons）与原文 sha256/bytes：带 2 条 evidence（1 条命中、1 条找不到）时结果顶层没有 evidenceChecks、没有 sources；逐条 verified/reason 还在，但按文件的聚合计数与原文指纹整块缺失。

## 分诊与授权

- 严重级：P2 — 逐条 verified/reason 仍在，不是静默通过；但 EVIDENCE.md 明文要求的按文件聚合与原文指纹（sha256/bytes）整块缺失，审计/复核无法从 analyze 结果对文件版本与失败原因做汇总。
- 表面 / 边界：tools（deals_analyze_deal）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/tools-followup/repro-001-analyze-evidence-checks.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:35「成功或失败都按文件聚合为 checks / verified / failed / reasons，写进分析结果的 evidenceChecks」；:92「输入文件的字节数、行数与 sha256 会进入 sources / evidenceChecks」；DATA-CONTRACT.md:264「工具输出同时给出 sources.read / sources.skipped」。

## 根因（假设 → 已证）

已证 — tooling.ts:532-549 建了 createEvidenceChecker(root) 但只逐条 checker.check()，从不调用 checker.summaries()（health.ts:472 用），也不把 sourceEntries()（bytes/sha256）放进 result。

## 修法

deals_analyze_deal 结果补 evidenceChecks（checker.summaries()）与 sources.read/skipped（sourceEntries() 的 bytes/sha256）。

## 牵出的失败类

同「analyze 出口漏 evidenceChecks/sources」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（结果含 evidenceChecks 与 sha256/bytes）；修前 exit 1。
- 负控/邻接：单条/零条 evidence 的 shape 仍自洽。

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
    "command": "node tests/helpers/hunt2/tools-followup/repro-001-analyze-evidence-checks.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/tools-followup/repro-001-analyze-evidence-checks.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/tool-boundary-edge.tooling.test.ts"
  }
}
```
