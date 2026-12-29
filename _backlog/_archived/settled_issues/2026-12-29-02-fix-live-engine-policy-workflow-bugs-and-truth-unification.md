---
status: 已结
opened: 2026-12-29
---

# Wave 1A：引擎 / Policy / Workflow 现存缺陷修复与单源真相统一

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — 持久决定将于 Wave 2 并入 `notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md`（支撑研究：[what-and-eval-root-mechanics-reset](../../research/what-and-eval-root-mechanics-reset/README.md) · [取证总账 Part C](../../research/what-and-eval-root-mechanics-reset/2026-12-29-forensic-evidence-ledger.md)）

**问题与期望结果：** `HEAD = 4943dd6` 的确定性核心仍存在多处影响商业判断真值的 live P0/P1/P2 缺陷与平行真相分裂：5 个叶子原型忽略阻塞性 `unknowns` 返回 `能接`、Layer 0 相等值吞掉老板显式覆盖、磁盘手写 Layer 1 绕过 `floor <= target` 与跨单型工作流守卫、`hostSteps` 漏写 `stepStatuses`/止停线、`pushHistoryBaselineUnknowns` 跑在判定之后、`workspace-loader` 重复算零调用汇总且缺 `rootDir` 校验，以及 `policy` 三分身与 `quote.ts`/`quote-core.ts` 双套判定引擎。本卡一次收敛引擎/Policy/Workflow 真相单源。

## 已知与未决

- **Blocked by:** [01 快速诚实闭环与反剧场门禁](2026-12-29-01-fast-honest-loop-and-anti-goodhart-gates.md)（已结 `16f3143`）。
- **文件归属（与 03/04 零重叠）：** `packages/dsh-deals-butler/src/engine/**`（不动 `src/engine/home.ts` 仅导出类型协同面）、`tests/engine/**`。若修复 `money.ts` 统一格式化牵动 `src/tools/` 或 `src/client/` 的 14 处浮点格式化调用点，仅通过保持兼容或交由 Issue 03/04 在收口前对齐调用，避免并行冲突；`no-float-money-math` 显示层扩展在 Issue 05 或本卡确认全仓清零后启用。
- **授权边界：** 常规源码修改；严守零外部运行时 npm 依赖、纯 BigInt/整数分/基点运算（硬约束 #1）、不改 `presets/deals.patch.yml`。
- **公共行为注意：** `blockingUnknowns => 待核实` 属将叶子原型修回文档/多角色核查一致行为；若某现有测试预期「含阻塞 `unknowns` 却判 `能接`」，须先核对是否违背证据与降级硬约束 #3 并记录原因。

## 方案与取舍

### Behavioral What（`Current -> Desired`）

1. **统一经济判定与不变量（P0 Bug #6）**：
   - `Current`：5 个叶子原型（`fixed-delivery`/`trade-epc`/`recurring-saas`/`time-material`/`milestone-mfg`）仅将阻塞性 `unknowns` 传给 `deriveConfidence()`，不降级 `verdict`，同输入与 `evalComposite`/`evalGeneralFallback`/`host-operators` 矛盾；`floor > target` 未校验；`evaluateDealEconomics` 空 `catch` 吞掉 Layer 2 `customKernel` 异常。
   - `Desired`：`finalizeDealEvaluation` 单点强制：① 含 `impactsEconomics: true` 阻塞性 `unknowns` 时 `verdict` 不得为 `能接`（统一降为 `待核实`）；② 校验 `floorMarginBps <= targetMarginBps`（违者 fail-loud）；③ Layer 2 `customKernel` 抛错必须显式记录 `customKernelFallbackReason`。
