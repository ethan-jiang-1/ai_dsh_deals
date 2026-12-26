---
status: 排查中
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-502：deal ID 去重改名后 crossBrief.priorityAlerts.evidenceIds 回退旧 ID，与 dealBoard 对不齐

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`home.ts:220-221` boardDealById 只按 d.id 建表，`:244` 却用原始 deal.opportunityId 查；`deal-board.ts:485-500` 在 ID 冲突后把 id 改 `opp:OPP-1102` 并保留 sourceId。查找落空后 canonical map 为空，`:251-257` 回退旧 evidenceId。

## 去重

与 BUG-433（引入去重改名）不同，本次是对齐失败；无完全相同卡。
