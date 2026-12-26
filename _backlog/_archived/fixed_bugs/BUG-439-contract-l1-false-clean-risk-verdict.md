---
status: 已修
severity: P1
opened: 2026-12-26
source: contract
---

# BUG-439：仅存在合同级 L1 文档时 runHealth 误将缺失的信号表与互动态表标为已读并把风险判为未见异常

> 严重级别：P1｜发现：2026-12-26｜状态：已修

去向：none — 恢复硬约束 3（缺源保持 `待核实`），通过 `l1.ts` 类型边界拆分商机级与合同级 L1。

## 抓法

读 health.ts 与 l1.ts 后用临时目录合同脚本复现

## 症状

工作区没有 `销售/信号.csv` 也没有 `销售/互动态.csv`，仅放入一份归属合同的 L1 文档（frontmatter `contractId: HT-1`）时，`runHealth` 会把商机 `OPP-1` 的 `competitor`、`keyContact`、`promiseBubble` 三项风险全部从 `待核实` 错判为 `未见异常`。

## 复现

1. 临时目录写入 `销售/商机表.csv`（`OPP-1`）、`销售/合同.csv`（`HT-1`），不建 `信号.csv` 与 `互动态.csv`。
2. 写入 `原始资料/L1/2026-12-15-HT-1-催款.md`（frontmatter `contractId: HT-1`）。
3. 调用 `runHealth(dir, { asOf: '2026-12-17' })`。
4. 实测输出：`risks=competitor:未见异常, keyContact:未见异常, promiseBubble:未见异常`。

## 根因定位

- `packages/dsh-deals-butler/src/engine/l1.ts:513-532` 在分支 `contractDocuments.push(...); continue` 之前先将合同文档推入 `sourcesRead`。
- `packages/dsh-deals-butler/src/engine/health.ts:555-561` 仅判断 `l1.sources.read.length > 0` 即认定商机级 L1 已读，随后调用 `mergeL1Table` 将缺失的 `signals` 与 `interactions` 双双翻为 `status: 'read', rows: []`。

## 根因

同上（已证）。

## 修法

在 `l1.ts` 将返回值显式拆分为 `sources.opportunityRead`、`sources.contractRead` 与 `hasOpportunityL1: boolean`（保留 `sources.read` 并集供来源展示）；`health.ts` 与 `scan.ts` 统一按 `l1.hasOpportunityL1` 判定商机级 L1 降级，彻底消除把合同文档当作商机信号源的错位。

授权：用户 2026-12-26 /goal 授权（Wave 1 W1-B）

## 预期合同

严格遵循硬约束 3 与 `DATA-CONTRACT.md`：缺少信号/互动态表且无商机级 L1 信号时，相关风险必须保持 `待核实`，绝不能升格为 `未见异常`。

## 牵出的失败类

mistakeClass: l1-contract-attribution-drift

新增合同级 L1 文档复用 `sourcesRead` 数组后，商机侧消费方未区分「商机级信号/互动源」与「合同级跟进文档」。

## 证据面与未验证边界

- 已证：`runHealth` 引擎定向脚本复现。
- 未证：真实模型调用 `deals_health` 的回复文本（底层数据已错误）。

## 修复判据

1. 仅存在合同级 L1 文档、无 `信号.csv`/`互动态.csv` 时，三项风险均返回 `state: '待核实'`。
2. 补回归单测固化 `contractDocuments` 不得将商机信号表升格为已读。

## 修复落地（2026-12-26）

审查：通过 — interrogate-W1-B/2026-12-26/Round 1（全仓 3 处 `loadL1Sources` 调用点与 `BUG-261` 兼容矩阵全通，0 P0/P1）

- 变更：`l1.ts` 拆分 `opportunityRead` / `contractRead` 并导出 `hasOpportunityL1`；`health.ts` 改用 `l1.hasOpportunityL1` 决定是否 `mergeL1Table`。
- 未验证边界：真实模型调用 `deals_health` 的回复文本未跑。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "tests/engine/health.test.ts",
    "tests/engine/l1.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/l1.test.ts tests/engine/health.test.ts tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-439: contract-only L1 must not promote competitor to 未见异常 ('未见异常' !== '待核实')"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/l1.test.ts tests/engine/health.test.ts tests/engine/workflow-gate-core.contract.test.ts tests/engine/intake-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/health.test.ts"
  },
  "mistakeClass": "l1-contract-attribution-drift",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 l1.sources.read.length > 0 等价于已读商机级信号或互动源，合同级文档并入同一数组后误翻缺失信号表，已在 l1.ts 类型边界拆分 opportunityRead 与 contractRead 并导出 hasOpportunityL1。"
}
```
