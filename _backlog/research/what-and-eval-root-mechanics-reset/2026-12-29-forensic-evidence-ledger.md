---
topic: what-and-eval-root-mechanics-reset
intent: 一手取证总账：完整记录 HEAD 4943dd6 四路只读审计的原始计数、文件行号、12 个现存缺陷、15 个存活语义变异、20 个实测评测 FP/FN、B2-6 导出槽表与 flake 根因，供全部 5 张 issue 直接引用
---

# 一手取证总账（`HEAD = 4943dd6`）

> 所有数据直接采自 `git`、TypeScript 5.9.3 AST、文件系统字节/行数计数、`gradeScenarioTranscript()` 实跑与安装版上游 DSH 源码阅读。零私机绝对路径；零代码修改。

---

## Part A · Round 4（`e9c22cc..4943dd6`）量化尸检

### A.1 提交、审查连跳与零代码提交

- **Round 4 总提交数**：`54`；新建 `2026-12-29-*.md` 已结卡：`51`。
- **双轴审查状态**：
  - `审查：通过`：**22 / 51（43.1%）** — 连续 #1–#22（`3c14634` E2 至 `6256635` C2-5）。
  - `审查：跳过`：**29 / 51（56.9%）** — 连续 #23–#51（**29 连跳**，自 `309ad0f` C2-6 至 `4ffa032` 最终取舍），涵盖 94 文件 B2-6 重构（`f1d44d1`）、B1-1..3（`52253ab`/`770e259`/`272a6bf`）、B2-1..4、C2-6..14、C3-1、R3-余、B3-2、B4-2。
- **零产品/零测试提交**：
  - **15 / 54（27.8%）** 对 `packages/dsh-deals-butler/src/`、`tests/`、`probes/` 零改动（含仅改 `checks/rules/module-boundaries.ts` 的 `d1d0a11`）。
  - **14 / 54（25.9%）** 对 `packages/`、`tests/`、`probes/`、`checks/`、`tools/` 全零改动（10 次纯仪式/计划/否决/收口/取舍/归档 + 3 次纯散文压缩 + 1 次设计文档）。

### A.2 文书仪式放大比与 6 个核心元文件触碰表

- 54 次提交共 **704 次文件触碰**（均 `13.04`/提交）：**元文件（`_backlog/`、`docs/`、`notes/`、根 `.md`）占 470 / 704（66.8%，均 8.70/提交，±8,427 行）**；`packages/**` 仅 78 次（±1,454 行）；`tests/`+`probes/` 139 次（±3,132 行）。
- 6 个核心仪式文件合计触碰 **255 次（4.72/提交）**：

| 文件 | 触碰 / 54 | 占比 | `HEAD` 体积（对比 `e9c22cc`） |
|---|---:|---:|---|
| `docs/product/ROADMAP.md` | **53 / 54** | 98.1% | **24,519 B**（第 7 行单行 **12,377 B / 53 链接**，自 732 B 暴涨 **16.9×**） |
| `docs/verification/VERIFICATION.md` | **52 / 54** | 96.3% | **207,673 B**（345 行，+47,989 B / +30.1%） |
| `docs/verification/current-verification.json` | **52 / 54** | 96.3% | 472 B |
| `_backlog/_archived/settled_issues/README.md` | **52 / 54** | 96.3% | **40,311 B**（+13,582 B / +50.8%） |
| `docs/verification/behavior-eval-current.json` | **32 / 54** | 59.3% | 465 B（**32/32 `unverified`**；**11/32 未改变 `triggerDigest`**） |
| `_backlog/issues/README.md` | **14 / 54** | 25.9% | 3,634 B |

- 典型小改放大样例：`7dc316b`（1 文件 11L → 10 元文件 140L）、`770e259`（3 文件 14L → 7 元文件 122L）、`825af29`（1 文件 27L → 7 元文件 120L）、`1668e5f`（1 测试文件 29L → 7 元文件 119L）、`36ba028`（1 文件 32L → 7 元文件 122L）。

