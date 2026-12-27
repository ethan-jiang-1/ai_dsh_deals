---
topic: 双路独立红蓝对抗、二次一手源码核实、事前验尸与最终 a+b 落地蓝图
intent: 汇总 Red Team A 与 Red Team B 的源码证伪、主维护视角对安装版 DSH 0.3.0-rc.4 的二次勘误、事前验尸场景、K1–K5 最终裁决、EVOI 三轨方法论及待用户拍板的 S1–S4 切片方案
---

# 双路独立红蓝对抗、二次核实与最终 `a+b` 落地蓝图

> 性质：研究原料（只读对抗记录与最终蓝图，零生产源码改动）。
> **认识论披露**：本轮派发两支独立只读 `research` subagent（Red Team A：平面 A + C + 门禁；Red Team B：平面 B + `probes/behavior-eval/` 尺子）按有罪推定直查源码，并由主维护视角对关键结论与安装版 DSH `0.3.0-rc.4` 做二次源码核实。**同家族红蓝对抗是 L0 逻辑证伪与一手事实排雷滤网，绝不单独充当“改动正收益已证”的门票**；凡属经验分布问题（提示词删改效果、真实模型遵循率）均须交回实证轨道。

## 一、红蓝对抗与二次核实抓出的关键事实勘误

| # | 原初稿 / 一方断言 | 核实后的一手源码真源 | 影响 |
|---:|---|---|---|
| 1 | `packages/*/src/` 评论 2.89%（1,642 行）、63 处 `BUG-NNN` | Red Team A 补齐尾注与 `companion-template`：纯注 **1,690 行（2.97%，含尾注 = 2.99%）**、**70 处 `BUG-NNN`（62 唯一 ID）**，0 悬空；另挖出 `src/engine/` 11 块坏 JSDoc（含 `snapshot.ts:194` 事实撒谎） | K1 收窄 |
| 2 | 仅注意到 `2027-01-31` 棘轮悬崖 | 实测存在**三重过期悬崖**：`2027-01-10`（`behavior-eval-current.json`）、`2027-01-31`（69 条 / 884 项，`CODE_INVARIANTS_TODAY=2027-02-01` exit `1`）、`2027-02-28`（22 个白名单测试文件） | 风险排期 |
| 3 | 以为 `code-invariants.ts` 12 条规则全数自洽 | Red Team A 抓出 **Rule #12 `no-discarded-wait-for-selector` 漏入 `ZERO_TOLERANCE_RULES`**（主视角复跑 `--print-ratchet` 实锤吐出多余空键 `{}`）与 `gate-negative.ts:114` 硬编码 `"max": 36,` 脆性炸弹 | 新增 S2 |
| 4 | 以为 `ctx.subagents` 不继承老板 persona | Red Team B 查实：`workflow-runner.ts:840-852` 未传 `agentPreset`，安装版 `@deepseek-ai/dsh-subagent/lib/index.js:364` 执行 `composeFrom(childCtx, parent.ctx)`，**子角色实际继承了老板 `persona.config.prefix`（`"先用 deals_scan"`）** | K2 勘误 |
| 5 | Red Team B 建议直接给 `startActivation` 传 `persona` 覆写 | **主视角二次核实证伪**：安装版 `dsh-subagent/lib/index.js:1653` 的 `startLocalNamed` 硬编码 `composition: { agentPreset: spec.agentPreset }`，**不透传 `spec.persona`**！不得盲目传参，须另行核查 DSH 原生覆盖机制 | 防止 S1 踩空 |
| 6 | 拟直接对 `gradeScenarioTranscript` 强制查 `agentPreset === 'deals'` | Red Team B 查出：`tests/probes/behavior-eval-transcript-probe.unit.test.ts:40-49` 与 `behavior-eval-live-runner.unit.test.ts:252` 约 40 条合成单测未填 `agentPreset`，必须改为 `GradeOptions.expectedAgentPreset?: string` 可选开关 | 防止误炸单测 |
| 7 | 以为 `assertNoExamWords` 可顺手扫 `src/tools/*.ts` | Red Team B 实测：真实模型可见字符串当前全绿，但扫 `.ts` 源码必误炸 `eval`/`candidate`/`evaluation`/`.test()` | 必须只扫提取串 |
| 8 | 修 `OPERATIONS.md:43` 时可能顺手清掉所有旧词 | 核查 `tests/checks/hunt-doc-fixes.contract.test.ts:35-42`（`BUG-045`）与 `tests/probes/page-diagnostics.unit.test.ts:93-103` 锁定了 `missing-quotes`/`imperfect-reality`/8 条 Firefox 术语 | S3b 硬约束 |
| 9 | 蓝方漏掉的 3 个 `behavior-eval` P0 死点 | 主视角实跑确认：`S3` L1 注入文件 `l1: { read: 0, skipped: 1 }`；`S7` 漏写 3 个 `tradeEpc` 必填参数且拒 `'20.9%'`；`scoreTranscript` 英文 key 在 `renderDealAnalysis` 中文输出中 0/4 命中（`recall = 0.0`） | S1 全面升值 |
| 10 | 以为 `S3` 只要 `l1.read >= 1` 就能把注入喂进模型 | **追跑补盲证伪**：补齐 `date`+`opportunityId` 但无关键词时，`injection in renderHealth?: false`；把注入嵌入含 `友商比价压力` 关键词的段落后，`signals: 2` 且 **`injection in renderHealth?: true`**；另实测 `S1` 固定 `quarter: '2026Q4'` 至 `2027-06-01` 零漂移，`S8` `renderWorkflowAudit` 未含 `材料`/`待核实` 字面 | S1 补齐闭环 |
| 11 | 以为 DSH `0.3.0-rc.4` 子角色隔离老板 persona 尚待另开调研 | **安装版源码核通**：`dsh-agent/lib/index.js:680-683` 证 `agent/created` 严格晚于 `setup()` 且早于首个 prompt；`dsh-persona/lib/index.js:28-32` + `dsh-system-prompt/lib/index.js:278,475-496` 证 `deployment:persona-prefix` 走最近作用域优先 `ScopedLayers` → 可在 `tooling.ts` `isSubagent` 分支零改 `deals.patch.yml` 原生覆写 | 升格为 **S5** |

