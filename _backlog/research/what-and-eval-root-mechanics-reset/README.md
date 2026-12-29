---
status: 调研中
opened: 2026-12-29
---

# What & Eval 深度剥洋葱（Post-Round-4 根因重置）：反 Goodhart、真牙齿、快闭环与可实跑 AI 评测

> 状态：调研中 ｜ 问题：经历 4 轮 What & Eval 采纳（含 Round 4 54 次提交/51 张已结卡）后，为何防御/生产比反而一路攀升至 1.414×（含 tools 1.488×）、Round 4 自身又引入 P0/P1 回归与 29 连跳审查、非 quote-core 核心仍有 15 处存活语义变异、behavior-eval 膨胀到 10,001 行却含 20 个实测 FP/FN 且真模型仍 0 次实跑？如何从根上改观硬功夫、流程、下笔思路与智能体质量，并做到动手快、经验真正内化？ ｜ 消费者：用户 2026-12-29 深度剥洋葱直派（1 挖透有信心再动手 / 2 思考如何动手快 / 3 重要经验永久内化，最终由 /goal 推动） ｜ 产出的卡：[01 快速诚实闭环与反剧场门禁](../../_archived/settled_issues/2026-12-29-01-fast-honest-loop-and-anti-goodhart-gates.md) · [02 引擎/策略/工作流现存缺陷修复与单源统一](../../_archived/settled_issues/2026-12-29-02-fix-live-engine-policy-workflow-bugs-and-truth-unification.md) · [03 客户端/Host 现存缺陷修复、单源证据与线型契约](../../_archived/settled_issues/2026-12-29-03-fix-live-client-host-bugs-single-evidence-and-wire-contract.md) · [04 运行态 AI 工具/渲染修复与真模型评测破冰](../../_archived/settled_issues/2026-12-29-04-fix-runtime-ai-tools-render-and-real-model-eval.md) · [05 全核心变异牙齿扩面与持久经验内化](../../issues/2026-12-29-05-product-test-teeth-expansion-and-durable-internalization.md) ｜ 结论：已完成 4 路只读取证与核心源码复核，锁定 4 大结构倒置、12 个 HEAD 现存缺陷（2 P0 + 7 P1 + 3 P2）、15 个跨模块存活变异、20 个实测评测 FP/FN 与人为实模死锁；已 promote 为 5 张正交垂直切片待落地卡（Wave 0 提速与反剧场门禁 → Wave 1 三路并行修真缺陷与正位 AI → Wave 2 全核心变异牙齿与永久内化）

一句话结论：**前四轮改掉了局部病灶却没改掉激励机制——流程强制文书盖章却放任审查 29 连跳、架构按单文件导出数考核逼出 B2-6 刷榜分片、门禁每轮变异 106 条 linter 却让 6 个核心业务模块零变异保护、评测堆到 10,001 行用 80 条中文散文正则冒充模型判断并人为锁死 `process.env` 真模型通道；本次以 5 张域内聚垂直卡（Wave 0 → 三路并行 Wave 1 → Wave 2）一次完成反 Goodhart 机制修正、12 个现存缺陷闭环、15 处存活变异补牙、实模评测破冰与 L1/L2/Review/Note/Skill 永久内化。**

## 与 Rounds 1–4 的零重复边界

