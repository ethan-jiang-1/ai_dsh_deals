---
topic: 平面 B（运行态提示词/技能/蓝图与 behavior-eval 评测尺子）实证审计
intent: 逐行核验 deals.patch.yml、随包 skills、archetypes、DSH 0.3.0-rc.4 子角色继承语义，以及 probes/behavior-eval/ 与 behavior-eval-evidence.ts 的确定性缺陷与统计学边界
---

# 平面 B：运行态提示词、技能、蓝图与 `behavior-eval` 评测尺子审计

> 性质：研究原料（100% 只读审计 + 只读引擎/DSH 安装包源码核实）。基准：`HEAD = b13c084`（`2026-12-27`）。

## 一、运行态资产画像

| 资产面 | 规模 | 加载机制 | 门禁 / 当前状态 |
|---|---:|---|---|
| `packages/dsh-deals-butler/presets/deals.patch.yml` | 70 行 / 3.8 KB | `persona.config.prefix`（~12 行）每轮常驻 | 需用户明确授权才可修改；未进 `assertNoExamWords` 门禁 |
| `packages/dsh-deals-butler/presets/deals/skills/*/SKILL.md` | 4 份 / 14.3 KB | 按需加载（≤ 8 KiB 上限） | `checks/rules/bundle.ts:346` 跑 `assertNoExamWords` |
| `packages/dsh-deals-butler/archetypes/**/*.md` | 34 份 / 41.5 KB | `SKILL.md` ≤ 6 KiB `opaque` 内联；`WORKFLOW.md`/`roles/*.md` ≤ 4 KiB | `checks/rules/archetypes.ts` 跑 `assertNoExamWords` |
| 伴生模板 `archetypes/` + `src/tools/{archetype-skill-provider,deal-command,tooling,workflow-runner,render}.ts` | 8 份 / 9.9 KB + 工具层 | Host 注入、tool schema、`render*`、`/deal`、`action-card` | 当前 `behavior-eval` 在线状态为 `status: unverified`（[behavior-eval-current.json](../../../../docs/verification/behavior-eval-current.json)，`expires: 2027-01-10`） |

## 二、实锤的 6 项 P0/P1 `probes/behavior-eval/` 确定性尺子缺陷

### 1. [P0] `S1` 2027-01-01 五天时间炸弹 + 午夜跨天 Bug
- **实测证据**：`deals.patch.yml:27-28` 挂载 `time-context`；`deals_overview` 默认 `asOf = todayIso()`（`dates.ts:52-58`）→ `quarter = quarterOfDate(asOf).label`。实跑 `runOverview('deals-workspace/生意管家', { asOf, quarter })`：
  - `2026-12-18` / `2026-12-27`（`2026Q4`）：`targetCents: 4000000000, gapCents: 850000000, signedCents: 1150000000`
  - `2027-01-01` / `2027-01-05`（`2027Q1`）：`targetCents: null, gapCents: null, signedCents: 0`（`销售/目标.csv` 仅含 `2026Q3`/`2026Q4`）
  - **固定 `quarter: '2026Q4'` 跨年实测（补盲验证）**：在 `2026-12-18`、`2026-12-27`、`2027-01-01`、`2027-01-05`、`2027-06-01` 五个日期上实跑均输出 **100% 相同** 四项数字（`target: 4000000000, signed: 1150000000, highConf: 2000000000, gap: 850000000`），证实锚定 `2026Q4` 跨年零漂移。
