---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-054：周环比把“阶段”缺失的坏行当成确定变更：输出 商务谈判 → 空字符串

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 属性/蜕变/边界对拍：商机表行（阶段为空，parseOpportunityRecord 已报“缺少阶段”，unknowns 有在途商机）在周环比中应把阶段视为未知：不应生成一条确定的阶段变更 商务谈判 → 空串；至少应带待核实标记而不当作已确认的阶段变动。用独立脚本跑 runtime/hunt/engine-math-quote/repro/06-weekly-unknown-stage-change.ts（exit 1 复现）

## 症状

当金额与快照完全相等时，runOverview.weekOverWeek.available=true，changes 里出现 {field:'阶段', fromStage:'商务谈判', toStage:''}；unknowns 同时说“商机表有 1 行无法完整解析：第 2 行：缺少阶段”。未知字段被渲染成确定变化且 toStage 为空。

预期：商机表行（阶段为空，parseOpportunityRecord 已报“缺少阶段”，unknowns 有在途商机）在周环比中应把阶段视为未知：不应生成一条确定的阶段变更 商务谈判 → 空串；至少应带待核实标记而不当作已确认的阶段变动。

## 分诊与授权

- 严重级：P2 — 坏行的金额/阶段对比仍可用但状态被说成已确认；M1 数字与 verdict 未受影响，属状态口径/周环比误报，P2。
- 表面 / 边界：数据合同 / 引擎算术与判断 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-math-quote/repro/06-weekly-unknown-stage-change.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#值的写法（L59 未知不默认为结论）；#证据、来源与未知（L238：“字段缺失…无效行都会进入 unknowns 或风险状态”）；#m1-生意总览（L181 周环比只比较金额与阶段）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/overview.ts:159-192（weeklyChanges 遍历 parsedOpportunities 时没有跳过 errors.length>0 的行，直接比较 opportunity.stage 与 snapshot.entries[id].stage）

实测。相关旧卡 BUG-010 是“商机表缺失仍称无变化”，本卡是“有坏行仍称阶段变成空串”，出口与成因不同，不是同一缺陷。负控：把阶段填成有效阶段且金额不变时 changes=[]。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同的不变量修实现（不要按单例补），并补邻接边界回归。

## 修复判据

- 复现命令 exit 0；预期：商机表行（阶段为空，parseOpportunityRecord 已报“缺少阶段”，unknowns 有在途商机）在周环比中应把阶段视为未知：不应生成一条确定的阶段变更 商务谈判 → 空串；至少应带待核实标记而不当作已确认的阶段变动。
- 邻接与负控不回归；补永久守卫。

## 复现文件

- [06-weekly-unknown-stage-change.ts](../../../tests/repro/BUG-054/06-weekly-unknown-stage-change.ts)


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
    "command": "node --test --test-name-pattern \"BUG-054\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-054"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-054\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
