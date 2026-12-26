---
status: 已修
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-433：重复合同 ID 静默丢行无 unknowns 且跨表或历史表重复 deal.id 导致 key 冲突与抽屉错开

> 严重级别：P2｜发现：2026-12-26｜状态：已修

去向：none — 恢复重复 ID 告警与全局唯一实体键合同（增量暴露 `sourceId`），随 Wave 2 同步至 `DATA-CONTRACT.md`。

## 抓法

针对 deal-board.ts 重复 ID 与跨表碰撞的 Node 定向探针（Probe D/K/N）

## 症状

1. `销售/合同.csv` 出现重复 `合同ID`（如两行均为 `HT-DUP`，第二行金额 `¥900万`）时，`deal-board.ts` 静默丢弃第二行且 `unknowns` 为空；
2. 不同业务表存在相同 ID（如合同 `SHARED-1` 与商机 `SHARED-1`、或 `历史项目.csv` 两行均为 `HJ-1`）时，`dealBoard.deals` 直接输出未命名空间化的原始 `id`，造成 React 重复 `key` 与点击任一卡片都只打开第一条匹配项（`board.deals.find(d => d.id === selectedDealId)`）。

## 分诊与授权

- 严重级：P2 — 重复 ID 静默吞合同行会导致真实金额缺失，跨表撞 ID 会引发抽屉错开
- 表面 / 边界：数据合同/引擎 + client 面板 / ② 行为
- DSH 不变量：fail-loud
- 触及面：none
- 授权：用户 2026-12-26 /goal 授权（Wave 1 W1-A，放行增量字段 `sourceId`）

## 复现

复现状态：稳定 —
- 重复合同 ID：临时目录写入两行 `HT-DUP`（金额 `1000000` 与 `9000000`），实测仅保留第一行 `100000000` 且 `unknowns: []`。
- 跨表撞 ID：合同 `SHARED-1` 与商机 `SHARED-1` 同时存在，实测 `deals` 含两条 `{ id: 'SHARED-1' }`。
- 历史重复 ID：`历史项目.csv` 两行 `HJ-1`，实测 `deals` 含两条 `{ id: 'HJ-1' }`。

边界：引擎 `deal-board.ts` / 客户端 `index.ts`

## 根因（假设 → 已证）

已证：`packages/dsh-deals-butler/src/engine/deal-board.ts` 约第 510 行 `if (id === '' || contractIdsSeen.has(id)) continue` 静默丢行；后续构造 `deals[].id` 未加实体前缀或唯一键（且未对跨表碰撞做去重/命名空间化），而 `index.ts` 约第 957 行用 `d.id === selectedDealId` 查找选中单据。

## 牵出的失败类

同机制第 1 次｜mistakeClass: deal-id-collision-silent-drop｜处置：建议类修（重复合同 ID 与重复历史 ID 必须写入 `unknowns`；`DealBoardItem` 分离业务 `sourceId` 与全局唯一 `key`/`id`）。

## 修法

在 `deal-board.ts` 对空/重复合同 ID 和重复历史 ID 记录含行号 `unknowns`；在排序及构造 `urgentFocus`/`cashTimeline` 前运行 `disambiguateDealIds()`（唯一原 ID 保留，碰撞行加实体前缀与行号，原值存 `sourceId`），并重写 `cashTimeline[].contractId/contractIds`。

## 修复判据

1. 重复 `合同ID` 与重复历史 `项目ID` 均写入 `unknowns` 并保留可诊断行号；
2. 跨表同名 ID 不产生重复 React `key`，点击各自卡片能准确打开各自抽屉。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-A/2026-12-26/Round 2（已修 `cashTimeline[].contractId/contractIds` 重写为消歧 `deal.id`，0 P0/P1 残留）

- 变更：`deal-board.ts` 对空/重复合同 ID 及重复历史 ID 写入含行号 `unknowns`；在排序及生成 `urgentFocus`/`cashTimeline` 前运行 `disambiguateDealIds()`（唯一原 ID 保持不变，跨表/同表碰撞加实体前缀与行号，原始值存 `sourceId`），并同步重写 `cashTimeline[].contractId` 与 `contractIds`。
- 未验证边界：前端展示 `deal.sourceId ?? deal.id` 将在 Wave 2 `W2-A` 完成。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "tests/engine/deal-board-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts",
    "exit": 1,
    "output": "BUG-433: deal IDs must be globally unique: SHARED-1, SHARED-1, HT-DUP, HJ-1, HJ-1 (3 !== 5)"
  },
  "green": {
    "command": "node --test tests/engine/deal-board.contract.test.ts tests/engine/deal-board-invariants.contract.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-board-invariants.contract.test.ts"
  },
  "mistakeClass": "deal-id-collision-silent-drop",
  "leverageLayer": "L1"
}
```