2. **修复 Policy 覆盖与收编三分身（P1 Bug #7 / #8）**：
   - `Current`：`effective-policy.ts` 忽略与 Layer 0 相等的显式入参；磁盘手写 Layer 1 `workflows.override.json`/`economics.override.json` 绕过 `workflowAppliesToArchetype`、禁停核心工作流与 `floor <= target`；`archetype-override-store.ts`、`archetype-registry.ts` 与 `policy/lib/` 重复实现历史读取（40 vs 64 MiB）、共享角色/工作流加载、原型污染过滤与合并管线。
   - `Desired`：显式入参存在即保留（无论是否等于 Layer 0）；单一规范校验/加载/历史/防原型污染管线收归 `engine/policy/`（消除 3 份重复代码与上限漂移），磁盘加载 Layer 1/Layer 2 与 HTTP 保存共享同一组安全不变量（跨单型隔离、禁停核心工作流、`floor <= target` 与 Layer 2 不静默丢 Layer 1 审计记录）。
3. **修复 Workflow 状态机与 `deal-slice`（P1 Bug #9）**：
   - `Current`：`runner-loop.ts` 的 `hostSteps` 不写 `stepStatuses`、不触发止停线；`pushHistoryBaselineUnknowns` 跑在 `finalVerdict` 之后；`deal-slice.ts` 用 `0` 填补缺失阈值。
   - `Desired`：`hostSteps` 写入 `stepStatuses` 并在 `blocked` 时触发止停线；`pushHistoryBaselineUnknowns` 前移至判定之前；`deal-slice.ts` 不再向缺失必填阈值静默注入 `0`（改用真实策略默认或 fail-loud 缺项路径）。
4. **修复 `WorkspaceLedger` 冗余与守卫（P2 Bug #4）+ 单源 `quote` 判定 + 去 B2-6 薄壳**：
   - `Current`：`loadWorkspaceLedger()` 提前算 3 组零生产调用汇总（`summarizeOpportunityRecords` 跑 4×、`loadHybridIntakeConfig` 3×）；`runHealth` 先 `loadL1Sources()` 再检 `asOf`；4 入口全缺 `rootDir` 校验；`quote.ts` 复制 `quote-core.ts` 判定树与 `deal-economics-core.ts` 的叠加引擎，历史偏差双侧 vs 单侧漂移；B2-6 生成 2–12 行透传薄壳与重复导出路径。
   - `Desired`：删除死汇总或统一复用；`asOf` 与 `rootDir` 校验前移至任何磁盘读取之前；`quote.ts` 复用 `evaluateSingleQuote` 与单一叠加/谓词/调整项引擎（消除双套逻辑与小数位差异，明确历史偏差口径并写测）；收拢 B2-6 透传薄壳并满足 Wave 0 域级唯一导出与零同域重复导出门禁；补齐 `engine/money.ts` 纯整数/BigInt 格式化原语消除引擎侧浮点格式化泄漏。

### Pre-Agreed Seams（附 1 行权衡）

- `evaluateDealEconomics` / `evaluateDealWithPolicy`（公开引擎 Seam）：能一次抓住全部 6+1 单型判定、未知降级与 `floor <= target`；漏工具参数层问题（交 Issue 04）。
- `loadArchetypeBlueprints` + `saveArchetypeOverride`（Policy 公开 Seam）：统一验磁盘手写与 HTTP 保存两入口；无需 mock 内部 helper。
- `runMultiRoleWorkflow`（`InMemorySubagentRunnerPort` adapter）：快速确定性验证多波次 `hostStep` 止停线与历史样本未知；漏真模型行为（交 Issue 04）。
- `loadWorkspaceLedger` + `runOverview`/`runHealth`/`runQuotes`/`buildDealBoard`：能抓 `rootDir`/`asOf` 混用与重复读/算；毫秒级纯 Node。

### Out of Scope

- 不修改 `src/client/**`、`src/host/**`（归 Issue 03）或 `src/tools/**`、`probes/behavior-eval/**`（归 Issue 04）。
- 不做 26 个 >800L 平铺巨石全量目录重排（仅收编与本卡缺陷直接耦合的 Policy 三分身与 `quote`/`deal-economics` 重复引擎）。
- 不在未获授权下改 `presets/deals.patch.yml`。

