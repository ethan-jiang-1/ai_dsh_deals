---
status: 已定性
opened: 2026-12-26
---

# 借鉴 `02-deep-modules-and-layout`：机械模块边界、破环实验、热点深化扫描与反缓存导航

> 状态：已定性 ｜ 问题：对照外部方法论包 `mattpocock-skills/_for_coding_agents/02-deep-modules-and-layout` 的全部 6 份文件，哪些内容本仓已具备、哪些高信心改进应立即落地为确定性门禁与结构修复、哪些属于需拍板的热点深化候选，以及哪些应按本仓硬约束明确拒绝或忽略？ ｜ 消费者：用户直派实施（2026-12-26） ｜ 产出的卡：—（高信心项已全部直接落地；Candidate 1 转 [triggers.md](../../../triggers.md) 触发登记；Candidate 2 明确放弃） ｜ 结论：破环、客户端瘦身 -126.8 KiB、零依赖 7 规则 TS AST module-boundaries.ts（含 7 条变异）、5 项对抗性自审加固、tests/helpers/xlsx.ts 迁出与反缓存导航已全量落地验收；不值得的大重构已放弃或转触发登记 ｜ 归档：2026-12-26

## 30 秒摘要

- **已高信心落地（零公共行为变更、零改 `presets/deals.patch.yml`）**：
  1. 打破全部 **5 个循环依赖**（含 1 个运行时环 `deal-economics-core ↔ declarative-eval`）、**`engine -> tools` 反向依赖**（`ANALYZE_PAYLOAD_SCHEMAS` 下沉至 `src/engine/analyze-payload-schemas.ts`）、以及 **`tools -> probes` 违反口头规则的反向依赖**（`SCENARIO_IDS` 唯一事实源迁入 `checks/rules/behavior-eval-evidence.ts`）。
  2. 抽出纯叶模块 `src/engine/workflow-contract.ts` 后，客户端包 `lib/client/index.js` 从 **`1,627,423` B（41 辅助模块）降至 `1,497,536` B（40 辅助模块）**，实测削减 **`129,887` B（`-126.8 KiB`，`-7.98%`）**，`workflow-gate-core.ts` 与 `analyze-payload-schemas.ts` 彻底退出客户端打包图。
  3. 用零运行时外部依赖的 TS AST 门禁 [module-boundaries.ts](../../../../checks/rules/module-boundaries.ts) 替代 `dependency-cruiser`，锁死 **7 条规则**（含 `isBuiltin` 裸内建模块检测、`package-src-containment` 与 `tests-folder-is-private`）并接入 `checks/verify.ts` + 7 条 `checks/gate-negative.ts` 变异（Pass → Fail → Pass）。
  4. 清理 `checks/README.md` 3 处已过期手工计数缓存，根 `AGENTS.md` 补 1 跳 `docs/GLOSSARY.md` 指针，3 个 `src/{engine,client,tools}/AGENTS.md` 去冗余压缩长行（最大单行降幅 `-33%` 到 `-69%`）。
  5. **二次对抗性自审（5 项真实兼容性/盲区已闭环）**：补回 `analyze-payload-schemas.ts` 与 `checks/lib/behavior-eval-scenarios.ts` 进 `BEHAVIOR_EVAL_TRIGGER_PATHS`、消除 `ArchetypeRegistryOverrideLike`/`DealCommandAgentLike` 影子契约、封死 `module-boundaries.ts` 裸 `'fs'` 与包外逃逸盲区，并实证核验 `workflow-gate-core.ts` 棘轮 `2 -> 1` 无漏检。
  6. **收尾落地（Candidate 3 & Candidate 4）**：将 `tests/helpers/xlsx.ts` 迁为严格零 `any` 的 [xlsx-builder.ts](../../../../tools/test/xlsx-builder.ts)（更新 8 个调用方），新增 Rule 7 `tests-folder-is-private`（扫描根纳入 `benchmarks/`）；在 [methods/README.md](../../../methods/README.md) 补充 `Design It Twice` / 热点扫描 1 行触发导引。
- **其余候选终局处置**：
  - **Candidate 1（单型与工作流引擎簇，实测影响 `73` 活跃文件 / 7 类耦合地雷）**：已转入 [triggers.md](../../../triggers.md) 按 Spec 触发登记（当前 V0.1 活跃 `待落地` 为 `0`，不做无 Spec 大挪动）。
  - **Candidate 2（`quote-core` 格式化叶模块，实测影响 `72` 文件、体积收益 `0` B）**：**明确放弃**。
- **明确拒绝 / 忽略**：不引 `dependency-cruiser`/`.cjs`、不建根 `CODING_STANDARDS.md`/`GLOSSARY.md`/`GLOSSARY-MAP.md`/`docs/adr/`、不对冷代码强推 `src/packages/` 大迁徙、不回溯删除既有单测、不给 `src/engine/` 加投机性 FS Port。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-26-deep-modules-and-layout-adoption.md](2026-12-26-deep-modules-and-layout-adoption.md) | 6 份外部材料四桶分流矩阵、4 组实测实验、5 项对抗性自审修复、73/72/8 文件爆炸半径审计、7 类耦合地雷与 Promote 决策对照表 | 2026-12-26 |
