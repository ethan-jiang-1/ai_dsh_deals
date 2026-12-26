---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-502：deal ID 去重改名后 crossBrief.priorityAlerts.evidenceIds 回退旧 ID，与 dealBoard 对不齐

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

加孤立报价触发 OPP-1102 改名 opp:OPP-1102：gap-hero 2 个 evidenceId 不在 dealBoard evidence（回退 overview 旧摘录）

## 症状

deal ID 去重改名后 `crossBrief.priorityAlerts.evidenceIds` 回退旧 ID，与 dealBoard canonical 证据对不齐：复制 demo 加一条 报价ID=OPP-1102 的孤立报价迫使 dealBoard 去重改名（`opp:OPP-1102`）后，gap-hero 告警有 2 个 evidenceId 不在任一 dealBoard evidence 里，回退成 overview 旧摘录 ID（同一表行两个 evidenceId）。全 snapshot 仍能 findEvidenceById 找到旧 ID（非 404），属对齐/同源口径缺陷。

## 复现

```sh
node --experimental-strip-types /tmp/deals-hunt-engine-core/probe-crossbrief-alias.ts
# dealBoard id for OPP-1102: opp:OPP-1102
# missing from dealBoard evidenceIds: [ 'ev_a5118f9c8d7854c5918d', 'ev_a8ccb31facd356470019' ]
# findable missing? [ true, ... ]
```

## 预期合同及出处

V9 提交 961af43 的 engine AGENTS「对同坐标表行证据规范去重（并与 home.ts crossBrief.priorityAlerts 对齐）」；同一事实一个 owner。

## 根因（已证）

`home.ts:220-221` boardDealById 只按 d.id 建表，`:244` 却用原始 deal.opportunityId 查；`deal-board.ts:485-500` 在 ID 冲突后把 id 改 `opp:OPP-1102` 并保留 sourceId。查找落空后 canonical map 为空，`:251-257` 回退旧 evidenceId。

## 去重

与 BUG-433（引入去重改名）不同，本次是对齐失败；无完全相同卡。


## 修法

`home.ts` 建 `boardDealBySourceId`（同 sourceId 多候选时优先 `opp:` 前缀），`boardDealForOpportunity` 先查 id 再查 sourceId；`HomeDealBoardLike` 增 `sourceId?`。gapCoverage 的 canonical evidenceId 因而对齐 dealBoard。

## 牵出的失败类

同机制再次发生｜mistakeClass: entity-identity-and-dedup｜处置：L1 类修——canonical id 与 sourceId 通过同一 lookup，crossBrief 证据 owner 唯一。

## 修复判据

加孤立报价迫使 OPP-1102 改名 opp:OPP-1102 后，gap-hero 的 evidenceIds 全部存在于 dealBoard evidence（missing=[]），不再回退旧摘录 ID。

授权：用户 2026-12-27 /goal 直派（W3）

## 修复落地（2026-12-27）

验证：W3 测试 5 pass；原 probe missing from dealBoard evidenceIds []，findable 全 true；pnpm test 1079/1079。

审查：通过 — interrogate-W3/2026-12-27（0 P0；1 P1/4 P2 全部已修并复测：ES2022 isWellFormed、presentationMeta 截断边界、duplicate issue 去重、subkernel reason sanitize；边界回归已补）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/home.ts",
    "tests/engine/ledger-evidence-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/ledger-evidence-invariants.contract.test.ts",
    "exit": 1,
    "output": "旧 gap-hero evidenceIds 有 2 个 ev_* 不在任一 dealBoard evidence 中（回退 overview 旧 OPP-1101 摘录）"
  },
  "green": {
    "command": "node --test tests/engine/ledger-evidence-invariants.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/ledger-evidence-invariants.contract.test.ts"
  },
  "mistakeClass": "entity-identity-and-dedup",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 boardDealById.get(deal.opportunityId) 总能找到 canonical deal；实测去重改名后 id=opp:OPP-1102 只剩 sourceId=OPP-1102，lookup 落空回退旧 evidenceId，已建 sourceId alias map 并优先 opp 侧。"
}
```