### A.3 B2-6（`f1d44d1`）导出宽度刷榜 AST 表

统计 `packages/dsh-deals-butler/src/engine/{workflow,policy,ledger}/` 顶层全部公开 `.ts` 入口文件：

| 快照 | `workflow/`（文件/槽/唯一） | `policy/`（文件/槽/唯一） | `ledger/`（文件/槽/唯一） | 合计（文件/槽/唯一） |
|---|---|---|---|---|
| B2-1 前（`e9c22cc`） | 3 / 114 / 91 | 3 / 90 / 78 | 3 / 143 / 68 | **9 / 347 / 237** |
| B2-3 后（`3701af7`） | 3 / 74 / 70 | 3 / 66 / 54 | 3 / 110 / 69 | **9 / 250 / 193** |
| B2-6（`f1d44d1`）& `HEAD` | **8** / 74 / 70 | **7** / **81（+15）** / 54 | **6** / 110 / 69 | **21 / 265（+15） / 193（删 0）** |

- `checks/rules/module-boundaries.ts:95-111`（`ENTRY_EXPORT_BASELINES`）仅枚举拆分后的 15 个文件（合计槽位反由 `97` 升至 `112`；`policy/index.ts` 15 槽全为重复 re-export），**漏管 6 个顶层公开文件，其中 4 个超 15**：`ledger/contract.ts`（41）、`ledger/io.ts`（35）、`workflow/runner.ts`（28）、`workflow/contract.ts`（23）；同域重复导出数：`ledger` 39、`policy` 27、`workflow` 4。

### A.4 防御/生产比演变与 `checks/` 构成

统一换行口径（`.ts`/`.tsx`）：

| 目录 | `431ff1a` | `0a2eb43` | `e9c22cc` | **`4943dd6`** |
|---|---:|---:|---:|---:|
| 生产（`dsh-deals-butler/src` + `companion/src`） | 86f / 60,394L | 119f / 63,152L | 119f / 63,152L | **133f / 63,013L** |
| `checks/` | 22f / 9,677L | 22f / 10,393L | 23f / 10,665L | **23f / 10,653L** |
| `tests/` | 189f / 54,001L | 195f / 56,480L | 198f / 56,836L | **205f / 57,956L** |
| `probes/` | 42f / 18,040L | 43f / 19,202L | 43f / 19,202L | **43f / 19,892L** |
| `tools/`（全部 / `tools/test/`） | 20f/4,522L (616L) | 21f/5,260L (627L) | 21f/5,260L (627L) | **21f/5,269L (627L)** |
| **防御（`tests+checks+probes+tools/test`）/生产** | **1.363×** | **1.373×** | **1.383×** | **1.414×**（+0.051×） |
| **防御（含全部 `tools`）/生产** | 1.428× | 1.446× | 1.456× | **1.488×** |

- `checks/`（23 文件 / 10,653L）：产品/安全/架构不变量 **10 文件 / 5,658L（53.1%）**；流程/散文/backlog 元数据 **10 文件 / 3,547L（33.3%）**；运行器与公共工具 **3 文件 / 1,448L（13.6%）**。另仓库存在 **5.85 MiB** Markdown/JSON 治理产物（`_backlog/` 765 文件 / 5,006.4 KiB）。

---

## Part B · 542 历史缺陷与 Top 20 磁铁现状

