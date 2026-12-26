---
status: 已定性
opened: 2026-12-26
---

# 借鉴 pstack `05-shape-data-and-evals`：全仓两头 Schema、智能体契约与 Eval/门禁深度审计与落地规划

> 状态：已定性 ｜ 问题：完整通读外部方法论包 `pstack/_for_coding_agents/05-shape-data-and-evals` 并盘点本仓全部源码、智能体工作流、测试、门禁、基准与探针后，哪些机制本仓已经落地、哪些是半落地/漂移/真实漏缝、哪些值得新增引入、哪些应按 DSH 与只读硬约束拒绝或裁剪，以及如何分波次落地？ ｜ 消费者：[两头 Schema、多角色回执闭环、双编辑行为测与零泄题 Eval 加固（Wave 1–4）](../../settled_issues/2026-12-26-shape-data-and-evals-hardening.md) ｜ 产出的卡：[两头 Schema、多角色回执闭环、双编辑行为测与零泄题 Eval 加固（Wave 1–4）](../../settled_issues/2026-12-26-shape-data-and-evals-hardening.md) ｜ 结论：已按 Owner 裁决完成 Wave 1–4 全部落地、独立对抗审查（二轮 PASS）与 `pnpm check:full` 验收并归档，持久架构决定见 [Agent Note](../../../../notes/implemented/architecture/2026-12-26-shape-data-and-evals-hardening.md) ｜ 归档：2026-12-26

## 30 秒摘要

- **本仓不是从零起步**：历经 456 张缺陷与防逃逸 4.0、V6–V9、轻盈 E2E，本仓已经建起了 `05-shape-data-and-evals` 中约 **40%** 的高杠杆骨架（纯 BigInt 资金核、`ledger-signature.ts` 内容哈希绑定、L2 TS-AST 零容忍门禁与棘轮、`gate-negative.ts` 53 条变异、v2 双门禁与 `invariant` 单调锁、零考场词 `behavior-eval` 与 DSH v4 真日志解析、RE-61 Story Charter）。
- **真正高价值的是“约 35% 的半落地漏缝 + 约 15% 的缺位利器”**：
  1. **左头安全与 Schema 真漏洞**：`l1.ts` frontmatter 仍用裸 `{}` 且漏在 `UNTRUSTED_DICT_FILES` 外；`snapshot.ts` 非原子 `wx` 直写且读时不验 `format`；`data.ts` 静默吞掉畸形 `数据源映射.json`；`isDealCanvasMeta` / `isValidQuoteAdjuster` 存在“撒谎型 `isX` 守卫”；`analyze-schema.ts` 与 `deal-economics-core.ts` 阈值可选/必填漂移；`schema-boundary.ts` 的 5 个 branded type 与 9 个 parser 为 **0 生产调用**货架代码。
  2. **智能体多角色缝隙（最大业务杠杆）**：全 6 条 v2 流程的**副角色结构化输出在 `runHostDeterministicOperator` 里一行未读（死信）**；`01`..`05` 次级布尔无 `evidence-verified` 校验且扁平 `evidenceRefs[]` 可串用、`evidence-verified` 设 `downgrade-unverified` 导致 `retry(1)` 永不触发；`workflow-runner.ts` 无单步墙钟超时且 Wave 失败不拉停产线。
  3. **右头测试/门禁/基准/探针假绿与遗留**：**14 个测试文件**读源码做正则/注释断言（违背双编辑标尺，其中 `hunt-doc-fixes.contract.test.ts` 把已过期的 `50` / `1,122` 手工文档数字钉死）；`tests/helpers/hunt2/` 残留 **53 个文件（2,512 LOC、每次 `pnpm test` 起 50 子进程）**；`gate-negative.ts` 静默跳过 `hygiene.ts` 且漏覆 4 项规则；`ledger-quick-refresh.ts` 冷启动 `ENOENT`；`v2-page-e2e.ts` 与 `probes/e2e/runner.ts` 多处条件跳过/真空绿；`benchmarks/scale-bench.ts` 是无预热/无负载检查/无错数核验的单次跑（`N=1`）；`behavior-eval` 仍有 `eval` 考场词泄露（profile/bundle/env）且 0 场景覆盖 6 条 v2 工作流与 6+1 `deals_analyze_deal`。
  4. **中间 `How` 返潮与研发协作**：`deals-weekly/SKILL.md` 硬背 iCalendar 与 5 步手工 recipe；13 份 `roles/*.md` 重复 `workflow.json` 且已漂移；研发侧缺 `worker.md` 反官僚契约、缺反口号原则审计、`validation-evidence.md:27` 残留与真 Chrome 探针矛盾的旧禁令、`FEATURE-MAP.md` 停在 311 bug / V6 时代。
- **约 10% 明确拒绝或裁剪**：不引 Zod / ESLint（零运行时外部依赖）；不把在线 LLM 塞进默认 `pnpm check`；不为业务 LLM 开写盘工具记录 `decisions.tsv`（只读边界）；未经用户授权不动 `presets/deals.patch.yml`；不把薄 E2E 扩成重型 UI 回归矩阵。
- **已拍板路径**：单主卡四波次顺序落地（Wave 1 真漏洞与假绿止血 → Wave 2 多角色回执与止停线 → Wave 3 双编辑标尺/`explain-the-number`/Eval 闭环 → Wave 4 左头类型收口与流程去 `How`）；零改 `presets/deals.patch.yml`，详见正文 §4–§5 Owner 裁决。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-26-shape-data-and-evals-repo-audit-and-plan.md](2026-12-26-shape-data-and-evals-repo-audit-and-plan.md) | 基于全仓实码盘点的四支柱对照矩阵、逐文件证据清单、拒绝/裁剪边界、四波次落地规划与 Owner 裁决 | 2026-12-26 |

## 边界

- 本文为调研基线冻结件；落地实现与验证证据见 [已结主卡](../../settled_issues/2026-12-26-shape-data-and-evals-hardening.md) 与 [Agent Note](../../../../notes/implemented/architecture/2026-12-26-shape-data-and-evals-hardening.md)。
- 调研期定量基线取自 `2026-12-26` 立题工作树（`994 tests / 146 testFiles / 456 bugs / 0 activeBugs / 53 gateNegative`、`code-invariants-ratchet.json` 合计 `1,064` 处显式 `any`），现行验证状态见 [current-verification.json](../../../../docs/verification/current-verification.json)。
