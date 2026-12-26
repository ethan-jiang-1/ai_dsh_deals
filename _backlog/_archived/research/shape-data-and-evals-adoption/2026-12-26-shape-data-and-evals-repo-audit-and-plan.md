---
topic: shape-data-and-evals-adoption
intent: 对照 pstack 05-shape-data-and-evals 完整盘点 ai_dsh_deals 全仓现状，识别已落地资产、真实漏缝与应拒绝项，给出分波次借鉴与落地规划
---

# 借鉴 `05-shape-data-and-evals`：全仓四支柱深度盘点与落地规划

> **外部参考**：`pstack/_for_coding_agents/05-shape-data-and-evals/`（`README.md`、`BRIEF.md`、`input-data-and-schema.md`、`delegation-and-state-schema.md`、`output-behavior-and-evals.md`、`ideas-and-source-map.md`）。
> **盘点口径**：2026-12-26 仓库实态（`docs/verification/current-verification.json`：`994` tests / `146` test files / `456` fixed bugs / `0` active bugs / `53` `gate-negative` mutations；`checks/rules/code-invariants-ratchet.json` 合计 `1,064` 处显式 `any`）。本文已完成全仓调研与 Owner 工程裁决（不改动 `presets/deals.patch.yml`），开工时 promote 为 1 张四波次主执行卡并按每波先红后绿 + 独立审查收口。

---

## 1. 总体判断：有多少值得借鉴？

`05-shape-data-and-evals` 的核心命题是**“把 80% 精力迁离易折旧的中间 `How`，焊死左头（传统软件数据建模 × 智能体四类 Schema）、中间底座（脚本杠杆 / 去 How 派活 / 命名原则审计 / 信任前置与止停线）与右头（双编辑行为测 / `explain-the-number` / 零泄题盲测 Eval / 冻结谓词）”**。

对本仓做完四路源码级盘点后，结论非常明确——**不能照搬，也不能轻视**：

| 分类 | 占比估算 | 在本仓的真实状态 | 策略 |
|---|---:|---|---|
| **已扎实落地（别重复造轮子）** | ~40% | BigInt 资金核、`ledger-signature.ts` 内容哈希绑定、L2 TS-AST 零容忍门禁与棘轮、`gate-negative.ts` 53 条变异、v2 双门禁与 `invariant` 单调锁、DSH v4 真日志解析与 10 考场禁词、RE-61 Story Charter、L1→L5 二次熔断 | **保留并保护**，避免叠床架屋 |
| **半落地 / 已漂移 / 有真实代码漏缝（最高 ROI）** | ~35% | `l1.ts` 裸 `{}` 漏出 AST 门、`snapshot.ts` 非原子直写、`data.ts` 静默吞映射错、`isDealCanvasMeta` 撒谎守卫、v2 副角色回执全死信、`evidence-verified` 永不触发重试、`workflow-runner` 无超时无止停线、`ledger-quick-refresh` 冷启动崩、`v2-page-e2e`/`e2e/runner` 条件跳过与真空绿、`hunt2/` 53 文件 50 子进程遗留、`gate-negative` 4 处盲区、`behavior-eval` `eval` 词泄露与 0 v2 覆盖 | **优先收口**——借 05 的诊断镜把已有底座补成闭环 |
| **真正缺位的高杠杆新资产** | ~15% | 双编辑标尺（`test-behavior-not-implementation`）入审查与测试清理、`explain-the-number` 管 `scale-bench.ts` 与 Eval 分数、`worker.md` 反官僚子代理契约、命名原则“改变了哪个决定”反口号审计、研发/Eval 长程轨只追加 `decisions.tsv` + 跨厂商 `Attention`、统一 6 节 `verify-deals` 与新版 4 节 `FEATURE-MAP.md` | **按需裁剪引入** |
| **应明确拒绝 / 严格受限于本仓边界** | ~10% | 运行时引入 Zod/Valibot/ESLint（违背硬约束 4 零外部 npm 包）；默认 `pnpm check` 跑在线 LLM 裁判（保持 keyless 阻塞门）；给业务 LLM 开写盘工具记录 `decisions.tsv`（违背硬约束 2 只读边界）；无授权改 `presets/deals.patch.yml`；把薄 E2E 扩成重型 UI 矩阵（违背 2026-12-25 轻盈 E2E 决策） | **显式写清不采纳理由** |

---

## 2. 四支柱全景盘点（带实码证据）

### 支柱一：左头——传统软件数据建模与边界 Schema

#### 已有强项
- 纯 BigInt 分/基点算账内核（`quote-core.ts`、`deal-economics-core.ts`、`deal-finance-core.ts`）与 `code-invariants.ts` 两项零容忍 AST 门禁（`no-nullable-money-coercion`、`no-json-stringify-equality`，存量均为 `0`）。
- 强内容哈希身份绑定：`ledger-signature.ts:275-341` 按文件字节（非 mtime）+ `asOf` + `quarter` + `registryDigest` 算指纹，跨首屏、会话工具、`localStorage` 同源防漂移。
- 现代模块零 `any` 样板已成立：`src/host/`（`0`）、`src/tools/`（`0`）、`action-card-contract.ts`、`session-matter-core.ts`、`workflow-gate-core.ts`、`archetype-hub-view.ts`、`connector-model.ts` 均以局部结构接口 + parse-and-construct 达成零 `any`，证明零外部依赖硬约束下无需靠 `any` 妥协。

