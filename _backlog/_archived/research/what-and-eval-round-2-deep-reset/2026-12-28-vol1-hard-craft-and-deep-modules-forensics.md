---
topic: what-and-eval-round-2-deep-reset
intent: 卷一：POST-0a2eb43 硬功夫与深模块源码级取证——10 入口 363 导出槽分类、2 个死门面、policy 三分身、26 个平铺巨石、196 个 *Like 影子接口与领域类型病
---

# 卷一：硬功夫与深模块源码级取证（`0a2eb43` 工作树）

> 快照基准：`HEAD = 0a2eb43`（2026-12-28）。审计范围：`packages/dsh-deals-butler/src/` = **118 个 `.ts` 文件 / 63,073 行**。
> - Wave 3–4「深模块」（`engine/policy/`、`engine/workflow/`、`engine/ledger/`、`client/session-store/`）：**40 文件 / 10,778 行（17.1%）**。
> - 未触及平铺 `src/`：**78 文件 / 52,295 行（82.9%）**——含 **31 个 >600L**、**26 个 >800L**、**15 个 >1,000L** 文件（最大 3,945L）。

---

## 一、核心结构诊断：`module-boundaries.ts` 反向诱导出宽桶与死门面

Waves 3–4 对 17.1% 源码主要完成了「目录搬迁 + 具名 re-export 宽桶包装」，同时 [module-boundaries.ts](../../../../checks/rules/module-boundaries.ts) 形成了两道反向激励：
- Rule 9（`deep-module-tests-through-entrypoints`）禁止测试直接 import `*/lib/**`，但作者未把白盒测试改写为窄领域接口行为测，而是把 **64 / 63 / 68 个内部符号**全部 re-export 到 `index.ts`；
- Rule 10（`ai-first-file-length-budget`）的 800L 上限**仅作用于 `*/lib/**`**，豁免了全部 26 个平铺巨石；
- 缺少**入口导出宽度上限**与**死门面检查**，导致 Wave 4 两个旗舰门面零生产调用却全绿合入。

---

## 二、Wave 3–4 四大「深模块」10 入口导出面全量取证（363 个导出槽）

| 入口文件 | 行数 | 总导出（值 / 类型 / 别名） | 生产/工具直引 | 仅测试/检查直引 | **零直引**（其中死值） | 判定 |
|---|---:|---:|---:|---:|---:|---|
| [engine/policy/index.ts](../../../../packages/dsh-deals-butler/src/engine/policy/index.ts) | 76 | **64**（31 / 33 / 0） | 39 | 0（1 动态） | **25**（4 值） | 宽桶，泄露通用工具与内部常量 |
| `engine/policy/loader.ts` | 24 | **12**（7 / 5 / 0） | 8 | 1 | **3**（0 值） | 解环拆出，泄露 FS/软链原语 |
| `engine/policy/store.ts` | 40 | **14**（8 / 6 / 0） | **1**（`mutateCompanyOverlay`） | 1 | **12**（6 值） | 8 行浅包装 + 12 个无人使用重导出 |
| [engine/workflow/index.ts](../../../../packages/dsh-deals-butler/src/engine/workflow/index.ts) | 90 | **63**（35 / 28 / 2） | **11**（9 值 + 2 型） | **12** | **40**（15 死值） | 典型宽桶 + 严重测试泄露 |
| `engine/workflow/contract.ts` | 225 | **23**（7 / 16 / 0） | 4（1 值 + 3 型） | 1 | **18**（6 死值） | 被 `workflow/index.ts` 原样再导出 |
| `engine/workflow/runner.ts` | 48 | **28**（14 / 14 / 1） | 8 | **8** | **12**（2 死值） | 泄露测试替身与 prompt 内部件 |
| [engine/ledger/index.ts](../../../../packages/dsh-deals-butler/src/engine/ledger/index.ts) | 83 | **68**（39 / 29 / 0） | 27 | 3 | **38**（16 值含死门面） | 宽桶 + **死旗舰门面** |
| `engine/ledger/contract.ts` | 55 | **41**（23 / 18 / 0） | 6（3 值 + 3 型） | 0 | **35**（20 值） | 三重导出（`contract→io→index`） |
| `engine/ledger/io.ts` | 48 | **34**（23 / 11 / 0） | 9（8 值 + 1 型） | 0 | **25**（15 值） | 解环拆出，74% 符号无人经此引入 |
| [client/session-store/index.ts](../../../../packages/dsh-deals-butler/src/client/session-store/index.ts) | 100 | **16**（6 / 10 / 0） | 9 | 2 | **5**（1 值：`createEvidenceLoader`） | 表面最窄，但**证据切片零生产调用** + 双写镜像 |

### 2.1 `src/engine/policy/`（9 文件 / 2,772L）与三分身分裂

