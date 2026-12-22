---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-170：显式 quarter 的 deals_overview / ?quarter= host snapshot 与 deals_health/deals_quote 的 quarterForSignature 各算一套：同一账本同一 asOf 被判「底表已变」

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 跨出口签名：显式 quarter 的 overview meta 签名 vs host 快照签名，isSessionDrifted 对拍。

## 症状

显式 quarter 的 deals_overview / ?quarter= 的 host snapshot 与 deals_health/deals_quote 的 quarterForSignature 各算一套：同一账本、同一 asOf 被 isSessionDrifted 判成「底表已变」（BUG-093 残留）。host 快照无 quarter → 2026Q4 签名 dd629…；deals_overview({asOf, quarter:"2026Q1"}) meta 签名 f256… → isSessionDrifted=true；反向 host ?quarter=2026Q1 签名 f256… vs deals_health({asOf}) dd629… → true。

## 分诊与授权

- 严重级：P1 — 用户问指定季度（deals_overview 的合法参数）后立刻误报「底表已变」漂移横幅/角标，与 BUG-093 同机制同后果。
- 表面 / 边界：tools/engine（presentation-meta quarterForSignature vs host snapshot quarter）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/analysis-followup/repro-a-quarter-signature-drift.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:25 ledgerSignature 与 /deals-butler/snapshot 同源，覆盖 asOf、quarter；tests/tools/presentation-meta-fusion.contract.test.ts:116-142 断言 hostSig === presentationMeta 且 isSessionDrifted false；DATA-CONTRACT.md:188 显式 quarter 参数。

## 根因（假设 → 已证）

已证 — host/index.ts 用 payload.quarter（overview.quarter）；presentation-meta.ts:85-99 quarterForSignature 对 health/quote/deal-canvas 取 value.quarter/args.quarter（overview 有显式 quarter）否则 quarterOfDate(asOf)。显式 quarter ≠ asOf 季度时必然不同，isSessionDrifted 只比签名。

## 修法

computeLedgerSignature 在 asOf 合法时 quarter 恒取 quarterOfDate(asOf).label（显式 quarter 不进签名），asOf 非法才回退传入值。

## 牵出的失败类

同 BUG-093「ledgerSignature 与 quarter 口径」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（同一 asOf 的显式 quarter 与 host 快照不误报漂移）；修前 exit 1。
- 负控/邻接：真·底表变更仍触发漂移；无 quarter 的常规路径不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "tests/engine/analysis-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/analysis-followup/repro-a-quarter-signature-drift.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/analysis-followup/repro-a-quarter-signature-drift.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