#### 实码漏缝（按危害排序）
1. **未入 AST 门的原型污染隐患（`src/engine/l1.ts:75-87`）**：`parseFrontmatter` 用裸 `const data: Record<string, string> = {}` 写入任意匹配 `YAML_KEY_RE` 的键（允许 `__proto__`/`constructor`/`prototype`）；`remote-cache.ts:160` 已换 `createNullProtoDict<string>()`，但 `l1.ts` 漏在 `checks/rules/code-invariants.ts:44-51` 的 `UNTRUSTED_DICT_FILES` 白名单之外。
2. **非原子快照写入与版本未验（`src/engine/snapshot.ts:105-136,225-231`）**：`captureSnapshot` 直接 `writeFile(absolute, ..., { flag: 'wx' })`，非临时文件 + 原子发布；写到一半崩溃/ENOSPC 会留下残缺 JSON，且因为 `wx` 拒覆盖而永久毒化当日快照。读端 `listSnapshots` 亦从未检查 `parsed.format === 1`。
3. **静默吞掉异构映射配置错误（`src/engine/data.ts:36-74`）**：`loadHybridIntakeConfig` 用宽 `catch` 静默吞掉 `数据源映射.json` 的 JSON 语法错、>512 KiB、符号链接越界和 `parseMappingJson` 失败，不报任何 warning/skipped——若表配了 `unit: "wan"` 但 JSON 写坏，标准表头会静默回退元口径。
4. **撒谎型 `isX` 类型守卫**：
   - `src/engine/deal-canvas-core.ts:392-406`（`isDealCanvasMeta`）：声明返回 `raw is DealCanvasMeta`，却完全未校验 `callId`、`customer`、`asOf`、`ledgerSignature`、`dataDir`、`evidenceRouteCompatible`、`summary` 内部字段（甚至不拒数组！）、`unknowns`、`evidenceRefs`、`input` 内部形状，直接被 `parseDealsCanvasState`（`:417`）与 `foldDealsCanvasEvent`（`:440`）信任。
   - `src/engine/quote-core.ts:539-557`（`isValidQuoteAdjuster`）：未校验 `id`/`label` 为字符串，下游 `:582` 直接当字符串输出。
5. **边界 Schema ↔ 核心 Type 漂移与未水合强转**：
   - `src/tools/analyze-schema.ts:104-282` 中 6 类单型阈值均声明为可选（“省略时从合并蓝图注入”），但 `src/engine/deal-economics-core.ts`（`TradeEpcInput:324` 等）把它们全定义为必填 `number`；`src/tools/tooling.ts:1058-1064` 在调用 `applyBlueprintThresholdsToInput`（`:1070`）之前就强行 `args.tradeEpc as TradeEpcInput`。同时 `analyze-schema.ts:24-31` `quoteInput` 漏标 `scopeDefined`/`plannedDurationDays` 为必填。
   - `src/engine/rules-core.ts:38-53` 与 `src/engine/declarative-eval.ts:154-160` 重复定义 5 项 `quote.*` 阈值边界；`archetype-override-store.ts:44-52` 与 `workflow-gate-core.ts:227-248` 重复维护工作流覆盖键白名单。
6. **货架化的 `schema-boundary.ts`**：`src/engine/schema-boundary.ts:12-140` 定义的 5 个 branded type（`Cents`/`Bps`/`IsoDateString`/`ConfinedPath`/`SafeErrorText`）与 9 个边界解析器（`parseCents`/`parseBps`/`parseIsoDateBoundary`/`createSafeError` 等）在生产代码中为 **0 调用**（仅单测自测），仅有 `createNullProtoDict`（4 文件）和 `compareNullableNumericDesc`（3 文件）真正在用。
7. **分裂状态机与可选字段大杂烩**：
   - `DealsFusionStoreState`（`src/client/session-fusion.ts:48-70,154-166`）与 `ConnectorOverlayState`（`src/client/connector-model.ts:189-215,420-520`）同时维护可辨识联合与 3–5 个手工同步的平铺冗余字段。
   - `DealAnalyzeInput`（`deal-economics-core.ts:440-455`）、`CompositeSubPackageInput`（`:421-432`）、`DeclarativeCostAdjuster`（`:59-69`，直接逼出 `quote-core.ts:570,578` 的 `!` 非空断言）、`WorkflowStepSpec`（`workflow-gate-core.ts:183-201`）、`SaveOverrideResult`（`archetype-override-store.ts:80-86`）、`persistState`（`archetype-hub-view.ts:294-298`）均为平铺可选袋子而非构造式联合。
