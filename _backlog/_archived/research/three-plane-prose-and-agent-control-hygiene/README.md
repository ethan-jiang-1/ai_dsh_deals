---
status: 已定性
opened: 2026-12-27
---

# 三面散文卫生、AI 控制流派与“先证有效再动手”治理：面向本仓的实证审计与落地蓝图

> 状态：已定性 ｜ 问题：借鉴参考仓 `ai_dsh_assitant` 的三面散文卫生、五大控制流派与 EVOI 三轨实证方法论，本仓在传统源码、运行态智能体内容面与 `behavior-eval` 尺子、研发治理文档三面的真实熵增与确定性缺陷分别是什么？哪些应该拒绝照搬，哪些能以最小高杠杆 `a（修存量）+ b（防未来）` 切片闭环？ ｜ 消费者：[2026-12-27 三面散文卫生与评测尺子治理卡](../../settled_issues/2026-12-27-three-plane-prose-and-agent-control-hygiene.md) ｜ 产出的卡：[2026-12-27 三面散文卫生与评测尺子治理卡](../../settled_issues/2026-12-27-three-plane-prose-and-agent-control-hygiene.md) ｜ 结论：S1–S5 与决策项 A（`deals.patch.yml` 2 行协调）已于 2026-12-27 全量落地并通过独立审查与 `pnpm check:full`，沉淀首篇负知识 [2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md](../../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md) ｜ 归档：2026-12-27

## 调研背景与本仓基准

- **代码基准**：`HEAD = b13c084`（`2026-12-27`），`pnpm verify` baseline 通过（42 notes / 45 issues / 542 bugs / 14 methods / 24 contract rows / `xfail 0` / `repro-dirs 0` / `any 814` / `cycles 0` / `client-mods 45`）。
- **外部思路来源**（只读借鉴，不机械复制）：参考仓 `ai_dsh_assitant` 的 `_backlog/issues/261227-three-plane-prose-and-agent-control-hygiene.md` 与 `_backlog/research/261227-prose-hygiene-and-agent-control-schools/` 全部 5 份材料。
- **核心差异**：不同于参考仓（`src/` 746 行 `BUG-NNN` 注释且 `checks/eval/` 已接线非 `chief` 专席），本仓 `packages/*/src/` 评论极精炼（2.99%，`0` 抑制、`0` 死代码、`0` `allow-*`），根 `AGENTS.md` 也已收口到 46L / 5.2 KB；本仓真正致命的风险集中在 **`probes/behavior-eval/` 确定性尺子坏点（含 5 天后的 `2027-01-01` S1 时间炸弹、`S3` 注入夹具静默跳过、`S7` 隐参/`20.9%` 假红、`scoreTranscript` 英文键 0.0 召回）**、**L2 `code-invariants.ts` Rule #12 漏入 `ZERO_TOLERANCE_RULES` 与 `2027-01-31` 棘轮悬崖**、**活跃 backlog 僵尸/触发器失实/合同内部自相矛盾/21 处搬迁路径漂移**，以及**`notes/rejected/` 空白导致的负知识缺口**。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-27-plane-a-code-comments-and-ratchet-audit.md](2026-12-27-plane-a-code-comments-and-ratchet-audit.md) | 平面 A（源码注释、`BUG-NNN` 外键、坏 JSDoc、L2 `code-invariants` 缺陷与三重过期悬崖）全量定量审计 | 2026-12-27 |
| [2026-12-27-plane-b-runtime-prompts-and-eval-ruler-audit.md](2026-12-27-plane-b-runtime-prompts-and-eval-ruler-audit.md) | 平面 B（`deals.patch.yml`、skills、`archetypes/`、DSH `0.3.0-rc.4` 子角色继承实况、`probes/behavior-eval/` 6 项 P0/P1 尺子缺陷与二项分布统计学）审计 | 2026-12-27 |
| [2026-12-27-plane-c-governance-docs-and-drift-audit.md](2026-12-27-plane-c-governance-docs-and-drift-audit.md) | 平面 C（21 份 `AGENTS.md`、`docs/`、`notes/implemented/`、活跃 `_backlog/`、`triggers.md` 12 行全查与全部机器锁/指纹雷区）审计 | 2026-12-27 |
| [2026-12-27-red-blue-adversarial-review-and-release-blueprint.md](2026-12-27-red-blue-adversarial-review-and-release-blueprint.md) | 双路独立红蓝对抗记录、二次一手源码勘误、6 个事前验尸场景、K1–K5 最终裁决、EVOI 三轨方法论与待拍板 S1–S4 落地蓝图 | 2026-12-27 |
