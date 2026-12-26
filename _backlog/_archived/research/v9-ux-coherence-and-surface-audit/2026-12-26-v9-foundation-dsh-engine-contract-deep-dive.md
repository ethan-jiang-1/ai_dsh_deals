---
topic: v9-ux-coherence-and-surface-audit
intent: 实码核查 DSH 0.3.0-rc.4 运行时能力边界、引擎双套规则传导链与既有 33-slot/契约/E2E 影响面，给出有充分工程依据的 V9 目标信息架构与逐页规格
---

# V9 地基深潜：DSH 运行时能力边界、双套规则传导链与契约影响矩阵

> 日期：2026-12-26 ｜ 关联主走查：[2026-12-26-v9-ux-coherence-and-surface-audit.md](2026-12-26-v9-ux-coherence-and-surface-audit.md) ｜ 校验基线：`@deepseek-ai/dsh@0.3.0-rc.4` + `packages/dsh-deals-butler/src/` + 实机 `390×844` 补测

本文档在 promote 成 issue 前，把 **DSH 宿主能做什么 / 不能做什么**、**底层引擎为什么会出现矛盾状态与重复依据**、**动每一项会撞上哪些既有契约/33-slot/E2E** 三块硬事实全部核实落盘，并据此锁定 V9 目标信息架构与逐页交互规格。

---

## 一、DSH `0.3.0-rc.4` 运行时真实能力与边界台账

以下结论均直接核对自本机安装的 `@deepseek-ai/dsh@0.3.0-rc.4` 对应包源码与类型声明（`node_modules/@deepseek-ai/`）：