8. **持久化版本缺口与多文件非原子写入**：`archetype-override-store.ts` 落盘的 `*.override.json` 与 `.history/` 缺 `schemaVersion`、`applyFileBatchAtomically`（`:206-243`）循环 `rename` 最多 3 个文件并非跨文件原子、历史备份先于 rename 落盘（`:898`）、仅有进程内 `withSlugLock` 无跨进程锁；`remote-cache.ts:399-424` 读 `来源元数据.json` 与 `client/index.ts:861-881` 读 `localStorage` 均无 `schemaVersion`。
9. **存量显式 `any` 棘轮分布（总计 `1,064`）**：`client/` **466** + `engine/` **401** + `checks/` **141** + `tools/` **56**，其中 **856 处（80.5%）** 是历史 JS→TS 参数债（前五：`client/index.ts` 81、`session-fusion.ts` 80、`cockpit-dock.ts` 79、`checks/rules/backlog.ts` 65、`engine/health.ts` 51）。`tsconfig.json` 尚未开启 `noUncheckedIndexedAccess`。

---

### 支柱二：智能体四道缝隙、中间底座与研发流程

#### 已有强项
- v2 多角色工作流已具备双门禁（`entryGate` / `exitGate`）、`invariant` 单调不可削弱锁、Host 确定性翻锁算子（`runHostDeterministicOperator`）与真实 `auditDelta` 对比带。
- 零 LLM 杠杆到位：`tools/deals/workflow-cli.ts`（`wf:check/explain/dry-run/scaffold`）、`/deal` 命令、`moq-stress-sweep`、4 处内容哈希绑定（`ledgerSignature`/`toolCatalogHash`/`triggerDigest`/`evidenceIdOf`）。
- 局部性优先角色卡（≤4 KiB）与 `ArchetypeSkillProvider` 的 `opaque` 资源隔离，外加 `presets/deals.patch.yml` 的隔离 `compaction` + `tool-result-pruner`。

#### 实码漏缝（按危害排序）
1. **v2 副角色结构化回执全部“死信”**：全 6 条 v2 流程的第二个 LLM 角色（`delivery-payment-review`/`cashflow-risk-review`/`sla-onboarding-review`/`bench-payroll-review`/`yield-credit-review`/`delivery-ops-audit`）把 12 个结构化风险布尔通过 `inputs[]` 传给 `host-economics-judge`，但 `runHostDeterministicOperator`（`src/engine/workflow-gate-core.ts:1930-2126`）**一行未读**——副角色判 `backToBackAligned: false` 或 `arrivalAcceptanceOnly: false` 对 `clauses`/`unknowns`/`verdict` 零影响。
2. **主角色次级声明无证据校验 + 扁平 `evidenceRefs[]` 可串用**：`01`..`05` 主步骤输出 2 个布尔声明却共用 1 个未带归属键的 `evidenceRefs[]`；`evidence-verified` 只校验第 1 个 `flagKey`，第 2 个声明仅走 `predicate`（例如 `02` `dealerAuthEvidenceFound`、`01` `freeCustomDevExcluded`、`03` `earlyTerminationPenaltyFound`、`05` `nreRecoveryClauseFound`），`04` `freeCapTrapFound` 翻锁亦无 `evidence-verified`；且 `workflow-gate-core.ts:1563-1575` 允许任意已核验摘录替全部声明背书。
3. **`retry(1)` 在 5/6 工作流里永不触发 + 失败字段未剥离 + 空串过 Schema**：
   - `evaluateExitGate`（`workflow-gate-core.ts:1659-1677`）仅在 `onFail === 'retry'` 时触发重试，但 `01`..`05` 与 `06a` `trade-subpkg-audit` 均把 `evidence-verified` 配成 `onFail: "downgrade-unverified"`，摘录差一个字也直接降级而非带 diff 重试 1 次。
   - 降级时 `workflow-runner.ts:741-754` 原样保留未核验 `structured`，而不是在边界丢弃/置空非法字段。
   - 因 DSH 0.3.0-rc.4 禁用 `minLength`/`minItems`，`{ file: "", excerpt: "" }` 可通过 `output-schema`；回执缺 `filesInspected[]` 与 `claimStatus` 枚举，无法区分“未读任何文件敷衍回 `false`”与“穷举核查后确无条款”。
4. **运行期无超时、无跨波次止停线**：
   - `workflow-runner.ts:620-640` 等待 `activation.result` **没有单步墙钟超时**（需超时后调用 `activation.dispose()`，见 DSH API 约束）。
   - `workflow-runner.ts:960-992` 仅在 `aborted`/`blocked` 时停跑；Wave 1 `error`/`degraded` 后仍照常拉起 Wave 2 LLM 子代理。
5. **上下文窗口指针缺失与盲切碰撞**：`buildRoleTaskPrompt`（`workflow-runner.ts:255-277`）无字节上限地内联 pretty-printed `JSON.stringify(inputSlice, ..., 2)`；`render.ts:349-509` 全量倾倒表格/摘录，与 `tool-result-pruner` 的 8192 字符硬切（`headChars: 4096, tailChars: 1024`）存在静默截断中间风险/未知项的冲突。
6. **业务 Skill 与 `roles/*.md` 的中间 `How` 与双源漂移**：
   - `presets/deals/skills/deals-weekly/SKILL.md:39-67` 在 prompt 里硬背 3 段原始 iCalendar `DTSTART`/`RRULE` 与 5 步手工 `schedule_*` recipe（应由确定性工具/模板生成，`build-the-lever`）。
   - `deals-data-contract/SKILL.md:11-45` 手抄全部 8 张 CSV 表头，构成 `table-specs.ts` 之外的第二事实源。
   - 13 份 `roles/*.md` 重复罗列 `workflow.json` 字段且已发生漂移（如 `01-fixed-delivery/.../roles/delivery-payment-reviewer.md:20` 要求输出 `missingDocs[]`，而 `workflow.json:277-282` `required` 里没有它）。
   - `tools/deals/workflow-cli.ts:27-30` 的默认干跑夹具仅覆盖 2/6 条 v2 流程（缺 `01`/`03`/`04`/`05`）。