| 历史轮次 | 已完成基线（保留不重做） | 本轮新增且此前从未触及的剥洋葱层 |
|---|---|---|
| [Round 1（工程重置 Waves 1–5）](../../_archived/research/what-and-eval-engineering-reset/README.md) | 非包 `any` 清零、CDP 共享驱动、Wave 3–4 目录拆分、`i18n-codes` 规则 8、Eval v2 骨架 | 揭示防御/生产比不降反升至 `1.414×`、B2-6 分片零删符号反增槽位、Round 4 自身引入 P0/P1 回归 |
| [Round 2（深度重置 6 卷 + E1）](../../_archived/research/what-and-eval-round-2-deep-reset/README.md) | `gate-negative` `--only` 收窄（E1）、识别两大倒置直觉与 3 轨 9 切片蓝图 | 实证 Round 4 执行后产生的**新病灶**：29 连跳 `审查：跳过`、32 次 `unverified` 盖章、`ROADMAP.md:7` 单行 12.4 KB |
| [Round 3（测试牙齿 `quote-core`）](../../_archived/research/what-and-eval-round-3-test-teeth/README.md) | `quote-core.ts` 20 变异抽检（6 杀 14 存）→ 10 条边界测 + `test-teeth.ts` canary | 跨**其余 5 个核心生产模块（8,357L）**实证 15 处存活语义变异、1 处死测试，以及 `test:teeth` 未进 `pnpm check`/CI 的盲区 |
| [Round 4（未落地债务再打包）](../../_archived/research/what-and-eval-round-4-remaining-plan/README.md) | 54 提交 / 51 卡：E2/E3/A1–A2/C1–C3/B1–B4 部分落地与最终取舍 | **不做文档再打包，直接尸检 `HEAD = 4943dd6`**：挖出 12 个现存缺陷（含 Round 4 新引入的 B1-3 P0、C1-1/C1-2 P1、E2/B1-2 P2）、20 个实跑证实的评测 FP/FN（含 `F8` 正例事实颠倒）及 DSH 原生 `process.env` 密钥通路 |

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| 总纲：4 大结构倒置、置信度分级、5× 提速执行架构、永久经验内化映射与 5 卡 DAG（**先读这份**） | [2026-12-29-what-and-eval-root-mechanics-reset.md](2026-12-29-what-and-eval-root-mechanics-reset.md) |
| 一手取证总账：Round 4 量化尸检、542 缺陷磁铁、12 现存缺陷、15 存活变异、20 评测 FP/FN 与 flake 根因 | [2026-12-29-forensic-evidence-ledger.md](2026-12-29-forensic-evidence-ledger.md) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-29-what-and-eval-root-mechanics-reset.md](2026-12-29-what-and-eval-root-mechanics-reset.md) | 总纲：零重复查重、4 大倒置、置信度、5× 提速执行架构、经验永久内化与 5 卡 DAG / 授权门 | 2026-12-29 |
| [2026-12-29-forensic-evidence-ledger.md](2026-12-29-forensic-evidence-ledger.md) | 一手取证总账（Part A–E）：全部精确数字、文件行号、实跑 FP/FN、B2-6 AST 导出表与 flake 根因 | 2026-12-29 |

## 调研边界

- **快照基准**：`HEAD = 4943dd6`（2026-12-29，Round 4 已归档清洁基线）；4 路并行只读取证子代理 + 主控直读关键源码行号复核。
- **纯研究与立卡**：本阶段仅写 `_backlog/research/what-and-eval-root-mechanics-reset/`、`_backlog/research/README.md`、5 张 `待落地` issue 卡、`_backlog/issues/README.md` 与 `docs/verification/current-verification.json` 的 `counts.issues`；**零改动** `packages/`、`checks/`、`tests/`、`probes/`、`tools/`、`presets/`、`notes/`、`.agents/`、`_backlog/_archived/`、`docs/product/ROADMAP.md` 或 `docs/verification/VERIFICATION.md`，未执行 `git commit` / `git push`。
- **尊重负知识边界**：严格遵循 [2026-12-27 负知识 Note](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)（不剥除 70 处有效 `BUG-NNN` 外键注释、不盲砍薄根 `AGENTS.md`、不对 `.ts` 源码全文扫考场词、无双厂商实测前不调松 Release 档 `pass^3` 硬门槛、不用同模型辩论替代源码与实跑证据）。
- **外部思想源口径**：所引 `mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how/`、`docs/engineering/` 与 `_faq_on_digest/{09,10,11,12,13}` 仅作逻辑路径参照，不整包拷入仓库、不写本机绝对路径。
