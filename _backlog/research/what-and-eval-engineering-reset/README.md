---
status: 调研中
opened: 2026-12-28
---

# What & Eval 工程重置：以「锁死概念/Seam/不变量与评测、放手过程」根治高缺陷逃逸

> 状态：调研中 ｜ 问题：面对 10 个日历日 542 张历史缺陷、81K 行守卫代码（1.34× 生产代码）下仍单日漏出 86 张缺陷、以及模型行为评测长期停在 unverified 的现状，如何吸收 `mattpocock-skills`（核心为 `06-what-and-eval-not-how` 及深模块/双轴审查/紧反馈环/文档瘦身体系），从硬功夫、流程、改码思路与智能体质量观四个层面根本改观本仓？ ｜ 消费者：用户 2026-12-28 发起的工程质量根治调研（暂未立落地卡，待拍板采纳路线与首批试点） ｜ 产出的卡：—

一句话核心判断：**可靠系统 =（领域概念与 Schema + 公开 Seam 边界 + 硬不变量与不可糊弄的验收/Eval）+ AI 自治的局部实现与算法**；本仓并不缺规则和努力，而是把过多精力耗在了「中段重流程管 HOW + 事后百张级扫雷叠补丁」，左半边的深模块 Seam 与 What/失败路径契约、右半边的独立双轴审查与可日常运转的分层 AI 评测门仍未闭合。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| 542 张历史缺陷、81K 行守卫倒挂、canonical 分布与实模 Eval 现状 | [§一 盘面事实](2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md#一盘面事实为什么4-轮防逃逸--81k-行守卫依然漏出-542-张-bug) |
| 硬功夫、流程、改码思路、智能体质量观四层根因解剖 | [§二 四层根因解剖](2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md#二四层根因解剖对照-06-what-and-eval-not-how-的逐项体检) |
| 坚定保留 × 精准采纳 × 主动减法 × 明确不做四象限策略 | [§三 采纳策略总纲](2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md#三采纳策略总纲保留基座--精准移植--主动减法--明确不做) |
| Phase 0 → Phase 4 分阶段改造蓝图（落点、验证、授权边界） | [§四 分阶段改造蓝图](2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md#四分阶段改造蓝图phase-0--phase-4按投入产出比排序) |
| 4 项待拍板决策（Design-Tree Frontier，含推荐项） | [§五 待拍板决策清单](2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md#五待拍板决策清单design-tree-frontier) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md](2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md) | 实测基线诊断、四层根因拆解、`06-what-and-eval-not-how` 采纳蓝图与待拍板清单 | 2026-12-28 |

## 调研边界

- **纯只读诊断与方案研究**：本轮仅新建本调研题目录并更新活跃研究索引，未改动 `packages/`、`presets/`、`checks/`、`tests/`、`docs/`、`notes/` 或根 `AGENTS.md`，未触碰既有未提交变更，未执行 `git commit` / `git push`。
- **尊重已证伪边界**：明确遵循 [负知识 Note](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)——不剥除 70 处有效 `BUG-NNN` 外键注释、不盲目压缩 47 行薄根 `AGENTS.md`、不对 `.ts` 源码全文扫考场词、不用同模型辩论替代源码与实跑证据。
- **外部思想源口径**：所引 `mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how/` 及其配套组（`02-deep-modules-and-layout/`、`05-agent-docs-and-retro/` 等）作为思想参考，不整包拷入本仓（避免双份 Context Tax），且不写入本机绝对路径。
