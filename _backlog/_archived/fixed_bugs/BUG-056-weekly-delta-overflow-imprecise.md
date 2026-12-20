---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-056：周环比 deltaCents 超出安全整数时返回不精确 Number 且无 unknown（负快照金额 + 大额）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 属性/蜕变/边界对拍：当前金额 9007199254740991 分、快照金额 -2 分时，金额差额 9007199254740993 分超出安全整数，周环比应把 deltaCents 记为 null/不可用并写 unknown（原始 from/to 仍可读），不得返回舍入后的错误差值。用独立脚本跑 runtime/hunt/engine-math-quote/repro/08-weekly-delta-overflow.ts（exit 1 复现）

## 症状

weeklyChanges 返回 deltaCents=9007199254740992（Number.isSafeInteger=false，比精确 BigInt 差 9007199254740993 少 1），unknowns 没有新增任何差额/周环比条目；fromCents=-2、toCents=9007199254740991 为安全整数。

预期：当前金额 9007199254740991 分、快照金额 -2 分时，金额差额 9007199254740993 分超出安全整数，周环比应把 deltaCents 记为 null/不可用并写 unknown（原始 from/to 仍可读），不得返回舍入后的错误差值。

## 分诊与授权

- 严重级：P2 — 需要合法但罕见的负快照 amountCents（listSnapshots 只校验 Number.isSafeInteger）与极大当前金额；典型的溢出边界，按 BUG-014 同档 P2。
- 表面 / 边界：数据合同 / 引擎算术与判断 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-math-quote/repro/08-weekly-delta-overflow.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#证据、来源与未知（L238：“合计或差额超出 JavaScript 安全整数范围时…记为 null/不可用并写入 unknowns，不得抛出 500 或返回不精确数值”）；#周快照（L169 entries 仅要求整数 amountCents）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/overview.ts:163-177（delta = opportunity.amountCents - previous.amountCents 用 Number 直接减，没有 BigInt 安全范围检查）；sort 里的 Math.abs(deltaCents) 也随之接受不安全值

实测。合同没有禁止负数金额/负数快照 amountCents（parseMoneyToCents 与 listSnapshots 都接受），但如果产品口径认为金额必须非负，这卡的触发前提就变成前端/数据层缺少非负校验——至少应由合同/校验明确；在现状解析契约下是可复现的差额溢出。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同的不变量修实现（不要按单例补），并补邻接边界回归。

## 修复判据

- 复现命令 exit 0；预期：当前金额 9007199254740991 分、快照金额 -2 分时，金额差额 9007199254740993 分超出安全整数，周环比应把 deltaCents 记为 null/不可用并写 unknown（原始 from/to 仍可读），不得返回舍入后的错误差值。
- 邻接与负控不回归；补永久守卫。

## 复现文件

- [08-weekly-delta-overflow.ts](../../../tests/repro/BUG-056/08-weekly-delta-overflow.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-056\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-056"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-056\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
