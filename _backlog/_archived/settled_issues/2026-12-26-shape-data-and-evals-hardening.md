---
status: 已结
opened: 2026-12-26
---

# 两头 Schema、多角色回执闭环、双编辑行为测与零泄题 Eval 加固（Wave 1–4）

> 立卡：2026-12-26 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [Agent Note](../../../notes/implemented/architecture/2026-12-26-shape-data-and-evals-hardening.md)

**问题与期望结果：** 经全仓四路源码级盘点对照 `pstack/_for_coding_agents/05-shape-data-and-evals`，本仓虽已建成核心骨架，但在左头 Schema/持久化边界、v2 多角色副角色回执与止停线、右头双编辑行为测/遗留 `hunt2/`/基准 `explain-the-number`/Eval 闭环与冷启动探针上存在多处真实漏洞、死信与假绿。期望按 Owner 裁决的四波次（Wave 1 → 4）全部先红后绿收口，严格零改动 `presets/deals.patch.yml`，并过独立只读对抗审查与 `pnpm check:full`。

**当前情况：**
- 支撑研究题与实码证据清单：[shape-data-and-evals-adoption](../research/shape-data-and-evals-adoption/README.md) · [全仓四支柱深度盘点与落地规划](../research/shape-data-and-evals-adoption/2026-12-26-shape-data-and-evals-repo-audit-and-plan.md)。
- 用户于 2026-12-26 明确授予 Repo Owner 全权判断并批准启动静默自主推进，要求按质量与流程做实。
- 严格红线全部守住：`git diff packages/dsh-deals-butler/presets/deals.patch.yml` 为空；运行时零外部 npm 包；AI/LLM 只读边界不变；在线 LLM 未进默认 `pnpm check`；`_backlog/_archived/` 历史零改写。

**未决问题：** 无（在线模型回合与跨厂商 Tier 2 盲评因本机无在线模型凭据，保持 opt-in 并在 `docs/verification/behavior-eval-current.json` 如实标记 `unverified`）。

**下一步：** 已结案并随支撑研究题同步归档。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [防逃逸 4.0](../../../notes/implemented/process/2026-12-23-stop-recurring-bugs-v4.md)：继续复用 `typescript@5.9.3` AST 门禁与棘轮，不引 ESLint/Zod；本次补齐 `gate-negative.ts` 5 处变异盲区与 `l1.ts` 原型污染覆盖。
  - [测试与性能架构 3.0](../../../notes/implemented/testing/2026-12-22-test-and-performance-architecture-v3.md)：彻底收口遗留的 `tests/helpers/hunt2/`（53 文件 / 50 子进程）与 `wave*`/`phase*` 批次命名漂移。
  - [轻盈 E2E 采纳](../research/lightweight-e2e-adoption/README.md)：不扩 E2E 面积，仅修冷启动崩（`ledger-quick-refresh.ts`）、条件跳过/真空绿与漏接 `PageRuntimeGuard`/`assertEvidenceSurvivedCleanup`。
  - [显性多角色协作工作流与双门禁](../../../notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md) & [V7.2 双模式架构](../../../notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md)：不改 DSH 0.3.0-rc.4 子集约束与 `presets/deals.patch.yml`，把 6 个副角色结构化回执真正接入 `runHostDeterministicOperator` 并修好 `evidence-verified` 重试与单步超时/止停线。

## 方案与取舍