- **真正领域公开 API（约 11 个值）**：`resolveEffectivePolicy`、`applyEffectivePolicyToInput`、`evaluateDealWithPolicy`、`evaluateDealWithBlueprint`、`runMoqStressSweep`、`extractBlueprintOverlay`、`isBlueprintCustomized`、`buildArchetypeOverrideFiles`、`loadArchetypeBlueprints`、`buildArchetypeProjection`、`mutateCompanyOverlay`。
- **泄露的内部件/通用工具**：`isPlainRecord`（被 14 个外部文件当通用 JS 工具引入）、`sanitizeShortLabel`（5 处）、`assertValidEvaluationResult`、`normalizeCanonicalDealInput`、`resolveArchetypeIdAlias`、各类 `*_THRESHOLD_KEYS` / `ALLOWED_OVERRIDE_FILES` / `validate*` 与 `loader.ts` 中的 `hasSymlinkSegmentSync` / `resolveSafeOverlayDirSync` / `resolveLayer0ArchetypesDir`（仅测）。
- **死导出/冗余**：`CODE_TO_ARCHETYPE_ID`（外部 0 引用）；`evaluatePredicate` 与 `KERNEL_ALERT_DEFAULTS` 经 `policy/index.ts` 重导出，但外部实际仍直引 `deal-economics-core.ts`；`policy/store.ts` 重导出 `loader.ts` 12 符号中 **11 个无人使用**。
- **为什么 `archetype-override-store.ts`（1,102L）和 `archetype-registry.ts`（981L）仍在 `policy/` 外平铺**：`policy/` 只在外围做了调用包装，**留下 3 处所有权分裂与 6 组逐字重复**：
  1. 原型污染黑名单 **3×**：`FORBIDDEN_KEYS`（`archetype-override-store.ts:47`）、`FORBIDDEN_RECORD_KEYS`（`archetype-registry.ts:127`）、`FORBIDDEN_DICT_KEYS`（`policy/lib/blueprint-merge.ts:75`）。
  2. 递归树清洗 **3×**：`hasForbiddenDeepKey`（`:107`）、`sanitizeOverrideTree`（`:175`）、`sanitizePlainValue`（`:93`）。
  3. 安全 ID 正则 `/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/` **3×**：`SAFE_ID_RE`（`:48`）、`SAFE_BUNDLE_ID_RE`（`:105`）、`SAFE_WF_ID_RE`（`:76`）。
  4. `VALID_STAGES` + `VALID_EXECUTORS` **2×**：`archetype-registry.ts:112-125` vs `policy/lib/blueprint-fs.ts:39-51`。
  5. 覆盖文件白名单 **3×**：`OVERRIDE_FILENAMES`、`ALLOWED_L2_FILES`、`ALLOWED_OVERRIDE_FILES`。
  6. FS 约束与数组 helper **2×**：`OVERLAY_DIR_NAME`/`OVERLAY_REL_DIR`、`asTrimmedStrings` ≡ `asStringArray`、`readContainedRegularFile` ≈ `readSafeContainedFileSync`。

### 2.2 `src/engine/workflow/`（16 文件 / 4,597L）

- **真正公开 API（约 7–8 个值）**：`validateMultiRoleWorkflowSpec`、`applyWorkflowOverride`、`buildWorkflowSummaryProjection`、`dryRunMultiRoleWorkflow`、`runWorkflow`、`createDshSubagentRunnerPort`、`ChildRolePolicyStore`、`buildWorkflowAuditMeta`。
- **泄露与死导出**：`workflow/index.ts` 有 **12 个仅测导出**（`assertDshSubsetObjectSchema`、`computeWorkflowWaves`、`evaluateEntryGate`/`ExitGate`、`runHostDeterministicOperator`、`hasBlockingEconomicUnknowns` 等）+ **15 个零外部引用死值**（`ENTRY_FAIL_ACTIONS`、`HOST_OPERATORS`、`SUBAGENT_PERMITTED_TOOLS`、`buildStepInputSlice`、`deriveDealMetrics`、`partitionWaveSteps`、`preflightWorkflowExecution` 等）；`workflow/runner.ts` 另含 5 个仅测 + 2 个死值；且存在 **3 组双名别名**（`validateWorkflow`/`validateMultiRoleWorkflowSpec`、`dryRunWorkflow`/`dryRunMultiRoleWorkflow`、`runWorkflow`/`runMultiRoleWorkflow`），生产与测试混用两套名字。

### 2.3 `src/engine/ledger/`（10 文件 / 2,673L）——死旗舰门面 #1