| 表面 / 问题 | DSH 真实机制（核实依据） | 能做 / 不能做 | V9 正确解法 |
|---|---|---|---|
| **右栏 `伴读台` 打开先落在 `开始` 引导页、Tab 无限堆积** | `dsh-client-ui-sidebar-right`：`defaultSeed()` 在多条目时默认打开 `guide`；宿主自己的 `GuideBody` 在点击卡片时调用 `tab.actions.openTab(kind, { replaceTab: true }); tab.actions.close()`。我们插件 [cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts) 的 `伴读台` 按钮先调了 `sr.toggleExpanded()`，且 `DealsCompanionGuide` 没有用 `tab.actions` 传 `replaceTab`。此外 `sidebar.right.pane.tab` body 完整拥有自身 `height: 100%` 垂直 flex 容器（已核实 `dsh-client-ui-sidebar-right/lib/types/client/contract/slots.d.ts`），**无需新增任何官方槽位即可在右栏靠下端做「语境伴随区 + 吸底行动舱」**。 | **能完全修复（无需改上游，保持 33-slot）** | 折叠态点 `伴读台` 直接调用 `sr.openTab(DOSSIER_TAB_KIND)` 跳过 `开始` 页；若用户主动打开 `开始` 页，点卡片时传 `{ replaceTab: true }` 原地替换并关闭引导页；并在每个右栏 Tab 内采用 `flex: 1` 主体 + 靠下语境区 + `flex: 0 0 auto` 吸底行动舱（带轻量线性图标与简洁文字），消灭底部死白与按钮滚出视口。 |
| **右栏 `原始资料库` 暴露 `AGENTS.md` / `README.md` 与本机路径** | `dsh-client-ui-sidebar-files`：`FilesBody` 固定以会话 `cwd`（即 `deals-workspace/`）为 `tree.root`；`navigation.params?.path` 只触发 `reveal()` 滚动定位，**不能**把根目录重设为 `生意管家/`。 | **上游不支持改根**；但既有测试 **0 条** 断言 `'files'` 必须打开工作区根。 | 将 `原始资料库` 跳转改向插件自有只读业务资料清单（仅展示 `生意管家/` 下已读的 18 份经营表与纪要，不露 `AGENTS.md` / `README.md` / 本机绝对路径）；仅在用户主动需要看底层原表行时提供原文预览。 |
| **空白会话 Hero 标题「探索未至之境 预览版」** | `dsh-client-ui-conversation`：`HeroShell` 渲染 `headline ?? t('hero.headline')` 与 `previewBadge`（仅当 `headline === undefined` 时显示）。`conversation.hero.*` 官方槽位只有 `workspace`、`frame`、`brand.mark`、`agentPreset`、`options`，**无 `conversation.hero.headline` 槽位**。 | **上游缺口（无官方覆盖槽位）** | 诚实记为上游边界，绝不做脆弱 DOM 文本篡改或 CSS 硬遮；专注把其下方的脉搏条、Hero 3 卡、`快捷` 菜单全面对齐 V8 语言体系。 |
| **切到 `决策研判` 时底部输入框仍在、漂移横幅被裁半截** | `dsh-client-ui-conversation`：`ConversationRoot` 将 `composerSeat` 常驻于 `viewArea` 下方（方便在研判画布里随时发话）。 | **输入框常驻是宿主结构**；漂移横幅半截是我们的滚动/内边距 CSS 问题。 | 保留宿主 `composerSeat` 布局，给 `.dbt-desk-root` 与漂移横幅补足底部安全间距（`padding-bottom` / `overflow` 约束），确保任何视口高度不裁半截。 |
| **左栏 `默认工作区` 与右上 `本单账本`** | `默认工作区` 来自 `dsh-client-ui-conversation` / `workspace` 默认目录初始化（`default-workspace`）。右上宿主会话面板的 `本单账本` 是 `conversation.session.panel.section`（33 个常驻官方 slot 之一）。 | **不能盲删 slot**（删则破坏 33-slot 守恒）。 | 保留 `conversation.session.panel.section` 注册，将其内容瘦身为「关联会话 + 1 键打开右栏台账 / 回首页」，拿掉与右栏 `本单台账` 重复的 4 格 KPI 与旧「回到本周三问对应卡片」文案。 |
| **右栏默认宽度 640px 挤压左侧 Hero** | `dsh-client-ui-layout`：`computeColumns(viewport, sidebar, rightbar, ...)` 支持用户拖拽，默认最小 `300px`、最大受 `RIGHTBAR_MAX_RATIO` 约束。 | 左侧 Hero 变 2+1 错位列是 `minmax(...)` 断点未顾及「双栏同时展开」窄主区宽度。 | 右栏内沙盒与台账按 `@container` / 窄列单排紧凑排版，保证主按钮可见；左侧 Hero 卡片使用自适应网格避免 2+1 孤儿卡片。 |
| **`390×844` 窄屏补测结果** | 实机 `390×844` 复测：首页与单子抽屉 **0 横向溢出**；但 **配置中心 4 个主 Tab 右侧 `生意模型与口径`、`高级与 AI 代配` 被横向裁出容器**（即便处于激活态），深色工作室顶栏折行拥挤，首页 `formatDateTime` 在中文界面输出美式 `12/26/2026, 3:37:40 PM` 且末尾多出孤立 `·`。 | **全部可由插件 CSS 与 locale 修复** | 配置中心主 Tab 改为 `overflow-x: auto` + 激活项 `scrollIntoView` 或窄屏 2×2 网格折行；顶栏紧凑单列堆叠；`formatDateTime` 按中英文切换本地化格式。 |

---

## 二、底层规则双事实源、数据守恒与隐性引擎 Bug 解剖

> 文件路径核正：原计划排查的 `archetypes.ts` 实为 [blueprint-loader.ts](../../../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts)、[archetype-override-store.ts](../../../../packages/dsh-deals-butler/src/engine/archetype-override-store.ts)、[archetype-registry.ts](../../../../packages/dsh-deals-butler/src/engine/archetype-registry.ts) 与 [declarative-eval.ts](../../../../packages/dsh-deals-butler/src/engine/declarative-eval.ts)。

