---
status: 已定性
opened: 2026-12-23
---

# 止住 Agentic 重复逃逸 Bug：基于 311 张历史缺陷与 pstack 04 指南的深度调研

> 状态：已定性 ｜ 问题：经历 6 批 311 张缺陷与三轮防逃逸（防逃逸 I / II / 测试架构 3.0）后，为什么同类 P0/P1 缺陷仍持续高密度逃逸？pstack《04 止住 Agentic 重复 Bug》及一手 skill 源码中哪些机制真正击中本仓根因、哪些需要按 DSH 插件边界裁剪、哪些不应照搬，以及如何在写代码、测试资产、流程控制、门禁、工具与 LLM 评测全链路真正挖透落地？ ｜ 消费者：[防逃逸 4.0 归档卡](../../settled_issues/2026-12-23-stop-recurring-bugs-v4.md) ｜ 产出的卡：[防逃逸 4.0 归档卡](../../settled_issues/2026-12-23-stop-recurring-bugs-v4.md) ｜ 结论：已定性并落地归档为 [防逃逸 4.0 Agent Note](../../../../notes/implemented/process/2026-12-23-stop-recurring-bugs-v4.md) ｜ 归档：2026-12-23

## 30 秒摘要

- **为什么前三轮效果有限：** 311 张已修卡中 **173 张（55.6%）** 显式引用了更早的 `BUG-NNN`，而 **302 张（97.1%）** 永久守卫只落在 L3 `tests/`，**0 张**沉淀为 `checks/` 结构门禁，**0 张**覆盖概率性 LLM 轨道（`AR-04` / `OP-03`）。过去三轮补了很多测试、形状门禁与文档规则，但 5 座产生非法状态的“源头工厂”（正则门禁、黑名单解析、`deal-economics-core` 7 形态拷贝分叉、1,320 处显式 `any` + `null→0` 强转、巨型 mega-commit 自审）仍在源源不断造错。
- **pstack 最该借什么：** “短视 Agent 仓库设计公理”、L1→L5 自上而下杠杆阶梯与降级自证、二次熔断打前提（连错 ≥2 次禁打第 3 个补丁）、AI-Friendly 报错 + 只降不升棘轮 + 三锁豁免、《规则 ↔ 强制器对照表》+ 死散文清零、以及 `interrogate` 实跑破壁验收。
- **必须按本仓裁剪什么：** 零外部 npm 依赖硬约束下，`src/` 不引 Zod、`checks/` 不引 ESLint（改为零依赖边界解析器 + 直接复用 `devDependencies` 已有的 `typescript@5.9.3` AST）；L4 盲测 Eval 隔离到 `pnpm check` 外并优先复用 DSH 原生 session log 做确定性探针；二次熔断不得绕过操作权限矩阵；补上 pstack 未覆盖但本仓最疼的 **DSH 上游真实契约同源（Upstream Contract Pinning）**。
- **下一步：** 基于正文第 4–5 节的四波次蓝图与 4 个待拍板问题，与用户对齐 risk 边界后再拆具体 issue 落地。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-23-stop-recurring-bugs-deep-research.md](2026-12-23-stop-recurring-bugs-deep-research.md) | 311 张历史缺陷定量解剖、8 大二次熔断家族、pstack 04 与一手 skill 适配矩阵、六面全链路蓝图、风险清单与《规则 ↔ 强制器对照表》初稿 | 2026-12-23 |

## 关联历史

- 第一轮批次 Retro：[bug-batch-retro](../bug-batch-retro/README.md) · [Feature 防逃逸 I](../../settled_issues/2026-12-19-feature-escape-prevention.md)
- 第二轮 67-bug Retro：[bug-hunt-round-one-retro](../bug-hunt-round-one-retro/README.md) · [Feature 防逃逸 II](../../settled_issues/2026-12-20-feature-retro-prevention-round-one.md)
- 测试与性能架构 3.0：[Agent Note](../../../../notes/implemented/testing/2026-12-22-test-and-performance-architecture-v3.md)
- 第三轮猎取研究：[bug-hunt-round-three](../../../research/bug-hunt-round-three/README.md)
- 现行合同账：[CONTRACT-TEST-MAP.md](../../../../docs/verification/CONTRACT-TEST-MAP.md)