### 落地执行计划

1. 为 P0 #6、P1 #7/#8/#9、P2 #4 各写最小公开 Seam 红测，确认在 `HEAD` 上因正确原因失败。
2. 按 `money.ts` → `deal-economics-core.ts` / `quote-core.ts` / `quote.ts` → `engine/policy/` → `engine/workflow/` → `engine/ledger/` 顺序做最小实现，删除重复代码与 B2-6 薄壳。
3. 跑 `tests/engine/**` 定向全绿 + `pnpm check` + 独立双轴审查 + 1 次原子提交。

## 逃逸面清单

| 逃逸面 | 结论 / 计划证据 |
|---|---|
| 合同 | 7 单型输入/输出维持兼容；阻塞 `unknowns => 待核实` 对齐 `EVIDENCE.md` 与多角色核查；`floor > target` 显式报错 |
| 状态 | `hostSteps` 写入 `stepStatuses` 后下游波次止停；`pushHistoryBaselineUnknowns` 先于终判 |
| 边界 | `asOf` 与 `rootDir` 错配 fail-loud；Layer 0 相等显式覆写不被吞；`customKernel` 异常显式留原因 |
| 多出口 | `deals_quote`、`deals_analyze_deal` 与 `deals_audit_workflow` 共享同一判定、叠加与小数位口径 |
| 信任边界 | 磁盘手写 Layer 1 `workflows.override.json` 与 HTTP 保存同受跨单型、禁停核心工作流及原型键过滤保护 |
| 漂移 | 删 3 份重复 Policy 实现与 2 套重复谓词/调整项引擎；收拢 B2-6 透传薄壳并满足 Wave 0 零重复导出门禁 |

## 真实面

- 纯 Node 确定性 Seam 测试（`tests/engine/**`）+ `pnpm check`（含 `verify`、`module-boundaries`、`archetypes`、`gate-negative`）+ 汇合后 `pnpm check:full`。
- **未验证边界**：真实模型调用与端到端页面渲染（分别由 Issues 04 / 03 与最终 `check:full` 覆盖）。

## 验收标准

1. **P0 #6 修复**：5 个叶子原型在毛利达标、零条款但含 `impactsEconomics: true` 阻塞 `unknowns` 时，`verdict` 均为 `'待核实'`（不再是 `'能接'`），且 `floorMarginBps > targetMarginBps` 时显式拒绝/报错。
2. **P1 #7 修复**：Layer 1 将 `floorMarginBps` 设为 `1800` 后，调用方显式传 `floorMarginBps: 1200`（恰等于 Layer 0 默认）时，生效底线必须为 `1200`。
3. **P1 #8 & Policy 收编**：磁盘手写 Layer 1 越权篡改他型工作流、停用核心工作流或写 `floor > target` 均被 `loadArchetypeBlueprints` 拦截；Layer 2 合并保留 Layer 1 审计信息；历史读取上限单源一致；删除原 3 处重复加载/过滤/合并实现（净减重复代码行数可量化）。
4. **P1 #9 修复**：构造 Wave `N` `host-deterministic` 返回 `blocked` 且含 Wave `N+1` LLM 步骤的多波次流程 → 下游步骤不执行、终态止停；固定交付样本不足时 `verdict` 不为 `'能接'`；抛错 Layer 2 `customKernel` 必带 `customKernelFallbackReason`；`deal-slice.ts` 不再向缺失必填阈值注入 `0`。
5. **P2 #4 & 单源 `quote`**：`loadWorkspaceLedger` 不再执行零调用死汇总；传错误 `rootDir` 或 `asOf` 在任何 `loadL1Sources()` 前被拒；`quote.ts` 委托 `evaluateSingleQuote` 并消灭重复谓词/条款/调整项引擎；历史偏差口径单源一致。
6. **去 B2-6 薄壳与无浮点漏网**：`workflow/`/`policy/`/`ledger/` 满足 Wave 0 域级唯一导出与零同域重复导出门禁；`src/engine/` 浮点金额/比例格式化清零。
7. **审查与全绿**：Fresh-Context `Spec ∥ Standards` 双轴审查通过（0 未修 P0/P1）；`pnpm check` exit 0。

