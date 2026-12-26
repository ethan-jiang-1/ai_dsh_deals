---
status: 已修
severity: P2
opened: 2026-12-26
source: contract
---

# BUG-450：runScan（deals_scan）调用 loadL1Sources 遗漏 contracts 导致合同级 L1 文档被误跳过或错归商机

> 严重级别：P2｜发现：2026-12-26｜状态：已修

去向：none — 复用 `l1.ts` 类型边界拆分后的 `hasOpportunityL1` 并补传 `contracts`。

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

## 根因

同上（已证）。

## 修法

在 `scan.ts` 补传 `contracts: context.tables.contracts`，并复用 `l1.ts` 导出的 `l1.hasOpportunityL1` 计算 `ready.risk`，确保合同级 L1 文档既不被误跳过也不虚高拉起商机风险就绪态。

授权：用户 2026-12-26 /goal 授权（Wave 1 W1-B）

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

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-B/2026-12-26/Round 1（0 P0/P1）

- 变更：`scan.ts` 补传 `contracts` 并使用 `l1.hasOpportunityL1` 判定 `ready.risk`。
- 未验证边界：真实模型回合对 `deals_scan` 提示词影响未跑。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "packages/dsh-deals-butler/src/engine/scan.ts",
    "tests/engine/l1.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/l1.test.ts tests/engine/health.test.ts tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-439/BUG-450: contract-only L1 docs must not set hasOpportunityL1=true (undefined !== false)"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/l1.test.ts tests/engine/health.test.ts tests/engine/workflow-gate-core.contract.test.ts tests/engine/intake-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/l1.test.ts"
  },
  "mistakeClass": "l1-contract-attribution-drift",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 scan.ts 可不传 contracts 且用 l1.sources.read.length 判 ready.risk，实测导致合同级 L1 被误跳过或误判商机风险就绪，已与 l1.ts 拆分后的 hasOpportunityL1 同源。"
}
```
