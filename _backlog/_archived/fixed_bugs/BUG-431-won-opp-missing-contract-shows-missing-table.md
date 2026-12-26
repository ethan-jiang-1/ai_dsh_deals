---
status: 已修
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-431：已赢单但未补录合同行的商机误显示「已入账 缺表」且与 activeContractTotalCents 口径割裂

> 严重级别：P2｜发现：2026-12-26｜状态：已修

去向：none — 区分已赢单未补录合同与整张合同表缺失的既有口径展示。

## 抓法

针对 deal-board.ts 自定义已赢单无合同行的 Node 定向探针（Probe G）

## 症状

当商机表存在已赢单（如自定义规则中 `已赢单: 10000`）但在 `合同.csv` 尚未补录合同行的商机 `OPP-WON-NO-HT` 时，`deal-board.ts` 将其放入 `stage: 'active'` 且 `receivedCents: null`，即使 `回款计划.csv` 已成功读取，前台卡片仍把缺失合同行误渲染成「已入账 缺表」；同时 `cashSummary.activeCount` 计入了它（`2`），而 `activeContractTotalCents` 不含它（仅 `¥100万`）。

## 分诊与授权

- 严重级：P2 — 文案误导用户以为缺 `回款计划.csv`，且在手单数与金额口径不一致
- 表面 / 边界：数据合同/引擎 + client 面板 / ② 行为
- DSH 不变量：不适用
- 触及面：none
- 授权：待分诊（本次只报不修）

## 复现

复现状态：稳定 — 临时目录设置 `规则.json` `stageProbabilitiesBps["已赢单"] = 10000`，写入 `HT-1`（`1000000`）、`回款计划.csv`（`HT-1` 已收 `500000`）及无合同行的 `OPP-WON-NO-HT`（`1500000`），调用 `buildHomeSnapshot`：实测 `activeCount: 2`、`activeContractTotalCents: 100000000`、`OPP-WON-NO-HT` 的 `receivedCents: null`。

边界：引擎 `deal-board.ts` / 客户端 `deal-board-view.ts`

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts`（约第 629-630、713-717 行）把无合同行的已赢单商机归入 `active`，但固定填 `receivedCents: null`；客户端 `deal-board-view.ts` 第 121 行对 `receivedCents === null` 无条件套用 `t('v8.walletTableMissing')`（「缺表」），未能区分「未读回款表」与「尚未建合同台账」。

## 根因

同上（已证）。

## 修法

在 `locales.ts` 补齐 `v8.pendingContract`、`v8.activeContractsSub`、`v8.pendingContractsSub`；`deal-board-view.ts` 对 `missingContractRecord` 显式展示「待补录合同 / Pending contract」并区分已签合同数与待录合同数。

授权：用户 2026-12-26 /goal 授权（Wave 2 W2-A）

## 牵出的失败类
同机制第 1 次｜mistakeClass: won-opp-missing-contract-mislabel｜处置：建议类修（为无合同行的已赢单增加显式状态标签「待补录合同」，并在 `cashSummary` 或文案中区分已签合同数与待录合同已赢单数）。

## 修复判据

1. `回款计划.csv` 已读时，无合同行的已赢单商机不再显示「缺表」，而明确提示「待补录合同」；
2. 在手单数与在手合同金额的口径差异在 `cashSummary` 或副标题中明示。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W2-A/2026-12-26/Round 2（0 P0/P1 残留）

- 变更：在 `locales.ts` 补齐 `v8.pendingContract`、`v8.activeContractsSub`、`v8.pendingContractsSub`；`deal-board-view.ts` 对 `missingContractRecord` 显式展示「待补录合同 / Pending contract」并区分已签合同数与待录合同数。
- 未验证边界：真实企业多份同客户合同人工对账未执行；单测与 EN/ZH 渲染已覆盖。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/deal-board-view.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 1,
    "output": "BUG-431: missing-contract card lacked 待补录合同 and showed walletTableMissing"
  },
  "green": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-v8-modal-and-board.client.test.ts"
  },
  "mistakeClass": "won-opp-missing-contract-mislabel",
  "leverageLayer": "L1"
}
```
