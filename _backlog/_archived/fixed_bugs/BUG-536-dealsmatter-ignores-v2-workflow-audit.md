---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-536：dealsMatter 对 schemaVersion 2 workflow-audit 结果完全不折叠：审计后投影仍初始态、漂移检测永远 false

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

只读审计 session-matter-core.ts:215 的 v2 分支写死 kind==='deal-canvas'；repro 喂真实 workflow-audit v2 meta，dealsMatter 返回 INITIAL

## 症状

`dealsMatter` 对 schemaVersion 2 的 workflow-audit 结果完全不折叠：`deals_audit_workflow` 的结果 `dealsAudit` 有 entry，但 `dealsMatter` 原样返回 INITIAL（`hasTurns:false`、anchor 空、lastAsOf/lastLedgerSignature 空）。只跑审计的会话：头部锚点胶囊不出现、侧栏 hover 空、`isSessionDrifted` 永远 false（即使 ledgerSignature 已变）。

复现：用真实 v2 workflow-audit meta（`foldDealsAuditEvent` → entries=1）喂 `foldDealsMatterEvent` → 返回的正是 INITIAL_DEALS_MATTER 引用；`isSessionDrifted(next,{ledgerSignature:'other-signature-0000'})` 也 false。

## 分诊与授权

- 严重级：P1 — 审计会话的侧栏/头部/漂移检测全部失明，主路径事项投影与合同不符。
- 表面 / 边界：engine session-matter-core（dealsMatter 折叠） / ② 行为（`foldDealsMatterEvent` 直接调用）
- DSH 不变量：同一事实单一 owner（dealsMatter 折叠 schemaVersion 1 与 2 的 tool/result）
- 触及面：none（恢复现行 ARCHITECTURE 折叠合同，不改文档合同）
- 授权：lead 直派修复 BUG-536（P1 修理型；任务含更新本卡到修复落地，不归档不提交）

## 复现

复现状态：稳定 — 修前命令 exit 1。

```sh
cd /Users/bowhead/ai_dsh_deals
node --test tests/engine/session-matter.contract.test.ts tests/engine/session-matter-invariants.contract.test.ts
# 混合会话 P1 修前：quote→audit 有 dealId 仍 anchorType=quote；无 dealId 时工作流标题覆盖报价标签
```

边界：engine fold 出口 `foldDealsMatterEvent` — 真实 `buildWorkflowAuditMeta` 产出的 schemaVersion 2 / kind workflow-audit meta。

## 预期合同及出处

ARCHITECTURE.md:61「dealsMatter 同步折叠 user/message、tool/call、tool/result（兼容 schemaVersion: 1 与 2）与 turn/end 供侧栏/头部/本单账本共用」；notes/.../2026-12-21-v6-adaptive-deal-economics-and-canvas.md:17「dealsMatter 同步兼容折叠 schemaVersion: 2 以保持侧栏事项徽标联动」。现行合同认 v2 tool/result，不是只认 deal-canvas，因此修折叠而不是改 ARCHITECTURE。

## 根因（假设 → 已证）

假设：`session-matter-core.ts` 的 v2 分支前置条件写死 `meta.schemaVersion === 2 && meta.kind === 'deal-canvas'`。

已证：真实 `buildWorkflowAuditMeta` 产出 `schemaVersion:2, kind:'workflow-audit'`，`foldDealsAuditEvent` entries=1，但 `foldDealsMatterEvent` 返回 `INITIAL_DEALS_MATTER` 同一引用，`hasTurns:false`，异签名 `isSessionDrifted` 为 false。v1 `kind:'workflow-audit'` 会走 v1 分支写入 asOf/signature，但 `workflow-audit` 不在 `MATTER_KINDS`，`matterKind` 仍为 `general`，漂移检测同样 false。未知 v2 kind 保持 INITIAL，说明失败类是「v2 只认 deal-canvas」，不是任意 v2 都该折叠。

混合会话 P1 已证：INITIAL 折叠修绿后，`foldWorkflowAuditMatter` 在有 `dealId` 时把 `anchorId` 写成商机号，却保留上一拍的 quote/contract `anchorType`；无 `dealId` 时仍用 `meta.title` 覆盖 `anchorLabel`。真实报价→审计得到 `matterKind=deal, anchorType=quote, anchorId=OPP-1101`；报价→无 dealId 审计把标签改成工作流标题「固定包干范围与毛利双岗核查」。头部胶囊按 `anchorId`+`anchorType` 显示，会把报价/合同类型配到商机 ID。

## 牵出的失败类

同机制再次发生｜mistakeClass: dsh-contract-and-schema-parity｜处置：L1 类修——schemaVersion 2 折叠改为闭集 kind（`deal-canvas` | `workflow-audit`），v1/v2 workflow-audit 共用同一 matter 映射；未知 v2 kind 仍不折叠。与 BUG-537/538 不同机制，不并组。

## 修法

