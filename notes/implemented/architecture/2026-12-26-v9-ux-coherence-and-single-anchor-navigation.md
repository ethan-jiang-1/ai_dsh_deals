# Agent Note: V9 跨页体验收口、单锚点导航与人机通用唯一编码

Status: implemented

## Problem

在 [V8.2 眼前生意盘](2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) 收口首页体验后，逐页走查隔离实机发现离开首页后的 5 类跨页体验割裂与困惑，以及 4 处底层引擎/展示契约裂口：

1. **多门导航与命名撕裂**：首页顶栏、左下角底栏、会话顶栏胶囊与设置弹窗同时暴露多个跳转回首页或「资料与规程」的重复入口，且同一面板在三处分别叫「资料与配置」「业务规程工作室」「资料与配置中心」；配置页深色顶栏与浅色画布冲突。
2. **双层叠抽屉与单子抽屉噪点**：V8.2 单子抽屉点击查看原文时会叠出第二个 430px 抽屉；表格证据重复展示、原始分号串未结构化、有争议的缺失条件错标亮绿、卡片出现重复的「眼下卡点与风险」块。
3. **规则双轨口径与后台空态噪点**：Tab 3 暴露 `1200`/`1800` 原始基点与展开的旧 `规则.json` 编辑器；Tab 4 默认塞入虚构的用友审批卡并直接摊开 6 条红队自检；同时底层存在 `01-fixed-delivery` 未覆盖项被误标 `company-config`、`workflow-gate-core` 跳过 Layer 1 叠加、以及 `LineageCardView` 遮蔽 `定制叠加/` 来源的问题。
4. **会话与右栏重影、泄露技术文件**：会话 Hero 与右栏仍残留 `本周三问` / `Pipeline 虚高` / `#2026-12-15#2` 复合后缀；切到 `决策研判` 时右栏仍展开导致同单内容双屏重影；点 `伴读台` 先落镜面 `开始` 页；原生 `files` 标签暴露工作区根 `AGENTS.md`/`README.md`。
5. **维护与 Agent 共用编码不可见**：老板与维护者无法在界面上直接看到 7 类生意与 26 条条款的唯一编码，也无法直接口头报 `01` 或复制 `01-fixed-delivery` / `fixed.warranty` 给 Agent 调用工具。

## Decision

在**零改 `presets/deals.patch.yml`**、**严格守住 33 个静态官方 slot 与 `sidebar.panellist === 1`** 的边界下，分三波完成引擎收口、单层抽屉/配置收口与单锚点导航：

1. **引擎与工具零影子契约修复（Wave A）**：
   - [policy/loader.ts](../../../packages/dsh-deals-butler/src/engine/policy/loader.ts)（原 `blueprint-loader.ts`，Wave 3 收口）：仅在实测阈值 `!== defaultThresholds[k]` 时标记 `company-config` 与 `overriddenKeys`。
   - [deal-board.ts](../../../packages/dsh-deals-butler/src/engine/deal-board.ts) 与 [home.ts](../../../packages/dsh-deals-butler/src/engine/home.ts)：表格证据按 `(kind, file, sheet, locator)` 去重并优先保留 `verified` 与最宽摘录，同时将 `crossBrief.priorityAlerts` 的表行 `evidenceIds` 对齐至规范去重 ID。
   - [workflow/contract.ts](../../../packages/dsh-deals-butler/src/engine/workflow/contract.ts)（原 `workflow-gate-core.ts`，Wave 3 收口；重复入口 `workflow/index.ts` 已于 2026-12-29 Wave 1A 移除）与 [workflow/runner.ts](../../../packages/dsh-deals-butler/src/engine/workflow/runner.ts)（原 `workflow-runner.ts`，Wave 3 收口）：宿主算子仅对调用方显式覆写的阈值键启用 `respectInputThresholds`，确保 Layer 1 `定制叠加/` 在未显式传参时生效。
   - [policy/index.ts](../../../packages/dsh-deals-butler/src/engine/policy/index.ts)（原 `declarative-eval.ts`，Wave 3 收口）、[tooling.ts](../../../packages/dsh-deals-butler/src/tools/tooling.ts) 与 [render.ts](../../../packages/dsh-deals-butler/src/tools/render.ts)：以现有 `code`/`id`/`slug`（如 `01` / `fixed-delivery` / `01-fixed-delivery`）与条款键（如 `fixed.warranty`）为唯一人机通用编码，新增零影子 `resolveArchetypeIdAlias()` 归一化入参并在工具输出稳定回显。
   - [snapshot-summary.ts](../../../packages/dsh-deals-butler/src/client/snapshot-summary.ts)：新增 `resolveDisplayRulesSource()`，优先呈现 `定制叠加/` 生效来源，消除 `LineageCardView` 遮蔽。
2. **单层抽屉与统一浅色「资料与规程」（Wave B）**：
   - **单层抽屉原地看原文**：[deal-brief-drawer.ts](../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts) 点击「看完整原文 →」原地切换为内嵌二级视图（`v8-drawer-original-view` + `← 返回单子详情`），彻底替代双层叠抽屉；修复表格分号串为键值标签、降级有争议条款为琥珀态、去重「眼下卡点与风险」并显性展示 `01 · 固定交付`。
   - **统一名称「资料与规程」与浅色顶栏**：[config-hub-view.ts](../../../packages/dsh-deals-butler/src/client/config-hub-view.ts) 使用主题一致浅色顶栏，且仅当从会话跳入（`previousPanelId === null`）时显示 `← 返回当前对话`；Tab 1 突出「本机资料文件夹」主卡并弱化未装办公软件；Tab 3 改为直观百分比 `%` 输入（经 `parsePercentInputToBps` 解析）、显性展示分类/参数/条款/流程唯一编码并折叠旧 `规则.json` 到 `<details data-testid="legacy-rules-details">`；Tab 4 改为干净空态 + 显式「展开用友财务只读演练示例」opt-in 按钮，并折叠 6 条红队自检到 `<details data-testid="bay-redteam-details">`。