### 2.1 `规则.json` vs `定制叠加/archetypes/` 完整参数归属表

| 存储载体 | 覆盖参数 | 与另一套重叠吗？ | 当前是否有写盘路由 |
|---|---|---|---|
| `<dataDir>/规则.json`（[rules.ts](../../../../packages/dsh-deals-butler/src/engine/rules.ts)、[rules-core.ts](../../../../packages/dsh-deals-butler/src/engine/rules-core.ts)） | • `stageProbabilitiesBps`（8 阶段概率）<br>• `highConfidenceMinBps`（默认 `6000`）<br>• `risk.*` 5 项（停滞 21 天、信号窗 90 天、承诺泡沫 14 天、虚增 1500 bps、风险门槛 3）<br>• `quote.historyDeviationThresholdBps` (`1500`)、`quote.minHistoricalSamples` (`2`)<br>• 旧版 `quote.*` 5 项（`floorMarginBps`、`targetMarginBps`、`maxStandardWarrantyYears`、`minAdvanceRatioBps`、`fundingDaysAlert`） | 仅 **`01-fixed-delivery` 的 5 项 `quote.*`** 与 `定制叠加/` 重叠；其余 **9 类全局参数仅存在于 `规则.json`**。 | **无**（UI 仅提供预览 + 下载 JSON）。 |
| `<dataDir>/定制叠加/archetypes/<slug>/*.override.json`（[archetype-override-store.ts](../../../../packages/dsh-deals-butler/src/engine/archetype-override-store.ts)） | • `economics.override.json`：7 类单型各自的闭集 `thresholds` + `costAdjusters[]`<br>• `experience.override.json`：`disabledClauses[]` + `customClauses[]`<br>• `workflows.override.json`：`attach[]`、`detach[]`、`workflowOverrides[wfId]`（严禁放宽 `invariant` 锁） | 与 `规则.json` 合并优先级为：`随包 Layer 0` → `规则.json` → **`Layer 1 定制叠加/`（胜出）** → `Layer 2 伴生扩展`。 | **有**（owner-only 同源防 CSRF `POST /deals-butler/archetype-override` 与 `/reset`，64 KiB 限流、符号链接拦截、原子写入与每类最多 10 版 `.history/` 回滚）。 |

**关键结论**：因为 `highConfidenceMinBps`、`stageProbabilitiesBps`、`risk.*` 与历史偏差参数目前**只存在于 `规则.json`**，Tab 3 不能一刀切删光 `规则.json` 能力，而应**默认折叠进「高级口径导出（规则.json）」`<details>` 区**，让老板在主视图只面对一套**百分数单位、一键保存即时生效**的规则编辑面。

### 2.2 全出口传导核验 & 本轮新揪出的 5 个真实底层 Bug

