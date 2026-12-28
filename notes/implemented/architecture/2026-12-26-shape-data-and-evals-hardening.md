# Agent Note: 两头 Schema、多角色回执闭环、双编辑行为测与零泄题 Eval 加固

Status: implemented

## Problem

在完成 V7.2/V8/V9 迭代后，本仓已具备整数分 BigInt 算账、L2 TS AST 门禁与 6 条 v2 多角色核查流程，但在一次全仓源码级审计对照边界建模与评测工程实践时暴露出四类系统性脆弱点：

1. **左头数据边界仍有隐式假设与零调用货架代码**：`l1.ts` frontmatter 仍使用裸对象字面量索引且不在 `UNTRUSTED_DICT_FILES` 覆盖面内；`snapshot.ts` 覆盖检查与写入之间缺乏临时文件原子发布，且读取未校验 `format === 1`；`data.ts` 读取畸形或软链越界 `数据源映射.json` 后静默吞掉；`isDealCanvasMeta` 与 `isValidQuoteAdjuster` 只做浅层检查；持久化 `*.override.json`、`.history/*.json` 与 `来源元数据.json` 无 `schemaVersion` 向前兼容拦截；`schema-boundary.ts` 保留了 5 个零调用品牌类型与 9 个零调用解析器，而 `createSafeError` 却未接入工具参数边界。
2. **v2 多角色工作流存在副角色死信与运行期缺口**：`01`..`06a` 共 6 条流程的副角色结构化回执在 `runHostDeterministicOperator` 中未被消费；`evidence-verified` 失败直接 `downgrade-unverified` 而不重试，且降级输出未剥离已被证伪的 `true` 标志；`workflow-runner.ts` 缺少单步墙钟超时释放与跨波次传递止停线；`workflow-cli.ts` 仅含 2 条流程默认夹具。
3. **右头门禁、基准与评测存在假绿与泄题**：`tests/helpers/hunt2/` 遗留 53 个脚本/50 次子进程双轨测试；`gate-negative.ts` 对 `hygiene.ts`、`agent-notes.ts`、`behavior-eval-evidence.ts`、`no-plain-object-untrusted-dict` 与 `no-raw-arg-in-error` 缺少负控变异；`probes/browser/v2-page-e2e.ts` 与 `probes/e2e/runner.ts` 存在条件跳过与真空通过，`ledger-quick-refresh.ts` 冷启动依赖手工目录；`benchmarks/scale-bench.ts` 仅做单次计时且无负载与错误计数；`behavior-eval` 运行期 profile/bundle/env 残留 `eval` 考场词且未把 `triggerDigest` 写入报告校验。
4. **文档与技能存在过程化漂移**：`deals-weekly` 堆砌 25 行裸 iCalendar 模板；`_backlog/methods/validation-design.md` 仍保留与 headless Chrome 探针矛盾的禁令；`FEATURE-MAP.md` 与 `RULE-ENFORCER-MAP.md` 手抄过期总数。

## Decision

在**零改动 `packages/dsh-deals-butler/presets/deals.patch.yml`**、**运行时零外部 npm 包**、**AI/LLM 只读边界不变**三条硬边界下，按四波次落地以下持久架构规则：

1. **左头边界与持久化契约**：
   - `packages/dsh-deals-butler/src/engine/l1.ts` 切换至 `createNullProtoDict`/`setDictEntry`/`getDictEntry`/`hasDictEntry` 并纳入 `checks/rules/code-invariants.ts` `UNTRUSTED_DICT_FILES`；`snapshot.ts` 用同目录 `open('wx', 0o600)` + `sync()` + `link()` + `unlink()` 原子发布并读验 `format === 1`；`loadHybridIntakeConfig` 的畸形/越界错误透传至 `scan.ts`、`health.ts` 与 `deal-board.ts`；`isDealCanvasMeta` 与 `isValidQuoteAdjuster` 做全字段严格校验。
   - `archetype-override-store.ts` 写入 `schemaVersion: 1` 到所有 `*.override.json` 与 `.history/*.json`，`blueprint-loader.ts`、`resetArchetypeOverride` 与 `remote-cache.ts` 对缺省版本保持向后兼容、对未来未知版本 fail-closed。
   - 删除 `schema-boundary.ts` 中 5 个零调用品牌类型与 9 个零调用解析器，保留的 7 个导出全部接入 `packages/dsh-deals-butler/src/` 真调用方（含 `tools/tooling.ts` `assertArgs` 接入 `createSafeError`）。
   - 将 `DeclarativeCostAdjuster`、`QuoteCostAdjusterSpec`、`SaveOverrideResult` 与 `StudioPersistState` 收敛为可辨识联合，拆出 `RawDealAnalyzeInput`（水合前）与 `DealAnalyzeInput`（水合后，缺失必填阈值时 `requireHydratedThreshold` fail-loud，拒绝 `?? 0` 静默强转）；显式 `any` 棘轮先收敛于原棘轮 JSON（Wave 2 已清零退役并由 `checks/rules/code-invariants.ts` 全仓零容忍接管）。
