---
status: 已定性
opened: 2026-12-20
---

# 第一轮深度 bug 猎取 Retro：全绿门禁为什么还放走了 67 张卡

> 状态：已定性 ｜ 问题：一轮十路只读探索加 67 张已修卡之后，哪些缺陷是系统性的漏网？下一轮怎样用更便宜的测试资产、门禁和流程提前拦住？ ｜ 消费者：用户 2026-12-20 `/retro` 请求（本会话） ｜ 产出的卡：[Feature 防逃逸 II：第一轮 67-bug Retro 的测试资产、门禁与流程](../../settled_issues/2026-12-20-feature-retro-prevention-round-one.md) ｜ 结论：最大漏点是「真实边界被假边界代替」与「门禁只查形状」；最高杠杆是真实 DSH 边界探针、可执行属性/差分 oracle、跨出口投影 oracle 与门禁变异反例；已落成 [Feature 防逃逸 II](../../settled_issues/2026-12-20-feature-retro-prevention-round-one.md) 并逐条验收通过。 ｜ 归档：2026-12-20

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-20-bug-hunt-round-one-retro.md](2026-12-20-bug-hunt-round-one-retro.md) | 本轮 67 张卡的批次 Retro：数据、逃逸类、有效防线、上轮回访与预防候选 | 2026-12-20 |

## 输入

- 本轮收口时的 67 张活跃卡 `BUG-025`–`BUG-091`（现全部在 [fixed_bugs](../../fixed_bugs/README.md)）；不重复已修 24 张卡的旧 Retro。
- 上一轮 [24-bug Retro](../../research/bug-batch-retro/2026-12-18-bug-batch-retro.md) 的预防项回访。
- 过程笔记 `runtime/hunt/lead/round1-plan.md` 与 `runtime/hunt/lead/fix-plan.md`（工作树内、未入库，非现行合同）。
- 现行合同与外显证据面：[CONTRACT-TEST-MAP](../../../../docs/verification/CONTRACT-TEST-MAP.md)、[VERIFICATION](../../../../docs/verification/VERIFICATION.md)、[fixed_bugs 索引](../../fixed_bugs/README.md)。

## 边界

这是一篇批次 Retro，不是逐卡事故复盘；根因和红绿证据在每张卡身上。

## 收口（2026-12-20）

用户要求把预防项落成 issue 并落地后，9 条预防候选中本轮取了 5 条有明确载体的高杠杆项，形成 [Feature 防逃逸 II](../../settled_issues/2026-12-20-feature-retro-prevention-round-one.md)：真实 DSH 边界探针、跨出口投影 oracle、可执行的属性/差分边界套件、门禁 mutation 扩面、客户端状态机测试协议。该卡已结归档，record 与未覆盖边界见卡上；研究题随消费者归档。