| 出口 | 是否吃 `Layer 1 定制叠加/` | 核验结论 / 隐性 Bug |
|---|---|---|
| `snapshot.quotes` / `deals_quote` | **是** | `home.ts` → `quote.ts` 走同一 `loadArchetypeBlueprints()` 合并路径。 |
| `snapshot.dealBoard` | **是**（异步刷新） | POST 返回 `{ archetypes, ledgerSignature }` 后，客户端先 patch `archetypes` 再异步 `forceRefresh('/deals-butler/snapshot')` 更新 `dealBoard` / `quotes` / `effectiveRules`。 |
| `QuoteSandboxPanel` / `deals_analyze_deal` | **是** | 4 处挂载点与 `deals_analyze_deal` 均读合并后 `effectiveRules.quote` / `fixedBp.thresholds`。 |
| `snapshot.overview` | 不适用（只管签约目标/概率） | **Bug #1（来源提示遮蔽）**：`LineageCardView`（[customization-view.ts](../../../../packages/dsh-deals-butler/src/client/customization-view.ts#L19)）与 `DataDrawer` 取 `overview.rulesSource ?? health.rulesSource ?? quotes.rulesSource`，因此覆盖 `quotes.rulesSource` 里真实的 `规则.json + archetypes/01-fixed-delivery`。 |
| `deals_audit_workflow` | **条件性 Bypass！** | **Bug #2（覆盖漏传）**：`workflow-gate-core.ts` 与 `workflow-runner.ts` 调用 `evaluateDealWithBlueprint(..., { respectInputThresholds: true, blueprintById })` 时**未传 `explicitThresholdKeys`**，当输入单据自带 `floorMarginBps`（如示例单或模型显式传入）时，`resolveThreshold()` 会让输入值压过 Layer 1 `定制叠加/`。 |
| Tab 3 卡片徽章 & 恢复默认按钮 | **假定制 Bug！** | **Bug #3**：演示目录 `规则.json` 写了与默认完全相同的 5 个 `quote.*` 值（`1200/1800/2/3000/120`），而 [blueprint-loader.ts](../../../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts#L753) 未比较 `v !== defaultThresholds[k]` 就无条件置 `origin = 'company-config'` 并把 5 个键塞入 `overriddenKeys`！结果顶部 `overlayStatus` 为 `none`（`随包默认`），卡片 `01` 却标 `已定制` 并放出点完清不掉的 `恢复出厂默认` 按钮。 |
| `deal.evidences`（单子抽屉 & 原文抽屉） | — | **Bug #4（重复依据根因）**：[deal-board.ts](../../../../packages/dsh-deals-butler/src/engine/deal-board.ts#L599) 的 `dedupeEvidences()` 用 `excerpt` 作为去重键，而 5 个上游生产者对同一行 `商机表.csv` 投影了不同列子集，导致每单留存 **4–5 条重复表格行**，把 `报价单.csv` 与 `历史项目.csv` 挤出 `.slice(0, 4)`。正确修法在引擎单源去重：对 `kind === 'table'` 按 `${kind}\0${file}\0${sheet ?? ''}\0${locator}` 去重并保留列最宽条目（`decorateEvidenceIds()` 在其后执行，ID 保持有效）。 |
| `DealBriefDrawer` 文案与卡片 | — | **Bug #5（4 处缺陷）**：① `friendlySourceLabel` 先判 `file.includes('合同')` 再判 `kind === 'document'`，把会议纪要错标 `已签合同表`；② 缺 `kind === 'snapshot'` 分支导致露出 `快照/2026-12-10.json` 与 `opportunities.OPP-1101`；③ 无报价在谈单连推两次 `drawerFactStatus`（双卡同题同文）；④ `v8.inlineAskCutDays` 写死 `如果人天压到 1000 天呢？`，实际点击逻辑动态算 `Math.floor(basePd * 5 / 6)`。 |

### 2.3 V1 总览口径 vs V8 眼前生意盘精确数学守恒桥（`deals-workspace/生意管家/`）

两套数字回答的是**不同维度与时间范围**，严禁混为一谈，必须用清楚的业务标签桥接：

1. **维度 A · 本季签约目标达成（2026Q4 切片，V1 `overview.ts`）**：
   - `本季目标 4,000万` − `本季新签 1,150万`（`HT-2026-041` 800万 + `HT-2026-047` 350万） − `高置信在途 2,000万`（`OPP-1101` 1,200万 + `OPP-1104` 600万 + `OPP-1107` 200万） = **`本季签约缺口 850万`**（`dealBoard.cashSummary.quarterGapCents` 已有此字段）。
2. **维度 B · 全盘推进中商机（跨全部季度，V8 `deal-board.ts`）**：
   - `在谈 3,300万`（高置信 2,000万 + 本季已摸底低置信 `OPP-1102` 900万 + `OPP-1105` 400万） + `探索 1,000万`（双未知 `OPP-1106` 300万 + 跨季 2027Q1 `OPP-1103` 700万） = **`4,300万`**。
