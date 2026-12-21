---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-093：deals_health / deals_quote / deals_analyze_deal 的 ledgerSignature 漏 quarter，与 /deals-butler/snapshot 同源签名永不等，每次调用后误报账本漂移

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 差分对拍（Host 快照 vs presentationMeta 同一事实跨出口）；RE-51 侧信道：比较同 dataDir 同 asOf 的 ledgerSignature，再喂 isSessionDrifted。

## 症状

同一 dataDir、asOf=2026-12-18 下：Host `/deals-butler/snapshot` 的 ledgerSignature = `computeLedgerSignature(dataDir, { asOf: payload.asOf, quarter: payload.quarter })` = dd629c44107fd38a（quarter=2026Q4）；deals_health / deals_quote / deals_analyze_deal 的 presentationMeta 只传 `{ asOf }`（quarter 字段 ""），得到 c5801d7e9e5d228e。把 health meta 折进 dealsMatter 后 `isSessionDrifted(matter, { asOf, ledgerSignature: hostSig })` 为 true → 会话立刻显示「底表已变，请重读」漂移横幅/角标；实际账本未变。deals_overview 传了 quarter，是唯一匹配的。

## 分诊与授权

- 严重级：P1 — 主流程每次健康/报价/单型分析后都误报账本漂移，破坏同源签名与漂移提示的可信度。
- 表面 / 边界：tools ↔ host snapshot ↔ session projection / ② 行为（presentationMeta 与 isSessionDrifted 直接调用）
- DSH 不变量：同一事实单 owner（跨出口等价）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-093/repro-signature-quarter-mismatch.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:25「`ledgerSignature`（16 位 SHA-256，与 `/deals-butler/snapshot` 同源，覆盖 `asOf`、`quarter` 及 20 个关键表/规则/状态文件…」；docs/design/ARCHITECTURE.md:162 同一事实一个 owner。

代码：src/tools/presentation-meta.ts:153（health）、:200（quote）、:222（deal canvas）都 `computeLedgerSignature(resolvedDataDir, { asOf })`；src/host/index.ts:189-192 传 `{ asOf: payload.asOf, quarter: payload.quarter }`；src/engine/session-matter-core.ts:466-486 `isSessionDrifted` 比较签名。

## 根因（假设 → 待证）

computeLedgerSignature 的哈希头包含 asOf 与 quarter 两个字段；health / quote / deal-canvas 三个 build*Meta 调用没传 quarter（默认空串），而 Host 传了 payload.quarter。修法需让四处共享同一 quarter 口径。

## 修法

在 buildHealthMeta / buildQuoteMeta / buildDealCanvasMeta 的 computeLedgerSignature 调用补上与 Host 快照同口径的 quarter：显式 value.quarter / args.quarter 优先，否则 quarterOfDate(asOf).label（新增 quarterForSignature 单源 helper）。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-signature-quarter-mismatch.ts](../../../tests/repro/BUG-093/repro-signature-quarter-mismatch.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "tests/tools/presentation-meta-fusion.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-093' tests/tools/presentation-meta-fusion.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: deals_health must share the host snapshot ledgerSignature"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-093' tests/tools/presentation-meta-fusion.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/presentation-meta-fusion.contract.test.ts"
  }
}
```
