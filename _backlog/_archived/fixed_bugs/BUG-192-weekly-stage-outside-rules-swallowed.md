---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-192：周环比把不在规则内的新阶段（probabilityBps=null）静默吞掉，仍渲染 金额和阶段都没有变化

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L1 周快照差分：上一周阶段 商务谈判 → 当前 已暂停（不在 stageProbabilitiesBps），看 changes 与 render 文案是否报出阶段变化

## 症状

上一周快照阶段为 商务谈判，当前商机表阶段改为未在规则 stage probabilities 里的 已暂停（非空）。周环比 available=true、compared=1、changes=[]，renderOverview 仍输出「金额和阶段都没有变化」，与事实（阶段确实变了）矛盾；同一结果另有「阶段不在规则中」unknown。真实阶段标签足以报出变更，只因 probabilityBps 为 null 就被过滤。

## 分诊与授权

- 严重级：P1 — 「钱够不够」一级面板的周环比结论说没有变化，实际阶段已变（错误商业结论）。
- 表面 / 边界：engine overview 周环比 / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l1econ/repro-E-weekly-unknown-stage.ts（lead 复跑 exit 0，临时数据目录）：

  available true compared 1 changes []

render 行：- 金额和阶段都没有变化。

期望：报出阶段变更（或至少不宣称「阶段都没有变化」），像 BUG-161 那样写不可判断。

## 根因（假设 → 已证）

overview.ts:188 的 if (opportunity.probabilityBps !== null && opportunity.stage !== previous.stage) 用「阶段概率存在」当「阶段可比较」的代理；新阶段 label 明确但不在 stageProbabilitiesBps → probabilityBps===null → 跳过。BUG-054 的 probabilityBps !== null 修补过度。

## 牵出的失败类

周环比漏阶段变化，第 3 次｜BUG-054 / BUG-161 邻接残留｜处置：待用户决定修复。


## 修法

overview.ts 周环比阶段变更比较条件改为 `opportunity.stage !== '' && opportunity.stage !== previous.stage`，不再以 probabilityBps !== null 过滤合法的非空规则外阶段。

## 修复判据

商务谈判→已暂停（probabilityBps=null）仍进入 weekOverWeek.changes 且 renderOverview 不再宣称金额和阶段都没有变化。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-192

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "tests/engine/economics-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-192: 阶段 商务谈判→已暂停 被周环比静默吞掉，changes=[]"
  },
  "green": {
    "command": "node --test tests/engine/economics-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/economics-boundary.contract.test.ts"
  }
}
```