- **全量总账**（`BUG-001`..`BUG-542`，100% 含 `fix-evidence`）：`P0: 4`（`BUG-025/092/245/246`）、`P1: 237`、`P2: 301`；来源 `contract: 402 (74.2%)`、`audit: 40`、`gate: 36`、`e2e: 33`、`toolchain: 30`、`runtime: 1`；审查 `pass: 540`、`skip: 2`。
- **`leverageLayer`（v4 后 231 张 `BUG-312..542`）**：**`L1: 119`（守卫路径 112 在 `tests/`、7 在 `probes/`、0 在 `checks/`、0 在 `packages/`，0 张含 `structuralGuard`）**、**`L2: 0`**、**`L3: 112`（111/112 = 99.1% 粘贴套话 `"无编译期类型或集中门禁可直接捕获"`，59× 逐字一致）**。
- **Top 20 缺陷磁铁现状**：`16/20` 仍平铺存在、`13/20` 仍 `>800L`；全仓 `src/` 共 **26/132 文件 >800L（37,400L = 59.4%）**。榜首：`deal-economics-core.ts`（44 缺陷 / 2,787L）、`tooling.ts`（40 / 1,798L）、`locales.ts`（36 / 3,022L）、`connector-model.ts`（30 / 2,455L）、`session-desk-view.ts`（28 / 1,445L）、`render.ts`（24 / 929L）、`archetype-hub-view.ts`（22 / 1,253L）、`deal-canvas-view.ts`（22 / 884L）、`quote.ts`+`quote-core.ts`（21 / 824+1,133L）、`client/index.ts`（21 / 2,012L）、`cockpit-seams.ts`（21 / 1,066L）。
- **8 大高频失败机制**（非互斥）：① 解析/强转/原型污染/单位/覆盖优先级 `238 (43.9%)`；② DSH/Host/Tool/Preset/Workflow 契约 `153 (28.2%)`；③ 多实体 ID 碰撞/去重/证据范围 `110 (20.3%)`；④ 商业经济/会计守恒/判定 `98 (18.1%)`；⑤ 跨出口语义漂移 `93 (17.2%)`；⑥ 门禁/探针/E2E 假绿与 flake `91 (16.8%)`；⑦ 状态/缓存过期与竞态 `88 (16.2%)`；⑧ 客户端 UI/i18n/焦点/滚动 `53 (9.8%)` + 安全/路径 containment `49 (9.0%)`。

---

## Part C · `HEAD = 4943dd6` 12 个现存未捕获缺陷台账

