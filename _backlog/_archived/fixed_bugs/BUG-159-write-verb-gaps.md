---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-159：写动作动词分类器仍漏 8 个写动词（mark_deal_won/complete_task/enable_user/disable_user/accept_offer/renew_contract/confirm_order/claim_lead）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 对抗词表：对 guard-policy isWriteVerbToolName 喂 8 个新写动词看是否被判 write。

## 症状

isWriteVerbToolName 分类器仍漏 8 个写动作动词：mark_deal_won / complete_task / enable_user / disable_user / accept_offer / renew_contract / confirm_order / claim_lead —— generator ok=true、evaluate 放行，可进白名单。

## 分诊与授权

- 严重级：P2 — 写动词分类器漏词（BUG-068/114 同类；安全边界靠白名单外的默认拒绝，但分类器漏词就能被 allowlist 放行）。
- 表面 / 边界：engine（guard-policy.ts isWriteVerbToolName）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/tools-host/repro-004-write-verb-gaps.ts`（exit 1 = 缺陷复现）。

依据：docs/design/ARCHITECTURE.md 的只读守卫「写动作动词（含 +20 副作用动词、add、前缀与紧凑无分隔形式）」；BUG-068/114 的先例。

## 根因（假设 → 已证）

已证 — 词表没有覆盖这 8 个动词。

## 修法

WRITE_VERB_LIST 补 mark/complete/enable/disable/accept/renew/confirm/claim 八个写动词。

## 牵出的失败类

同 BUG-114「写动词漏词」失败类（第 3 次）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（8 个动词被判 write 并拒）；修前 exit 1。
- 负控/邻接：只读动词不被误判。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/tools/tool-boundary-edge.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/tools-host/repro-004-write-verb-gaps.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/tools-host/repro-004-write-verb-gaps.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/tool-boundary-edge.tooling.test.ts"
  }
}
```
