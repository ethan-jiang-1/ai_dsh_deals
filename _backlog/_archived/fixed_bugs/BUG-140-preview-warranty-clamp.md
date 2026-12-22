---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-140：previewPastedQuote 把用户明说的质保 30 年/垫资 5000 天静默截到 20 年/3650 天（sandbox 合法上限 100/36500），预演判定从不能接翻成有条件接

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 合法域对拍：previewPastedQuote 的硬编码上限 vs quote-core SANDBOX_INPUT_BOUNDS；同一输入直接调 evaluateSingleQuote 对 verdict。

## 症状

`previewPastedQuote` 把用户在粘贴文本里明说的「质保 30 年」「垫资 5000 天」静默 clamp 成 20 年 / 3650 天（硬编码 `Math.min(20, ...)` / `Math.min(3650, ...)`），而 quote-core 的合法上限是 SANDBOX_INPUT_BOUNDS 的 100 年 / 36500 天。示例报价 1330 万时：preview 按 20 年/3650 天给出 12.31%「有条件接」，quote-core 对同一输入（质保 30 年）是 −2.69%「不能接」。

## 分诊与授权

- 严重级：P1 — 粘贴到锚点的主路径上，对合法条款给出与 quote-core 相反的可接结论（错误商业结论）。
- 表面 / 边界：engine（session-matter-core.ts previewPastedQuote）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-analysis/repro-preview-warranty-clamp.ts`（exit 1 = 缺陷复现）。

合同依据：packages/dsh-deals-butler/src/engine/session-matter-core.ts:425-430 的 `Math.min(20, ...)` / `Math.min(3650, ...)` vs quote-core.ts:123-126 SANDBOX_INPUT_BOUNDS `warrantyYearsMax: 100` / `fundingDaysMax: 36_500`；tests/engine/session-matter.contract.test.ts:57「previewPastedQuote delegates directly to quote-core.ts with exact BigInt parity」；sandbox-view.ts:202 用同一 SANDBOX_INPUT_BOUNDS。

## 根因（假设 → 已证）

已证 — preview 自定义的硬编码 20/3650 截断，没有用真正的 SANDBOX_INPUT_BOUNDS；quote-core 对合法输入的真实判定被改写，预览与沙盒分叉。

## 修法

previewPastedQuote 用 SANDBOX_INPUT_BOUNDS 的 min/max 取代 20 年/3650 天硬编码（并修了复制后的 helper 少一级 REPO 路径）。

## 牵出的失败类

同 BUG-106 的 preview 家族失败类（preview 的 clamp 与 quote-core 合法域不一致）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（simWarrantyYears=30、simFundingDays=5000，simVerdict 与 evaluateSingleQuote 同）；修前 exit 1。
- 负控/邻接：超界时按 quote-core 的范围报错/截断，不静默改；合法域内值不再被压。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "tests/helpers/hunt2/engine-analysis/helpers.ts",
    "tests/engine/analysis-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-preview-warranty-clamp.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-preview-warranty-clamp.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