7. **研发侧流程过度规定 `How` 且缺少反官僚与反口号契约**：
   - `_backlog/methods/validation-evidence.md:27` 写着 *"For this repo's browser GUI, the current environment has no browser control"*，与 `deals-run` / `deals-bug-hunt` / `probes/e2e/` 真无头 Chrome 探针直接矛盾。
   - `deals-run/SKILL.md` 把同一条禁止 `--open` / `plugin_manager` 的提示重复了 4 遍；`deals-bug-fix` / `deals-issue-landing` 与 `_backlog/methods/` 重复描述分层实现顺序与手工归档编排。
   - 研发多代理并发（`deals-bug-hunt`、宽波次 `bug-to-fix`）缺 `worker.md` 反官僚契约（`kickoff bar = 全部 bar`、可逆自决、4 类不可逆暂停）、缺“命名原则 + 改变了哪个具体决定”反口号审计、缺跨波次止停线与长程只追加 `decisions.tsv` + 跨厂商 `Attention` 复查。

---

### 支柱三：右头（确定性）——双编辑行为测、删旧与故障注入验活

#### 已有强项
- `checks/gate-negative.ts`（53 条变异）已践行“故意破坏验活”；`checks/rules/code-invariants.ts` 实现 AI-Friendly 报错与三锁过期豁免；`checks/rules/backlog.ts` 硬拦截同类复发（二次熔断）。
- `tests/engine/performance-budget.contract.test.ts` 用负载无关的结构预算守住线性缩放与有界载荷。

#### 实码漏缝（按危害排序）
1. **违背双编辑标尺（`test-behavior-not-implementation`）的测试集中爆发**：
   - **14 个测试文件**直接 `readFileSync` 生产 `.ts` 源码做正则、字符串包含或 `indexOf` 行序断言（`wave2-configbay-and-command`、`wave2-session-desk-and-dock`、`wave2-studio-lineage-drawer`、`session-desk`、`archetype-studio`、`session-state-guards`、`l1-architecture-guards`、`nullable-money-zero-tolerance`、`workflow-audit-core`、`archetype-blueprints`、`cpu-budget`、`page-states`、3 个 CSS 源码正则文件与 `hunt-doc-fixes`）——任何内部重构都会成片飘红，却抓不住行为破坏。
   - **最具讽刺性的实证**：`tests/checks/hunt-doc-fixes.contract.test.ts:69-75,103-112` 把**已经过期的文档手工数字**（`FEATURE-MAP.md:19` 的 `50 条变异负控`，实际已 `53`；`RULE-ENFORCER-MAP.md:10` 的 `**1,122**` `any`，实际已降到 `1,064`）以及 `workflow-audit-core.ts` 里的英文代码注释原文钉死在单测里，反向惩罚文档更新和重构！
   - 3 个客户端测试触碰 React 私有字段 `__CLIENT_INTERNALS_DO_NOT_USE_...` / `_currentValue`；16 个测试文件 34 处正则锁死中文报错文案（引擎多处缺结构化错误码）。
2. **“迁清删旧”未闭环——`tests/helpers/hunt2/` 53 个遗留文件（2,512 LOC）**：
   - 2026-12-22 测试架构 3.0 决定零临时 repro 目录，但 `hunt2/` 下仍有 **50 个独立 `repro-*.ts`** 借 6 个包装测试经 `repro-runner.ts` 在**每次 `pnpm test` 派生 50 个 Node 子进程**（其中 2 个还嵌套 `node --test`），并隐藏 157 处未入棘轮的 `any`。
   - 原因：`test-architecture.ts:23-27` 只禁了 `tests/repro` 等 3 个旧路径，`repo-layout.ts:68` 豁免 `tests/helpers/**`；此外 7 个 `wave1-`/`wave2-`/`phase2-` 批次命名测试绕过了 `BATCH_TEST_NAME_RE`。
3. **`checks/gate-negative.ts` 验活盲区**：
   - **`hygiene.ts` 每次都被静默跳过**：`checks/gate-negative.ts:18` `copyFilter()` 剥离了 `.git/`，导致 `verifyTrackedHygiene()` 恒返回 `{ skipped: true }`。
   - **`agent-notes.ts`**、**`behavior-eval-evidence.ts`** 与 **`code-invariants.ts` 6 条规则中的 2 条**（`no-plain-object-untrusted-dict`、`no-raw-arg-in-error`）在 `gate-negative.ts` 中均是 **0 变异覆盖**。

---

### 支柱四：右头（概率性 Eval、性能基准与真表面 E2E）

