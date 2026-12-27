---
status: 已修
severity: P1
opened: 2026-12-27
source: e2e
---

# BUG-541：审计折叠后 SmartRouter 只按精确 anchorId 匹配，同对象会话不再推荐续聊

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

US-V8-13 在 quote_turn+audit_turn 后打开 OPP-1101 抽屉点工作流，SmartRouter 未出现并新建会话

## 症状

BUG-536 后 audit_turn 把 dealsMatter 折到 OPP-1101。首页抽屉工作流仍以 BJ-2026-1201 发起，handleLaunchPrompt / MatterReverseBadges 只做精确 anchorId 相等，找不到已有会话，直接新建。OPERATIONS 与 session-fusion Note 要求同对象已有未归档 deals 会话时先经 SmartRouterModal 推荐续聊。

## 分诊与授权

- 严重级：P1 — 同一笔生意已有会话时再点工作流会新开会话，跳过 SmartRouter 续聊。
- 表面 / 边界：client 会话融合 / ② 行为（`handleLaunchPrompt` 与 `MatterReverseBadges`）
- DSH 不变量：不适用
- 触及面：none（恢复 OPERATIONS 与 session-fusion Note 的「同对象已有未归档会话先推荐续聊」，不改文档合同）
- 授权：自授权（P1 修理型）

## 复现

复现状态：稳定 — 修前命令 exit 1。

```sh
cd /Users/bowhead/ai_dsh_deals
node --test --test-name-pattern='quote launch opens SmartRouter when the existing session folded onto the opportunity' tests/client/session-fusion.client.test.ts
# drawer quote launch must reopen the opportunity-folded session
# actual undefined, expected s-folded
```

边界：真页面 US-V8-13 `smart-router-modal-escape-stack`：`runtime/e2e-runs/20261227-125309-us-v8-13` — `triggered=true, modalOpened=false`，截图为新建会话而非 SmartRouter。

## 预期合同及出处

`docs/operations/OPERATIONS.md`：若对象已有未归档 `deals` 会话，先经 `SmartRouterModal` 推荐续聊。`notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md` 同一决定。BUG-536 把带 `dealId` 的 workflow-audit 折到 opportunity 是已修合同，不回退。

## 根因（假设 → 已证）

假设：抽屉工作流以 `deal.quoteId` 发起，匹配只比 `dealsMatter.anchorId === anchorId`；审计折叠后会话锚点是 `OPP-1101`，与发起用的 `BJ-2026-1201` 不相等。

已证：红测实际 `undefined`；US-V8-13 失败截图为新会话，作曲已预填工作流提示。

## 修法

在 session-fusion 增加同一事实的锚点家族：盘上同一 `DealBoardItem` 的 `id` / `sourceId` / `quoteId` / `alternateQuoteIds`，以及报价行的 `quoteId` 与 `opportunityId`，互认为同对象。`handleLaunchPrompt`、`MatterReverseBadges` 与会话面板同对象列表都用这一家族。无关锚点仍只做精确相等。

## 牵出的失败类

同机制第 1 次｜mistakeClass: same-object-anchor-family｜处置：类修。同一笔生意的报价号与商机号必须互认，不能只比一个字符串。

## 修复判据

- 报价 `BJ-2026-1201` 发起时，已折叠到 `OPP-1101` 的会话打开 SmartRouter。
- 邻接：仍停在报价锚点的会话，从商机 `OPP-1101` 发起也打开 SmartRouter；报价反向徽章仍看见折叠后的会话。
- 负控：无关报价 `BJ-UNRELATED` 不打开这条会话的 SmartRouter。

授权：自授权（P1 修理型）

## 修复落地（2026-12-27）

`relatedMatterAnchorIds` 把同一盘对象的 `id` / `sourceId` / `quoteId` / `alternateQuoteIds` 与报价行 `quoteId`/`opportunityId` 收成一个家族；`handleLaunchPrompt`、`MatterReverseBadges` 与会话面板同对象列表都走 `sessionMatchesMatterAnchor`。

红：修前 `node --test --test-name-pattern='quote launch opens SmartRouter when the existing session folded onto the opportunity' tests/client/session-fusion.client.test.ts` exit 1；`existingSessionId` 实际 `undefined`，期望 `s-folded`。真页面 `runtime/e2e-runs/20261227-125309-us-v8-13` 的 `smart-router-modal-escape-stack` 为 `triggered=true, modalOpened=false`。

绿：同一命令 exit 0；`same-deal quote and opportunity ids stay one family even when the board is missing` exit 0；`node --test tests/client/session-fusion.client.test.ts` 11/11。lead 独立复跑同上三条均 exit 0。`pnpm probe:page` exit 0。`pnpm e2e:run --scenario US-V8-13`：`runtime/e2e-runs/20261227-141843-us-v8-13` PASSED，`seed-quote-and-audit-turns` 记录 `quoteAnchor=BJ-2026-1201, matterAnchor=OPP-1101`，`smart-router-modal-escape-stack` 为 `afterEscape: modalStillOpen=false, drawerStillOpen=true`。

未验证：真实 LLM 回合、真人视觉。

审查：通过 — interrogate-541d，2026-12-27；0 P0 / 0 P1。非实现者只读复跑两条命名判据与 fusion 11/11，确认三个调用点都走家族匹配，并实测无关报价、缺快照、归档会话与 `forceNew`。P2 不阻塞：注释提到 contract ids，但 `payments[].contractId` 未并入家族；会话面板 sibling 列表仍不排除归档会话（既有）；演示报价行 `opportunityId` 为 null，无盘时的报价–商机联结依赖该字段。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/session-fusion.client.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='quote launch opens SmartRouter when the existing session folded onto the opportunity' tests/client/session-fusion.client.test.ts",
    "exit": 1,
    "output": "drawer quote launch must reopen the opportunity-folded session; actual undefined, expected s-folded"
  },
  "green": {
    "command": "node --test --test-name-pattern='quote launch opens SmartRouter when the existing session folded onto the opportunity' tests/client/session-fusion.client.test.ts",
    "exit": 0,
    "output": "named criterion pass; family helper pass; session-fusion.client.test.ts 11/11; US-V8-13 20261227-141843 PASSED"
  },
  "guard": {
    "path": "tests/client/session-fusion.client.test.ts"
  },
  "mistakeClass": "entity-identity-and-dedup",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设会话匹配只需精确比较 anchorId；审计折叠后报价号与商机号不再相等，已改为同一盘对象的锚点家族互认。"
}
```