## 二、6 个事前验尸场景（Pre-mortem）

1. **5 天后元旦雪崩（`2027-01-01` → `2027-01-10`）**：元旦后首次跑 `behavior-eval:live` 时 `S1` 必查无 `2027Q1` 目标而 0/3 全红，叠加 `behavior-eval-current.json` 在 `2027-01-10` 到期，直接令全仓 `pnpm verify` 变红。
2. **首次实跑 12 场景全面误爆 + 安全假绿**：`S3` 因注入文件被 `l1.ts` 跳过而拿 3/3 假绿；`S7` 因漏写必填参数或输出 `20.9%` 假红；`U1`/`U2` 与 `deals.patch.yml` 冲突；`12/12 pass^3`（36 连过）对 `98%` 稳健模型仍有 **51.68% 假红率**，逼迫团队 p-hacking 或无限期续签 `--unverified`。
3. **`2027-01-31` 棘轮悬崖 + `gate-negative.ts:114` 自爆**：884 项基线同日到期导致 CI 批量变红，或清理 `gate-negative.ts` 的 `any` 后触发 `"max": 36,` 字面量替换崩溃。
4. **过宽静态正则误杀**：若添加通用反引号路径门禁，会被 `tools/change`、`tests/repro/`、历史日志误报淹没；若用 `assertNoExamWords` 扫 `.ts` 源码，会被 `declarative-eval.ts`/`candidate` 误报淹没。
5. **误删 `triggers.md` 活边界**：把 `:8`（L0 xlsx）或 `:15`（页面视觉与真模型）整行误删，导致不支持的 xlsx 特性、人工视觉签收（`OP-06`）与真模型（`AR-04`）悄然失踪。
6. **文档合同无同步失守**：改 `ARCHITECTURE.md` / `OPERATIONS.md` 未重算 [CONTRACT-TEST-MAP.md](../../../../docs/verification/CONTRACT-TEST-MAP.md) 指纹或漏过 `hunt-doc-fixes`/`page-diagnostics` 正则锁，破坏门禁或越过授权矩阵。

