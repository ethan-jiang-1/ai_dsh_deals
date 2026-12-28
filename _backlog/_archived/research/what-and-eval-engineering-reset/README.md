---
status: 已定性
opened: 2026-12-28
---

# What & Eval 工程重置：以「锁死概念/Seam/不变量与评测、放手过程」根治高缺陷逃逸

> 状态：已定性 ｜ 结论：已通过 [Wave 1](../../settled_issues/2026-12-28-01-what-and-eval-wave-1-gates-speed-and-review-spine.md)–[Wave 5](../../settled_issues/2026-12-28-05-what-and-eval-wave-5-runtime-ai-eval-v2.md) 全部落地并归档，沉淀至 [活体架构 Note](../../../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md) ｜ 归档：2026-12-28 ｜ 问题：面对 10 个日历日 542 张历史缺陷、82,658 行防御层代码（1.37× 生产代码）下仍持续漏出高危缺陷、控制面存在 11 处硬冲突且运行态 AI 评测长期停在 unverified 的现状，如何彻底吸收 `mattpocock-skills`（`01`–`06` 思想包及 `docs/engineering/`、`_faq_on_digest/`）形成一套着眼长远（V0.1 → V1.0）的工程重置方案？ ｜ 消费者：[Wave 1（已结）](../../settled_issues/2026-12-28-01-what-and-eval-wave-1-gates-speed-and-review-spine.md) · [Wave 2（已结）](../../settled_issues/2026-12-28-02-what-and-eval-wave-2-cliffs-probes-and-methods.md) · [Wave 3（已结）](../../settled_issues/2026-12-28-03-what-and-eval-wave-3-policy-and-workflow-deep-modules.md) · [Wave 4（已结）](../../settled_issues/2026-12-28-04-what-and-eval-wave-4-ledger-i18n-and-session-store.md) · [Wave 5（已结）](../../settled_issues/2026-12-28-05-what-and-eval-wave-5-runtime-ai-eval-v2.md) ｜ 产出的卡：[Wave 1（已结）](../../settled_issues/2026-12-28-01-what-and-eval-wave-1-gates-speed-and-review-spine.md) · [Wave 2（已结）](../../settled_issues/2026-12-28-02-what-and-eval-wave-2-cliffs-probes-and-methods.md) · [Wave 3（已结）](../../settled_issues/2026-12-28-03-what-and-eval-wave-3-policy-and-workflow-deep-modules.md) · [Wave 4（已结）](../../settled_issues/2026-12-28-04-what-and-eval-wave-4-ledger-i18n-and-session-store.md) · [Wave 5（已结）](../../settled_issues/2026-12-28-05-what-and-eval-wave-5-runtime-ai-eval-v2.md)

一句话结论：**本仓不需要更多口头规则或新一轮百张级扫雷，而需要一次有外科手术精度的 5 波工程重置**——拆掉逼出 100% 假 `L1` 和打红清洁 `HEAD` 的官僚锁、把 `pnpm check` 从 ~4 分钟压到秒级、用「对外目录深模块 1–3 小入口 + 对内 `lib/` 200–600 行文件」逐步重塑 3 条最痛故障链（`policy` / `workflow` / `ledger` + 结构化消息码消解 117 处客户端中文正则）、落地 Review 专用 `CODING_STANDARDS.md` 与 Fresh-Context 双轴审查，并在 V0.2 标书 PDF 落地前把 Runtime AI Eval 升级为可日常运转、可回流失败、支持多角色子代理与量表评测的 Eval v2。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| 总诊断、5 项自我定案的长期决策与 Wave 1–5 执行蓝图（**先读这份**） | [2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md](2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md) |
| 依赖图、Top 15 巨石、Git 共变矩阵、Top 6 Bug 家族根因与目标深模块拓扑 | [卷一：代码依赖图、热点与缺陷取证](2026-12-28-codebase-graph-hotspots-and-bug-forensics.md) |
| 189 份测试耦合度、17 个 `checks/` 分级、3 个过期悬崖、42 份探针重复与耗时 | [卷二：验证债务（tests/checks/probes）审计](2026-12-28-verification-debt-tests-checks-and-probes-audit.md) |
| 11 处控制面硬冲突、假 `L1` 与 `N1/N2` 根因、`1/36` 消失之谜与 V0.2–V1.0 Eval v2 | [卷三：双控制面与运行态 AI 评测架构](2026-12-28-control-plane-and-runtime-ai-eval-architecture.md) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md](2026-12-28-what-and-eval-repo-diagnosis-and-adoption.md) | 总纲：核心数字总账、5 项自我定案架构决策、Wave 1–5 分波蓝图与止损护栏 | 2026-12-28 |
| [2026-12-28-codebase-graph-hotspots-and-bug-forensics.md](2026-12-28-codebase-graph-hotspots-and-bug-forensics.md) | 卷一：AST 依赖图、116 次提交共变矩阵、Top 6 Bug 家族源码级取证与目标 6 深模块架构 | 2026-12-28 |
| [2026-12-28-verification-debt-tests-checks-and-probes-audit.md](2026-12-28-verification-debt-tests-checks-and-probes-audit.md) | 卷二：260 文件 / 82,658 行验证基建体检、`gate-negative` 瓶颈、3 个日历炸弹与 6 套重复 CDP | 2026-12-28 |
| [2026-12-28-control-plane-and-runtime-ai-eval-architecture.md](2026-12-28-control-plane-and-runtime-ai-eval-architecture.md) | 卷三：Coding-Agent 控制面 11 处冲突 + `b25f41d` 实模取证 + 面向 V0.2–V1.0 的 Eval v2 | 2026-12-28 |

## 调研边界

- **快照基准**：`HEAD = 431ff1a`（工作树清洁基线，2026-12-28）；3 路独立只读取证子代理并行采集全部 AST、Git、日志与源码行号证据。
- **纯研究沉淀**：本轮仅写 `_backlog/research/`，未修改 `packages/`、`presets/`、`checks/`、`tests/`、`probes/`、`tools/`、`docs/`、`notes/` 或根 `AGENTS.md`，未执行 `git commit` / `git push`。
- **尊重已证伪边界**：遵循 [负知识 Note](../../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)——不剥除 70 处有效 `BUG-NNN` 外键注释、不盲目砍 46–47 行薄根 `AGENTS.md`、不对 `.ts` 源码全文扫考场词、不用同模型辩论替代源码与实跑证据。
- **外部思想源口径**：所引 `mattpocock-skills/`（`_for_coding_agents/01–06`、`docs/engineering/`、`_faq_on_digest/09,10,11,13`）均作思想与协议参照，不整包拷入本仓、不写入本机绝对路径。