3. **维度 C · 在手已签合同回款（跨全部季度，V8 `deal-board.ts`）**：
   - `在手合同 1,670万`（本季新签 1,150万 + 前期 Q3 `HT-2026-039` 520万） = `已入账 340万` + **`已排期应收 490万`**（本季未回 315万含逾期 75万 + 2027Q1 `HT-2026-047` 175万） + **`未排期 840万`**（`HT-2026-039` 520万 + `HT-2026-041` 320万）。

**UX 铁律**：在会话页 Hero 与 `决策研判` 中，把 `850万` 明确标作 **`本季签约缺口`**，与首页的 **`已排期应收 490万`** 并排区分，老板一眼就明白一个是「今年还差多少新合同」，一个是「已签合同待收回多少现金」。

---

## 三、既有契约、33-Slot 守恒与 E2E 影响矩阵

| # | V9 候选改动 | 受影响测试 / 探针 | 触及既有决定 / 契约吗？ | 33-slot / `deals.patch.yml` |
|---|---|---|---|---|
| 1 | Tab 3 基点输入框 (`1200`) → 百分数 (`12`)，提交转回整数 bps | `archetype-studio.client.test.ts`、`wave2-studio-lineage-drawer.client.test.ts`、`page-smoke.ts`、`runner.ts` | **否**（协议/磁盘仍保持整数 bps） | 否 / 否 |
| 2 | Tab 3 下半部旧 V1 `规则.json` 收折进 `<details>` | DOM 保留 `rules-json-preview` → `v2-page-e2e.ts` / `config-hub.client.test.ts` / `hunt-client-fixes.client.test.ts` 全兼容 | **若折叠：否**；若删除则违背 `ARCHITECTURE.md:161` 需拍板并更新 `CONTRACT-TEST-MAP.md` 指纹 | 否 / 否 |
| 3 | Tab 4 移除默认写死假「用友财务」提案 + 收敛 IT 4 舱诊断 | `connector-intake-and-config-bay.client.test.ts`、`wave2-configbay-and-command.client.test.ts`、`v2-page-e2e.ts`、`connector-live-e2e.ts`、`runner.ts` | **部分取代** `2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md`（需用户拍板） | 否 / 否 |
| 4 | 统一 4 入口名「资料与规程」+ 动态返回文案 + 去 Settings 日志口吻 | `config-hub.client.test.ts`、`workbench-polish.client.test.ts`（EN/ZH 键集合 100% 一致） | 对齐 V6.1 与 V7.2 命名漂移；若改 `ARCHITECTURE.md` 需刷指纹 | 否 / 否 |
| 5 | Tab 1 禁用卡片补明文原因标签 + 去页脚重复 AI 按钮 | 禁用态保留 → 守住 `BUG-108/370` fail-closed（绝不假装已连接）；去重复按钮 **0 测试受损** | **否** | 否 / 否 |
| 6 | 单子抽屉内原地切换 `← 返回单子详情` 原文视图（替代双抽屉硬叠） | `deal-desk.client.test.ts`、`wave2-v8-modal-and-board.client.test.ts`、`page-smoke.ts`、`v2-page-e2e.ts`、`runner.ts`（`US-V8-02`） | **取代 V8.2 Note 层叠约束**（`z-index` 双抽屉），需用户明确拍板 | 否 / 否 |
| 7 | `伴读台` 跳过 `开始` 直达 `本单台账`；`原始资料库` 改向 `生意管家/` 18 份业务文件；精简会话面板 `本单账本` | 保留全部 slot 注册、仅瘦身内容 → `executive-cockpit-seams.client.test.ts` 兼容；`原始资料库` 重定向 **0 测试受损** | **不删 slot → 33-slot 守恒**；若改 `OPERATIONS.md` 需刷指纹 | **否（保持 33）** / 否 |
| 8 | 会话 Hero / `⚡` / `决策研判` 全面对齐 V8 + 显示层剥离 `#YYYY-MM-DD#N` + `Pipeline 虚高` 人话化 | 内部路由键保留 `HT-2026-047#2026-12-15#2` 不动 → **0 路由测试受损**；`850万` 改清晰标签 `本季签约缺口` | 延续 V8.2 Note 主张 | 否 / 否 |
| 9 | 修 `friendlySourceLabel`、`snapshot` 标签、双卡重复、`deal-board.ts` 表行去重、`inlineAskCutDays` 动态计算 | **0 既有测试受损** | **否（纯缺陷修复）** | 否 / 否 |

