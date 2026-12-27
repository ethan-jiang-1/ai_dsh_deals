---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-523：回款计划 合同ID 为空（合法可选列）时 overview 计入、dealBoard 排除，差 40 万

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

只读审计 overview.parseReceivables 不要求 contractId 而 dealBoard paymentsByContract 以空 key 归集失败；repro H4 两出口 60万/50万 vs 10万/0

## 症状

`销售/回款计划.csv` 的 `合同ID` 是**可选列**（DATA-CONTRACT 输入表）。当某行合同ID 为空时：

- `overview.collections` 照常计入：`dueCents=60000000, receivedCents=10000000, outstandingCents=50000000, items=2`（含空合同ID 的一行）；
- `dealBoard` 以 contractId 为 key 归集，空 key 匹配不到任何合同，当 orphan 写 unknown 后排除：`receivedCents=0, scheduledOutstandingCents=10000000`（只认 HT-1 一行）。

同一份回款表，overview 本季应回 60 万/已回 10 万/未回 50 万，dealBoard 已回 0/待回 10 万——空合同ID 这一合法行被全盘合计丢掉 40 万未回 + 10 万已回。unknown 只说「未匹配到任何已签合同，未计入」，却仍把 `scheduledOutstandingCents` 当确定数。

## 复现

```sh
node --test tests/engine/cross-exit-cash-invariants.contract.test.ts
# 修前：overview.collections due/received/outstanding/items = 60000000 10000000 50000000 2
# 修前：dealBoard received/scheduled = 0 10000000
# 修前：dealBoard unknowns = ["回款计划中合同 (空合同ID) 的 1 行未匹配到任何已签合同，未计入在手应收合计"]
```

（合同 HT-1 1,000,000；回款计划两行 `,2026-12-01,500000,100000` 与 `HT-1,2026-12-10,100000,0`；asOf 2026-12-18）

## 预期合同及出处

DATA-CONTRACT:49 回款计划必需列=应回款日/应回款金额/已回款金额，**可选列=合同ID**；:198「回款计划：应回款日在本季度的行；给出应回、已回、未回、逾期…」；:258「全盘汇总跨全部季度」。用户 2026-12-27 拍板口径 B：dealBoard 继续只计已关联合同；存在未关联行时合计必须 null；overview 继续计入空合同 ID 的合法行。

## 根因

`overview.ts` parseReceivables 不要求 contractId（给 customer='未关联客户'）照计；`deal-board.ts` paymentsByContract 以 contractId 为 key，空 key 与未匹配 ID 永不进 `totalReceivedBig` 等，但 `cashAvailable` 仍为 true，于是把丢掉的金额呈现为确定合计。

## 修法

dealBoard 继续只把已匹配合同的回款行计入在手应收；一旦存在空合同ID 或未匹配已签合同的可解析回款行，把 `receivedCents` / `scheduledOutstandingCents` / `overdueCents` / `unscheduledCents` 降为 null，并保留现有 unknown。overview 不改。全部行都匹配时合计仍为确定数。把口径 B 写进 DATA-CONTRACT。

## 牵出的失败类

同机制第 1 次｜处置：类修。失败类是「全盘现金合计丢掉合法回款行后仍呈现确定数」。邻接变体：空合同ID、未匹配的非空合同ID。已修 BUG-521/522 是缺表/合同去重，不是未关联回款行。

## 去重

近邻 BUG-428（负回款）、BUG-433（空合同ID 在合同表被跳过）、BUG-276（null→0）；无活跃卡。

## 修复判据

- 空合同ID 合法行：overview 仍计入两行；dealBoard 的已回/待回/逾期/待排期合计为 null，unknowns 提到空合同ID；
- 邻接变体：非空但未匹配的合同ID 同样把合计降为 null；
- 互补态：全部回款行都匹配已签合同时，合计仍为确定数，且与 overview 同口径；
- DATA-CONTRACT 写明口径 B。

## 用户拍板（2026-12-27）

用户选择口径 B：dealBoard 继续只计已关联合同；存在未关联行时合计必须 null 或明确 partial，不得把丢掉的金额呈现为确定数；overview 继续计入空合同 ID 的合法行。原卡「两出口同口径」与「合计含 unattached」不再作为本卡判据。521/522 已归档。

授权：用户已拍板口径 B；按该口径修复，并把口径写进数据合同与守卫。

## 修复落地（2026-12-27）

审查：通过 — review-cash523 / 2026-12-27；口径 B：空合同ID 与未匹配回款行把 dealBoard 四项现金合计降为 null，overview 仍计入；全匹配 demo 合计仍为确定数。命令 `node --test tests/engine/cross-exit-cash-invariants.contract.test.ts tests/engine/deal-board.contract.test.ts` exit 0，12/12。P2：卡内邻接 35/35 是含 cross-exit 的五文件联跑，四文件单独为 29/29。

dealBoard 继续只计已关联合同的回款行。存在空合同ID 或未匹配已签合同的可解析回款行时，`receivedCents` / `scheduledOutstandingCents` / `overdueCents` / `unscheduledCents` 降为 null，并保留原 unknown。overview 不改。口径 B 已写进 DATA-CONTRACT。

红：`node --test tests/engine/cross-exit-cash-invariants.contract.test.ts` 修前退出 1；空合同ID 与 HT-GHOST 两例 `receivedCents` 实际为 0，期望 null。

绿：同一命令修复后退出 0，6/6 通过。邻接 `deal-board.contract.test.ts` / `contract-ledger-identity.contract.test.ts` / `deal-board-invariants.contract.test.ts` / `overview.test.ts` 联跑 35/35。demo 全部回款行匹配已签合同，现金合计仍为确定数。

未验证：真实 DSH 页面、`pnpm probe:page`、全仓 `pnpm check` / `pnpm test`、业务验收。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "docs/design/DATA-CONTRACT.md",
    "tests/engine/cross-exit-cash-invariants.contract.test.ts",
    "tests/engine/deal-board.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/cross-exit-cash-invariants.contract.test.ts",
    "exit": 1,
    "output": "2 fail: blank contractId and HT-GHOST receivedCents actual 0, expected null"
  },
  "green": {
    "command": "node --test tests/engine/cross-exit-cash-invariants.contract.test.ts",
    "exit": 0,
    "output": "6/6 pass; adjacent cash suites 35/35 pass"
  },
  "guard": { "path": "tests/engine/cross-exit-cash-invariants.contract.test.ts" },
  "mistakeClass": "contract-accounting-and-conservation",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 dealBoard 把未关联回款行丢掉后仍可把剩余金额呈现为确定合计；红测在空合同ID 与未匹配非空合同ID 上都得到 receivedCents=0。现以口径 B 在存在未关联可解析回款行时把四项现金合计降为 null。"
}
```