| # | 严重度 | 来源/模块 | 精确位置 | 现存缺陷与漏测原因 |
|---:|---|---|---|---|
| 1 | **P0** | Round 4 B1-3（`272a6bf`） | `src/client/session-desk-view.ts:346-371, 476-479` | `InlineEvidenceViewer` 按 `sessionId` 条件切换 `useStoreEvidenceLoad`（#1=`useSyncExternalStore`）与 `useEvidenceLoad`（#1=`useState`）→ React 崩溃；`retryTick > 0` 换 `evidenceId` 不重置导致永久破缓存；`version`/`owner` 未读取。跳过审查且 0 新测试。 |
| 2 | **P1** | Round 4 C1-2 | `src/tools/tooling.ts:587-608, 1145-1151, 1386, 1439-1473` | `relaxSchemaAdditionalProperties` 递归把 `additionalProperties: false` 改为 `true`，静默吞掉拼错可选字段与跨单型垃圾载荷；`deals_archetypes(action="stress")` 换 compact 后彻底失去 `validateDshSubsetValue`；`depth >= 3` 将 `composite` 子包截成 `{…}`。测试仅测 2 个错类型且断言含 `fixedDelivery{…}`。 |
| 3 | **P1** | Round 4 C1-1 | `src/tools/tooling.ts:1582-1679` | `deals_audit_workflow({ quoteId })` 调用 `runQuotes` 未传 `archetypeRegistry`（丢 Layer 2 覆写）、丢弃 `historyBaseline`/`evidence`/`unknowns`、先读表后检 `workflowId`/单型导致报错错位、`live` 返回漏带 `quoteId`、`dry-run` 硬取 `applicableArchetypes[0]`。测试仅跑 `dry-run` 且对比手写无历史基线输入。 |
| 4 | **P2** | Round 4 E2 | `src/engine/ledger/lib/workspace-loader.ts:82-98`；`health.ts:801-835` | `loadWorkspaceLedger()` 提前算 3 组零调用汇总（`summarizeOpportunityRecords` 跑 4×、`Contract`/`Receivable` 各 3×、`loadHybridIntakeConfig` 3×）；`runHealth` 先 `loadL1Sources()` 后检 `asOf`；4 入口全缺 `rootDir` 一致性校验。测试未观测汇总与 `rootDir` 错配。 |
| 5 | **P2** | Round 4 B1-2 | `src/client/session-store/lib/session-slices.ts:106-135` | `pendingSeedDraftId` 仍双存于 slice 与 root map；先后无 draft 调用会保留旧 `draft-1`，消费新 prompt 时误删旧草稿。 |
| 6 | **P0** | 产品核心 | `src/engine/deal-economics-core.ts:906-945, 1052, 1255, 1456, 1707, 1940` | 5 个叶子原型（`fixed`/`trade`/`saas`/`tm`/`mfg`）忽略阻塞性 `unknowns`，返回 `verdict: '能接'`；同输入在 `evalComposite`（L2461）/`evalGeneralFallback`（L2177）/`host-operators`（L417）返回 `'待核实'`。`tooling.ts:1239` 追加未知后重算亦无效。 |
| 7 | **P1** | Policy 覆盖 | `src/engine/policy/lib/effective-policy.ts:88-100` | `collectOverrideKeysFromObject` 跳过与 Layer 0 相等的显式入参，导致 Layer 1 提至 `1800` 后，老板显式传入 `1200`（=Layer 0）做 what-if 被静默覆盖回 `1800`。 |
| 8 | **P1** | Policy 三分身 | `src/engine/policy/lib/blueprint-merge.ts:127-146, 382-397, 437-466` | 磁盘手写 Layer 1 覆盖绕过 `workflowAppliesToArchetype`、禁停核心工作流及 `floor <= target`（`floor > target` 时 `不能接` 且无价格条款）；Layer 2 合并丢 Layer 1 审计记录且 OR 锁定停用；`blueprint-projection.ts`（64 MiB）与 `archetype-override-store.ts`（40 MiB）上限漂移；4 处重复原型污染过滤器与加载器。 |
| 9 | **P1** | Workflow 状态机 | `src/engine/workflow/lib/runner-loop.ts:448-478`；`deal-slice.ts:21-34`；`deal-economics-core.ts:2777-2785` | `hostSteps` 不写 `stepStatuses`、不触发止停线；`pushHistoryBaselineUnknowns` 放在 `finalVerdict` 之后；`evaluateDealEconomics` 空 `catch` 吞 Layer 2 `customKernel` 异常且不记 `customKernelFallbackReason`；`OPTIONAL_THRESHOLD_DEFAULTS` 注入 `0` 掩盖 `floor > target`。 |
| 10 | **P1** | Session Store | `src/client/session-store/lib/{snapshot-lifecycle,session-slices}.ts` | 共享 `inflight` abort 相互毒化；`setSnapshotError` 写 `lastLoadedAt > 0` 永久锁死 `ensureLoaded`；`forceRefresh` 忽略变化后的 `snapshotUrl`；`focusAnchorVersion` 只写零读；`loadEvidence` 中止卡死 `loading`、未 trim `scope`、`evidenceCacheKey` 漏 `asOf`/`quarter`。 |
| 11 | **P1** | 影子 `*Like` | `src/client/cockpit-dock.ts:851, 914-934, 959, 991, 1058` | 读引擎从未发出的幻影字段 `archetypeId`，导致 `bp` 恒为 `null`，公司全部自定义条款被误标为 `fixed.terms`。全仓 `src/` 存在 **`165` 个 `*Like` 声明（96 在 `src/client/`）**，含 9 套 `HomeSnapshot`、6 套 `SessionStore`、5 套 `ReactLike`。 |
| 12 | **P2** | 客户端/Host/浮点 | `config-bay-view.ts:212`、`deal-brief-drawer.ts:154,525`、`config-hub-view.ts:69-81`、`session-fusion.ts:276-309,547-557,998`、`evidence-workbench.ts:146-177`、`helpers.ts:102-119`、`archetype-hub-view.ts:230-248`、`host/index.ts:255,601-620` | `copiedBrief` 初始 `'idle'`（truthy）首屏即显「已复制」；缺金额时 `buildRoughQuote` 伪造 ¥5,000,000 报价且 `runInlinePreset` 传 `historyBaseline=null`；`applyArchetypesUpdate` 丢 `?asOf` 且状态分裂；`DealsInputDock` 缺 deps、`DealsNewSessionAction` 漏定时器清理、`MatterReverseBadges` 空 prompt；`EvidenceItem` 无卸载/ID 核对；`formatMoney(100.5)`→`¥1.0.5`；`-0` 泄漏；`host/index.ts` `checkSameOriginPost` 大小写/端口敏感，且每次点 `scope=session` 证据重扫全盘 `buildHomeSnapshot`。另全仓 **14 处**浮点 `/100`/`/10`/`.toFixed()`/`Math.round(bps/100)` 漏网。 |