## 落地记录

- 落地日期：2026-12-29（基线 `16f3143`，Commit 2）。
- 量化收益：
  - `src/engine/` 净减 **-275 行**（Policy 三分身收编至 `policy/lib/{override-validators,override-store,registry}.ts`，历史上限统一为 `40 MiB`）。
  - 删除 4 个纯重复门面（`ledger/index.ts`、`policy/effective.ts`、`policy/evaluator.ts`、`workflow/index.ts`）并迁移全部 4 处外部调用（`checks/rules/archetypes.ts`、`tools/deals/workflow-cli.ts`、`tests/tools/{deal-analyze,multi-role-workflow-runner}.tooling.test.ts`）；`DOMAIN_EXPORT_BASELINES` 全部 3 个域 `maxDupExtra` 压至 **`0 / 0 / 0`**（`workflow`: 7f/70/70/0；`policy`: 5f/54/54/0；`ledger`: 5f/69/69/0）。
  - `engine/home.ts` 导出规范 `HomeSnapshot`；`engine/money.ts` 提供纯 BigInt 格式化原语（`src/engine/` 浮点格式化漏网归零）。
- 关键修复：P0 #6（`finalizeDealEvaluation` 对全部 6+1 单型及 Layer 2 `customKernel` 强制阻塞性未知降级 `'待核实'`、`Number.isSafeInteger` + `BigInt` 阈值顺序校验、`redactErrorText` 脱敏 `customKernelFallbackReason`）、P1 #7（保留与 Layer 0 相等的显式覆盖）、P1 #8（磁盘 Layer 1 `economics.override.json`/`workflows.override.json`/`规则.json` 与 `registry.ts` 同受跨单型、禁停核心工作流、`floor <= target` 与 `hasForbiddenDeepKey` 保护，`sanitizePlainValue` 深度超 8 fail-closed，Layer 2 保留 Layer 1 审计字段并移除 OR 锁）、P1 #9（`hostSteps` 写入 `stepStatuses` 且 Wave N+1 `hostSteps`/`llmSteps` 均遵循 `stopTheLineSteps`，`pushHistoryBaselineUnknowns` 前移，删除 `OPTIONAL_THRESHOLD_DEFAULTS`）、P2 #4（清除 `loadWorkspaceLedger` 死汇总，4 入口前置 `rootDir`/`asOf`/`quarter` 校验，`quote.ts` 委托 `evaluateSingleQuote` 并统一 BigInt `evaluateHistoryDeviationBps`）。
- 集成对齐：`checks/lib/shared-markdown.ts` 登记 4 个已删门面至 `ARCHIVED_MOVED_PATHS`；更新 2 条活跃 Note 链接；`Audit P1-3/P1-4` 测试补齐合法 `targetMarginBps: 2800`；`BUG-398` 验证 Layer 1 禁停核心工作流且 Layer 2 停用仍 fail-closed。
- 实测验证（全部 exit 0）：`pnpm typecheck` + `pnpm build` + `pnpm test:nobuild` **`1395/1395`（`47.48s`）**、`pnpm verify`（`3.33s`）、`pnpm gate:negative` **`112/112`（`24.0s`）**、`pnpm check:runtime:nobuild`（`93.70s`，`interaction-invariants 31.5s`）、`pnpm build:dist:nobuild`（`4.90s`，196 文件）、`node probes/dsh/dist-smoke.ts`（`60.20s`）。
- 禁止改动核对：`git diff 16f3143 -- AGENTS.md packages/dsh-deals-butler/presets/deals.patch.yml` 为空。