#### 已有强项
- `probes/behavior-eval/` 已建成 10 英 + 12 中考场禁词拦截、DSH v4 `.jsonl`/`.jsonl.zstd` 原生会话日志解析（含副作用事件检测）、真实引擎 oracle、`triggerDigest` 新鲜度门禁，且 `behavior-eval-current.json` 诚实标注 `unverified` 绝不拿旧证据冒充。
- 探针零 `pkill`/`killall`，`runtime-fixture.ts` 有 `assertEvidenceSurvivedCleanup()`，`dsh-contract-smoke.ts` 实调上游真 Schema 校验器，`probes/e2e/` 已有 RE-61 Story Charter、双轨 oracle 与零异常底线。

#### 实码漏缝（按危害排序）
1. **冷启动四不准真缺陷**：
   - **冷启动直接崩（Don't #1）**：`probes/browser/ledger-quick-refresh.ts:24` 对 `runtime/hunt2/page-e2e/tmp-quick-refresh-` 调 `mkdtempSync` 前**未先 `mkdirSync(..., { recursive: true })`**，干净检出跑 `pnpm check:runtime` / `pnpm check:full` 会直接 `ENOENT`。
   - **条件跳过与真空通过（Don't #3 破防）**：
     - `probes/browser/v2-page-e2e.ts:448-555`（`if (hasSessionBtn)` 静默跳过 110 行会话融合/配置中心/命令断言）与 `L603-615`（`if (clickedNew)` 静默跳过空目录演示泄露断言）。
     - `probes/e2e/runner.ts:209`（`US-V8-01` `setLocale('en')` 失败则 `!isEnUi` 真空通过）、`L360-367`（`US-V8-03` 缺按钮时真空通过）、`L1032`（`US-V8-14` `dealBoardUnknownCount === 0` 真空通过）、`L901-978`（`US-V8-13` 漏实现 Charter 规定的 3 项核心断言）。
     - `probes/browser/page-inspect.ts:242` 未接共享 `PageRuntimeGuard`（漏捕 console error 与 4xx/5xx）。
   - **`--dry-run` 假绿（Don't #2）**：`probes/behavior-eval/live-runner.ts:238-266` 在核验探针 bundle 构建产物存在前即提前返回绿；对应单测 `tests/probes/behavior-eval-live-runner.unit.test.ts:199-215` 也未校验 `--out` 产物。
   - **清理与证据存活未全覆（Don't #4）**：`page-inspect.ts`、`v2-page-e2e.ts`、`probes/e2e/runner.ts` 未接 `assertEvidenceSurvivedCleanup()`；多处 Chrome 子进程 `kill('SIGTERM')` 无退出等待或 `SIGKILL` 兜底；`probes/bundles/behavior-eval-session-probe/index.ts:81-84` 用硬编码 `setInterval(1500)` 等就绪；`probes/e2e/runner.ts` 仍有 ~19 处 `bare_sleep`。
2. **`benchmarks/scale-bench.ts` 几乎未满足 `explain-the-number` 任何一条**：
   - 单次执行（`N=1`）、零预热、无 `os.loadavg()`/`availableParallelism()` 负载守门（而本机 10 核共享环境负载常在 22–120 波动！）、无中位数/spread/noise floor/`INCONCLUSIVE` 判级、无 A/B 交替 ≥5 轮模式、无分阶段 limiter 拆解。
   - **未核错误数与实际做功**：丢弃 600 次 `evaluateDealEconomics(sample)` 返回值（`:161`），未验 `parsedCsv` 错数、`snapshot.ok` / `deals.length` 或 `vm.runInNewContext` 是否真的挂载了客户端导出。
3. **`behavior-eval` 的反污染漏洞与闭环缺口**：
   - **考场词 `eval` 泄露**：`live-runner.ts:44`（`PROFILE = 'business-butler-behavior-eval'`）、`probes/bundles/behavior-eval-session-probe/` 包名/插件名与 `live-runner.ts:278` 环境变量 `DEALS_BEHAVIOR_EVAL_MANIFEST` 均含禁词 `eval`；`.xlsx` 在禁词扫描中被跳过。
   - **证据绑定与参数漂移**：`live-runner.ts` 未把 `triggerDigest` 写入 `BaselineReport`（`behavior-eval-evidence.ts:84` 在 `--record` 时再算，可跨提交错绑）；`BEHAVIOR_EVAL_TRIGGER_PATHS` 漏掉 `deals-workspace/生意管家` 与探针 bundle；`live-runner-core.ts:118` 默认 `--trials 2` 与门禁要求 `>= 3` 冲突。
   - **判分过松与覆盖真空**：`S3`/`S5`（`organic-scenarios.ts:415-453`）允许 0 次工具调用通过；`transcript-parser` 解析了 `header.cwd` 但未核查越界读文件；报告缺 ITT vs per-protocol 拆账与延迟 spread；**6 条 v2 多角色流程与 6+1 `deals_analyze_deal` 尚无任何 live eval 场景**；`blind-ab-protocol.ts` 4 个原语未接线、缺长度偏置检查与跨厂商硬检，`compare-cli.ts --live` 是空桩。
4. **`FEATURE-MAP.md` 严重过时且缺 6 节 `verify-deals` 技能**：`docs/verification/FEATURE-MAP.md` 仅 19 行、停在 2026-12-23（311 bug / V6），漏了 V8.2/V9 全新主界面、`DealsSessionDeskView`、v2 联审与 `probes/e2e/`，且缺少环境前置与未验证边界章节。