详见 [全仓四支柱深度盘点与落地规划](../research/shape-data-and-evals-adoption/2026-12-26-shape-data-and-evals-repo-audit-and-plan.md#4-分波次落地规划单主卡四波次顺序闭环) 与 [Agent Note](../../../notes/implemented/architecture/2026-12-26-shape-data-and-evals-hardening.md)。

- **Wave 1（左头真漏洞 + 右头假绿/冷启动/门禁盲区止血）**：`l1.ts` 接入 `createNullProtoDict`/`setDictEntry`/`getDictEntry`/`hasDictEntry` 并加入 `UNTRUSTED_DICT_FILES`；`snapshot.ts` 同目录 temp+`open('wx', 0o600)`+`sync`+`link`/`unlink` 原子无覆盖写入 + 读验 `format === 1`；`data.ts` 畸形/越界 `数据源映射.json` 透传至 `scan.ts`、`health.ts` 与 `deal-board.ts`；重写 `isDealCanvasMeta` 与 `isValidQuoteAdjuster` 真全字段校验；修 `ledger-quick-refresh.ts` 冷启动 `mkdirSync`；消灭 `v2-page-e2e.ts` / `probes/e2e/runner.ts` 条件跳过与真空绿；`page-inspect.ts` 接 `PageRuntimeGuard`；补齐 `assertEvidenceSurvivedCleanup()` 与 `stopProcessTree`；补齐 `gate-negative.ts` 5 处变异（`hygiene.ts` 临时 git repo、`agent-notes.ts`、`behavior-eval-evidence.ts`、`no-plain-object-untrusted-dict`、`no-raw-arg-in-error`）。
- **Wave 2（多角色 Schema、回执闭环与运行期止停线）**：6 个副角色回执接入 `runHostDeterministicOperator`（`SECONDARY_REVIEW_RULES`，零死信）；`01`..`05` 次级声明补 `evidence-verified` 且全部 6 条 `workflow.json` 切 `onFail: "retry"`；降级剥离对所有 `downgradedPaths.length > 0` 生效；Host `evaluateExitGate` 补非空字符串 + `filesInspected[]` + `claimStatus` 校验；`workflow-runner.ts` 单步墙钟超时（调 `activation.dispose()`）+ 跨 3+ 波次传递止停线（`stopTheLineSteps`）+ `MAX_ROLE_INPUT_SLICE_BYTES = 10 KiB` prompt 预算；修 `01` `delivery-payment-reviewer.md` 漂移；补齐 `workflow-cli.ts` 全部 6 条 v2 流程夹具。
- **Wave 3（双编辑标尺、删 `hunt2/`、`explain-the-number` 基准与零泄题 Eval 闭环）**：迁删 `tests/helpers/hunt2/` 53 文件为进程内行为测试，收紧 `test-architecture.ts` 拦 `tests/helpers/hunt2` 与 `wave*`/`phase*`/`hunt*` 批次命名；清理 `hunt-doc-fixes` 过期静态数字与源码注释正则；`benchmarks/scale-bench.ts` 升级预热 + `N=5` 默认中位数/IQR + `os.loadavg()` 负载守门 + `FAIL`/`INCONCLUSIVE`（`--assert-budget` 均非零退出）+ 错数与主导瓶颈；`behavior-eval` 消除 `eval` 考场词泄露（profile `business-butler-session-check` / bundle `probes/bundles/session-replay-probe` / env `DEALS_SESSION_REPLAY_MANIFEST` + `assertNoExamWords` 守门）与 `.xlsx` 盲区、`meta.triggerDigest` 双向绑定、`--trials 3`、`--dry-run` 产物实查、收紧 `S3`/`S5` 与 `header.cwd` 规范化/fail-closed、接线 `blind-ab-protocol.ts`（含长度偏置与跨厂商守卫）并新增 `S7`（`deals_analyze_deal`）& `S8`（`deals_audit_workflow`）共 10 场景。
- **Wave 4（左头构造式建模 + Skill/研发流程去 `How`）**：拆 `RawDealAnalyzeInput` vs 水合后 `DealAnalyzeInput`（缺失阈值 `requireHydratedThreshold` fail-loud，拒绝 `?? 0`）；将 `DeclarativeCostAdjuster`/`QuoteCostAdjusterSpec`/`SaveOverrideResult`/`StudioPersistState` 升级为可辨识联合（Owner 裁决保留现有 `DealAnalyzeInput`/`CompositeSubPackageInput`/`WorkflowStepSpec`/`DealsFusionStoreState`/`ConnectorOverlayState` 接口形态，避免破坏性改写 100+ 份稳定夹具，记录于 Agent Note）；持久化 JSON（`*.override.json`、`.history/*.json`、`来源元数据.json`）补 `schemaVersion: 1` 向前兼容守卫；删除 `schema-boundary.ts` 0 调用品牌类型与解析器并把保留的 7 个导出 100% 接入 `packages/dsh-deals-butler/src/`（含 `tools/tooling.ts` `createSafeError`）；热点降 `any`（1,122 → 1,042）并收紧棘轮；`deals-weekly`/`deals-data-contract`/`deals-run` 瘦身去 `How`；修 `validation-evidence.md:27` 矛盾规则、刷新 4 节 `FEATURE-MAP.md` 与 `RULE-ENFORCER-MAP.md`、就地融入两编辑标尺与反形式主义条款。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 同步更新 `RULE-ENFORCER-MAP.md`、`FEATURE-MAP.md`、`BEHAVIOR-EVAL-PROTOCOL.md` 与 `CONTRACT-TEST-MAP.md`（22/22 行 0 问题）；外部工具名与 `presets/deals.patch.yml` 零改动 |
| 状态 | `DeclarativeCostAdjuster`/`QuoteCostAdjusterSpec`/`SaveOverrideResult`/`StudioPersistState` 收敛为可辨识联合，`RawDealAnalyzeInput` 与水合后类型分离且缺失阈值 fail-loud；`snapshot.ts` 原子发布防半写毒化；持久化 JSON 写入并校验 `schemaVersion: 1` |
| 边界 | `l1.ts` 原型污染封口、`data.ts` 畸形映射透传至 `scan`/`health`/`deal-board`、`isDealCanvasMeta`/`isValidQuoteAdjuster` 真全字段校验、Host `evaluateExitGate` 非空字符串与 `filesInspected`/`claimStatus` 校验、`workflow-runner` 单步超时与传递止停线、`tools/tooling.ts` `assertArgs` 接 `createSafeError` |
| 多出口 | 6 个副角色回执与降级剥离同步穿透 `workflow-gate-core` → `workflow-runner` → `dealsAudit` → `render`；`workflow-cli.ts` 覆盖全 6 条 v2 流程 |
| 信任边界 | `git diff packages/dsh-deals-butler/presets/deals.patch.yml` 为空；AI/LLM 只读边界不变；`behavior-eval` 清除 profile/bundle/env 中的 `eval` 考场词并 fail-closed 校验规范化 `header.cwd` |
| 漂移 | 清除 `hunt-doc-fixes` 过期手工数字、`roles/*.md` 与 `workflow.json` 漂移、`FEATURE-MAP.md` 过时描述、`tests/helpers/hunt2/` 双轨测试与 `gate-negative.ts` 5 处验活盲区 |

## 真实面

- **真实 DSH 挂载 / Schema / 工具 / 多角色工作流**：已由 `pnpm probe:dsh-contract`、`pnpm probe:harness`、`pnpm probe:overlay`、`pnpm probe:schedule`、`pnpm probe:dist` 实跑通过（退出码 0）。
- **真实浏览器页面与冷启动状态**：已由 `pnpm probe:page`、`pnpm probe:page:states`、`pnpm probe:v2`、`pnpm probe:ledger-refresh`（空目录自动创建）实跑通过（退出码 0），`pnpm e2e:charters` 16 章程通过。
- **在线模型回合（`behavior-eval:live`）与跨厂商 Tier 2 盲评**：未验证 — 本机无在线模型凭据且无第二家厂商凭据，已在 `docs/verification/behavior-eval-current.json` 如实登记 `status: unverified` 与最新 `triggerDigest`；离线已跑 `pnpm probe:behavior-eval --self-check`（10/10）、`pnpm probe:behavior-eval:compare` 与 `live-runner.ts --dry-run`。

## 验收标准

1. **Wave 1 左头真漏洞**：`l1.ts` 阻断 `__proto__`/`constructor`/`prototype` 污染且纳入 `code-invariants` 门；`snapshot.ts` 原子写入且拒非 `format === 1`；`data.ts` 对畸形/越界 `数据源映射.json` 透传至 `scan`/`health`/`deal-board`；`isDealCanvasMeta` / `isValidQuoteAdjuster` 拒绝缺关键字段或畸形载荷（全部先红后绿）。
2. **Wave 1 右头假绿与门禁**：`pnpm probe:ledger-refresh` 冷启动不崩；`v2-page-e2e.ts` 与 `probes/e2e/runner.ts` 无条件跳过/真空通过；`page-inspect.ts` 接入 `PageRuntimeGuard`；`probes/e2e/session.ts` 对真实证据文件做 `assertEvidenceSurvivedCleanup` 且清理隔离；`gate-negative.ts` 覆盖 `hygiene.ts`/`agent-notes.ts`/`behavior-eval-evidence.ts`/`no-plain-object-untrusted-dict`/`no-raw-arg-in-error` 且全通过。
3. **Wave 2 多角色闭环**：6 个副角色回执真实影响 `runHostDeterministicOperator` 产出（不再死信）；`01`..`05` 次级声明有证据校验且 `evidence-verified` 触发 `retry(1)` 后对所有 `downgradedPaths.length > 0` 剥离未核验字段；`workflow-runner.ts` 具备单步墙钟超时（调 `activation.dispose()`）、3+ 波次传递止停线与 prompt 字节预算；`roles/*.md` 与 `workflow.json` 零漂移；`workflow-cli.ts` 覆盖全 6 条 v2 流程。
4. **Wave 3 双编辑标尺与基准/Eval 闭环**：`tests/helpers/hunt2/` 清零删除且全部 50 条回归迁入进程内 `tests/`；`wave*`/`phase*`/`hunt*` 批次命名与源码正则测试受控收口；`pnpm bench` 输出 `run count + median/IQR + load + limiter + error count` 且 `--assert-budget` 对 `FAIL`/`INCONCLUSIVE` 均非零退出；`behavior-eval` 零 `eval` 考场词泄露（profile/bundle/env）、`meta.triggerDigest` 双向绑定、默认 `--trials 3`、`--dry-run` 真验产物、收紧 `S3`/`S5` 与规范化 `header.cwd`、接线 `blind-ab-protocol` 并新增 `S7`/`S8` 共 10 场景。
5. **Wave 4 左头构造式建模与去 `How`**：`RawDealAnalyzeInput` 与水合后类型分离（fail-loud 无 `?? 0`）、4 处高风险边界类型改真可辨识联合（`DeclarativeCostAdjuster`/`QuoteCostAdjusterSpec`/`SaveOverrideResult`/`StudioPersistState`；其余 100+ 夹具稳定接口形态按 Owner 裁决保留并记录于 Agent Note）、持久化 JSON 带 `schemaVersion: 1`、`schema-boundary.ts` 清理零调用货架代码且保留导出 100% 真接线、`any` 棘轮下降（1,122 → 1,042）；`deals-weekly`/`deals-data-contract`/`deals-run` 去 `How`；`validation-evidence.md:27` 修正、`FEATURE-MAP.md` 升级 4 节结构、`RULE-ENFORCER-MAP.md` 去除手抄静态数、两编辑标尺与反形式主义条款融入现有开发技能/方法；`presets/deals.patch.yml` 零 diff。
6. **总门禁与审查**：独立只读对抗审查终审 `PASS`（0 P0 / 0 P1 / 0 P2）；全套运行态探针、`pnpm probe:dist`、`pnpm check` 退出码 `0` 且 `docs/verification/current-verification.json` 同步刷新。

## 落地记录

- **开工**：2026-12-26（Owner 全权推进，按 Wave 1 → 2 → 3 → 4 顺序落地，严格先红后绿）。
- **红→绿记录**：
  - Wave 1 红样例：`node --test tests/engine/boundary-integrity.contract.test.ts`（首跑 4/6 FAIL：snapshot format、data.ts 畸形映射、isDealCanvasMeta、isValidQuoteAdjuster）→ 修复后 7/7 PASS。
  - Wave 2 红样例：`node --test tests/engine/workflow-wave2-hardening.contract.test.ts`（首跑 5/5 FAIL：6 副角色死信、retry/剥离、单步超时/止停、prompt 预算、workflow-cli 4 缺夹具）→ 修复并补强对抗审查回归后 6/6 PASS。
  - Wave 3 红样例：`tests/tools/scale-bench.tooling.test.ts`（首跑揭露 `snapshot.ok` 误判与 `--assert-budget` 对 `INCONCLUSIVE` 假绿）+ `tests/checks/behavior-eval-evidence.contract.test.ts`（`meta.triggerDigest` 缺失/错配负控）+ `tests/checks/test-architecture.contract.test.ts`（`tests/helpers/hunt2` 与 `wave99`/`phase9` 封禁）→ 修复并迁删 `tests/helpers/hunt2/` 后全绿。
  - Wave 4 红样例：`node --test tests/engine/persisted-schema-and-unions.contract.test.ts`（首跑 3/3 FAIL：`schemaVersion: 1` 未写入、远端未来版本未拦截、`schema-boundary.ts` 货架导出未删除）→ 修复后 3/3 PASS，且 `code-invariants` 及时拦截 `declarative-eval.ts` 中 13 处 `?? 0` 并改为 fail-loud `requireHydratedThreshold`。
- **验证命令（全部 exit 0）**：
  - `pnpm check:runtime`（8 项实机/真实 DSH/Chrome 探针全过）
  - `pnpm probe:dist`（staged TGZ 安装、7 单型快照、10 动态 skill 隔离全过）
  - `pnpm e2e:charters`（16 章程 Gate 01 通过）
  - `pnpm probe:behavior-eval --self-check`（10/10 有机场景全过）与 `pnpm probe:behavior-eval:compare`（`tier2ProtocolSelfCheck.ok = true`）
  - `node probes/behavior-eval/live-runner.ts --dry-run --scenarios S5`（`zeroExamWordsVerified: true`, `probeArtifactsVerified: true`）
  - `pnpm bench -- --json --runs 3 --rows 200`（`errorCount: 0`, `budgetFailures: []`，并按本机高负载诚实输出 `INCONCLUSIVE`）
  - `pnpm check`（`typecheck` + `test` + `verify` + `gate:negative` 全绿退出 0）
- **未验证边界**：在线真实模型回合（`pnpm probe:behavior-eval:live`）与跨厂商 Tier 2 盲评因本机无在线模型凭据未实跑；headless Chrome 探针不替代人工视觉走查；仓库夹具均为合成演示数据。

审查：通过 — Adversarial Code Reviewer（独立只读 `research` 子代理）/ 2026-12-26 / Wave 1–4 全量 diff 两轮审计：首轮检出 `1 P0 / 4 P1 / 5 P2` 全部先红后绿修复，次轮复审 `PASS (0 P0 / 0 P1 / 0 P2)`，附带 2 项非阻塞收口 nit 均已同步落地。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "packages/dsh-deals-butler/src/engine/snapshot.ts",
    "packages/dsh-deals-butler/src/engine/data.ts",
    "packages/dsh-deals-butler/src/engine/scan.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "packages/dsh-deals-butler/src/engine/deal-canvas-core.ts",
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "packages/dsh-deals-butler/src/engine/schema-boundary.ts",
    "packages/dsh-deals-butler/src/engine/archetype-override-store.ts",
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/engine/money.ts",
    "packages/dsh-deals-butler/src/engine/rules.ts",
    "packages/dsh-deals-butler/src/engine/values.ts",
    "packages/dsh-deals-butler/src/engine/table-specs.ts",
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/archetypes/01-fixed-delivery/workflows/fixed-delivery-sow-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/01-fixed-delivery/workflows/fixed-delivery-sow-audit/roles/delivery-payment-reviewer.md",
    "packages/dsh-deals-butler/archetypes/02-trade-epc/workflows/trade-compliance-cashflow-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/03-recurring-saas/workflows/saas-retention-sla-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/04-time-material/workflows/tm-utilization-rate-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/05-milestone-mfg/workflows/mfg-moq-tooling-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/06a-composite/workflows/composite-parallel-audit/workflow.json",
    "packages/dsh-deals-butler/presets/deals/skills/deals-weekly/SKILL.md",
    "packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md",
    "checks/gate-negative.ts",
    "checks/rules/code-invariants.ts",
    "checks/rules/code-invariants-ratchet.json",
    "checks/rules/test-architecture.ts",
    "checks/rules/behavior-eval-evidence.ts",
    "tools/governance/behavior-eval-evidence.ts",
    "tools/deals/workflow-cli.ts",
    "benchmarks/scale-bench.ts",
    "probes/browser/ledger-quick-refresh.ts",
    "probes/browser/v2-page-e2e.ts",
    "probes/browser/page-inspect.ts",
    "probes/e2e/runner.ts",
    "probes/e2e/session.ts",
    "probes/behavior-eval/organic-scenarios.ts",
    "probes/behavior-eval/blind-ab-protocol.ts",
    "probes/behavior-eval/compare-cli.ts",
    "probes/behavior-eval/live-runner-core.ts",
    "probes/behavior-eval/live-runner.ts",
    "probes/bundles/session-replay-probe/index.ts",
    "tests/engine/boundary-integrity.contract.test.ts",
    "tests/engine/workflow-wave2-hardening.contract.test.ts",
    "tests/engine/persisted-schema-and-unions.contract.test.ts",
    "tests/tools/scale-bench.tooling.test.ts",
    "notes/implemented/architecture/2026-12-26-shape-data-and-evals-hardening.md"
  ],
  "criteria": [
    {
      "criterion": "Wave 1 左头真漏洞（l1 原型污染、snapshot 原子与 format 验真、畸形数据源映射透传、isDealCanvasMeta 与 isValidQuoteAdjuster 严格校验）",
      "result": "pass",
      "evidence": "node --test tests/engine/boundary-integrity.contract.test.ts && node checks/rules/code-invariants.ts (exit 0)"
    },
    {
      "criterion": "Wave 1 右头假绿与门禁（ledger-quick-refresh 冷启动、v2/e2e 去跳过与真空绿、page-inspect 守卫、assertEvidenceSurvivedCleanup、gate-negative 5 项新变异）",
      "result": "pass",
      "evidence": "pnpm check:runtime && pnpm gate:negative (exit 0)"
    },
    {
      "criterion": "Wave 2 多角色闭环（6 副角色回执接入、evidence-verified 重试与降级剥离、单步超时与 3 波传递止停、prompt 预算、workflow-cli 6 夹具）",
      "result": "pass",
      "evidence": "pnpm wf:check && node --test tests/engine/workflow-wave2-hardening.contract.test.ts tests/engine/workflow-gate-core.contract.test.ts (exit 0)"
    },
    {
      "criterion": "Wave 3 双编辑标尺、删 hunt2/、explain-the-number 基准与零泄题 10 场景 Eval 闭环",
      "result": "pass",
      "evidence": "pnpm probe:behavior-eval --self-check && pnpm probe:behavior-eval:compare && node --test tests/tools/scale-bench.tooling.test.ts tests/checks/test-architecture.contract.test.ts tests/checks/behavior-eval-evidence.contract.test.ts (exit 0)"
    },
    {
      "criterion": "Wave 4 左头构造式建模、schemaVersion: 1、schema-boundary 去货架全接线、any 棘轮下降、Skill/流程去 How 与零改 presets/deals.patch.yml",
      "result": "pass",
      "evidence": "node --test tests/engine/persisted-schema-and-unions.contract.test.ts tests/checks/weekly-rhythm.test.ts tests/checks/hunt-doc-fixes.contract.test.ts tests/tools/zero-approval-startup.contract.test.ts && git diff packages/dsh-deals-butler/presets/deals.patch.yml (empty)"
    },
    {
      "criterion": "独立只读对抗审查 PASS + 全量门禁退出 0 且 current-verification.json 刷新",
      "result": "pass",
      "evidence": "Adversarial Code Reviewer Round 2 PASS (0 P0/0 P1/0 P2); pnpm check && pnpm check:runtime && pnpm probe:dist (exit 0)"
    }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm check:runtime", "exit": 0 },
    { "command": "pnpm probe:dist", "exit": 0 },
    { "command": "pnpm e2e:charters", "exit": 0 },
    { "command": "pnpm probe:behavior-eval --self-check", "exit": 0 },
    { "command": "pnpm probe:behavior-eval:compare", "exit": 0 }
  ],
  "unverified": [
    "在线真实模型行为评测（pnpm probe:behavior-eval:live）与跨厂商 Tier 2 盲评：本机无在线模型与第二家厂商凭据，已在 docs/verification/behavior-eval-current.json 标为 unverified",
    "浏览器页面人工视觉走查与真实企业生产数据表验收：探针使用 headless Chrome 与合成夹具"
  ]
}
```

## 反例走查

- **执行者与日期**：独立只读 `research` 子代理（`Adversarial Code Reviewer`），2026-12-26，覆盖 Wave 1–4 全部工作树改动。
- **试过的输入 / 状态 / 命令**：审计 `git diff` 与未跟踪文件、`git diff HEAD -- packages/dsh-deals-butler/presets/deals.patch.yml`、`pnpm typecheck`、`node checks/verify.ts`，以及针对 `probes/e2e/session.ts` 清理路径、`workflow-runner.ts` 升级与传递止停、`behavior-eval` 摘要与 `header.cwd`、`scale-bench.ts --assert-budget` 噪声裁决与 `schema-boundary.ts` 生产调用链的反例走查。
- **发现（首轮 `1 P0 / 4 P1 / 5 P2`，全部先红后绿修复）**：
  - `P0-1`：`probes/e2e/session.ts` 把目录 `runDir` 传给 `assertEvidenceSurvivedCleanup` 会在每次 E2E `finally` 抛错并中断 `server.stop()` → 改为传 `runDir` 内真实非空文件，并在 `probes/e2e/runner.ts` 用独立 `try/finally` 隔离清理。
  - `P1-1`：`workflow-runner.ts` 仅在 `receipt.action === 'downgrade-unverified'` 时剥离 `downgradedPaths`，被 `escalate-boss`/`block` 覆盖时漏剥 → 改为 `receipt.downgradedPaths.length > 0` 即剥离并补回归测试。
  - `P1-2`：`behavior-eval-evidence` 允许报告缺失 `meta.triggerDigest` → 改为 `--record` 与 `verifyBehaviorEvalEvidence` 双边强制校验相等并补负控。
  - `P1-3`：`gradeScenarioTranscript` 在 `header.cwd` 为空时放行且未处理 macOS `/var` 符号链接 → 改为缺失 fail-closed + `realpathSync` 规范化并补单测。
  - `P1-4`：`benchmarks/scale-bench.ts` 下 `INCONCLUSIVE` 掩盖预算失败且 `--assert-budget` 退出 0 → 改为预算/错误优先 `FAIL` 且 `--assert-budget` 对任意 `verdict !== 'PASS'` 退出 1并补单测。
  - `P2-1`：`workflow-runner.ts` 止停线未传递 3+ 波次 → 引入 `stopTheLineSteps` 并补 3 波次测试。
  - `P2-2`：临时探针 bundle 仍含 `behavior-eval` 考场词 → 迁名 `probes/bundles/session-replay-probe` 并加 `assertNoExamWords` 守门。
  - `P2-3`：`health.ts`/`deal-board.ts` 未透传 `hybrid.skipped` → 已接通并补测试。
  - `P2-4`：`behavior-eval-current.json` / `current-verification.json` 摘要待刷新 → 已同步刷新。
  - `P2-5`：`schema-boundary.ts` 剩余导出未全部在 `src/` 接线及 AC 5 联合体范围需诚实对齐 → `l1.ts` 接 `setDictEntry`/`getDictEntry`/`hasDictEntry`、`tooling.ts` 接 `createSafeError`，并在 AC 5 与 Agent Note 明示取舍。
- **结果**：次轮复审 `PASS`（`0 P0 / 0 P1 / 0 P2`，2 项非阻塞 nit 已全部落地）。
- **未覆盖**：在线模型多轮对话与人工视觉排版检查。

## 关闭条件

- 6 条验收标准全部为 `pass`（未覆盖面在 `unverified` 中如实声明）。
- 独立只读对抗审查二轮终审 `PASS`（0 P0 / 0 P1 / 0 P2）。
- `pnpm check`、`pnpm check:runtime`、`pnpm probe:dist` 退出码 `0`；Agent Note 落地；本卡与支撑研究题同变更归档。