- **实锤**：`loadWorkspaceLedger()`（`engine/ledger/lib/workspace-loader.ts`，108L，`ledger/index.ts:80` 导出，被 `src/engine/AGENTS.md` 誉为统一门面）在**全仓 0 调用**（生产 0、工具 0、测试 0）。
- `overview.ts`、`health.ts`、`deal-board.ts`、`quote.ts`、`scan.ts` 仍各自拼装 `loadContext` + `loadHybridIntakeConfig` + `loadL1Sources` + `latestSnapshotBefore` + `summarize*Records`；`ledger/index.ts` 68 导出中有 **38 个零直引**（16 值），`contract.ts`（41 槽）被三重重复导出。

### 2.4 `src/client/session-store/`（5 文件 / 736L）——死旗舰门面 #2

- **实锤**：`store.loadEvidence()` / `store.getEvidence()`（`session-store/lib/session-slices.ts:158-228`，70L）在**生产 0 调用**（仅被 `session-store.client.test.ts` 自测）。真实证据视图 `deal-brief-drawer.ts:57,317` 与 `session-desk-view.ts:35,320` 仍绕过 store 直引 `client/evidence-load.ts`（还留有闭包陈旧 bug `setReloadTick(reloadTick + 1)` at `evidence-load.ts:49`）。
- `session-store/index.ts:24` 重导出的 `createEvidenceLoader` **0 人经此引入**；`createSessionStoreHook` 仅 1 处调用，另有 **6 处拷贝粘贴同样的 12 行 `useSyncExternalStore` + `useState/useEffect` 垫片**（`cockpit-dock.ts:287-299`、`session-desk-view.ts:322-335`、`client/index.ts:1946-1968` ×2、`config-hub-view.ts:37-60` ×2）。
- **内部双写镜像**：`SessionStoreState`（`session-store/lib/types.ts:90-109`）同时维护顶层 `pendingSeedPrompts` / `pendingSeedDraftIds` / `rightbarSubView` / `snapshotError` / `lastLoadedAt` 与 `sessions[sid].*`，因 `session-fusion.ts:427` 仍读顶层镜像字段。

---

## 三、未触及 82.9% 源码的 6 条核心架构故障线

### 故障线 1：磁盘重复解析雪崩（`home.ts` + `host/index.ts`）
因 `loadWorkspaceLedger()` 未接线，单次 `buildHomeSnapshot()`（`home.ts:471-571`）导致：
- `opportunities` 读表+解析+汇总 **3×**（`overview`/`health`/`deal-board`）；
- `contracts` 读表+解析 **3×**、汇总 **2×**；
- `receivables` / `targets` / `history` / `loadL1Sources` 全目录扫描 / `latestSnapshotBefore` / `loadArchetypeBlueprints` 各跑 **2×**；
- `rules.json` 读取 **5×**；`loadHybridIntakeConfig` 读取 **4–7×**；
- 更糟：`host/index.ts:617-633` 的 `GET /deals-butler/evidence` 在**每次点击证据时无条件全量调用 `buildHomeSnapshot()`**，即使 `scope=session`（已有 O(1) 内存 Map）也照算全盘。

### 故障线 2：平铺巨石文件（>800L）与巨函数（43 个函数 ≥180L）
Top 未收编巨石：`client/styles.ts` **3,945L**（1,281 规则 / 802 `.dbt-*` 类，含 **61 个无人引用死类** + **132 个重复选择器**）、`client/locales.ts` **3,022L**（含无分支差异重复 `formatCentsSimple` 与存在语义分叉的 `formatBpsRate`：EN `15%` vs ZH `1500 bps`）、`engine/deal-economics-core.ts` **2,787L**、`client/connector-model.ts` **2,455L**（内含 **1,401L 单函数 `createConnectorOverlayStore`** = 独立于 `session-store/` 的第二个 30 字段大 Store）、`client/cockpit-dock.ts` **2,083L**（`registerCompanionTabs` 958L）、`client/index.ts` **2,031L**（1,762L 工厂闭包）、`tools/tooling.ts` **1,718L**（`registerTools` 987L）、`engine/deal-board.ts` **1,513L**（`buildDealBoard` 1,003L）、`client/session-desk-view.ts` **1,405L**、`client/session-fusion.ts` **1,289L**、`client/archetype-hub-view.ts` **1,263L**、`client/deal-brief-drawer.ts` **1,050L**、`tools/render.ts` **929L**、`host/index.ts` **869L**。

### 故障线 3：缺少规范线型契约导致 **196 个 `*Like` 影子接口**
`engine/home.ts` 未导出规范 `HomeSnapshot` 类型，迫使 `home.ts`（11 个）、`cockpit-dock.ts`（9 个）、`session-desk-view.ts`（8 个）、`toolview.ts`（6 个）、`deal-brief-drawer.ts`（4 个）、`tools/render.ts`（12 个）各自手抄松散继承 `UnknownRecord` 的 `*Like` 接口，并写出脆弱逐字段适配器 `normalizeHealthForBoard()`。另 `quote-core.ts`（1,133L）与 `deal-economics-core.ts`（2,787L）逐字重复 5 组谓词/调整项/叠加类型与两套条款应用器。