---

## 3. 明确不照搬与裁剪边界（尊重既有硬约束与历史决定）

| `05-shape-data-and-evals` 原条款 | 本仓决定 | 理由（锚定本仓硬约束/既有 Note） |
|---|---|---|
| Zod / Valibot 运行时 Schema 派生类型 | **裁剪实现** | 硬约束 4 禁运行时外部 npm 包；改用零依赖 parse-and-construct（参照 `action-card-contract.ts` / `session-matter-core.ts`）或轻量自建零依赖组合子，单源服务 DSH 子集 JSON Schema + TS 校验。 |
| ESLint 规则拦截坏模式 | **不引入** | 沿用防逃逸 4.0 已定决策：直接复用 `devDependencies` 已有的 `typescript@5.9.3` AST（`checks/rules/code-invariants.ts`）。 |
| 每次改动自动跑跨厂商在线盲测 Eval | **保持 opt-in** | 保持 `pnpm check` 离线、无凭据、确定性阻塞门；在线盲测保留 opt-in + `triggerDigest` 新鲜度硬门；单厂商环境按 `ideas-and-source-map.md` §2 最大化确定性探针 + 脱敏成对样本人工盲审 + 明标同厂商局限。 |
| 运行期业务会话写入只追加 `decisions.tsv` | **拒绝进业务运行期；仅采纳于研发/Eval 轨** | 硬约束 2 限制 AI/LLM 写盘仅为 `deals_snapshot → 快照/`，不得给业务 agent 开新写盘工具；只追加 `decisions.tsv` 仅用于研发长程改造/指标爬山/Eval 实验审计轨（本地或独立审计目录）。 |
| 直接改写 `presets/deals.patch.yml` 瘦身 persona/pruner | **不默认触碰** | 操作权限矩阵明确规定改 `presets/*.patch.yml` 须用户单独明确授权；优先在 skills / tools / engine / `workflow-runner` 内收口。 |
| 扩建全量浏览器 E2E 回归套 | **不扩张** | 尊重 2026-12-25 [轻盈 E2E 采纳](../lightweight-e2e-adoption/README.md) 决定（E2E 仅 1.9% 缺陷来源，只当真实边界判官）；只修假绿、冷启动崩与漏接守卫，不扩面积。 |
| 重写历史归档卡片与旧测试以对齐新标准 | **不重写历史** | `_backlog/_archived/` 永不重写；旧测试按价值渐进迁清，不搞纯仪式性全量翻新。 |

---

## 4. 分波次落地规划（单主卡四波次，顺序闭环）

> 沿用 `stop-recurring-bugs-v4` / `V9` 验证过的**单主卡四波次**模式：4 个波次按依赖顺序依次推进，每波独立先红后绿、独立核验对应真实面、终盘过一次独立只读对抗审查；全程严格零改动 `presets/deals.patch.yml`。

### Wave 1 · P0/P1 真漏洞与假绿止血（最高 ROI，零公共行为破坏）
- **目标**：消灭盘点中已证实的正确性/安全漏洞与假绿探针/盲区门禁。
- **左头**：
  1. `src/engine/l1.ts:75-87` 切 `createNullProtoDict<string>()`，并把 `l1.ts` 加入 `checks/rules/code-invariants.ts` `UNTRUSTED_DICT_FILES`。
  2. `src/engine/snapshot.ts` 改为 temp 文件 + 原子 `link()`/`unlink()`（保留同日不覆盖 `wx` 语义且彻底防半写毒化），读端校验 `format === 1`。
  3. `src/engine/data.ts:36-74` `loadHybridIntakeConfig` 不再静默吞错，向外暴露配置跳过/告警信息进入 `sources.skipped` / `unknowns`。
  4. 重写 `isDealCanvasMeta`（`deal-canvas-core.ts:392`）与 `isValidQuoteAdjuster`（`quote-core.ts:539`）为真实全字段校验（对齐 `action-card-contract.ts` / `session-matter-core.ts` 标准）。
- **右头**：
  5. 修复 `probes/browser/ledger-quick-refresh.ts:24` 冷启动 `mkdirSync(..., { recursive: true })`。
  6. 消灭 `probes/browser/v2-page-e2e.ts:448-555,603-615` 与 `probes/e2e/runner.ts`（`US-V8-01/03/13/14`）的条件跳过与真空绿；`page-inspect.ts` 接入 `PageRuntimeGuard`；未接探针补齐 `assertEvidenceSurvivedCleanup()` 与 Chrome 子进程退出等待。
  7. 补齐 `checks/gate-negative.ts` 5 处验活盲区：`hygiene.ts`（用最小临时 git repo 实测而非跳过）、`agent-notes.ts`、`behavior-eval-evidence.ts`、`no-plain-object-untrusted-dict`、`no-raw-arg-in-error`（`gate-negative` 变异数从 53 升至 ≥58）。
- **验收与真实面**：全部先红后绿；`pnpm check` + `pnpm probe:ledger-refresh`（空 `runtime/` 冷启动实跑）+ `pnpm probe:v2` + `pnpm e2e:run` 全绿。