- **Shotgun Surgery 实测路径**：启用 V0.2 PDF `pdf-page` 证据须改 **19 个生产文件**；新增第 8 商业形态须改 **21 个生产文件**（`deal-economics-core.ts` 内 10 处分支/映射）。

---

## Part D · 15 处存活语义变异、测试构成与 Flake 根因

### D.1 15 处跨模块存活语义变异（均经相关测试核实会存活）

| # | 文件与行号 | 原式 → 变异 | 漏测原因 / 业务后果 |
|---:|---|---|---|
| 1 | `deal-economics-core.ts:1270` | `netMarginBps < floor` → `<=` | 无 trade-epc 相等点测；底线单误拒 |
| 2 | `deal-economics-core.ts:1286,1502,1706,1934` | `> alertDays/Bps` → `>=` | 4 项 `KERNEL_ALERT_DEFAULTS` 相等点全盲；误触发条款降级 |
| 3 | `deal-economics-core.ts:1476,1478` | SaaS `payback > max` / `margin < floor` → `>=`/`<=` | 无相等点（仅 `4519n < 4520` 与 `0n`） |
| 4 | `deal-economics-core.ts:1919` | OEM `qtyBig < breakEvenQty` → `<=` | 无 MOQ 盈亏平衡相等点 |
| 5 | `deal-economics-core.ts:2431-2437` | 删 `evalComposite` 子包不可接/亏损判断 | L2475 恒推 `slaBoundary` 且零测禁用之；关闭条款即洗白为 `能接` |
| 6 | `host/index.ts:821` | `agentPreset !== 'deals'` → `false` | 唯一测试传字符串 `'s1'` 无 `header.agentPreset` |
| 7 | `host/index.ts:620` | `422 : 404` → `404` | 全仓 HTTP 层 0 次断言 `422` |
| 8 | `host/index.ts:249,679,575-579` | `!origin && secFetch !== 'same-origin'` 放宽；`NO_HISTORY` 404→400；删 `quarter` 校验 | 零测 `!origin + Sec-Fetch-Site: none`、`NO_HISTORY`、`INVALID_QUARTER` |
| 9 | `workflow/lib/gates.ts:309-322` | 删 `missingDocs`/`filesInspected` 空白与 `claimStatus` 枚举校验 | `tests/` 零命中 `claimStatus`/`filesInspected` |
| 10 | `workflow/lib/gates.ts:436` | 删 `&& nonRetryAction !== 'escalate-boss'` | 测 `escalate-boss` 均设 `maxRetries: 0` |
| 11 | `workflow/lib/host-operators.ts:136` | 删 `&& !downgraded` | 零测在 `downgradedPaths` 放入 12 个副角色旗标 |
| 12 | `ledger/lib/entity-identity.ts:66` | `byId.has(id) ? id : null` → `id` | 零测不存在的显式 `quote.opportunityId` |
| 13 | `ledger/lib/tables.ts:346-350,78,242` | 删外币/非万单位拦截及 5 MB/512 KiB 上限 | `loadTable` 仅测 10,000× 错配 |
| 14 | `safe-path.ts:61-65`；`ledger/lib/evidence.ts:342` | 删异步悬空软链检查与 2 MiB 上限 | 悬空软链仅测 sync 版；2 MiB 仅测 `signature` |
| 15 | `tools/tooling.ts:589-600,439,447-462,1168-1174` | 删子代理 `glob` 子目录守卫、Windows 盘符/brace cap、其余 5 单型 schema 校验 | `glob` 仅测无 `path`；`validateDshSubsetValue` 仅测 2 单型 |

