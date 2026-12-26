---
status: 已修
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-427：已签合同关联的签前报价单被 deal-board.ts 当作孤儿在谈单重复计入 negotiatingTotalCents

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 恢复既有去重与口径合同（签前报价不重复计入在谈盘子），无新增持久设计取舍。

## 抓法

针对 deal-board.ts 边界输入的 Node 临时脚本定向探针（Probe T/Z）

## 症状

当一个已签约商机（`已签约`，且 `合同.csv` 已有对应 `HT-1` 合同行）同时在 `报价/报价单.csv` 保留了签前报价单 `BJ-W1` 时，`snapshot.dealBoard` 会把 `BJ-W1` 当作孤儿在谈单重复放出，并把已签合同金额再次计入 `cashSummary.negotiatingTotalCents`（演示构造：`HT-1` `¥500万` 在 `active`，同时 `BJ-W1` `¥500万` 在 `negotiating`，`negotiatingTotalCents=500000000`）。

## 分诊与授权

- 严重级：P1 — 老板首屏核心指标「在谈盘子」会把已签约老合同重复虚增算成新商机
- 表面 / 边界：数据合同/引擎 / ② 行为
- DSH 不变量：不适用
- 触及面：none
- 授权：用户 2026-12-26 /goal 授权（Wave 1 W1-A）

## 复现

复现状态：稳定 — 独立临时目录写入同项目的 `合同.csv`（`HT-1,OPP-W1,甲,已签项目,2026-11-01,5000000`）、`商机表.csv`（`OPP-W1,...,已签约,...`）与 `报价单.csv`（`BJ-W1,已签项目,甲,...,5000000,...`），调用 `buildHomeSnapshot(dir, { asOf: '2026-12-16', demo: false })`：实测返回 `deals: [{ id: 'BJ-W1', stage: 'negotiating', amountCents: 500000000 }, { id: 'HT-1', stage: 'active', amountCents: 500000000 }]` 且 `negotiatingTotalCents: 500000000`（期望 `0`）。

边界：引擎 `deal-board.ts`

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts` 第 606 行执行 `if (isWon && contractOppIds.has(opp.id)) continue` 时，尚未将该商机关联的报价单加入 `linkedQuoteIds`；随后约第 733-740 行的孤儿报价循环把这些签前报价误判为未关联孤儿单，作为 `negotiating` 计入 `negotiatingTotalCents`。即使没有对应商机行、仅靠 `合同.csv` 同名已签合同也应检查关联去重或写入 `unknowns`。

## 牵出的失败类

同机制第 1 次｜mistakeClass: signed-quote-double-count｜处置：建议类修（在商机跳过已签约合并行前先将其关联报价记入 `linkedQuoteIds` 并挂到对应合同证据下；对仅匹配已签合同名称的签前报价同样消重或转入合同历史证据）。

## 修法

在 `deal-board.ts` 跳过已签约商机前先将关联报价记入 `linkedQuoteIds` 并挂证据到 `contractEvByOppId`；孤儿报价循环优先按 `contractsByOppId` 匹配 `quote.opportunityId`，再按规范化 `(customer, project)` 消重已签合同。

## 修复判据

1. 已签约并已建合同行的商机关联报价不再出现在 `negotiating` 分段，`negotiatingTotalCents` 不再重复计入该金额；
2. 该签前报价的证据或引用可回溯至对应合同（或显式记录归档/已转合同状态），不静默丢失；
3. 真正的无合同/无商机孤儿报价仍正常出现在 `negotiating`。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-A/2026-12-26/Round 2（已修缺商机行时按 `quote.opportunityId` 匹配 `contractsByOppId` 的 P1，0 P0/P1 残留）

- 变更：`deal-board.ts` 在跳过已签约合并行前先将全部关联报价记入 `linkedQuoteIds` 并把证据挂至 `contractEvByOppId`；孤儿报价循环优先按 `contractsByOppId` 匹配 `quote.opportunityId`，再按规范化 `(customer, project)` 消重已签合同，避免签前报价漏入 `negotiating`。
- 未验证边界：真实浏览器 `US-V8-08` 将在 Wave 2 收口统一实跑。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "tests/engine/deal-board-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-427: actual: [ 'BJ-DIFF-CUST', 'BJ-ORPHAN', 'BJ-W1', 'BJ-W2' ], expected: [ 'BJ-DIFF-CUST', 'BJ-ORPHAN' ]"
  },
  "green": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-board-invariants.contract.test.ts"
  },
  "mistakeClass": "signed-quote-double-count",
  "leverageLayer": "L1"
}
```