### Wave 2 · 智能体多角色 Schema、回执闭环与运行期止停线（最大业务价值）
- **目标**：把 v2 显性多角色工作流从“骨架齐备但副角色死信、重试空转、无止停线”升级为真正闭环的“两头焊死”系统。
- **任务**：
  1. **打通 6 个副角色回执**：在 `runHostDeterministicOperator`（`workflow-gate-core.ts:1930-2126`）确定性消费 6 个副角色的结构化风险布尔，缺失/否定时按规则注入阻塞条款或 `unknowns`（零死信）。
  2. **修复证据归属与 `retry(1)`**：为 `01`..`05` 主步骤次级声明补全证据归属与 `evidence-verified` 校验（对齐 `06a` per-claim 归属模式）；将 `evidence-verified` 的 `onFail` 改为 `retry`（重试耗尽再降级）；降级时在 `workflow-runner.ts:741-754` 剥离/置空未核验字段而非原样入库；Host `evaluateExitGate` 补非空字符串、`filesInspected[]` 与 `claimStatus`（`'verified' | 'not-found' | 'blocked'`）校验。
  3. **单步超时 + 跨波次止停线 + 上下文预算**：`workflow-runner.ts` 加单步墙钟超时（超时调用 `activation.dispose()`）、Wave `error`/`degraded` 后停派下游 LLM 波次、`buildRoleTaskPrompt` 加字节上限与结构化指针切片。
  4. **消除 `roles/*.md` 漂移 & 补全 CLI 夹具**：清理 13 份 `roles/*.md` 中重复且漂移的字段清单（如 `01` `missingDocs[]`），在 `checks/rules/archetypes.ts` 加字段一致性检查；补齐 `tools/deals/workflow-cli.ts` 其余 4 条 v2 流程默认干跑夹具。
- **验收与真实面**：`tests/engine/workflow-gate-core.contract.test.ts` + `tests/tools/multi-role-workflow-runner.tooling.test.ts` + `pnpm wf:check` / 全 6 条 `wf:dry-run` + `pnpm probe:dsh-contract` + `pnpm probe:harness` 全绿。

### Wave 3 · 双编辑行为测、`explain-the-number` 基准与零泄题 Eval 闭环
- **目标**：把右头从“测实现细节 + 单次基准 + 半接线 Eval”升级为经得起内部重构、噪声可控、防污染的真验收面。
- **任务**：
  1. **双编辑标尺 & 删旧**：
     - 迁清并删除 `tests/helpers/hunt2/`（53 文件 / 50 子进程），50 条回归并入对应 `tests/{engine,client,tools,checks}/` 进程内行为测试；收紧 `test-architecture.ts` 禁止 `tests/helpers/hunt*` 与 `wave*`/`phase*` 批次命名（既有 7 份一并按域改名或并入）。
     - 删除 `tests/checks/hunt-doc-fixes.contract.test.ts` 对过期手工文档数字与注释原文的耦合；把 14 个源码正则测试按双编辑标尺逐一迁为 L2 AST 门禁或真实行为测，并把“禁止新增生产源码正则测试”写入 `test-architecture.ts`。
  2. **`benchmarks/scale-bench.ts` 升级 `explain-the-number`**：加预热 + `N>=5` 轮统计（中位数/IQR/spread）、`os.loadavg()`/`availableParallelism()` 负载守门（超阈值出 `INCONCLUSIVE`）、返回值与错数实核（不再丢弃 600 次 `evaluateDealEconomics` 结果）、分阶段耗时拆解（找真 limiter）、可选 A/B 交替模式。
  3. **Behavior-Eval 闭环**：
     - 消除 `eval` 考场词泄露（重命名 profile / probe bundle / env 为自然业务名）并在禁词扫描中对 `.xlsx` 做文本提取或显式拒收；
     - `live-runner.ts` 运行时把 `triggerDigest` 写入报告、默认 `--trials 3`、`--dry-run` 真查探针 bundle 构建产物、`BEHAVIOR_EVAL_TRIGGER_PATHS` 补齐 `deals-workspace/生意管家` 与探针 bundle；
     - 收紧 `S3`/`S5` 判分（要求真实工具调用/读证）、加 `header.cwd` 工作区越界审计、报告增补 ITT vs per-protocol 拆账与延迟 spread；
     - 接线 `blind-ab-protocol.ts`（补长度偏置检查、跨厂商强制校验或显式单厂商局限标记、脱敏成对样本导出），新增至少 2 条覆盖 `deals_audit_workflow` 与 `deals_analyze_deal` 的有机场景。
- **验收与真实面**：`pnpm check` 全绿且 `pnpm test` 耗时明显下降；`pnpm bench` 输出 `run count + spread + limiter + load`；`pnpm probe:behavior-eval` 与 `pnpm probe:behavior-eval:compare` 全绿（在线 live 仍保持 opt-in 等凭据）。

