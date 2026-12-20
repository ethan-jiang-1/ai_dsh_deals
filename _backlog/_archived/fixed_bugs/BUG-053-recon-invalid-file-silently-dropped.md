---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-053：存在但表头不合法的可选财务/应收对账.csv 被静默吞掉：skipped 过滤、unknowns 缺失、对账段消失

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 属性/蜕变/边界对拍：财务/应收对账.csv 存在但缺必需列时，应把该表作为 skipped 源（原因=缺少必需列：期间、来源系统、会计应收余额）报告并/或进入 unknowns；只有“文件不存在”才可以静默。用独立脚本跑 runtime/hunt/engine-math-quote/repro/04-recon-bad-file-silent.ts（exit 1 复现）

## 症状

loadTable(dir,'arReconciliation') 返回 status=error、reason=缺少必需列：期间、来源系统、会计应收余额；但 runOverview 结果里 collections.reconciliation 不存在、sources.skipped 过滤后没有财务/应收对账项、unknowns 没有财务应收对账消息、sources.read 也没有它。一个格式坏掉的表被完全当作不存在。

预期：财务/应收对账.csv 存在但缺必需列时，应把该表作为 skipped 源（原因=缺少必需列：期间、来源系统、会计应收余额）报告并/或进入 unknowns；只有“文件不存在”才可以静默。

## 分诊与授权

- 严重级：P2 — 可选双账表的读取失败仅影响对账来源可见性与 unknowns，不会改写 gapCents/outstandingCents（合同明确二者隔离）；坏表被当缺文件属状态文案/口径缺失，P2。
- 表面 / 边界：数据合同 / 引擎算术与判断 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-math-quote/repro/04-recon-bad-file-silent.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#m1-生意总览（L183：“可选财务应收对账…缺文件静默；坏行跳过记 unknown”）；#输入格式（L40：“必需列缺失时整表记为跳过，而不是用空值凑数”）；#证据、来源与未知（L238 sources.read / sources.skipped）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/overview.ts:440-445（status !== 'read' 就把所有财务/应收对账.* 的 sources.skipped 无条件 filter 掉）；overview.ts:121-141（parseArReconciliation 对 error 表返回 available:false, partial:false，不产生 unknown）

实测。负控：完全删除 财务/应收对账.csv 时静默是合同要求；缺必需列的存在文件不是“缺文件”。BUG-001..026 无重题。与 BUG-009（首页空态刷新失败静默）/BUG-010（缺商机表称无变化）同属“读失败被当正常/缺失”族但出口/字段不同。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同的不变量修实现（不要按单例补），并补邻接边界回归。

## 修复判据

- 复现命令 exit 0；预期：财务/应收对账.csv 存在但缺必需列时，应把该表作为 skipped 源（原因=缺少必需列：期间、来源系统、会计应收余额）报告并/或进入 unknowns；只有“文件不存在”才可以静默。
- 邻接与负控不回归；补永久守卫。

## 复现文件

- [04-recon-bad-file-silent.ts](../../../tests/repro/BUG-053/04-recon-bad-file-silent.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-053\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-053"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-053\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
