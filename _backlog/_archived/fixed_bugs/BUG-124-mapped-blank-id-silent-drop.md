---
status: 已修
severity: P2
opened: 2026-12-21
source: contract
---

# BUG-124：映射表里商机ID为空的行被静默丢弃，不进 unknowns（标准表路径会报「缺少商机ID」）

> 严重级别：P2｜发现：2026-12-21｜状态：已修

## 抓法

RE-31 异常隔离/差分：异构映射 CSV 第 3 行 deal_code 为空，loadTable.rows 只到 rowNumber 2，health 的未知/风险文本里无第 3 行/缺少商机ID。

## 症状

异构映射 CSV 第 3 行 deal_code 为空 → loadTable.rows 只有 rowNumber 2（第 3 行消失），runHealth 的未知/风险文本里既无「第 3 行」也无「缺少商机ID」。同一行标准表头会给 unknown「第 3 行：缺少商机ID」。原因 connector-mapping.ts:371 `if (!id) { skippedCount += 1; continue }`，data.ts:245-246 `if (!mapped) continue` 丢弃 skippedCount 未进任何 source/unknown。

## 分诊与授权

- 严重级：P2 — 数据完整性静默漏行（无 unknown / 无 risk）。
- 表面 / 边界：engine connector-mapping/data / ② 行为（loadTable+runHealth 直接调用）
- DSH 不变量：无效行进 unknowns / 风险（不静默）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-124/repro-mapped-blank-id-silent-drop.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:264「…字段缺失、原文不可校验、快照缺失和无效行都会进入 `unknowns` 或风险状态…」；records.ts:17 标准路径。

代码：connector-mapping.ts:371；data.ts:245-246。

## 根因（假设 → 待证）

映射路径用 skippedCount 语义但 loadTable 忽略该返回值；没有把无 id 行回填为「缺 id」的 error 记录。

## 修法

applyConfirmedMappingDeterministic 对空 id 行不再 continue 丢弃（仍计 skippedCount），改为输出 id 为空的行，由 loadTable/parseOpportunityRecord 走与标准表路径相同的「缺少商机ID」无效行处理，进入 health unknowns（商机表有 1 行无法完整解析：第 3 行）。

## 牵出的失败类

新失败类（本轮首次）；处置：等待用户授权后按类修并补永久守卫；本轮只报不修。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。

## 复现文件

- [repro-mapped-blank-id-silent-drop.ts](../../../tests/repro/BUG-124/repro-mapped-blank-id-silent-drop.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/connector-phase-b1.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-124' tests/engine/connector-phase-b1.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: 1 !== 2 (empty-id mapped row silently dropped)"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-124' tests/engine/connector-phase-b1.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-phase-b1.contract.test.ts"
  }
}
```
