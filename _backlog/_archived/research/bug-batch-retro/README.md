---
status: 已定性
opened: 2026-12-18
---

# 批次 Retro：24 个 bug 为什么在全绿门禁下一起漏过

> 状态：已定性 ｜ 问题：一次探索性测试为什么能在门禁全绿时发现 24 个 bug？这些实例背后有哪些共同的逃逸机制，今后用什么具体的门禁、测试和 Retro 节奏防范？ ｜ 消费者：[Feature 防逃逸 issue](../../settled_issues/2026-12-19-feature-escape-prevention.md)（2026-12-19 用户要求把 Retro 结论 raise 到 issue） ｜ 产出的卡：[Feature 防逃逸：把 24-bug Retro 变成测试资产、门禁与流程](../../settled_issues/2026-12-19-feature-escape-prevention.md) ｜ 结论：已形成 6 类逃逸机制与对应预防清单；6 项预防项已转该 issue 并落地（回访表见下） ｜ 归档：2026-12-19

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-18-bug-batch-retro.md](2026-12-18-bug-batch-retro.md) | 24 个已修 bug 的批次 Retro：数据、漏网机制、有效防线、防范建议与重复方法 | 2026-12-18 |

## 索引关系

这轮 Retro 的输入是 [fixed_bugs 的 24 张卡](../../fixed_bugs/README.md)，不是重新调查单张 bug 或改动已归档结论。相关的现行合同见 [DATA-CONTRACT](../../../../docs/design/DATA-CONTRACT.md)、[EVIDENCE](../../../../docs/design/EVIDENCE.md) 与 [OPERATIONS](../../../../docs/operations/OPERATIONS.md)。

## 后续

2026-12-19：用户要求把预防项 raise 到 issue。本文与材料保留原始 Retro 数据与建议；范围、取舍、验收与落地记录以 [Feature 防逃逸 issue](../../settled_issues/2026-12-19-feature-escape-prevention.md) 为准。该 issue 仍活跃时本题目留在活跃 research；issue 归档后整题归档，题名页改 `已定性` 并补归档行。

## 预防项回访（2026-12-19）

| Retro 预防项 | 本次状态 | 载体 / 证据 |
|---|---|---|
| 合同到测试的追踪账 | 已落地（升为条款级） | [CONTRACT-TEST-MAP.md](../../../../docs/verification/CONTRACT-TEST-MAP.md)、[contract-map.ts](../../../../checks/contract-map.ts) 与 `gate:negative` |
| 缺表/空/错误/stale 状态矩阵 | 已落地（非 demo 两态进门） | [page-states.ts](../../../../probes/page-states.ts) 接 `check:runtime`；[view-render.test.ts](../../../../tests/client/view-render.test.ts) |
| 边界输入台账 | 已落地（每行要有证据） | [CONTRACT-TEST-MAP.md](../../../../docs/verification/CONTRACT-TEST-MAP.md) 边界输入台账 + `checks/contract-map.ts` |
| 同一事实一个 owner | 已落地（结构规则 + 跨出口断言） | [ARCHITECTURE.md](../../../../docs/design/ARCHITECTURE.md#同一事实一个-owner)、[same-fact.contract.test.ts](../../../../tests/engine/same-fact.contract.test.ts) |
| 路径、来源与生成物的 fail-closed 检查 | 保留已有底座 | 读边界守卫测试、`probe:dist`；路径/来源边界行进合同账门禁 |
| 批次 Retro 节奏 | 已落地（每条建议必须有去向/回访） | [retro.md](../../../methods/retro.md)、本表和 [issue](../../settled_issues/2026-12-19-feature-escape-prevention.md) |
