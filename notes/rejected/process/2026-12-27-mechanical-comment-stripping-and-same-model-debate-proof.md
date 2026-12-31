# Agent Note: 拒绝机械剥除源码 BUG-NNN 注释、无证据删改提示词与同模型辩论替代外部实测

Status: rejected — 四项高诱惑“治理捷径”经本仓定量实测证伪，须保留外键与硬门禁并坚持先证有效再动手

## Problem

在汲取外部仓库「三面散文卫生」与业界 AI Agent 控制流派方法论时，容易出现四条看似整洁高效、实则破坏本仓安全不变量与长期治理质量的捷径：① 机械清扫或批量剥除 `packages/*/src/` 中的 `BUG-NNN` 注释并新增注释词法门禁；② 为追求更短字节数给根 [AGENTS.md](../../../AGENTS.md) 强行瘦身；③ 对原始 `.ts` 源码全文运行 `assertNoExamWords` 或在没有真实模型数据时调松 [behavior-eval-evidence.ts](../../../checks/rules/behavior-eval-evidence.ts) 的 `12/12 pass^3` 硬门槛；④ 用同模型多角色辩论（含 L0 红蓝对抗）替代 L1–L3 确定性验证或 Tier 1/Tier 2 异厂商真实模型评测。

## Proposal

曾经考虑照搬外部清理方案：批量删减源码 `BUG-NNN` 注释与历史说明、压缩根 `AGENTS.md`、将考场词校验粗暴扫到全仓 `.ts` 源码、在无在线凭据时降低 `behavior-eval` 晋级门禁，并把多轮红蓝辩论当作高置信度证明本身。

经 2026-12-27 全量只读实测与双路 Fresh-Context 对抗核验，四项提议均被证伪并否决：

1. **剥除 `BUG-NNN` 外键与新增散文密度词法门禁**：`packages/*/src/`（83 文件 / 56.9K 行）注释密度仅 `2.99%`，死代码注释 `0`、抑制指令 `0`、`allow-*` 豁免 `0`；70 处 `BUG-NNN`（62 个唯一 ID）100% 指向真实 `_backlog/_archived/fixed_bugs/` 归档卡，保护着 `useSyncExternalStore` 引用稳定、融资扣减顺序与 DSH `0.3.0-rc.4` wire contract 等极易被后续 agent 误“简化”的不变量。真实病灶仅是 `src/engine/` 11 块旧 JSDoc（已定修）；后续仅采纳零误报结构级 AST 不变量（`no-jsdoc-type-tags`、`no-dangling-bug-ref`）与 L5 `packages/dsh-deals-butler/AGENTS.md` 注释纪律，仍拒绝剥除有效外键或新增散文密度词法门禁。
2. **给根 `AGENTS.md` 瘦身**：本仓根 `AGENTS.md` 已压在 `46L / 5,370B`（远低于 70L / 8 KiB 硬顶），核心路由与零审批口令被 4 处机器检查锁定；继续压缩收益近零、破锁风险高。
3. **全文扫 `.ts` 考场词 / 无实测前调松 `12/12 pass^3`**：全文扫 `.ts` 会立即误报 `declarative-eval.ts` 的 `eval`、`SkillCandidateLike`/`candidate`、`value.evaluation` 与 `.test()`；正确做法是只扫提取出的模型可见字符串（`deals.patch.yml`、`CARD_SKILL_BODY`、`OPAQUE_*_DESC`、`SUBAGENT_PERSONA_PREFIX` 与工作区/`.xlsx`）。而在拿到双厂商实时凭据与实测分布前调松 `behavior-eval-evidence.ts` 硬门槛，只会掩盖真实退化。
4. **用同模型辩论替代外部实测**：红蓝对抗自身两次产生 API 过 claim（如误判 `dsh-subagent` `startActivation` 透传 `spec.persona`，以及漏测 `S3` 段落关键词穿透 `renderHealth`），均靠回读安装版 DSH 源码与引擎实跑才纠偏。L0 对抗只能产出待证假设，不能充当证据。

## Alternatives considered

- **全部照搬参考仓散文清理清单**：忽视两仓体量与历史差异，会抹除本仓 62 个有效防回归外键并引入大量考场词误报与锁测试破裂；拒绝。
- **完全不做治理，维持现状**：会放过 `2027-01-01` `S1` 时间炸弹、`S3` 安全假绿、`S7` 隐参假红、`scoreTranscript` `0.0` 召回、Rule #12 漏入 `ZERO_TOLERANCE_RULES`、子角色误继承老板 persona 与 21 处 `notes/implemented/` 旧扁平路径等真缺陷；拒绝。
- **定向精确修复 + 显式 opt-in `non-inferiority` + 零误报结构级注释守卫 + 首篇负知识沉淀（已采纳）**：保留有效 `BUG-NNN` 与拒用散文密度词法门禁，同时落地 L2 `no-jsdoc-type-tags`、`no-dangling-bug-ref` 与 L5 [packages/dsh-deals-butler/AGENTS.md](../../../packages/dsh-deals-butler/AGENTS.md) 注释纪律；见 [BEHAVIOR-EVAL-PROTOCOL.md](../../../docs/verification/BEHAVIOR-EVAL-PROTOCOL.md) 与 [RULE-ENFORCER-MAP.md](../../../docs/verification/RULE-ENFORCER-MAP.md)。

## 重启条件

- **源码注释门禁**：仅当 `packages/*/src/` 实测出现注释膨胀（如新增注释占比连续显著高于 10%）、出现悬空 `BUG-NNN` 外键或批量死代码注释时，才重新评估最小范围检查。
- **根 `AGENTS.md` 瘦身**：仅当根 `AGENTS.md` 逼近或触及 70L / 8 KiB 硬顶，或新增高频重复条款时启动。
- **调松或分层 `12/12 pass^3` 硬门槛**：仅当取得双厂商在线模型凭据、积累 ≥ 1 轮完整 12 场景 `pass^3` 与真实波动分布数据后，才可依据统计证据评估分层阈值。**2026-12-31 未满足原字面条件**（当前仅单厂商 27 场景完整 Release、无一轮 27/27）；用户明确要求重新评估门设计并授权红蓝对抗选方案后，以现有单厂商分布重开，见 [Behavior Eval Release 质量门槛 Note](../../implemented/process/2026-12-31-behavior-eval-release-quality-gate.md)。
- **考场词扫 `.ts`**：不重启；始终坚持只提取真实模型可见字符串校验。
- **L0 辩论替代实测**：不重启；涉及 DSH API、安全边界或模型遵循度的主张永远回读真实源码、运行确定性探针或真实会话日志。