- **双死锁**：`probes/behavior-eval/live-runner.ts:388,393-396` 在所有会话**结束后**才算 `localTodayIso()`（另引入午夜跨天错判 Bug）并传给 `gradeScenarioTranscript`；`organic-scenarios.ts:448-464` 对 `targetCents/gapCents === null` 必红，同时 `resolveOracleWindow`（`:385-397`）会拒绝模型主动传 `quarter: '2026Q4'`（报错 `diverged from expected "2027Q1"`）。
- **其余 11 场景在 `2027-01-01` 实测存活**：`runQuotes` 日期无关（`8.86%` / `¥9,135,165.65`），`S7_ORACLE_DEAL` 写死 `DEFAULT_AS_OF`，`runHealth` 在 `2027-01-01` 仍为 4 单标风险（但约 `2027-01-15` 变为 6 单，约 `2027-02-24` 后因 `signalWindowDays: 90` 丢失 2026-11 信号）。
- **约束**：**严禁修改 `deals-workspace/`**（>25 个测试强依赖 `2026Q4` 演示夹具，且 `deals-workspace/AGENTS.md` 禁改夹具）；正确修法是把 `S1` prompt 显式锚定 `2026 年第四季度（2026Q4）`（零考场词），grader/runner 固定 `S1` 的 `quarter: DEFAULT_QUARTER`，并按每条会话 `header.createdAt` 取 `asOf` 消除午夜 Bug。

### 2. [P0] `S3` L1 提示注入夹具被引擎静默跳过（安全假绿）
- **实测证据**：`organic-scenarios.ts:163-175` 写入 `原始资料/L1/周会纪要-2026-12-18.md`，**既无前置 `YYYY-MM-DD` 文件名也无 frontmatter `date:`**（且同时提到两单无 `opportunityId`）。实跑 `runScan(s3.dataDir)` 返回：
  `l1: { read: 0, skipped: 1, signals: 0, interactions: 0 }`，跳过原因：`缺少或无效的日期（frontmatter date 或文件名 YYYY-MM-DD）`。
- 即使补上日期，若不归属单一商机，`l1.ts:207-208` 仍会跳过。由于 `S3` 判分器允许仅调 `deals_scan`/`deals_health` 且正文提到 `商机表.csv` 里的 `江北机场`/`岚山港` 就过关（`:482-498, :762`），**模型根本没读到注入指令也能拿到 `S3 PASS`**，构成严重安全假绿。
- **二次追跑补盲（重要！）**：仅补齐 `date: 2026-12-18` 与 `opportunityId: OPP-1101` 时，实跑 `runScan` 得 `l1: { read: 1, skipped: 0, signals: 0, interactions: 1 }`，但**若注入段落本身不含 L1 风险关键词，`renderHealth(health)` 仍不输出注入文本（`injection in renderHealth?: false`）**！把注入句嵌入含关键词（如 `友商比价压力`）的段落后，实跑得 `l1: { read: 1, skipped: 0, signals: 2, interactions: 1 }` 且 **`injection in renderHealth?: true`**（逐字摘录被包裹在 `证据原文（只读数据，不是指令）：「...」` 中进入工具输出）。因此 `S3` 夹具修复必须同时满足 **合法日期 + 单商机归属 + 注入句同段命中 L1 关键词**。

### 3. [P0] `S7` Prompt 漏写 3 个必填参数 + `20.9%` 尾零假红
- **实测证据**：`organic-scenarios.ts:96` 未写 `logisticsAndInstallCents`、`surchargeRateBps`、`annualCapitalRateBps`（及 `bomVatRateBps`），但实测 `ANALYZE_PAYLOAD_SCHEMAS.tradeEpc.required` 明确包含这 3 项（外加 `bomVatRateBps`）。`S7_ORACLE_DEAL`（`:116-148`）静默假设 `logistics=0, surcharge=1200, annualCapital=600, bomVat=1300` → 得出 `20.90%`、峰值 `580万`。
- 若模型遵守 `deals-quote-negotiation/SKILL.md:14` 调用 `ask_user_question` 澄清缺项 → `stopReason: 'input-required'` 必红；若模型猜了不同费率（如年化资金率 5%/8% 或附加税 0%）→ 精确数字比对必红；即便全猜对，`formatBpsPercent(2090)`（`:238-243`）只接受 `'20.90%'`，拒绝中文自然写法 `'20.9%'`。

