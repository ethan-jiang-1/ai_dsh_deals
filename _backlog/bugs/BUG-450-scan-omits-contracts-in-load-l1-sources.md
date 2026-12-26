---
status: 排查中
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-450：runScan（deals_scan）调用 loadL1Sources 遗漏 contracts 导致合同级 L1 文档被误跳过或错归商机

> 严重级别：P2｜发现：2026-12-26｜状态：排查中

## 抓法

读 scan.ts:20-25,48 对照 health.ts 与 deal-board.ts 后构造合同 L1 文档复现

## 症状

工作区包含 `销售/合同.csv` 与带 `contractId: HT-2026-039` frontmatter 的 L1 文档时，`runHealth` 与 `buildDealBoard` 均正常读取并归属合同，而 `runScan`（`deals_scan` 工具）却在 `filesSkipped` 中报错「没有读到合同表，无法校验 frontmatter contractId：HT-2026-039」；若文件名仅含客户名和合同号且同客户存在商机，还会被错归商机。

## 复现

1. 临时目录写入 `商机表.csv`（`青禾食品`）、`合同.csv`（`HT-2026-039`）和 `原始资料/L1/2026-12-15-HT-2026-039-催款.md`（frontmatter `contractId: HT-2026-039`）。
2. 调用 `runScan(dir, { asOf: '2026-12-17' })`。
3. 实测输出：`skippedHasContractErr=true, readyRisk=false`。

## 根因定位

`packages/dsh-deals-butler/src/engine/scan.ts:20-25, 48` 已读取 `context.tables.contracts`，却在调用 `loadL1Sources` 时漏传 `contracts: context.tables.contracts`（与 `health.ts:549-554`、`deal-board.ts:446-451` 不一致）。

## 预期合同

`deals_scan` 作为「实际读到了什么」的盘点入口，应与 `deals_health` 和 `dealBoard` 的 L1 归属及可读性完全一致。

## 牵出的失败类

mistakeClass: l1-contract-attribution-drift

`loadL1Sources` 新增 `contracts` 可选参数后，仅更新了 `health.ts` 与 `deal-board.ts`，漏更新了 `scan.ts`。

## 证据面与未验证边界

- 已证：`runScan` 引擎定向脚本复现。
- 未证：未验证真实模型回合对 `deals_scan` 提示词的影响。

## 修复判据

1. `runScan` 向 `loadL1Sources` 传入 `contracts: context.tables.contracts`，不再误报「没有读到合同表」。
2. 合同级 L1 文档不再把 `ready.risk` 错误拉高为 `true`。