### 故障线 4：28 文件单型散弹修改（Shotgun Surgery）
新增或调整一类生意形态仍须横跨 `engine/`、`tools/`、`client/` 修改 **28 个文件**（`deal-economics-core.ts` 100 处命中、`effective-policy.ts` 46、`deal-canvas-view.ts` 46、`deal-slice.ts` 32、`tooling.ts` 28、`locales.ts` 24 等）。

### 故障线 5：双源 i18n 漂移（Wave 4 叠新未删旧）
Wave 4 在旧中文字段旁**叠加**了 `*Code` / `StructuredMessage`，并未退役引擎中文串：
- `health.ts`：**143 行中文**与 46 个 `structuredMessage()` 并存；`quote.ts`：**109 行中文** vs 11 个；`overview.ts`：**74 行中文** vs 4 个；
- `home.ts`（42 行中文，仍按 `change.field === '金额'`、`q.verdict === '不能接'` 分支）、`deal-board.ts`（62）、`quote-core.ts`（61）、`deal-economics-core.ts`（64——与其第 11 行注释 `"Strictly ZERO UI prose, ZERO Chinese UI sentences"` 直接打架！）、`archetype-override-store.ts`（91）、`archetype-registry.ts`（48）、`tools/render.ts`（134）、`tools/tooling.ts`（121）均 **0 次使用 `structuredMessage()`**；
- `src/client/` 除 `locales.ts`（3,022L）外仍余 **211 行中文字面量**（`connector-model.ts` 88、`cockpit-seams.ts` 56、`handoff-prompts.ts` 21 等）。

### 故障线 6：客户端可变状态 99% 仍在 `session-store/` 之外
`src/client/` 全域统计：**`111` `useState` / `0` `useReducer` / `74` `useRef` / `72` `useEffect` / `3` 模块级 `let`**——其中 **110/111 `useState` 与全部 74 `useRef` 在 `session-store/` 之外**（`index.ts` 18+12、`cockpit-dock.ts` 12+6、`archetype-hub-view.ts` 10+5、`deal-board-view.ts` 10、`deal-brief-drawer.ts` 8+14 等）；`rulesDraft` 在 `index.ts:1143` 与 `connector-model.ts:586` 双写；焦点/锚点分散在 5 处。

---

## 四、类型级与领域建模硬功夫审计

### 4.1 原始类型痴迷（Primitive Obsession）
63,073 行生产代码中，**只有 `ConfinedPath` 1 个品牌类型**（且在 `archetype-override-store.ts:191` 还被 `as ConfinedPath` 强转）；**零品牌类型**保护 `Cents`、`Bps`、`PersonDaysHundredths`、`OpportunityId`、`ContractId`、`QuoteId`、`SessionId`、`SnapshotVersion`、`EvidenceId`、`IsoDate`、`QuarterCode`、`ArchetypeSlug`。`money.ts:10` `ParseResult` 与 `quote.ts:68` `ParseValueResult` 仍非判别联合；`host/index.ts:592` 仍复制 `/^ev_[0-9a-f]{20}$/` 正则而非复用 `ledger/index.ts` 常量。

### 4.2 状态机 vs 布尔汤（`0 useReducer`）
1. **`WorkflowAuditRunResult`**（`workflow/lib/runner-loop.ts:56-87`）：25 字段扁平袋，混装 8 值 `status` + **3 个独立布尔**（`ok` / `escalated` / `humanApprovalNeeded`）+ 8 个可选字段——允许构造 `{ ok: true, status: 'blocked', humanApprovalNeeded: true, error: '...' }` 等非法态。
2. **`ConnectorOverlayState`**（`connector-model.ts:192-222,432-525,570-604`）：新增 `runtimeState` 判别联合后仍保留 **5 个冗余扁平镜像**（`rpcStatus`/`rpcError`/`remoteRevision`/`connectorsServiceLive`/`canEnableConnectorsBundle`）靠 90 行胶水同步。
3. **弹窗栈**（`dialog-focus-trap.ts:47`）：无归属模块级可变数组 `modalStack`，靠 `outerDrawerOpen?: boolean` 与 `setTimeout(..., 0)` 抢焦点。
4. **抽屉/面板/右栏路由**：分散 6 个独立 owner，零统一导航 reducer。
5. **报价沙盒与规程工作室**：`sandbox-view.ts:276-330` 用 `JSON.stringify(quote?.inputs)` 与 4 `useState` + 3 `useRef` + 2 `useEffect` 同步状态；`archetype-hub-view.ts:300-340` 在 `useEffect` 命令式重置 7 个并行 `useState`。