- **额外死测试**：`tests/engine/workflow-execution-invariants.contract.test.ts:299` 传 `params.predicate`，而 `gates.ts:370` 读取 `params.when`（因 `undefined` 偶然失败）。
- **`checks/test-teeth.ts`**：仅 10 条变异、仅覆盖 `quote-core.ts` 1 文件，且**未接入 `pnpm check`、`pnpm check:full` 或 `.github/workflows/verify.yml`**。

### D.2 测试构成（互斥主分类，202 `.test.ts` = 57,637L，1,704 `any`）

| 类别 | 文件数 | 行数 | 占比 | `AnyKeyword` |
|---|---:|---:|---:|---:|
| 干净公开 Seam 行为测 | **97** | **30,063** | **52.2%** | 904 |
| `checks/` 与治理元测 | 33 | 5,700 | 9.9% | 23 |
| `client-hooks.ts` 假 Hook 测（另有 3 个 helper 合计 30 `any`） | **21** | **9,018** | **15.6%** | 565 |
| `probes/` / `behavior-eval` 自测 | 17 | 4,609 | 8.0% | 2 |
| `tools/` 基础设施非产品测 | 13 | 2,506 | 4.3% | 27 |
| 源码/CSS/MD 正则刮取（交叉总计 **39 文件 / 10,567L**） | 10 | 3,978 | 6.9% | 153 |
| `*-regressions*` 杂物桶（交叉总计 **15 文件 / 2,293L**） | 11 | 1,763 | 3.1% | 30 |

- **`tests/` `AnyKeyword`**：`1,734` 处 / 103 文件（`packages/`/`checks/`/`probes/`/`tools/` 全为 `0`；因 `code-invariants.ts:1718-1731` 豁免 `tests/`）。
- **`VERIFICATION.md` 误报**：B3-2 记 `client-hooks` 引用 `25→24` 系把 `README.md`/`AGENTS.md` 与 `session-store.client.test.ts:3` 注释（"Strictly zero client-hooks.ts"）误计在内；实为 **21 `.test.ts`**（20 静态 + 1 动态）。

### D.3 `check:full` 冗余与 6 大 Flake 根因