审查：通过 — 独立 Fresh-Context `Spec ∥ Standards` 双轴审查首轮检出 8 项 P1（`evaluateDealWithPolicy` 成功 `customKernel` 漏传 `unknowns`、`规则.json` 绕过顺序校验、`redactErrorText` 脱敏、`sanitizePlainValue` 深度 fail-closed 与 `hasForbiddenDeepKey`、Wave N+1 `hostSteps` 止停线、`finalizeDealEvaluation` 安全整数与 `BigInt` 比较、`DEFAULT_ARCHETYPE_THRESHOLDS` 一致性测试、矛盾 `BUG-529` 用例）全部修复；Delta 复核 **`PASS`（0 未修 P1）**。

```json issue-evidence
{
  "changes": [
    "checks/gate-negative.ts",
    "checks/lib/shared-markdown.ts",
    "checks/rules/archetypes.ts",
    "checks/rules/bundle.ts",
    "checks/rules/module-boundaries.ts",
    "docs/verification/current-verification.json",
    "notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md",
    "notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md",
    "packages/dsh-deals-butler/src/engine/archetype-override-store.ts",
    "packages/dsh-deals-butler/src/engine/archetype-registry.ts",
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "packages/dsh-deals-butler/src/engine/deal-economics-core.ts",
    "packages/dsh-deals-butler/src/engine/evidence-view.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "packages/dsh-deals-butler/src/engine/ledger/context.ts",
    "packages/dsh-deals-butler/src/engine/ledger/evidence.ts",
    "packages/dsh-deals-butler/src/engine/ledger/io.ts",
    "packages/dsh-deals-butler/src/engine/ledger/lib/workspace-loader.ts",
    "packages/dsh-deals-butler/src/engine/money.ts",
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/blueprint-fs.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/blueprint-merge.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/blueprint-projection.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/effective-policy.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/evaluator.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/override-store.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/override-validators.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/registry.ts",
    "packages/dsh-deals-butler/src/engine/policy/lib/types-and-aliases.ts",
    "packages/dsh-deals-butler/src/engine/policy/loader.ts",
    "packages/dsh-deals-butler/src/engine/policy/store.ts",
    "packages/dsh-deals-butler/src/engine/policy/values.ts",
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "packages/dsh-deals-butler/src/engine/snapshot.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/audit-meta.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/deal-slice.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/dry-run.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/dsh-schema.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/gates.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/host-operators.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/host-step.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/override-and-projection.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/role-prompt.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/runner-loop.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/waves-and-validate.ts",
    "packages/dsh-deals-butler/src/engine/workflow/lib/workspace-sources.ts",
    "packages/dsh-deals-butler/src/engine/xlsx.ts",
    "tests/engine/archetype-audit-regressions.contract.test.ts",
    "tests/engine/archetype-blueprints.contract.test.ts",
    "tests/engine/blueprint-overlay-and-id-alias.contract.test.ts",
    "tests/engine/board-and-quote-regressions.contract.test.ts",
    "tests/engine/boundary-integrity.contract.test.ts",
    "tests/engine/deal-board-invariants.contract.test.ts",
    "tests/engine/deal-economics-invariants.contract.test.ts",
    "tests/engine/engine-truth-unification.contract.test.ts",
    "tests/engine/ledger-single-owner.contract.test.ts",
    "tests/engine/persisted-schema-and-unions.contract.test.ts",
    "tests/engine/policy-effective-seam.contract.test.ts",
    "tests/engine/workflow-gate-core.contract.test.ts",
    "tests/engine/workflow-gate-invariants.contract.test.ts",
    "tests/engine/workflow-seam.contract.test.ts",
    "tests/tools/archetype-tools-and-skills.tooling.test.ts",
    "tests/tools/deal-analyze.tooling.test.ts",
    "tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "tools/deals/workflow-cli.ts"
  ],
  "criteria": [
    { "criterion": "AC-1 P0 #6（全部 6+1 单型及 customKernel 阻塞未知降级待核实、floor<=target fail-loud）", "result": "pass", "evidence": "tests/engine/engine-truth-unification.contract.test.ts + deal-economics-core.ts finalizeDealEvaluation" },
    { "criterion": "AC-2 P1 #7（Layer 0 相等显式覆写不被吞）", "result": "pass", "evidence": "policy/lib/effective-policy.ts + tests/engine/workflow-gate-invariants.contract.test.ts (BUG-529) + policy-effective-seam.contract.test.ts" },
    { "criterion": "AC-3 P1 #8 & Policy 收编（统一 40 MiB、磁盘/L2 校验、保留 L1 审计、三分身收敛）", "result": "pass", "evidence": "policy/lib/{override-validators,override-store,registry}.ts + blueprint-merge.ts + BUG-398" },
    { "criterion": "AC-4 P1 #9（hostSteps 写入与止停线、pushHistoryBaselineUnknowns 前移、customKernelFallbackReason、删 0 注入）", "result": "pass", "evidence": "workflow/lib/{runner-loop,deal-slice}.ts + tests/engine/engine-truth-unification.contract.test.ts" },
    { "criterion": "AC-5 P2 #4 & 单源 quote（删死汇总、前置校验、evaluateSingleQuote 与历史偏差统一）", "result": "pass", "evidence": "ledger/lib/workspace-loader.ts + quote.ts + tests/engine/engine-truth-unification.contract.test.ts" },
    { "criterion": "AC-6 去 B2-6 薄壳与无浮点漏网（domainExports dupExtra 0/0/0、HomeSnapshot、money.ts）", "result": "pass", "evidence": "verifyModuleBoundaries: workflow 70/70/0, policy 54/54/0, ledger 69/69/0; src/engine 0 float formatters" },
    { "criterion": "AC-7 审查与全绿", "result": "pass", "evidence": "Fresh-Context Spec ∥ Standards + Delta PASS (0 open P1s) + 1395/1395 + verify + gate-negative 112/112 + runtime + dist-smoke exit 0" }
  ],
  "gates": [
    { "command": "pnpm typecheck && pnpm build && pnpm test:nobuild", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "pnpm check:runtime:nobuild", "exit": 0 },
    { "command": "pnpm build:dist:nobuild && node probes/dsh/dist-smoke.ts", "exit": 0 }
  ],
  "unverified": [
    "在线真实 LLM 行为评测（归 Issue 04 / 无凭据）",
    "人工视觉审美与最终可用性签收"
  ]
}
```

## 反例走查

- **执行者：** 独立 Fresh-Context 只读 `research` 子代理（首轮 `b2b6c25e` Spec、`4e33630e` Standards；Delta `669ca337`）。
- **命令：** 静态源码全审 + `tsc` + `tests/engine/*.contract.test.ts` + 集成后全量门禁。
- **结果：** 首轮 8 项 P1 全修，Delta 复核 `PASS`（0 open P1s），集成后删除最后 2 个重复门面并压低 `maxDupExtra` 至 `0/0/0`。
- **发现：** 低风险 P2 留档（`blueprint-merge.ts` `costAdjusters`/`customClauses` warning 计入 `overlayWarningCount`、`override-store.ts:95,272` 补注释），不阻塞收口。
- **未覆盖：** 在线模型行为评测、人工视觉审美。

## 关闭条件

- 全部 7 条验收标准均为 `pass` 并附红→绿命令与退出码。
- 独立 Fresh-Context `Spec ∥ Standards` 双轴审查 `审查：通过`，零未修 P0/P1。
- 完成 1 次本地原子提交（或按域拆分受控提交，不含 `git push`）并归档至 `_backlog/_archived/settled_issues/`。