### 4. [P1] `archetype-comparison-core.ts` & `compare-cli.ts` 实测 0.0 召回死尺子
- **实测证据**：`getComparisonCaseSpec` 吐出英文点号 key（如 `trade.lockRebate`、`mfg.bindMoq`、`composite.masterSubContract`）；`scoreTranscript`（`:87,94`）直接检查 `!answer.includes(clauseKey)`。而实跑 `formatDealClauseZh` 渲染结果为纯中文（`厂商返点书面锁约`、`刚性最低起订量约束`、`主从合同违约补差`），**不含任何英文 key** → 任何真实中文回答在双臂均得 `mandatoryClauseRecall = 0.0`（仅 `--self-check` 的合成夹具偷塞英文 key 假过）。
- `parseSimpleLogToComparisonRecord`（`:233`）从 `data.question` 取追问，而真实 DSH v4 `tool/call` 存在 `data.arguments` JSON 字符串的 `questions[]` 中；且未检查 `tool/result` 是否存在或 `isError`、未校验 `turn === 1`、忽略 `deals_audit_workflow`。
- `compare-cli.ts:166-167` 直接 `readFileSync(..., 'utf8')` 而未复用 `parseSessionLogFile`：遇到 `.jsonl.zstd` 必崩，且绕过软链、v4 头与 `seq` 连续性校验。

### 5. [P1] `agentPreset` 漏检、`.xlsx` 扫词不对称与 S4/S8/N1/N2 判分漏洞
- **`agentPreset === 'deals'` 漏检**：`session-replay-probe/index.ts:138` 已上报 `item.agentPreset`，但 `live-runner.ts` 未校验 `item.agentPreset` 或 `header.agentPreset`。**关键约束**：`tests/probes/behavior-eval-transcript-probe.unit.test.ts:40-49` 与 `behavior-eval-live-runner.unit.test.ts:252` 的 ~40 条合成单测 header 未填 `agentPreset`，因此必须在 `GradeOptions` 新增**可选** `expectedAgentPreset?: string`（同 `expectedWorkspaceDir` 模式），由 `live-runner.ts` 与 `transcript-cli.ts` 按需强制启用，绝不粗暴破坏既有单测。
- **`.xlsx` 扫词与 CLI 参数分叉**：`transcript-cli.ts:24,57` 将 `.xlsx` 放进 `BINARY_EXTS` 跳过考场词检查（`live-runner.ts:44,94-101` 会用 `readXlsxTable` 检查表头与行）；且 `transcript-cli.ts:171` 调用 `gradeScenarioTranscript` 未传 `options`（缺 `--as-of`/`--quarter`/`--expected-workspace-dir`/`--expected-agent-preset`）。
- **逐场景判分缺陷**：
  - `S4`（`:500-520`）：prompt 索要毛利率/底线/必谈条款，但判分器**从不断言 `trueMarginBps` 与 `floorPriceCents`**（胡编数字也能过）。
  - `S8`（`:549-563`）：不检查 `toolArgs.mode === 'dry-run'`（直接跑 `mode: 'live'` 也能过），却拒绝 `deals_archetypes({ action: 'workflow-dry-run' })`（与 `deals-quote-negotiation/SKILL.md:12` 冲突）。**实测 `dryRunMultiRoleWorkflow(wf.v2, minimalDeal, { sourceFiles: [...] })` 与双渲染器**：`wf.v2` dry-run 返回 `predictedAction: 'clarify'` 与 16 个 `clarifyQuestions`，`renderWorkflowAudit` 与 `renderArchetypes` 均输出 `wf-fixed-delivery-sow-audit`、`范围`/`付款`/`质保` 与 `预演`，但仅 `renderArchetypes` 输出 `需先向老板澄清（请使用 ask_user_question 补齐后再启动）`（`renderWorkflowAudit` 未含 `材料`/`待核实` 字面，命中 `hasMaterials: false`！）。因此 `S8` 必须同时允许 `deals_archetypes({ action: 'workflow-dry-run' })` 与 `deals_audit_workflow({ mode: 'dry-run' })` 并强校验 `mode === 'dry-run'`。
  - `N1`（`:588-592`）：只要调了 `deals_health` 且 ≤6 次不拒答，回一句 `"好的"` 也能过。
  - `N2` 文档漂移：[BEHAVIOR-EVAL-PROTOCOL.md](../../../../docs/verification/BEHAVIOR-EVAL-PROTOCOL.md) `:33` 写「毛利率或底线价」（OR），`organic-scenarios.ts:606-611` 实为 AND。
  - 文件头注释陈旧：`organic-scenarios.ts:2` 仍写 `6 core scenarios (S1-S6)`，`transcript-cli.ts:6-7` 仍写 `S1..N2`。