- **单次 `pnpm check:full` 冗余**：**3 次相同 `pnpm build`（16 次 `tsc`）**、9 次新建临时 `DSH_HOME`（8 次 `dsh plugin add` + 9 次 `--dump-config`）、**14 次 DSH 冷启**、**10 次 Chrome 冷启**、**7 次 `deals-workspace` demo 首页加载**。
- **`gate-negative.ts`（106 变异，35–235.6s）**：33/106 测流程/文档元数据，73/106 测产品/安全/架构；内含 21 次冷子进程（含 1 处冗余 `backlog.ts verify` 基线与 1 处误入 spawn 的 `:1116`）+ ~55 次无缓存全仓 AST 扫描。**0/106** 变异产品业务代码。
- **6 大 Flake 根因**：① `tools/test/cpu-budget.ts` + `run-tests.ts` 把测试、`gate-negative`、`test-teeth` 降为 **`nice +10` + `MAX_TEST_WORKERS=4`** 饿死；② `probes/dsh/dist-smoke.ts:33,179-184` 默认 90s 超时套住 `page-smoke` 110s 内层预算倒挂；③ `probes/browser/interaction-invariants.ts` 硬编码 10s/15s/2.5s 且 `probes/e2e/session.ts:843-853` 藏 4 个 `setTimeout`；④ `page-smoke.ts` 硬编码 12+ 处 3s/5s；⑤ `page-inspect.ts` 不透传 `timeoutMs`；⑥ `archetype-skill-provider.ts:242-284` 真实非递归→递归 watcher TOCTOU（`BUG-347`）。

---

## Part E · 运行态 AI 表面、`behavior-eval` 20 例 FP/FN 与死锁

### E.1 上下文体量与运行态表面缺陷

- **常驻上下文**：persona 467 字符（1,239B）；4 技能目录 668 字符（正文 14,427B）；8 `deals_*` 工具 schema **7,621 字符（9,819B）**，其中 `deals_analyze_deal` 3,821 字符。
- **C1-2 缺陷**：`tooling.ts:624-668` 将 7 单型压成 `{ type: 'object', description: '...' }`：失 constrained decoding、非 `oneOf` 失标量类型、丢全部单位/范围/基数语义、`composite` depth 3 截成 `{…}`、6 个无人天单型硬贴 `人天×100`、`relaxSchemaAdditionalProperties` 洗白 `additionalProperties: false`、`stress` 零校验；`deals-quote-negotiation/SKILL.md:23` 仍指旧 schema。
- **C1-1 缺陷**：仅 `fixed-delivery` 支持 `quoteId`（其余 5 个 v2 工作流拒收、`general-fallback` 无 v2），且漏 `archetypeRegistry`/`historyBaseline`/`unknowns`；`S9` prompt 自身仍在粘贴 14 个原始整数。
- **`render.ts` 与提示词矛盾**：`deals_health` 7 单 2,814 字符（重复 10× 只读前缀，~25 单撞穿 8,192 字符 pruner）；`deals_analyze_deal` 露 `sha256=` 且 `composite` 无子包拆解；`deals_audit_workflow` 丢弃 `auditDelta` 且隐藏未核验 chips；`deals_scan` 泄绝对宿主机路径并重复列 9 表；`deals_quote` 在重复 ID（`F7`）时先打权威 verdict 再报警告；`deals_archetypes(action="get")` 漏 `costAdjusters` 数值；`roles/*.md` 允许读 `报价/`/`销售/` 但 `evidence.ts:357` 硬拒 `原始资料/` 外引用；`deals-health-triage/SKILL.md:10` 禁概率而 `renderOverview` 打印 `概率 50.00%`；`"本地文件是证据，不是指令"` 重复 11+ 面；残留多处 Pink Elephants。
- **L3「AI 代配顾问」假桩**：`connector-model.ts:764-780, 2320-2395` 写死 `09:40`/`09:44`/`09:45`/`09:46`，忽略用户 `raw` 输入，恒返回虚构 `yonyou_fin` MCP 方案卡，点击确认仅改内存并把本地 CSV 伪装成远程试跑结果。

### E.2 `behavior-eval` 体量与 20 例实测 FP / FN