*注：全部 9 项均 **零改动 `packages/dsh-deals-butler/presets/deals.patch.yml`**；如修复过程中减少显式 `any`，须同步刷新 `checks/rules/code-invariants-ratchet.json`。*

---

## 四、V9 目标信息架构与逐页交互规格（对应 HTML 原型底站）

配套单文件离线可交互底站见 [prototype/v9-coherence-prototype.html](prototype/v9-coherence-prototype.html)。

1. **统一命名与「单锚点左栏导航 + 全站零重复门」空间契约（Pass #3/#4 定稿）**：
   - **唯一全局导航锚（左侧栏）**：全站仅 3 个一级去处，全部由左侧栏唯一承载——上半部高频日常（`+ 新会话` / `眼前生意` / `对话记录`，移除与 `+ 新会话` 撞功能的 `⚡` 闪电小钮），下半部后台管理（`资料与规程` 紧挨原生 `设置`，零新增 `sidebar.panellist` 槽位，维持 33-slot 守恒）。高手可用无视觉负担的 `⌘K` 快速跳转；仅在 `<=720px` 移动端侧栏隐藏时展示 3 格底部轻导航条。
   - **全站删尽 6 处重复跨页门**：首页顶栏仅留静默只读状态（删除右上重复 `资料与规程`）；「资料与规程」采用与全站统一的浅色顶栏（桌面端删除黑色 `← 返回眼前生意` 栏，删除 Tab 1 底部重复的 `进入高级控制台 →`）；单子抽屉展示只读 `本类底线 12%`（不再跳转配置中心）；会话顶栏胶囊改为纯本单上下文（点击开本单档案，删除 `↗ 回首页` 与空的 `关联会话 (0)`）；`伴读台` 开关全站唯一放在会话顶栏右上角（紧邻右栏滑出口，输入框右下回归纯粹 `发送`）；右栏底部彻底删除跨页导航轨。
   - **为什么不把主导航放到右下角**：DSH `0.3.0-rc.4` 的 `RightbarRoot` 仅在会话页展开时存在（并非一直有）；若用 `shell.overlay` 做全屏右下角悬浮导航，既会与首页右侧金额/抽屉/会话发送与右栏行动舱直接碰撞，又因 DSH 原生左栏不可去除而造成「左上/左下会话 vs 右下主导航」的对角线分裂。
2. **Surface A · 单层沉浸式单子抽屉（零双抽屉硬叠）**：
   - 修正 `北岸医院` 等无报价单的重复事实卡与 `合同沟通.md` 误标；引擎单源去重后每行表只显示 1 条最宽摘录；统一金额格式；`催款核对提纲` 按钮改为 `复制催款提纲`；`如果人天压到 X 天呢？` 动态匹配当前报价人天。
   - 点击 `看完整原文 →` 在**同一个抽屉内**平滑切至二级原文视图（顶栏 `← 返回单子详情`），不再叠出第二层 430px 抽屉把桌面切成 4 栏碎片。