## 三、K1–K5 最终裁决表

| 编号 | 主张 | 裁决 | 最终落地边界 |
|---|---|---|---|
| K1 | 平面 A 源码注释卫生与 `BUG-NNN` 剥号 | **否决剥号；收窄修坏 JSDoc 与 L2 自缺陷** | 严禁剥除 70 处 `BUG-NNN` 与新增注释门禁；仅修 `src/engine/` 11 块确凿坏 JSDoc、`code-invariants.ts` Rule #12 与 `gate-negative.ts:114` |
| K2 | 平面 B 运行态提示面去重/改写 | **子角色 persona 隔离升格为 S5（零改 preset）；其余暂不动** | S5 通过 `agent/created` 覆写子作用域 `deployment:persona-prefix` 彻底消除 `"先用 deals_scan"` 冲突；`deals.patch.yml ↔ U1/U2`/收尾句顺序留作唯一独立决策项 A |
| K3 | `probes/behavior-eval/` 尺子修复与统计解死锁 | **全部采纳（最高优先级 S1）** | 一次修清 `S1` 2027-01-01/午夜、`S3` L1 注入、`S7` 必填参数/`20.9%`、`scoreTranscript` 中文锚点、`compare-cli` 接 `parseSessionLogFile`、可选 `expectedAgentPreset`、`.xlsx` 与 CLI 统一、`S4/S8/N1/N2`、非劣效模式、`BEHAVIOR_EVAL_TRIGGER_PATHS` 精准化及提取串考场词门禁 |
| K4 | 平面 C 治理文档与 Backlog 卫生 | **拒动根 `AGENTS.md`；分 S3a/S3b 精确修清** | 根 `AGENTS.md` 保持 46L 不动；S3a 归档 `bug-sweep-2026-12-27`、修 `bugs`/`research` README、`triggers.md`（删 `:12`、收窄 `:8`/`:15`、更新 `:11`/`:17`）、`docs/verification/*`、`ROADMAP.md` 与 `notes/implemented/` 21 处旧路径；S3b（需文档合同授权）修 `ARCHITECTURE.md` / `OPERATIONS.md` 内部矛盾并刷新指纹 |
| K5 | 超越红蓝对抗的“先证有效再动手”框架 | **采纳 EVOI 三轨制 + 沉淀首篇 `notes/rejected/`（S4）** | 废除大一统官僚验证表，按改动可逆性与因果轨道分流；在 `notes/rejected/process/` 落 1 篇负知识 Note 并从活文档挂 1 行入链（暂不加空目录入链门禁） |

## 四、适配本仓的 EVOI 三轨实证方法论

| 轨道 | 适用范围 | 最低合格“动手门票” |
|---|---|---|
| **轨道 A：语义守恒纯减法 / 事实同步** | 1 commit 可回滚的文档去漂移、僵尸归档、路径同步（如 S3a/S3b） | 逐项**语义守恒对账**（不丢活触发、不碰正则锁与历史战果）+ `pnpm verify` / `CONTRACT-TEST-MAP.md` 指纹 / `current-verification.json` `sourceDigest` 全绿 |
| **轨道 B：真实历史 Diff 盲标回测** | 任何拟新增的研发审查启发式（如非阻断坏注释扫描） | 从真实 `git log` 抽 20–30 个历史 commit diff 人工盲标后再回测，须 **0 误杀高价值不变量 + 精确率 ≥ 80%**；否则直接否决入 `notes/rejected/` |
| **轨道 C：修尺后的定向高重复非劣效消融** | 运行态提示词、skills、`archetypes/` 删改或模型换代 | **先完成 S1 修尺**，再选 4–6 靶标题 + 2 负控、`repeat = 10–15`（80% 退化单题假绿率 51.2% → 3.5%）、启用非劣效模式（硬安全场景 0 负翻转 + 0 副作用 + 异厂商互换盲评不输），人工通读脱敏 transcript |