2. **v2 多角色回执与止停线**：
   - `workflow-gate-core.ts` 通过 `SECONDARY_REVIEW_RULES` 把全部 6 个副角色回执接入 `runHostDeterministicOperator`，任何未证实/降级风险注入阻塞性 `DealUnknown` 并阻断 `'能接'`；`evaluateExitGate` 补非空字符串、`filesInspected[]` 与 `claimStatus` 校验；导出 `stripDowngradedStepOutput`。
   - 全部 6 条 v2 `workflow.json` 的 `evidence-verified` 切为 `onFail: "retry"`；`workflow-runner.ts` 对任意 `downgradedPaths.length > 0`（含被 `escalate-boss`/`block` 覆盖时）强制剥离未证实标志，并增加单步墙钟超时（调用 `activation.dispose()`）、`MAX_ROLE_INPUT_SLICE_BYTES = 10 KiB` prompt 预算与跨 3+ 波次的传递式止停线（`stopTheLineSteps`）；`workflow-cli.ts` 覆盖全部 6 条 v2 流程默认夹具。
3. **右头双编辑行为测、可解释基准与零泄题 Eval**：
   - 将 `tests/helpers/hunt2/` 53 个文件全部迁入所属层的进程内行为测试并物理删除该目录；`checks/rules/test-architecture.ts` 永久封禁 `tests/helpers/hunt2` 及新增 `wave*`/`phase*`/`hunt*` 批次命名；`checks/gate-negative.ts` 补齐 5 类缺失变异负控。
   - `probes/browser/{ledger-quick-refresh,v2-page-e2e,page-inspect}.ts` 与 `probes/e2e/{runner,session}.ts` 消除冷启动目录假设、条件跳过与真空断言，统一接入 `PageRuntimeGuard`、`stopProcessTree` 与基于真实文件的 `assertEvidenceSurvivedCleanup`。
   - `benchmarks/scale-bench.ts` 升级为预热 + 多轮（默认 5 轮）中位数/IQR/主机负载/错误计数/主导瓶颈/`PASS|FAIL|INCONCLUSIVE` 报告，`--assert-budget` 对 `FAIL` 与 `INCONCLUSIVE` 均以非零退出。
   - `probes/behavior-eval/` 扩充 `S7`（`deals_analyze_deal`）与 `S8`（`deals_audit_workflow`）至 10 场景、默认 `--trials 3`、把运行期 profile/bundle/env 彻底去考场词（含 `probes/bundles/session-replay-probe` 与 `assertNoExamWords` 守门）、校验 `.xlsx` 单元格与 `header.cwd`（含符号链接规范化与缺失 fail-closed）、报告与门禁双向绑定 `meta.triggerDigest`，并把 `blind-ab-protocol.ts` 的长度偏置与跨厂商声明接入 `--self-check`。
4. **Skill 与研发流程去 `How`**：
   - 精简 `deals-weekly`、`deals-data-contract` 与 `deals-run` 的重复过程套话（保留全部合同条款与零审批第一动作），修正 `_backlog/methods/validation-design.md` 过时浏览器禁令，刷新 4 节 `FEATURE-MAP.md` 与 `RULE-ENFORCER-MAP.md`（去除手抄静态总数，指向活配置源），并将两编辑标尺与反形式主义条款就地融入现有 `.agents/skills/` 与 `_backlog/methods/`。

## Alternatives considered

- **引入 Zod / Valibot 或 ESLint 做运行时校验与静态门禁**：被否决。违背本仓「运行时零外部 npm 包」硬约束 4，且 [防逃逸 4.0](../process/2026-12-23-stop-recurring-bugs-v4.md) 已证实基于 `typescript@5.9.3` AST + 手写全字段类型守卫即可零依赖覆盖同类失效。
- **同步修改 `presets/deals.patch.yml` 挂接新工具或修改 preset 声明**：被否决。`presets/deals.patch.yml` 属强授权面，且本次全部加固均在引擎、Host/工具编排、工作流 JSON、探针与门禁层闭环，无需触动 preset 声明。
- **把 `DealAnalyzeInput`/`CompositeSubPackageInput`/`WorkflowStepSpec`/`DealsFusionStoreState`/`ConnectorOverlayState` 一次性改为全破坏性可辨识联合**：暂不采用。现有 100+ 份确定性测试与夹具已稳定依赖现有输入结构，且 `RawDealAnalyzeInput` 分离 + `finalizeDealEvaluation` + `requireHydratedThreshold` 已在真边界阻断非法状态；后续若大改单型输入契约再另立单卡演进，避免高流失低收益重构。
- **新建独立 `verify-deals` 开发技能与强制 `decisions.tsv` 门禁**：被否决。复用现有 `deals-tdd-bdd`、`deals-gates` 与 `_backlog/methods/` 避免技能目录膨胀与官僚字段负担。

## Consequences

- **单测速度与门禁覆盖双提升**：清除 `hunt2/` 50 次子进程后全量 `pnpm test` 保持 ~34s 内跑完 1,000+ 用例；`gate-negative.ts` 覆盖全部高危规则与 `hygiene`/`agent-notes`/`behavior-eval-evidence`。
- **向前演进更安全**：持久化 `*.override.json`、`.history/*.json` 与 `来源元数据.json` 从此携带 `schemaVersion: 1`，未来升级结构时旧版本可 fail-closed 拒载而非静默错读。
- **诚实的未验证边界**：在线模型行为评测（`pnpm probe:behavior-eval:live`）与跨厂商 Tier 2 盲评仍保持 opt-in（本机无在线模型凭据，由 `docs/verification/behavior-eval-current.json` 记录 `status: unverified` 及最新 `triggerDigest`），绝不进入默认 `pnpm check`。