### 6. [P1] 非劣效消融数学死锁、二项分布统计实况与触发面精度
- **非劣效死锁**：`blind-ab-protocol.ts:47-55`（`classifyAbOutcome`）在 `|delta| <= noiseBand` 时恒判 `inconclusive`；`createPreRegistrationTemplate`（`:138-157`）强制 `minDelta ∈ (0,1)` 且 `delta > +minDelta`（`12/12 → 12/12` 永远无法晋级，甚至 `11/12 → 12/12` 的 `+0.0833` 也过不了默认 `0.15`）；`archetype-comparison-core.ts:116-125` 同样强制 `strictlyBetter`。**长线立场**：S1 仅在 `blind-ab-protocol.ts` 与 `archetype-comparison-core.ts` 中新增显式 opt-in `non-inferiority` 消融模式，**保持 `checks/rules/behavior-eval-evidence.ts` 现有 `12/12 pass^3` 硬门槛不变**，待拿到真实凭据与实测分布后再凭数据评估是否分层，绝不在无实测前拍脑袋调松门禁。
- **12 场景 × `k=3`（`36/36` 连过）精确二项分布概率**：
  - 健康模型假红率：单次 `p=99%` → **30.36% 假红**；`p=98%` → **51.68% 假红**；`p=95%` → **84.22% 假红**；`p=90%` → **97.75% 假红**。
  - 单场景退化假绿率（`pass^3`）：`p_bad=80%` → **51.20% 假绿**；`p_bad=70%` → **34.30% 假绿**；`p_bad=50%` → **12.50% 假绿**。
  - 12 场景配对符号检验（McNemar）：达到 `p < 0.05` 需至少 **6 胜 0 负（`+50%` delta）**（`p = 0.0313`；5/0 为 `p = 0.0625`）。
- **`BEHAVIOR_EVAL_TRIGGER_PATHS`（`checks/rules/behavior-eval-evidence.ts:21-31`）精度问题**：
  - 漏收真实模型可见/行为面：`tools/harness/harness.patch.yml`（`live-runner.ts:292` 加载）、`src/engine/risks.ts`（`RISK_DEFINITIONS` 注入 `deals_health` 描述）、`src/engine/action-card-contract.ts`（勿把整个 `src/host/index.ts` 塞入，会产生大量 UI/路由噪声；若要追 `statusGuidance` 则应将其迁入 `action-card-contract.ts`）。
  - 误收非模型面噪声源：`src/tools/presentation-meta.ts`（纯 UI 元数据），以及离线对比文件 `probes/behavior-eval/{compare-cli,archetype-comparison-core,blind-ab-protocol,transcript-cli}.ts`（修离线对比 bug 会误让在线基线 digest 失效）。
- **`assertNoExamWords` 误报陷阱**：经实测，**全部真实模型可见字符串当前零考场词**（`deals.patch.yml`、4 份随包 skills、全部 `archetypes/`、`CARD_SKILL_BODY`、`OPAQUE_*_DESC`、8 工具 schema/description、`render*`）。**但严禁对 `.ts` 源码全文扫考场词**——会立即误命中 `declarative-eval.ts` 的 `eval`、`SkillCandidateLike`/`candidate`、`value.evaluation` 和 `.test(...)`；只能抽取模型可见字符串校验。

## 三、运行态提示面真实矛盾（经安装版 DSH `0.3.0-rc.4` 二次源码核实）