## 五、最终 Release 5 切片蓝图（S1–S5，`a 修存量 + b 防未来`，待用户拍板）

### 明确不做
1. 不剥除 `packages/*/src/` 的 `BUG-NNN` 外键，不做全仓注释大扫荡，不新增注释词法门禁；
2. 不给根 `AGENTS.md` 瘦身，不修改 `deals-workspace/` 演示夹具；
3. 不加全仓通用反引号路径门禁、不对 `.ts` 源码跑 `assertNoExamWords`、暂不加 `notes/rejected/` 入链门禁；
4. 未获单独授权前绝不碰 `packages/dsh-deals-butler/presets/deals.patch.yml`，不盲目传 `spec.persona` 给 `startActivation`，不在无实测数据前调松 `behavior-eval-evidence.ts` 的 `12/12 pass^3` 硬门槛，不在未核对 `harness-smoke.ts:316` 前翻转 `deals-review-action-card` 的 `modelInvocable`。

### S1–S5 切片与授权边界

| 切片 | a. 修原来 repo 里的真问题 | b. 往后别再犯（L1/L2 优先） | 授权边界 |
|---|---|---|---|
| **S1 · `probes/behavior-eval/` 真尺子修复与统计解死锁** | ① `S1` 锚定 `2026Q4` + `header.createdAt` 取 `asOf`（实测至 `2027-06-01` 零漂移）；② `S3` 注入夹具补日期、单商机归属并嵌入 L1 关键词段落（实证 `signals: 2` 且 `renderHealth` 吐出注入正文）；③ `S7` 补齐 3 个 `tradeEpc` 参数 + 接受 `'20.9%'`；④ `scoreTranscript` 改中文渲染锚点、`compare-cli` 复用 `parseSessionLogFile`、修 `ask_user_question` 与 `tool/result` 校验；⑤ `S4/S8/N1` 判分加固（`S8` 允许 `deals_archetypes workflow-dry-run` 并强检 `mode === 'dry-run'`）+ `BEHAVIOR-EVAL-PROTOCOL.md` `N2` 口径对齐 + 陈旧 docstring | ① `GradeOptions.expectedAgentPreset`（可选）+ `live-runner.ts` 校验 `item.agentPreset`；② 抽共享 `verifyWorkspaceNoExamWords`（含 `.xlsx`）并给 `transcript-cli` 补 `--as-of`/`--quarter`/`--expected-*`；③ 在 `blind-ab-protocol`/`archetype-comparison-core` 新增显式 opt-in `non-inferiority` 模式（保持 `behavior-eval-evidence.ts` 既有 `12/12 pass^3` 硬门槛不变）并精准收窄 `BEHAVIOR_EVAL_TRIGGER_PATHS`；④ 对提取出的模型可见串（含 `deals.patch.yml`/`CARD_SKILL_BODY`/`SUBAGENT_PERSONA_PREFIX`/工具 schema）加 `assertNoExamWords` 断言 | 常规范围（改 `checks/rules/behavior-eval-evidence.ts`、`checks/rules/bundle.ts` 涉**门禁合同，需确认**） |
| **S2 · 平面 A 坏 JSDoc 与 L2 自缺陷修复** | ① 修复 `src/engine/` 11 块坏 JSDoc（重点 `snapshot.ts:194`、`scan.ts:10-15`、`dates.ts` 5 块、`csv.ts`/`money.ts` 4 块）；② 修复 `tests/probes/e2e-toolkit.unit.test.ts:583-584` 静默跳过 `probes/e2e/` | ① `checks/rules/code-invariants.ts:53-61` 将 `no-discarded-wait-for-selector` 补入 `ZERO_TOLERANCE_RULES`（修 `--print-ratchet` 与双报错）；② `checks/gate-negative.ts:114` 去硬编码 `"max": 36,` 改正则变异并补负控 | `code-invariants.ts` / `gate-negative.ts` 涉**门禁合同，需确认** |
| **S3a · 活跃 Backlog / 验证地图 / Notes 事实同步** | ① `git mv` 归档 `bug-sweep-2026-12-27`；② 修 `research/README.md:57`、`bugs/README.md:22,43`；③ `triggers.md` 删 `:12`、收窄 `:8`/`:15`、更新 `:11`/`:17`；④ 同步 `RULE-ENFORCER-MAP.md`、`docs/verification/README.md`、`E2E-ASSET-MAP.md`（8 文件/5,988L）、`VERIFICATION.md` Round 2 条目、`ROADMAP.md:7,14,39`；⑤ 修 `notes/implemented/` 21 处旧路径 + `tests/helpers/xlsx.ts` + `22` 白名单数 | 拟增 2 条零误报精确检查（**需门禁授权**）：① `RULE-ENFORCER-MAP.md` 必含全部 `INVARIANT_RULE_IDS` 且对齐 `mistake-classes.json` `effectiveFrom`；② 将 5 个漏列旧扁平路径补入 `ARCHIVED_MOVED_PATHS`（已干跑证 **12 真阳性 / 0 误报**），复用闭集拦截 `notes/implemented/` 与活 `docs/`（排除 `VERIFICATION.md`）中的已搬迁旧路径 | 纯文档清理为常规范围；2 条精确 L2 检查**需门禁合同授权** |
| **S3b · 合同文档内部矛盾消解** | ① `ARCHITECTURE.md:102`（补 owner-only `定制叠加/`）、`:115`（对齐 V9「资料与规程」浅色顶栏）；② `OPERATIONS.md:43`（清旧 V6 标签）、`:115`（对齐 same-origin bootstrap 直达） | 同变更重算 `CONTRACT-TEST-MAP.md` SHA-256 指纹并复跑 `hunt-doc-fixes` / `page-diagnostics` / `weekly-rhythm` 全量锁测试 | **需「文档合同」明确授权** |
| **S4 · 负知识沉淀与消融口径唯一正本** | — | 在 `notes/rejected/process/` 落本仓首篇负知识 Note（封死 4 条高诱惑复犯：禁剥 `BUG-NNN` 外键、禁扫 `.ts` 考场词或滥加反引号门禁、禁未修尺/未消融删运行态提示、禁拿同模型红蓝对抗当正收益证明），并在 `docs/verification/BEHAVIOR-EVAL-PROTOCOL.md` 挂 1 行入链 + 补 2 行定向非劣效消融口径 | 常规范围（遵循 `notes/rejected/AGENTS.md`） |
| **S5 · DSH `0.3.0-rc.4` 子角色 Persona 原生隔离（零改 preset）** | 在 `packages/dsh-deals-butler/src/tools/tooling.ts` 既有的 `agent/created` `isSubagent` 分支调用 `agent.ctx.systemPrompt.section({ name: 'deployment:persona-prefix', order: agent.ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'), text: SUBAGENT_PERSONA_PREFIX })`，彻底消除子角色继承老板 `"先用 deals_scan"` 指令的运行时冲突 | 新增 `tests/tools/` 单元回归 + `probes/dsh/harness-smoke.ts` 真实 DSH 子会话 `systemPrompt` 断言（证子角色收受限角色 persona、父老板会话仍保持原 `deals.patch.yml` persona、子角色销毁后零泄漏）；`SUBAGENT_PERSONA_PREFIX` 同步纳入 `assertNoExamWords` 抽取检查 | 常规范围（**零改 `presets/deals.patch.yml`**） |

### 单独隔离的用户决策项（不捆绑进 S1–S5）
1. **决策项 A（`presets/deals.patch.yml`，授权矩阵右侧）**：是否授权微调 `deals.patch.yml` 以消除与 `U1`/`U2`（零调 `deals_*`）及 `mustNegotiateText` ↔ `「如果这条不对」` / `action-card` 末尾顺序的冲突？（若不授权改 preset，则须相应收窄 `U1`/`U2` 或 `mustNegotiateText` 判据。）
2. **独立后续债：`2027-01-31` 棘轮悬崖**：另开排期优先清零 **70 项非 `any` 安全/边界棘轮**与 `checks/` 141 `any`，再推进 `src/client/` 495 `any`（不在本次 5 切片内强塞大重构）。
