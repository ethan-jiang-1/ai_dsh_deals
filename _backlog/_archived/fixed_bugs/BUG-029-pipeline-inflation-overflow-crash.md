---
status: 已修
severity: P1
opened: 2026-12-20
source: contract
---

# BUG-029：Pipeline 虚高涨幅计算在合法大额金额上超出安全整数，整个 deals_health 抛错

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

读 DATA-CONTRACT 安全整数/不得 500 条款与 health.ts evaluatePipelineInflation；用最小数据（当前 90071992547409.91 元、上期快照 1 分）跑 runHealth，mulDivRound 溢出抛「计算结果超出安全整数范围」，整个 health 无结果

## 症状

合法范围内的超大金额商机（含税 `90071992547409.91` 元 = 9,007,199,254,740,991 分，仍在 `parseMoneyToCents` 安全整数范围）与一份更早的快照（上一金额 1 分、阶段商务谈判）同时存在时，`deals_health` 计算 Pipeline 虚高：

`mulDivRound(opportunity.amountCents - previous.amountCents, 10000, previous.amountCents)`

的分子约 9.0e19，超过安全整数，`money.ts` 的 `assertSafeResult` 抛 `计算结果超出安全整数范围`。`runHealth` 整条拒绝，`deals_health` 工具没有结果，首页 `/deals-butler/snapshot` 的 health 计算也失败（Host 捕获为 500 `SNAPSHOT_FAILED`）。DATA-CONTRACT 明确说「合计或差额超出 JavaScript 安全整数范围时，对应 figures / 缺口 / 回款合计记为 null/不可用并写入 unknowns，不得抛出 500 或返回不精确数值」；其他风险计算有溢出降级，这一条没有。

## 分诊与授权

- 严重级：P1 — 一条合法金额行会让整个 `deals_health`（及首页三问快照）不可用，违反「异常隔离/不得 500」；金额极端，但同属已定义的安全整数边界。
- 表面 / 边界：数据合同 / 引擎 M2 与首页快照 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/BUG-029/repro-pipeline-overflow.ts
# exit 1
# runHealth threw: 计算结果超出安全整数范围
# FAIL: a legal row aborted all deals_health calculation instead of reporting unknown/null
```

边界：临时目录最小数据：商机表一行大额、互动态一条已校验的实质接触、信号表空表、`快照/2026-12-01.json` 上期 1 分、asOf 2026-12-17。金额字符串是 `parseMoneyToCents` 可接受的合法值（返回 9,007,199,254,740,991）。

## 根因（假设 → 已证）

- 已证：`packages/dsh-deals-butler/src/engine/health.ts` `evaluatePipelineInflation` 的 `mulDivRound(...)` 在 `money.ts:131-135` 用 `safeBigInt` + `assertSafeResult`，结果超过 `Number.MAX_SAFE_INTEGER` 即 throw。
- 已证：`runHealth`/`computeHealth` 没有局部 try/catch 或溢出降级；throw 穿过 `deals_health` 工具，首页 `buildHomeSnapshot` 的 health 计算同样抛错。
- 已证：同一数据下不抛错的路径（如 `weeklyChanges` 的 number 相减）可能给出 `deltaCents` 不精确（误差 ≤1），与合同「不得返回不精确数值」冲突；这是同一安全整数边界的邻接问题。
- 对照：`overview.ts` 的聚合对溢出有 `safeNumber` → unknowns；此处没有。

## 牵出的失败类

同机制第 1 次（M2 的派生比例没有纳入安全整数边界）｜处置：待授权后修；边界类用「比例/百分比的乘法前检查安全整数」+ 独立 oracle 测试覆盖。与 BUG-014（M1 聚合溢出）同类，但本卡是 M2 pipelineInflation 的独立出口。

## 修法

- `evaluatePipelineInflation` 在算涨幅前对大整数做检查：`delta * 10000 / previous` 溢出时返回「待核实」并写入 unknown（或该风险单独记 null），不要抛错；保证其余风险照常计算。
- 所有 `mulDivRound/formatCents` 调用同样避免把不可表示的值传给抛错型 helper；必要时新增 `mulDivRoundOrNull`。
- 首页 `buildHomeSnapshot` 也不允许因单个派生数值失败整体 500。
- 相邻检查 `weeklyChanges` 的 `deltaCents = opportunity.amountCents - previous.amountCents`（number 相减溢出），改为 BigInt 后安全转换/unknown。

## 修复判据

- `repro-pipeline-overflow.ts` exit 0：`runHealth` 返回结果（不抛错），有 unknowns 说明 Pipeline 涨幅无法计算/已跳过；其他风险（如决策链）仍有结果。
- 邻接：非极端值仍正确判定 Pipeline 虚高（现有测试不回归）；`weeklyChanges` 溢出不会输出不精确 number。
- 永久守卫：金额安全整数极值（MAX_SAFE 分、负金额、1 分差）的 health/overview 测试。

## 复现文件

- [repro-pipeline-overflow.ts](../../../tests/repro/BUG-029/repro-pipeline-overflow.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/health.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-029\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-029"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-029\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