在 `session-matter-core.ts` 增加 v2 闭集 `V2_MATTER_META_KINDS`；`workflow-audit`（schemaVersion 1 或 2）走 `foldWorkflowAuditMatter`：写入 `matterKind:'deal'`、`lastAsOf`、`lastLedgerSignature`、`lastVerdict`、`lastHeadline`。混合会话锚点规则：有 `dealId` 时写成一致的 opportunity 锚点（`anchorType='opportunity'`、`anchorId=dealId`、`anchorLabel=dealTitle`），不保留上一拍 quote/contract/week 类型；无 `dealId` 时保留现有 `anchorType`/`anchorId`/`anchorLabel`，不把工作流标题写成锚点标签，INITIAL 无 dealId 保持 `none`/空锚点。v2 分发用 `V2_MATTER_META_KINDS.has(meta.kind)`，未知 v2 kind 仍不折叠。deal-canvas 原分支保持。不改 ARCHITECTURE、不改 client/host、不改 `workflow-runner.ts`。

二次熔断：`dsh-contract-and-schema-parity` 已重复。原前提是「schemaVersion 2 等于 deal-canvas」。实测 V7 workflow-audit 也是 v2，已把 v2 折叠改成闭集 kind 分发，而不是再给 deal-canvas 分支打补丁。

## 修复判据

- 真 v2 workflow-audit meta → dealsMatter 变化（hasTurns / lastAsOf / lastLedgerSignature），异签名能触发 drift。
- 邻接：v1 workflow-audit 同样能 drift。
- 负控：v1 quote 与 v2 deal-canvas 仍折叠；未知 v2 kind 保持 INITIAL。
- 混合：quote→audit 有 dealId 写成 opportunity / OPP-1101 / dealTitle；overview/contract→audit 有 dealId 同样写成 opportunity。
- 混合：quote→audit 无 dealId 保留报价锚点与标签，仍更新 lastAsOf / lastLedgerSignature / lastVerdict / lastHeadline 并能 drift。
- INITIAL audit 无 dealId：anchorType none、空 anchorId/anchorLabel，不发明 opportunity；drift 仍工作。
- 邻接：v1 workflow-audit 混合序列遵守同一锚点规则。

授权：lead 直派修复 BUG-536（P1 修理型）

## 修复落地（2026-12-27）

红（混合会话 P1）：`node --test tests/engine/session-matter.contract.test.ts tests/engine/session-matter-invariants.contract.test.ts` exit 1；6 失败。信号：quote→audit 有 dealId 仍 `anchorType=quote`（期望 `opportunity`）；overview→audit 仍 `anchorType=contract`；quote→无 dealId audit 把 `anchorLabel` 改成「固定包干范围与毛利双岗核查」；INITIAL 无 dealId 发明同一工作流标题标签；v1 混合序列同样把 quote 类型配到 OPP-1101。原 INITIAL 折叠与 drift 判据当时已绿。

绿：同一命令 exit 0（25/25，其中 BUG-537/538 仍为 XFAIL）。修后实测：QUOTE_THEN_AUDIT = deal / opportunity / OPP-1101 / 江北机场智慧运维一期；OVERVIEW_THEN_AUDIT 同为 opportunity / OPP-1101；QUOTE_THEN_NO_DEAL 保留 quote / BJ-2026-1201 / 江北机场智慧运维一期（BJ-2026-1201），headline 更新为「固定包干范围核查完成」；INITIAL_AUDIT_NO_DEAL = deal / none / 空锚点，drift true；未知 v2 kind 仍 INITIAL。

未验证：未跑 `pnpm test`/`pnpm check`/全仓 build；未验证真实 DSH 会话页面、侧栏 hover、头部锚点胶囊。BUG-537 lastVerdict 残留与 BUG-538 paste preview 不在本次修复。

审查：通过 — review-matter3，2026-12-27；0 P0 / 0 P1。独立折叠与 lead 用真实 buildQuoteMeta / buildOverviewMeta / buildWorkflowAuditMeta 复跑：quote→audit 有 dealId 写成 opportunity / OPP-1101 / 江北机场智慧运维一期；overview/contract→audit 同样写成 opportunity；quote→无 dealId audit 保留 quote / BJ-2026-1201 / 江北机场智慧运维一期（BJ-2026-1201）；INITIAL 无 dealId 保持 none/空锚点且 drift true；未知 v2 kind 仍 INITIAL。判据命令在经典 client bundle 下 exit 0（25/25，BUG-537/538 仍 XFAIL）。P2 不阻塞：复审当时并发 client-only 打包把 lib/client/index.js 写成 ESM，537/538 曾以 SyntaxError 失败而非 XFAIL；惯性混合守卫未断言 overview→audit 的 anchorLabel；有 dealId 无 dealTitle 时 anchorLabel 为空，胶囊回退到 id。尚未归档。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "tests/engine/session-matter.contract.test.ts",
    "tests/engine/session-matter-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/session-matter.contract.test.ts tests/engine/session-matter-invariants.contract.test.ts",
    "exit": 1,
    "output": "quote then audit with dealId kept anchorType=quote; overview then audit kept anchorType=contract; quote then audit without dealId overwrote anchorLabel with workflow title; INITIAL audit without dealId invented the workflow title label; v1 mixed sequence kept quote type on OPP-1101"
  },
  "green": {
    "command": "node --test tests/engine/session-matter.contract.test.ts tests/engine/session-matter-invariants.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/session-matter-invariants.contract.test.ts"
  },
  "mistakeClass": "dsh-contract-and-schema-parity",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 schemaVersion 2 的 dealsMatter 折叠只需认 deal-canvas；实测 V7 workflow-audit 同为 v2 却整段不折叠，已把 v2 改为闭集 kind 分发并让 v1/v2 workflow-audit 共用 matter 映射。"
}
```