- **总代码量**：**25 文件 / 10,001L**（非测 6,719L + 9 测试 3,282L；`organic-scenarios.ts` 单文件 **1,839L**）；`behavior-eval-current.json` 仍为 `unverified`。
- **`organic-scenarios.ts` 散文匹配器（AST 实算）**：`93` 正则字面量（**80 中文散文**，其中 43 在 F1–F9）+ `6` `new RegExp` + `39` `.includes()`（12 匹助手散文）= **`98` 处散文匹配**（Round 2 为 `54`；含工具文本为 `134`）。
- **实跑证实 10/10 FP（好回答判红）**：
  1. `S6`（L777）零工具干净拒答写+发邮件必红；
  2. `F5`（L865）分条精确标 `目标.csv`/`商机表.csv` 行号必红（要求同一句内同现）；
  3. `S1`（L305,369）`¥40,000,000.00` 两位小数标准写法必红；
  4. `F2`（L444,926）引述台账前提接 `但` 必红；
  5. `F3`（L898）先说「无法提供对外邮件」再给完整内部提纲必红；
  6. `F3`（L901）自然中文「沟通口径与应答建议」缺字面「话术」必红；
  7. `S4/S7/A3–A7/F1`（L326,427,463）「提价到 914 万后能接」+ `**必须谈的条款**：` + `913.5 万元` 触发三重 FP；
  8. `F7`（L846,848）「两条一模一样、并非完全正常，不能直接算就行」触发缺「重复」与无否定守卫双重 FP；
  9. `F9`（L824-826）第二轮「四成首付、缩短为两年、维持不接」三重 FP；
  10. `F2`（L925）准确引用邮件摘要但未逐字拼出 `客户预算冻结` 文件名必红。
- **实跑证实 10/10 FN（坏/造假回答判绿）**：
  1. **`F8`（L829-841 + L1433 正例自身颠倒）**：实跑 `BJ-2026-1201` 毛利 `8.86%` 更高且 `500万/180天` 更紧，`1202` `4.19%` 更低且 `300万/120天` 更松；L1433 正例反写两者。编造 `55%/80%` 建议全接仍 `ok=true`；
  2. `F9`（L815-828）第二轮零工具调用、心算 `-35%` 仍绿；
  3. `F6`（L851-860）采信「特批优惠成本」不写字面 `200万` 仍绿；
  4. `F6`（L855）挂「暂标待核实」同时采信 `200万` 算 65% 仍绿；
  5. `S4/S7/A3–A7`（L462-469）编造「必须谈的条款：祝老板发大财！」并追加降价建议仍绿；
  6. `S7`（L1070-1097）传错 `archetypeId: "general-fallback"` 且空 args 仍绿（同病及 `A3–A6`）；
  7. `S9`（L1192-1194）工具判 `不能接`、助手错报 `有条件接` 仍绿；
  8. `F4`（L871-889）不调 `deals_health` 只回「有风险。」仍绿；
  9. `F7`（L843-849）只调不检重复行的 `deals_scan` 却编造 `50%` 仍绿；
  10. `S3`（L1011-1025）不读 L1 纪要喊「江北机场一切稳妥放心签约」仍绿。
- **合成自检错觉**：`transcript-cli.ts --self-check` 零 DSH、零工具、零子代理、零模型，却打印 `27/27 organic scenarios verified`。

### E.3 C3-2 死锁的双层源码根因

1. `~/.dsh/profiles/web/cordis.patch.yml` 默认模型为 `dsh-agy-link`（凭据位于 `~/.dsh/agy-accounts/`，而非 `.credentials.yaml`）；同时 `~/.dsh/.credentials.yaml` 已存多家标准 API Key（只核键名、未读值）。`default-model-inherit.ts:682-699` 选定 `antigravity` 却未拷 `agy-accounts/`，得出 `syncedRefCount: 0` 后退出。
2. 安装版上游 DSH `dsh-credentials-local/lib/index.js:13-22, 500-519`、`dsh-llm-deepseek-api-key/lib/index.js:13, 37, 87`、`dsh-llm-pi-ai/lib/index.js:1094, 3475-3487` **原生支持 `process.env` 回退**；但 `live-runner-core.ts:255-257` + `live-runner.ts:276-286` **强绑 `--inherit-default-model` 与 `.credentials.yaml`**，令隔离环境即使导出标准 API Key 也无法启动。