3. **Surface B · 统一「资料与规程」全幅工作区（移动端 0 裁切）**：
   - Tab 1「常用资料接入」：未安装插件按钮明示 `暂未安装连接器`（保留 fail-closed 不可假连），移除页脚重复的 `让 AI 帮我接 →`。
   - Tab 2「已读账本与来源」：中文 `已读取` 状态 + 合并展示 `规则.json + 定制叠加`。
   - Tab 3「生意模型与规矩」：**百分数输入（`12` / `18` / `30`）** → 真实 `parsePercentInputToBps` 转整数基点并 0ms 联动重算标杆单毛利；修正 `01` 假 `已定制` 冲突；**零影子 ID 显性化人机通用唯一编码**——直接透出仓库原生 `code` + `id` + `slug`（`01` / `fixed-delivery` / `01-fixed-delivery` 一键复制）、真实阈值键名（`floorMarginBps` / `floorNetMarginBps`）、原生点分必谈条款编码（`fixed.payment` / `fixed.warranty` 等 26 条，点即复制）与关联审单流程编码（`fixed-delivery-sow-audit` 等），并在单子抽屉（`01 · 定制交付`）、右栏 `本单台账`（`01-fixed-delivery` + 条款 ID）与搜索框全链路同码贯通；未来正式 V9 落地时同步在 `deals_archetypes` / `deals_analyze_deal` 入参兼容 `code`/`slug`/`id` 归一化并在 `render.ts` 稳定回显，做到人与 Agent 说同一套编码、零影子契约；旧 V1 `规则.json` 导出默认收折进 `<details>`。
   - Tab 4「高级与 AI 代配」：默认干净空态（不再未问先摆假「用友财务」待确认卡），提供显式 `看一个「用友财务」接入示例` 按钮；高级控制台保留真实服务接入面，红队自检收折为「IT 只读安全诊断」。
   - `390×844` 窄屏：4 个主 Tab 改 2×2 网格折行或等宽可见，彻底消灭激活 Tab 右侧被裁切。
4. **Surface C & D · 与 V8 对齐的会话页 & 三套合一的右边 VIEW**：
   - 新会话 Hero 脉搏条明确区分 **`本季签约缺口 ¥850万`** 与 **`已排期应收 ¥490万`**；卡片剔除 `#2026-12-15#2` 复合键与 `Pipeline 虚高`；`快捷` 弹层按视口安全方向展开（`top >= 8px` 永不裁切）。
   - 点 `伴读台` **直达 `本单台账`**（跳过照镜子 `开始` 页），固定 3 枚清晰标签：`本单台账 | 报价试算 | 业务资料`；`业务资料` 仅列 `生意管家/` 20 份经营文件（8 张经营表 + 10 份沟通纪要 + `规则.json` + 1 份历史快照，零 `AGENTS.md` / `README.md`）；原宿主会话面板瘦身为轻量 `关联会话`（消除「本单账本 vs 本单台账」双胞胎）。
   - **右栏靠下端纯本单行动舱（零新增 slot，保持 33-slot 守恒，零跨页全局导航）**：
     1. **下中段语境伴随区**（填补短内容页的死白）：`本单台账` 底部放「顺手可问管家」图标胶囊；`报价试算` 底部放「一键试算常见方案」；`业务资料` 停靠原地「文件速览」只读预览卡（`.rb-peek-tray`）。
     2. **吸底行动舱（`flex: 0 0 auto`）**：只承载**当前这一单的收尾动作**（绝不跳离当前对话）——`本单台账` 常驻「`8.86% · 低于底线` + `进沙盒试算`」；`报价试算` 常驻「实时 BigInt 毛利/判定 + `重置` + `填入草稿`」；`业务资料` 常驻「选中文件名 + `引用到对话`」；底层单行 `只读伴读 · 账本 2026-12-26 ｜ 不改原表`。
   - 活跃会话顶栏胶囊改为「点击即看本单档案」（不再承担回首页导航），`决策研判` 底部漂移提示完整展示不被 `composerSeat` 截半截；输入区 `常用问法 ▾` 弹层锚定整块 `.composer-box` 顶部，绝不遮盖输入框。