3. **单锚点导航、决策研判去重影与纯行动右栏 + 插件自管 `业务资料`（Wave C）**：
   - **单锚点导航**：桌面端以左侧栏作为唯一全局导航（独立壳首页顶栏隐藏重复 `v8-open-studio-btn`，会话顶栏胶囊去 `↗ 回首页`、点击直开右栏 `本单台账`，会话面板瘦身为「关联会话」）；`<= 720px` 窄屏提供底部轻量导航条（`deals-mobile-bottom-nav`）。
   - **首页三层聚焦**：[deal-board-view.ts](../../../packages/dsh-deals-butler/src/client/deal-board-view.ts) 顶部升级为「今日先盯 3 件事」行动卡、钱包卡突出「含逾期」与「距本季目标差」、江北卡片明确「商机 / 首版报价」双金额、`HomeActivityBar` 隐藏 0 计数并消除「待拍板」术语碰撞。
   - **决策研判去重影**：[cockpit-seams.ts](../../../packages/dsh-deals-butler/src/client/cockpit-seams.ts) 导出纯 BigInt `buildQuoteDecisionBrief()`，[session-desk-view.ts](../../../packages/dsh-deals-butler/src/client/session-desk-view.ts) 挂载时自动收起已展开右栏，并渲染严守会计守恒的「利润拆解桥」与「三条达线谈判路径对比」。
   - **右栏直达 + 插件自管只读 `业务资料`（零新增静态 slot）**：[cockpit-dock.ts](../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts) 中 `伴读台` 收起态直开 `deals-dossier`；`DealsDossierTab` 内置 `本单台账 | 业务资料 (N)` 分段子视图（不增加第 34 个官方 slot），统一大额万元/小额元读数、条款底线基准、唯一编码与底部纯行动栏；`业务资料` 仅枚举 `collectSnapshotSources(snapshot)` 中的 `生意管家/` 业务文件，原地速览并一键「引用到对话」，绝不暴露工作区 `AGENTS.md`/`README.md`。
4. **与既有决定的关系（supersession check）**：
   - 部分取代 [V8.2 眼前生意盘](2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) 的双层抽屉层叠方式（改为单层抽屉内嵌原文）、[V7.2 双模式联审与规程工作室](2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md) 的深色孤岛顶栏与 bps 整数输入框（改为主题一致浅色顶栏与 `%` 输入）、[V6.1 全幅资料与配置中心](2026-12-21-v6-1-fullwidth-workspace-config-hub.md) 的首页重复入口与命名（统一为「资料与规程」并收口至左栏单锚点）、以及 [连接器配置舱](2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md) 的 Tab 4 预置演示卡（改为干净空态 + opt-in 示例按钮）。四篇旧 Note 其余边界与安全决定继续生效。

## Alternatives considered

**在右下角增加常驻悬浮全局导航条。** 与 DSH 既有左侧栏形成双套全局导航，且在会话态会遮挡输入发送区与右栏伴读台；拒绝，改为桌面左栏单锚点 + 右栏底部纯本单行动栏 + 窄屏底部导航。

**新增第 34 个静态官方 slot 注册独立的右栏 `deals-business-files` 标签页。** 会突破 33 静态官方 slot 契约并拉长右栏顶栏标签拥挤度；拒绝，改为 `DealsDossierTab` 内 `本单台账 | 业务资料 (N)` 分段子视图，零增 slot 且彻底隔离工作区根目录技术文档。

**另建一套独立的数字规则编码表（如 `R-001`）映射到现有 `archetypes/`。** 制造第二事实源与影子编码同步负担；拒绝，直接显性化已有磁盘/工具/引擎共用的 `01-fixed-delivery`、`fixed.warranty`、阈值键与流程 ID。

## Consequences

- **正向收益**：全站消除多门导航与同单重影；老板从首页 3 层焦点 → 单层抽屉看原文 → 会话 `决策研判` 利润拆解桥/三路径对比 → 右栏 `本单台账`/`业务资料` 链路连贯；人、磁盘目录与 Agent 工具共享同一套显性唯一编码。
- **代价与约束**：
  - 后续向 `DealsDossierTab`、`DealsSessionDeskView` 或 `ConfigHubView` 增改 UI 必须守住 33 静态官方 slot、`sidebar.panellist === 1`、EN 零中文（含 `formatMoney` vs `formatWanFromCents` 分流）与 `BOSS_BANNED_JARGON` / `WORKFLOW_BOSS_BANNED_JARGON`。
  - 静态规则校验与浏览器探针已覆盖全部 4 项交互契约变更；真实远端 LLM 多轮会话（无外部模型凭据，[behavior-eval-current.json](../../../docs/verification/behavior-eval-current.json) 为 `unverified`）、真实企业数据与真人长期可用性反馈仍为未验证边界。