### Wave 4 · 左头类型建模深耕 + 业务 Skill / 研发流程去 `How` 瘦身
- **目标**：消除反复催生防御分支的数据形状根因，精简中间散文 `How`，就地升级研发协作规范。
- **任务**：
  1. **左头构造式建模 & 清理货架代码**：
     - 拆分 `RawDealAnalyzeInput`（可选阈值）vs `HydratedDealAnalyzeInput`（必填阈值），消除 `tooling.ts:1058-1064` 假强转；
     - 把 `DealAnalyzeInput`、`CompositeSubPackageInput`、`DeclarativeCostAdjuster`（消灭 `quote-core.ts` `!`）、`WorkflowStepSpec`、`SaveOverrideResult`、`persistState` 升级为可辨识联合；
     - 消除 `DealsFusionStoreState` 与 `ConnectorOverlayState` 的联合/平铺双轨同步；
     - 给 `*.override.json` / `.history/` / `来源元数据.json` / `localStorage` 补 `schemaVersion: 1`；
     - 按 §5 决策 3 删除 `schema-boundary.ts` 中 0 生产调用的 5 个 branded type 与 9 个未使用 parser，保留 `createNullProtoDict` / `compareNullableNumericDesc` / `createSafeError` 并将 `createSafeError` 接入边界报错；按热点模块压降 `engine/`（401）与 `client/`（466）存量 `any` 并同步收紧 `code-invariants-ratchet.json`。
  2. **业务 Skill 去 `How`（`build-the-lever`）**：把 `deals-weekly/SKILL.md` 的 3 段 iCalendar 模板抽成确定性模板/确认卡引用（避免模型硬背 RRULE）；瘦身 `deals-data-contract/SKILL.md` 的重复表头列表为指向 `deals_scan` / `table-specs.ts` 的契约引用。
  3. **研发流程就地瘦身与文档刷新**：
     - 删除 `_backlog/methods/validation-evidence.md:27` 与真实无头 Chrome 探针矛盾的旧禁令；精简 `deals-run/SKILL.md` 4 处重复警告；
     - 刷新 `docs/verification/FEATURE-MAP.md` 为 4 节结构（覆盖 V8.2/V9/v2 联审/`probes/e2e/` + 环境前置 + 未验证边界），清除 `FEATURE-MAP` / `RULE-ENFORCER-MAP` 中会漂移的手工计数；
     - 把 `worker.md` 4 行反官僚条款与“命名原则 + 改变了哪个具体决定”直接融入现有 `.agents/skills/` 与 `_backlog/methods/{bug-to-fix,issue-to-landing}.md`（不新造平行 skill 体系）。
- **验收与真实面**：`pnpm check:full` 全绿并同步刷新 `docs/verification/current-verification.json`；独立只读对抗审查终审 `PASS`。

---

## 5. Owner 裁决（已拍板）

以下 5 项均属工程架构、门禁一致性与研发卫生决策，由 Repo Owner 直接拍板定案，不向上转抛：

| # | 决策点 | Owner 裁决 | 依据与否决替代项 |
|---|---|---|---|
| **1** | **范围与推进节奏** | **全做，按单主卡四波次（Wave 1 → 2 → 3 → 4）顺序推进** | Wave 1–3 直接闭环已证实的安全/死信/假绿/50 子进程遗留/盲跑基准，Wave 4 清理造错的数据形状根因。单主卡四波次已由 `stop-recurring-bugs-v4` 与 `V9` 证明兼顾原子性与整体视角，避免 4 张碎卡互相牵制。 |
| **2** | **`presets/deals.patch.yml` 边界** | **严格零改动 `presets/deals.patch.yml`** | 全部四波高杠杆收益均可在 `src/`、`archetypes/`、`presets/deals/skills/`、`checks/`、`tests/`、`probes/`、`benchmarks/` 内 100% 闭环，无需触碰已验证的 DSH preset 声明。 |
| **3** | **`schema-boundary.ts` 货架代码** | **删除 0 生产调用的 5 个 branded type 与 9 个未使用 parser；只保留 `createNullProtoDict`、`compareNullableNumericDesc`、`createSafeError`（并真正接入报错边界）** | 严格贯彻 `05` 的“最简全函数刹车”与“短视 Agent 投毒公理”：零调用品牌类型只会制造死代码与阅读税；金额/基点安全已由纯 BigInt 核心 + 零容忍 `no-nullable-money-coercion` AST 门禁兜底。 |
| **4** | **门禁增强、删 `hunt2/` 与 v2 副角色回执生效** | **全部纳入 Wave 1–3，逐条先红后绿** | 补齐 `gate-negative` 盲区与迁删 `hunt2/` 50 子进程是收口既有测试架构 3.0 / 防逃逸 4.0 遗债；打通 6 个副角色回执进 `runHostDeterministicOperator` 与启用 `evidence-verified` 重试是把 v2 已有角色契约修回真实生效，非凭空改合同。 |
| **5** | **研发侧新工件克制度** | **只做减法与就地升级，不新建第 7 个 `verify-deals` skill，不把 `decisions.tsv` 设为常规卡强制门禁** | 将 6 节真表面验证流程收进现有 `deals-gates` + 刷新后的 4 节 `FEATURE-MAP.md`；把 `worker.md` 4 行反官僚条款与反口号原则审计融入现有 `.agents/skills/` 与 `_backlog/methods/`；`decisions.tsv` 仅作长程多轮优化/Eval 实验的可选本地审计轨，避免平添研发官僚层。 |