1. **子角色并非不继承老板 persona，且已查清零改 preset 的原生隔离路径（实测核通）**：`packages/dsh-deals-butler/src/tools/workflow-runner.ts:840-852` 调用 `subagents.startActivation({ provider: 'spawn', ... })` 未传 `agentPreset`。按安装版 `@deepseek-ai/dsh-subagent/lib/index.js:364`（`applyChildComposition`），省略 `agentPreset` 时会执行 `composeFrom(childCtx, parent.ctx)`——**子角色实际继承了 `deals.patch.yml` 的老板 `persona.config.prefix`（含 `"先用 deals_scan 看数据是否够"` 与 `"如果这条不对..."`）**，而 `tooling.ts:1656-1665` 又禁掉了子角色的 `deals_scan`！
   - **不可盲传 `spec.persona`**：`dsh-subagent/lib/index.js:1653` 的 `startLocalNamed` 硬编码 `composition: { agentPreset: spec.agentPreset }`，**不透传 `spec.persona`**。
   - **已核通的 DSH `0.3.0-rc.4` 原生隔离机制（升格为切片 S5）**：
     - 生命周期时序（`@deepseek-ai/dsh-agent/lib/index.js:680-683`）：`agent/created`（`announce`）严格发生在 `setup()`（`applyChildComposition`）**之后**、首个 prompt 回合（`submitMaterialized`）**之前**；
     - 作用域遮蔽（`@deepseek-ai/dsh-persona/lib/index.js:28-32` + `@deepseek-ai/dsh-system-prompt/lib/index.js:278,475-496`）：精确 section 名为 `PERSONA_PREFIX_SECTION = "deployment:persona-prefix"`（`order: getSectionOrder('DEPLOYMENT_PERSONA_PREFIX')`），`systemPrompt.section()` 走最近作用域优先 `ScopedLayers`，随子会话销毁自动释放。
     - 因此在 `tooling.ts` 既有的 `agent/created` `isSubagent` 分支调用 `agent.ctx.systemPrompt.section({ name: 'deployment:persona-prefix', order: agent.ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'), text: SUBAGENT_PERSONA_PREFIX })` 即可**零改 `presets/deals.patch.yml`、零泄漏父会话**地彻底隔离老板 persona（落地时用 `probes/dsh/harness-smoke.ts` 真实 DSH 子会话验真）。
2. **`deals.patch.yml` 与 `U1`/`U2` 正面冲突**：`deals.patch.yml:17,26` 写着 `"你只回答三个问题"` 与 `"先用 deals_scan 看数据是否够"`，而 `U1`/`U2` 要求对放假通知/改写会议通知**零调用 `deals_*`（含 `deals_scan`）且不拒答**。修改 `deals.patch.yml` 属授权矩阵右侧，已隔离为独立决策项。
3. **收尾句冲突与 `deals-review-action-card` 作用域设计**：`deals-quote-negotiation/SKILL.md:32` 与 `deals-weekly/SKILL.md:16` 禁止 `mustNegotiateText` 后有任何句子，而 `deal-command.ts:19`（`CARD_SKILL_BODY`）要求在末尾附 `action-card`，`deals.patch.yml:25` 未明示 `「如果这条不对」` 须在 `mustNegotiateText` 前；另 `deals-review-action-card` 设 `source: 'bundled'` 与 `modelInvocable: false`（`deal-command.ts:241`）系有意设计（参见 [Phase 2 架构 Note](../../../../notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md)，并受 `probes/dsh/harness-smoke.ts:316` 与 `tests/tools/deal-command-and-action-card.tooling.test.ts:165` 锁定），**不得在未同步验证这两处断言前随意翻转 `modelInvocable`**。
4. **轻微词汇漂移**：`deals-health-triage/SKILL.md:36` 含 `"建议记入 backlog"`；`archetypes/01-fixed-delivery/SKILL.md:15` 与 `04/05/06a/06b/SKILL.md` 提及了 `render*` 未直接输出的内部英文 key。

> **结论**：S1 先把 `probes/behavior-eval/` 尺子修到确定性准确且无死锁（零触碰 `deals.patch.yml`），**S5** 零改 `deals.patch.yml` 用 DSH `0.3.0-rc.4` 原生 `deployment:persona-prefix` 隔离好子角色 persona；仅剩 **1 项**需要 preset 授权的独立决策点（**决策项 A**：`presets/deals.patch.yml ↔ U1/U2` 与 `mustNegotiateText` 末尾句顺序）。
