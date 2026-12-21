---
topic: executive-shell-and-workbench-ux
intent: 针对用户截图指出的红框（右侧栏新建终端）与两处绿框（左上新会话按钮、左下更多底栏），结合 DSH 0.3.0-rc.4 实码与老板决策心流，给出四区协同的极致 UI/UX 与原生架构方案
---

# 专属外壳去噪与四区协同老板指挥舱：红框除终端、两处绿框激活与极致 UI/UX 研究

> **2026-12-21 合流定稿**：本研究已与 [连接器接入与混合账本研究](../../../research/connector-data-intake-and-hybrid-ledger/README.md) 完成统一裁决，全部 8 处差异与 5 条预留接缝规格见 [统一界面演进与 5 条预留接缝契约](../../../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md)，正式拆为顺序执行的 [Issue 01](../../settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md) → [Issue 02](../../settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)。
> 发起背景：2026-12-20 用户在隔离 harness 实机暗色截图（`2593×1616`，空白 `deals` 会话 + 右侧栏展开）上圈出 **1 个红框** 与 **2 个绿框**，指出红框对生意管家完全没有意义，要求深度思考两处绿框的高价值利用方式并打造极致 UI/UX，沉淀到 `research/`。
> 承接基线：已归档的 [会话融合研究](../session-management-fusion/README.md) 与 [会话融合架构 Note](../../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md)。
> 本轮版本锚点：运行版 `@deepseek-ai/dsh@0.3.0-rc.4`（安装路径 `/Users/bowhead/.nvm/versions/node/v24.23.0/lib/node_modules/@deepseek-ai/dsh`）。

---

## 一、截图全景诊断：从 3 个圈选区看见整屏的「开发工具外壳感」

2026-12-20 实机暗色截图（空白 `deals` 会话 + 右侧栏展开）暴露的核心问题，不是单个按钮好不好看，而是**老板打开生意管家时，视口四周依然被一套通用 coding harness 的默认外壳包围**——真正为老板做的经营能力被挤在中间一小条三明治里，噪音却占着最贵的视觉黄金位。

### 1.1 用户圈选的三处核心病灶

| 标注 | 屏幕位置与可见内容 | 源码定位 | 为什么是体验硬伤 |
|---|---|---|---|
| **红框（彻底移除）** | 右侧「开始」页 → `>_ 新建终端 ⌄` / `在会话工作区运行命令 ^\`` | `@deepseek-ai/dsh-web-app/cordis.patch.yml` 挂载 `ui-sidebar-terminal` 与 `terminal-controller`；`@deepseek-ai/dsh-client-ui-sidebar-terminal/src/client/index.ts:71-75` 注册 `terminal` guide 入口与 `Ctrl+\`` 快捷键 | 占视口近 **40% 宽度**的右栏停在空洞的指南针页，最醒目的按钮却是一个「运行命令」的终端。老板不会在生意管家敲 bash，且这与 V0.1「只读、不跑命令」的心智**正面冲突**。 |
| **绿框 1（黄金主操作位重构）** | 左上角全屏最高权重按钮 → `⊕ 新会话` | `@deepseek-ai/dsh-client-ui-sidebar/src/client/SidebarRoot.tsx:360-391` 渲染 `sidebar.session.action`；本仓 [session-fusion.ts](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts) 的 `registerSessionActionHoc` 仅用 `div.dbt-new-session-guard` + `onClickCapture` 透明拦截点击 | 全应用视觉权重最高的按钮只说了冰冷的「新会话」，没有表达任何经营意图，也没有暴露老板高频动作（报价压价速算、周检、粘贴微信纪要、暂存便签召回），同时把核心主页 `本周三问` 压在下方。 |
| **绿框 2（常驻信任底栏激活）** | 左下角整列空白底端 → `... 更多` | `@deepseek-ai/dsh-client-ui-settings-account/src/client/AccountMenu.tsx:72-88` 未登录态渲染 `IconEllipsisOutlineMedium` + `更多`；实际承载的是 `@deepseek-ai/dsh-client-ui-settings-general/src/client/SettingsRoot.tsx:226-260` 内的 `settings.launcher` | 整条左侧栏最稳定、跨「首页 / 任意会话」**永不消失**的底栏，此刻只留着一个含义模糊的 `... 更多`。全应用最需要常驻的「账本日期、演示/实时态、只读护盾、L1 滞后、一键重读与规则底线入口」全部缺席。 |

### 1.2 同屏顺带抓出的 4 处连带体验硬伤

1. **致命的信任自相矛盾（最高优先级）**：输入区上方脚注写着 `只读不写回 · 账本 2026-12-20 · 演示数据`，仅仅 **20px 下方**输入框左下角却赫然显示 `工作区内修改 ⌄`。源码核实来源于 `@deepseek-ai/dsh-base/cordis.patch.yml:283-294` 的默认 `permission` 表（`read-only` / `workspace-write` / `danger-full-access`，未设置 `defaultPreset: read-only`），经 `@deepseek-ai/dsh-client-ui-permission-presets/src/client/index.ts:175-182` 挂载到 `conversation.input.permission`。对老板而言，这直接摧毁「只读不改我电脑文件」的信任基石。
2. **中央 Hero 6 层边框「三明治疲劳」**：从上到下依次堆了 ① `deals-workspace ⌄` / `生意管家 ⌄` 选择行 → ② `2026Q4 缺口 850 万 · 危险商机 4 · 破底线报价 1 · 看本周三问 →` 胶囊 → ③ 原生 `<select>` 样式的 `可选：锚定对象` + `/deals-weekly 周检` 按钮 → ④ 3 张带 `...` 截断的告警卡（`...渗透、...`、`...临期...`）→ ⑤ 孤立脚注 → ⑥ 输入框。视觉框套框过密，关键痛点反而被省略号切掉。
3. **Hero 标题带明显开发预览味**：`探索未至之境 预览版` 来自 `@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/EmptyHero.tsx:157-159`，目前无公开 slot 可覆盖（见 §2.2 上游缺口 #2）。
4. **冷启动静默阻碍与多余控件**：
   - 输入框右下角 `请选择模型 ⌄` 禁用发送按钮，但缺少温和的一句话行动指引（去配置模型或登录账号）。
   - 左侧栏出现空的 `默认工作区`，干扰老板视线（来自上游 `ui-workspace` 默认组）。
   - 独立壳已禁用 5 个内置 preset（见 [tools/harness.patch.yml](../../../../tools/harness.patch.yml)），单预设模式下 `生意管家 ⌄` 仍显示可点击下拉箭头（来自 `@deepseek-ai/dsh-client-ui-agent-preset` 固定渲染逻辑）。

---

## 二、DSH `0.3.0-rc.4` 原生能力底座实码盘点

以下每一条结论均对照本仓文件与运行版 `@deepseek-ai/dsh@0.3.0-rc.4` 源码核验，严禁靠记忆猜测 API。

### 2.1 可直接复用的官方能力与约束表

| 关注区域 | DSH 包 / 文件与行号 | 实码确认的机制与约束 | 对设计方案的含义 |
|---|---|---|---|
| **禁用红框终端** | `@deepseek-ai/dsh-web-app/cordis.patch.yml`（`terminal-controller`、`ui-sidebar-terminal`）；全仓依赖检索确认仅 `ui-sidebar-terminal` 与未启用的实验包 `dsh-terminal-panel` 消费 `terminalController` / `webTerminals` | 在 [tools/harness.patch.yml](../../../../tools/harness.patch.yml) 中禁用 `ui-sidebar-terminal` 与 `terminal-controller` **零副作用**，且一并消除 `terminal.new`（`Ctrl+\``）快捷键（`@deepseek-ai/dsh-client-ui-sidebar-terminal/src/client/index.ts:55-70`）与后台 PTY 能力。 | 独立壳可以干净彻底地移除终端；共享 profile 不动，不影响开发者。 |
| **右栏默认页规则** | `@deepseek-ai/dsh-client-ui-sidebar-right/src/client/contract/seed.ts:27-33` | `defaultSeed(tabs)` 按 `tabs.guide().length` 决策：**仅剩 1 个 guide 入口**时自动直开该页；0 个或 ≥2 个时打开 `guide`（「开始」页）。 | 若只移终端且仅留 `files`，右栏将自动直开文件树；若新增 `deals-dossier` 与 `deals-sandbox` 共 3 个入口，则进入定制导览页。 |
| **右栏自定义页签** | `@deepseek-ai/dsh-client-ui-sidebar-right/src/client/tab-registry.ts`；本仓 [toolview.ts](../../../../packages/dsh-deals-butler/src/client/toolview.ts) | `ctx.sidebarRightTabs.register({ id, kind, multiple?, keepMounted?, title, guide? })` + keyed `sidebar.right.pane.tab` / `sidebar.right.pane.tab.title`；`guide` 项支持 `icon`、`order`、`title`、`description`（≤4 项时展示描述）。 | 可原生注册「本单台账 (`deals-dossier`)」「报价试算 (`deals-sandbox`)」并与 `deals-evidence`、`files` 共用 dockkit 分屏/浮窗。 |
| **右栏「开始」页替换** | `@deepseek-ai/dsh-client-ui-sidebar-right/src/client/tabs/guide/GuideBody.tsx:179`；`@deepseek-ai/dsh-client-ui-renderer/src/client/scoped-slots.tsx:1506-1520` | `sidebar.right.tab.guide` 是 `chain` 槽位（可完整接管「开始」页主体），但 **`GuideBody.tsx:179` 调用 `renderSlotChain('sidebar.right.tab.guide', {}, options)` 传入了空对象 `{}`（未传 `sessionId`）**。 | 独立壳（`shellMode === 'standalone'`）全部会话均为 `deals`，可安全接管；共享 profile **不可**盲目接管该 chain，避免劫持非 `deals` 会话。 |
| **右栏默认折叠状态** | `@deepseek-ai/dsh-client-ui-sidebar-right/src/client/stores.ts:144-160` | 新会话右栏默认 `expanded: false` 折叠；用户展开后按 `dsh.sidebar-right.v1.<sessionId>` 持久化在 `localStorage`。 | 空白会话天然不该占 40% 黑洞；截图只是主动展开了右栏后的冷态。 |
| **左上主 CTA（绿框 1）** | `@deepseek-ai/dsh-client-ui-sidebar/src/client/SidebarRoot.tsx:360-391` & `SidebarRoot.module.css:178-183, 359-456` | `sidebar.session.action` 为 `kind: 'hoc'`, `scope: 'root'`, `owner: { wide: boolean }`。`.newSessionRow` 展开态横排 `gap: 6px`，56px 窄轨切为 `flex-direction: column; gap: 4px`。`.railIn` 动画与 Windows 标题栏定位规则依赖直接子元素与 `[data-slot-children="sidebar.session.action"]` 结构。 | 可在 `children` 旁挂接紧凑触发器（或独立壳替换包装），必须兼顾 `wide === true/false` 与 `.railIn` / Windows 标题栏。 |
| **左下底栏（绿框 2）** | `@deepseek-ai/dsh-client-ui-sidebar/src/client/SidebarRoot.tsx:441-449` & `SidebarRoot.module.css:861-885`；官方范例 `@deepseek-ai/dsh-client-ui-cordis/src/client/CordisPanel.tsx:241-249` | `.footArea` 内置 `sidebar.footer.action`（`kind: 'list'`, `scope: 'root'`, `owner: { wide: boolean }`），紧贴 `sidebar.settings` **正上方**。官方 `CordisPanel` 使用 `position: fixed` + `getBoundingClientRect()` 上弹，绕开侧栏 `overflow: hidden` 裁切；56px 窄轨自动居中收敛为图标按钮。 | **无需碰触 `settings.launcher` 或破坏账号登录**，就能在绿框 2 正上方稳稳落入「账本护盾与状态舱」。 |
| **原生 Settings 弹窗与扩展** | `@deepseek-ai/dsh-client-ui-settings-general/src/client/SettingsRoot.tsx:226-260` & `index.ts:280-296` | 提供 `settings.notice`（零高度浮在触发行上方）、`settings.launcher`（`single`）、`settings.section`（`list`，进入原生 824×800 Settings 弹窗一级导航）。 | 新增一级 `settings.section`「生意管家」（`order: -5`），让设置页直达经营配置。 |
| **账号菜单 `... 更多` 依赖链** | `@deepseek-ai/dsh-client-ui-settings-account/src/client/AccountMenu.tsx:72-88` & `index.ts:328-352`；`@deepseek-ai/dsh-client-ui-account-notifications/src/client/index.ts:18`；`@deepseek-ai/dsh-client-ui-settings-models/src/client/index.ts:72-76` | `... 更多` 即 `AccountMenu` 未登录态。**实码核验**：`ui-settings-models` **不依赖** `accountUi`；但 `ui-account-notifications` 注入了 `accountUi`，且禁用 `ui-settings-account` 会同时关闭 DeepSeek OAuth 登录/登出流程。 | 默认**保留** `ui-settings-account` 以保云账号登录；仅在「纯 API Key 私有化 profile」可选方案下成对禁用 `ui-settings-account` + `ui-account-notifications`，回退原生 `⚙ 设置`。 |
| **权限预设与输入栏** | `@deepseek-ai/dsh-base/cordis.patch.yml:283-294`；`@deepseek-ai/dsh-permission-presets/README.md`；`@deepseek-ai/dsh-client-ui-permission-presets/src/client/index.ts:175-182`；`@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/InputBar.tsx:535-550` | `permission` 支持配置 `presets` 与 `defaultPreset: read-only`；`conversation.input.permission` 是 `single` 槽位（可用 `priority` 覆写呈现）；邻侧有 `conversation.input.left`（`list`）、`conversation.input.right`（`list`）、`conversation.hero.options`（`list`）、`conversation.hero.frame`（`hoc`，官方 `ui-brand-official` 在此挂 `PixelWhale`）。 | 独立壳可将底层 `defaultPreset` 锁死 `read-only` 并配合干净的只读护盾徽章，彻底消除与 `只读不写回` 的冲突。 |

### 2.2 当前 DSH 原生能力利用率审计（已用 8 项 vs 高杠杆未充分利用 7 项 vs 实验观察 3 项）

仅「去掉红框终端、激活两个绿框」还远远没有吃透 DSH `0.3.0-rc.4` 已经铺好的底座。对照本仓 `packages/dsh-deals-butler/package.json`、`src/host/index.ts` 与 `tools/harness.patch.yml`，当前技术支撑利用率全景如下：

#### A. 当前已用（8 项 Client inject + Host 核心原语）

- Client `dsh.client.inject` 已接 8 项：`@deepseek-ai/dsh-client-locale`、`@deepseek-ai/dsh-client-ui-layout`、`@deepseek-ai/dsh-client-ui-sidebar`、`@deepseek-ai/dsh-client-ui-workspace`、`@deepseek-ai/dsh-client-ui-tool`、`@deepseek-ai/dsh-client-ui-sidebar-right`、`@deepseek-ai/dsh-client-ui-conversation`、`@deepseek-ai/dsh-client-ui-session-panel`。
- Host 侧已接：`ctx.sessionProjections`（`dealsMatter` 带 `wire.view` 与 `summary: true`）、`webServer.register`（`/deals-butler/snapshot` 与 `/deals-butler/evidence`）、以及 `tools/harness.patch.yml` 中的 `session-query-sqlite`（按需内存 FTS5）。

#### B. 高杠杆未充分利用的 7 项 DSH 原生能力（本方案建议重点吸纳）

| # | DSH 原生包与关键接口 | 替换掉哪块「自造轮子 / 粗糙体验」 | 落地接入方式 |
|---|---|---|---|
| **1** | **原生文件/表格/Office 预览 + 行级导航 + 本机打开**<br>`@deepseek-ai/dsh-client-ui-sidebar-documentpreview` + `@deepseek-ai/dsh-office-kit` + `@deepseek-ai/dsh-client-ui-open-in-app` | 杜绝手写 CSV/Excel/PDF 渲染器。DSH 已内置 FortuneSheet / ExcelJS / SheetJS / PapaParse 只读表格（`.xlsx/.xls/.csv/.tsv` 含工作表、冻结表头、只读公式栏）、PDF.js、Word/PPT 本地转 PDF 与 CodeMirror 6 + Markdown；并自带 2 秒行高亮带与「在 Excel / 访达中打开」。 | 保留 `deals-evidence` 做已核验原文摘录卡，并提供一键调用 `ctx.sidebarRight.openResource(fileAddressFor(sessionId, absPath), { params: { line }, preferNewPane: true, destination: 'sidebar' \| 'float' })`，自动获得原生分屏与本机打开。 |
| **2** | **原生 `/` 与 `@` 输入触发管线 + 命令选择弹窗**<br>`@deepseek-ai/dsh-client-ui-input-trigger`（`ctx.inputTriggers.registerSource`）+ `@deepseek-ai/dsh-client-ui-commands`（`ctx.commandUi` `popupSelect`/`action`）+ `@deepseek-ai/dsh-commands` + `@deepseek-ai/dsh-client-ui-reference` | 彻底取代丑陋的原生 `<select>`「可选：锚定对象」和手写浮层菜单。复用 DSH `MenuSurface` 毛玻璃面板、`↑↓`/`Tab`/`Enter`/`Esc` 键盘模型、分组吸顶标题与输入框 `+` 菜单入口；并天然继承「拖拽历史会话进输入框生成 `@[标题](dsh-session:…)` 跨会话引用」。 | 注册 `@` 业务对象源（报价/商机/合同）与 `/quote`、`/weekly`、`/sandbox` 命令动作（`dsh-client-ui-input-trigger` / `ui-commands` 建议加入 `dsh.client.inject` 或按 `ctx.inject` 可选挂载）。 |
| **3** | **原生客户端资源协议替代手写 `fetch` 与并发缓存**<br>`@deepseek-ai/dsh-client-resources`（`ctx.resources.register` + 全局 `useResource` Hook） | 淘汰 `createSessionFusionStore()` 里手写的 `inflight` 去重、失败重试与多组件手动订阅，杜绝左下护盾舱、Hero、右栏与 Settings 出现数据刷新不同步。 | 将账本快照包装为 `dsh-resource://deals-ledger/current`，所有槽位通过 `useResource<'deals-ledger'>(...)` 共享唯一订阅与 `AbortController` 生命周期，并自动享受 `sidebarRight` tab 级 `pin()` 保活。 |
| **4** | **原生跨平台快捷键与统一右键菜单**<br>`@deepseek-ai/dsh-client-shortcuts`（`ctx.shortcuts`）+ `@deepseek-ai/dsh-client-ui-context-menu`（`ctx.contextMenus`） | 取代零散 `window.addEventListener('keydown')` 与无上下文的会话行。自动进入原生 Settings → 快捷键表（自动区分 macOS/Windows Desktop `⌘` 与 Web `Mod+Alt`，并参与冲突检测）；统一右键菜单无 React 组件依赖。 | 注册 `deals.sandbox`、`deals.weekly`、`deals.ledgerRefresh`；向 `session` 目标注册右键菜单项，右键任意事项会话一键「在右栏打开本单台账 / 报价试算台」。 |
| **5** | **`SessionPanel` 与 `Right Sidebar` 精确分工 + `keepMounted` + `guide.entry`**<br>`@deepseek-ai/dsh-client-ui-session-panel`（`conversation.session.panel.section` + `environment.row`）+ `@deepseek-ai/dsh-client-ui-sidebar-right`（`keepMounted: true` + `sidebar.right.tab.guide.entry`） | 现行 `session-fusion.ts` 已在 `SessionPanel` 注册了 `deals-ledger`，**切忌在右栏重做一份同质简卡**。同时修复「切页签丢试算输入」及「共享 profile 无法定制导览卡片」的问题。 | **`SessionPanel`** 负责零点击轻量速览（宽屏 ≥1068px 自动停靠 348px 槽，右栏展开时自动让位隐藏；可在 `environment.row` 加一行只读账本日期）；**`Right Sidebar`** 负责可 2-pane 分屏/浮窗的深度工作台，`deals-sandbox` 设 `keepMounted: true` 保试算草稿；共享 profile 可用 `sidebar.right.tab.guide.entry` 安全渲染定制入口卡，仅整页去指南针需 `standaloneShell` 接管 `sidebar.right.tab.guide`。**约束诚实标注**：`sidebarRight` 严格按 `sessionId` 挂载，全局 Panel `本周三问` 无 `sessionId` 时右栏收起，点「打开试算台」需先路由进对应 `deals` 会话再调 `openTab('deals-sandbox')`。 |
| **6** | **原生自适应目录选择器**<br>`@deepseek-ai/dsh-host-directory-picker-auto`（`directory.browser` Factory）+ `@deepseek-ai/dsh-config-editor` | 老板在设置页核对或挂载「生意管家/」文件夹时，不再手打路径或看开发者配置说明。 | 在原生 Settings「生意管家」一级页直接渲染 `directory.browser` Factory：本机自动弹 macOS/Windows 原生文件夹选择器，远程/headless 自动回退应用内浏览。 |
| **7** | **原生答案后行动卡**<br>`@deepseek-ai/dsh-action-cards` + `@deepseek-ai/dsh-client-ui-action-cards` | 把诊断文字末尾「建议去试算台复算 935 万」的死文字升级为 `conversation.chat.turnTail` 下的一步直达卡，无需加新工具即可引导老板点一下落地。 | 注册 `deals` 专属卡片 kind，纯视图跳转动作（如「带参数打开右栏试算台」）显式标 `writes: false`，与 `read-only` 会话 100% 兼容且零破坏只读边界。 |

#### C. 实验 / 单槽观察项（暂不纳入 V0.1 稳定主链）

1. **`@deepseek-ai/dsh-client-ui-sidechat`**（实验态）：支持从当前对话节点分叉支线问答并在右栏打开，后续可用于老板「临时问个背景词但不污染主报价讨论」。
2. **`@deepseek-ai/dsh-experimental-client-ui-voice-input`**（实验态）：老板口述语音转草稿，待稳定后再评估接入。
3. **`@deepseek-ai/dsh-session-title`**（单 provider 互斥）：全栈仅允许注册一个标题 provider，若要用经营单号规范化标题，需先与默认 LLM 标题生成器权衡优先级。

#### D. `dsh.client.inject` 升级清单与降级策略

- **必接（已在用，保持不变）**：`dsh-client-locale`、`dsh-client-ui-layout`、`dsh-client-ui-sidebar`、`dsh-client-ui-workspace`、`dsh-client-ui-tool`、`dsh-client-ui-sidebar-right`、`dsh-client-ui-conversation`、`dsh-client-ui-session-panel`。
- **建议新增至 `dsh.client.inject`（强契约联动）**：`dsh-client-resources`、`dsh-client-ui-input-trigger`、`dsh-client-ui-commands`、`dsh-client-ui-context-menu`、`dsh-client-shortcuts`。
- **走 `ctx.inject([...], ...)` 可选挂载（缺席时优雅降级）**：`dsh-client-ui-sidebar-documentpreview`（原生分屏跳转，缺席时退回摘录卡）、`dsh-client-ui-action-cards`（答案后行动卡）、`directory.browser` Factory（缺席时展示只读路径核对说明）。

### 2.3 已确认的 2 处 DSH 上游缺口（绝不做脆弱 DOM hack）

1. **上游缺口 #1：`sidebar.right.tab.guide` chain 派发缺少 `sessionId`**
   - 证据：`@deepseek-ai/dsh-client-ui-sidebar-right/src/client/tabs/guide/GuideBody.tsx:179` 执行 `renderSlotChain('sidebar.right.tab.guide', {}, options)`；`@deepseek-ai/dsh-client-ui-renderer/src/client/scoped-slots.tsx:1506-1520` 将该 `ownerProps` 直接传给 `entry.select(ownerProps)`。
   - 影响：独立壳内全部会话都是 `deals`，可安全接管；共享 profile 下若想只替 `deals` 会话替换右栏「开始」页而不影响 coding 会话，目前无法在 `select()` 内纯函数判定。
2. **上游缺口 #2：`EmptyHero` 主标题文案无公开扩展 slot**
   - 证据：`@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/EmptyHero.tsx:151-159` 仅开放 `conversation.hero.brand.mark`，标题文本 `headline ?? t('hero.headline')` 与 `预览版` 徽章写死在组件内部（与 [架构 Note](../../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md) 第 5 条一致）。
   - 影响：不靠脆弱 CSS/MutationObserver 篡改 DOM，留作上游能力提案（见 §6.2）。

---

## 三、整体产品重构哲学：「四区协同的老板决策指挥舱」

好设计不是给每个框里塞满功能，而是**让屏幕上的每一平方厘米只承担唯一、清晰、不可替代的职责**——各区互相减负、零重复、随用随现。

### 3.1 Before vs After 空间职责全景

```text
【现状 · 开发工具外壳拼装感】
┌────────────────────┬───────────────────────────────────────┬──────────────────────────┐
│ 生意管家           │                                       │ 开始                     │
│ [⊕ 新会话]  ←绿框1 │       探索未至之境 预览版             │                          │
│ 本周三问           │   deals-workspace ⌄  生意管家 ⌄       │          (指南针)        │
│ 工作区             │  ┌─ 2026Q4 缺口850万 · ... ────────┐  │                          │
│  deals-workspace   │  │ 可选：锚定对象 ⌄  [/weekly]      │  │   [ 工作区文件    ⌥⌘P ]  │
│  默认工作区(空)    │  │ [卡1...截断] [卡2...截断] [卡3]  │  │  ┌────────────────────┐  │
│                    │  │ 只读不写回 · 账本2026-12-20      │  │  │ >_ 新建终端 ⌄  ^`  │  │ ←红框
│                    │  │ ┌─ 问钱够不够... ──────────────┐ │  │  └────────────────────┘  │
│                    │  │ │ +  工作区内修改 ⌄  选模型 ⌄  │ │  │                          │
│ ... 更多    ←绿框2 │  │ └──────────────────────────────┘ │  │                          │
└────────────────────┴───────────────────────────────────────┴──────────────────────────┘
   ↑ 黄金位浪费          ↑ 6层堆叠 + 只读vs修改自相矛盾          ↑ 40%宽空洞 + 终端噪音

【目标 · 四区协同老板决策指挥舱 (Executive Decision Cockpit)】
┌────────────────────┬───────────────────────────────────────────┬──────────────────────┐
│ 生意管家        [◧]│                                           │ (空白会话默认收起!   │
│ ┌────────────┬────┐│        deals-workspace · 缺口 850万       │  需要时一键/分屏展开 │
│ │ ⊕ 新议题   │ ⚡ ││  ┌───────────┐ ┌───────────┐ ┌──────────┐ │  为「伴读工作台」)   │
│ └────────────┴────┘│  │   8.86%   │ │  4 红灯   │ │  ¥75万   │ │                      │
│ ▸ 本周三问      (1)│  │ 江北机场  │ │ 岚山港    │ │ 宁海化工 │ │  1. 本单台账         │
│                    │  │ 低于底线  │ │ 高危候选  │ │ 回款逾期 │ │     金额/证据/历史   │
│ 事项会话           │  │ 3.14% 不可接│ │ 竞品渗透  │ │ 含2单临期│ │  2. 报价底线试算台   │
│  Q 江北机场报价    │  └───────────┘ └───────────┘ └──────────┘ │     左侧压价右侧实算 │
│  D 岚山港数字孪生  │  ┌──────────────────────────────────────┐ │  3. 原始资料库       │
│  O Q4周检          │  │ 问钱够不够，或直接粘贴客户压价微信…  │ │     Excel/PDF 原表   │
│                    │  │ +  [🔒只读保护]  [伴读台]  模型 ⌄ ↑  │ │                      │
│ ┌─────────────────┐│  └──────────────────────────────────────┘ │  (彻底零终端、       │
│ │● 演示·12-20 只读││                                           │   支持2栏分屏/浮窗)  │
│ │ 20表已验·12待核 ││  (无冗余脚注，无"工作区内修改"，          │                      │
│ └─────────────────┘│   从6层堆叠瘦身为3层呼吸节奏)             │                      │
│ ⚙ 设置 / 账号入口  │                                           │                      │
└────────────────────┴───────────────────────────────────────────┴──────────────────────┘
```

### 3.2 区域 1 · 左上绿框（`sidebar.session.action`）= 「意图速启舱 · Command Split-Action」

- **职责**：把「通用聊天入口」变成「老板的 1 秒经营动作入口」，并**吸收掉原本挤在中央 Hero 的 `/deals-weekly` 按钮与草稿召回入口**。
- **形态（展开态）**：
  - 左侧主区保持熟悉的一键新建议题体验（`⊕ 新议题` / 悬停显示 `⌘N`，仍严格走 `deals-workspace` 锁定路由，绝不串到空工作区）。
  - 右侧紧凑附挂 `⚡` 速启分体触发器（28–36px 宽，与主按钮视觉一体、圆角匹配宿主 `--dsw-radius-md`）。
- **点击 `⚡` 上弹/右弹 Portal 菜单（严格 4 组，零打字直达）**：
  1. **报价压价速算**：动态带出当前最急破底线报价（如 `BJ-2026-1201 · 江北机场 8.86%`），点击即开锚定会话并把压价核查框架预填草稿（不自动发送）。
  2. **本周三问周检**：直达 `/deals-weekly`（先走 `SmartRouterModal` 查是否已有本周未归档周检会话，避免重复新建）。
  3. **粘贴微信 / 会议纪要即查**：打开空白 `deals` 会话并聚焦输入框，衔接既有的 Paste-to-Anchor BigInt 预演。
  4. **待发便签召回**（条件显示）：仅当 Draft Tray 非空时出现并显示数量角标，一键找回暂存未发的客户报价/问题。
- **56px 窄轨态（`wide === false`）**：沿用 `.collapsed .newSessionRow` 竖排规则，上方为 `36×36` 新议题图标按钮，下方为 `36×36` `⚡` 图标按钮，tooltip 标注动作名与快捷键，不破坏 `.railIn` 动画与 Windows 标题栏。

### 3.3 区域 2 · 左下绿框（`sidebar.footer.action` + `settings.section`）= 「账本护盾与状态舱 · Ambient Trust & Ledger Dock」

- **职责**：成为全应用**唯一且常驻的「信任锚点」**——无论老板正在看「本周三问」首页、深挖某单风险，还是核对报价，视线左下角永远能用 0.5 秒确认：**我现在看的是哪天的账、真数据还是演示数据、是不是绝对只读、有没有滞后**。它同时**替代掉**原本孤悬在中央 Hero 输入框上方的冗余脚注行。
- **触发卡形态（展开态，约 46–52px 双行紧凑卡，纯 `--dsw-alias-*` 令牌）**：
  - 第 1 行：`状态圆点` + **账本主态**（`演示账本 · 12-20` / `实时账本 · 12-20` / `L1 滞后 3天` / `待连账本`）+ 右侧极轻微胶囊 `只读`（锁图标）。
  - 第 2 行：极克制 `tabular-nums` 辅信息（正常态 `20 表已验 · 12 待核实`；缺模型态高亮 `模型待配置 · 点设置`；重读失败态 `刷新失败 · 沿用旧账`）。
- **点击上弹 Portal「账本控制浮层」**（严格复用 `CordisPanel.tsx:241-249` 的 `position: fixed` + `getBoundingClientRect()` 测量几何，避免侧栏 `overflow: hidden` 裁切；`Escape` / 点击外部关闭并归还焦点）：
  - 数据源身份：目录 basename（悬停 title 看完整路径，严守首屏不堆长路径约束）+ 演示/实时显式标签（仅读 Host `demo` 事实）。
  - L0 / L1 新鲜度与就绪度：表数、跳过文件数、L1 最后覆盖日与滞后天数。
  - 生效规则速览：当前 `毛利底线 / 目标毛利 / 高置信门槛` 三个 `tabular-nums` 关键数字。
  - 纯只读快捷动作（零写回）：`↻ 重读账本`、`数据与口径 / 规则与血缘`、`周报节奏`、`打开生意管家设置`、展开「V0.1 只读边界承诺」（只读什么、不碰什么、唯一写入 `快照/`）。
- **原生 Settings 一级页（`settings.section`, `id: 'deals-butler'`, `order: -5`）**：
  - 在原生 824×800 Settings 弹窗里提供「生意管家」一级页签（复用既有 [customization-view.ts](../../../../packages/dsh-deals-butler/src/client/customization-view.ts) 的只读规则预览与增量 `规则.json` 导出、数据目录核对与只读守卫状态），让老板点开设置先看到自己的经营参数，而不是一排工程开关。
  - **预留接缝（Seam #1 & Seam #5，供 Issue 02 纯增量生长）**：左下状态舱数据结构直接按 `LedgerSourceSummary[]` 数组设计（Issue 01 仅 1 项本地目录源，Issue 02 原位扩展为多源列表与 `⚙` / `管理常用资料来源 →`）；Settings 页内预留 `dataSourcesEntrySlot` 入口卡，供 Issue 02 指向独立的第 2 层「常用资料接入」与第 3 层「双视角配置舱」，绝不双头并立。
- **56px 窄轨态**：收缩为单个 `36×36` 盾牌/账本图标按钮，右上角带 6px 状态小点（绿=实时就绪 / 琥珀=演示或滞后 / 红=缺表或失败），悬停 tooltip 显示完整一行摘要，点击仍可弹出控制浮层。

### 3.4 区域 3 · 右侧栏（彻底消灭红框）= 「老板伴读工作台 · Executive Companion Dock」

- **第一步：彻底断舍离**。独立壳 [tools/harness.patch.yml](../../../../tools/harness.patch.yml) 禁用 `ui-sidebar-terminal` 与 `terminal-controller`，同时去掉 `新建终端` 入口与 `Ctrl+\`` 快捷键。空白会话维持原生 `expanded: false` 默认收起——不让一片空黑框偷走老板 40% 的视野。
- **第二步：重构为 3 门专属伴读工作台**（全部走官方 `ctx.sidebarRightTabs.register` + dockkit 原生 2-pane 分屏与浮窗）：
  1. **本单台账（`deals-dossier`）**：自动读取当前会话 `dealsMatter.anchorId`（未锚定时切换为「本周三问速览」），并排展示本单金额、健康度/裁决、红灯明细、可点击原文证据清单、关联逾期回款与同对象历史会话；点任意证据直接原位或分屏切到既有 `deals-evidence` 原文高亮页。
  2. **报价底线试算台（`deals-sandbox`）**：把已经零依赖验证过的 [sandbox-view.ts](../../../../packages/dsh-deals-butler/src/client/sandbox-view.ts)（复用 `quote-core.ts` BigInt 算账内核）原汁原味引入右栏。** killer workflow **：老板在左侧直接粘贴客户微信压价，在右侧拖滑块/改账期与质保年限，0ms 实时看到真实毛利、12% 底线差额与必谈条款，满意后点「**填入左侧对话草稿**」（只预填，绝不自动发送）。
  3. **原始资料库（`files` + `ui-sidebar-documentpreview`）**：保留原生只读文件树和 Excel/PDF/Word/Markdown 预览，供老板亲眼翻查 `生意管家/` 原表与 L1 会议纪要。
- **第三步：独立壳定制右栏「开始」导览页（`sidebar.right.tab.guide`）**：
  - 仅在 `shellMode === 'standalone'` 时注册（规避 §2.2 上游缺口 #1），把空洞的指南针换成「当前议题锚点微卡 + 3 张高质感入口卡」（清晰图标、一句话老板价值、无任何终端/开发术语）。
  - 利用 dockkit 原生水平 2-pane 分屏能力，老板可同时在右栏左半开「报价试算」、右半开「报价原表 Excel」，或者把某份关键合同浮窗拖出对照阅读。
- **预留接缝（Seam #4，供 Issue 02 纯增量生长）**：`deals-evidence` 预留可选 `provenanceHeader` 与隐藏式双 Tab 栏（单 Tab 时不渲染切换栏；Issue 02 启用远端来源头、外部非信任提醒与 `会议原文 ｜ 口径对比` 双页签）；`deals-dossier` 待核实行预留可选 `missingSourceReconnectSlot`（供 Issue 02 接通「重连某源，仅补查本单近 30 天 →」）。

### 3.5 区域 4 · 中央主画布 = 「去噪后的极致聚焦区」

- **彻底消除「工作区内修改」信任裂缝**：
  - 独立壳 `tools/harness.patch.yml` 将 `permission` 的 `defaultPreset` 设为 `read-only`；进一步在 `shellMode === 'standalone'` 时通过 `conversation.input.permission`（`single` slot）渲染静态不可切换的 `🔒 只读保护` 徽章（悬停说明双层默认拒绝守卫 + 唯一写入 `快照/`），**完全不再给老板看「工作区内修改 / 完全权限」这种令人心慌的下拉选项**。
- **Hero 从 6 层堆叠压缩为 3 层呼吸节奏**：
  1. **单行极简脉搏条**：左侧 `deals-workspace` + 核心数字脉搏（`2026Q4 缺口 850万 · 4 高危 · 1 破底线`），右侧仅保留轻量「锚定对象」胶囊触发器与「看本周三问 →」（把 `/deals-weekly` 与暂存便签挪进左上绿框 `⚡` 速启舱，仅在检测到粘贴内容命中对象或已选锚点时才浮现预演条）。
  2. **3 张零截断决策卡**：每张卡先用大号 `tabular-nums` 关键数字锚定视线（如 **`8.86%`** / **`4 红灯`** / **`¥75万`**），配极短 Verdict/状态徽章（`破底线 · 不可接` / `缺口候选` / `回款逾期`），标题 + 痛点严格控制在**完整不出现 `...` 截断**的两行以内；悬停/焦点轻亮边框，点击一键填入完整核查提示词。
  3. **干净输入框**：取消上方冗余的独立脚注行（信息已收编到左下绿框「账本护盾舱」），在输入框工具栏保留 `🔒 只读保护`、右侧轻入口 `伴读台`（展开右栏）与模型选择；若未配置模型（`请选择模型`），给出一句克制不刺眼的引导（点击可直达设置配置模型）。
- **克制的画布质感（`conversation.hero.frame`）**：独立壳可在此提供极低对比度的静态微弱径向底纹或纯净留白，替代喧宾夺主的像素鲸鱼动画，让暗色与浅色模式都呈现高端决策工具的沉静感。
- **预留接缝（Seam #2 & DSH 页面分工，供 Issue 02 纯增量生长）**：`本周三问`（`main` 面板）承接完整 4-KPI + 三问大盘；空白 `deals` 会话 Hero 仅承接单行脉搏 + 3 张大号决策卡（`8.86%` / `900 万` / `75 万`）+ 预留 `inlinePromptSlot`（默认 `null` 不占高，Issue 02 首次同步按需轻问 1 句人话单位确认）+ 输入框。决策卡 props 预留可选 `{ cacheTag?, conflictNote?, reconnectAction? }`；输入框 `+` 菜单固定分段 `[dataSourcesSection?, commandsSection, anchorsSection]`（Issue 01 填后两段，Issue 02 在顶部填入会话级「本次查哪些资料」开关与 `接入更多资料来源 →`）。

---

## 四、深度交互细节、视觉规范与极端状态矩阵

### 4.1 视觉 Craft 与无障碍硬规范

- **100% 跟随宿主主题令牌**：所有容器、文字、边框、语义色只使用 DSH `--dsw-alias-*`（参考 [styles.ts](../../../../packages/dsh-deals-butler/src/client/styles.ts)），绝不硬编码浅底黑字或暗底白字，保证暗色（如截图）与浅色模式同样精致。
- **数字排版纪律**：所有金额、毛利率、基点、滞后天数、红灯数强制 `font-variant-numeric: tabular-nums`，确保卡片对齐与实时试算时不抖动。
- **边框节制原则**：同一视口内不允许出现超过 2 层实线嵌套框；Hero 卡片采用微弱底色差 + `1px` 低对比度 `--dsw-alias-border-l1` 描绘层级，拒绝「表格线套盒子套胶囊」。
- **键盘与 Portal 安全**：所有侧栏浮层（绿框 1 `⚡` 菜单、绿框 2 账本控制浮层）必须用 `position: fixed` / Portal 脱离侧栏 `overflow: hidden`；支持 `ArrowUp/Down`、`Escape` 关闭并把焦点精准还给触发按钮；装饰图标统一 `aria-hidden="true"`，纯图标窄轨控件必须提供 `aria-label` 与 tooltip。
- **React 规则红线**：保持 [session-fusion.ts](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts) 的顶层无条件 Hook 纪律，以及 [client/AGENTS.md](../../../../packages/dsh-deals-butler/src/client/AGENTS.md) 的零外部依赖与单文件构建约束。

### 4.2 四种形态 × 六种边界态矩阵

| 状态 / 形态 | 绿框 1（意图速启舱） | 绿框 2（账本护盾舱） | 红框替代（右栏伴读台） | 中央 Hero / 权限标 |
|---|---|---|---|---|
| **桌面宽屏（≥1440px）** | 分体主按钮 + `⚡` 菜单；展开态显示快捷键提示 | 双行状态卡 + `🔒 只读` 徽标；点击上弹 280–320px 控制浮层 | 默认收起；展开约 420–480px，支持 2-pane 分屏 | 3 卡等宽横排，完整无截断 |
| **13 寸标准屏（1280px）** | 同上，标签防裁切 | 同上，副行省略多余空格保留关键数 | 展开时自动压缩中央但保留输入框可打字；必要时切全屏模式 | 卡片数字略缩保持单行，不换行跳动 |
| **左侧 56px 窄轨（`wide=false`）** | 竖排两个 `36×36` 图标按钮（新议题 + `⚡`） | 单个 `36×36` 盾牌图标 + 6px 状态圆点 | 不受左栏折叠影响 | 中央自动获得更宽阅读区 |
| **移动端窄屏（390px）** | 随左抽屉展开；不遮挡主画布 | 随左抽屉底部展示；浮层宽 `min(320px, 100vw - 24px)` | 自动触发原生 `fullscreen` 覆盖模式（遵循 `ui-sidebar-right` 规则） | 3 卡改单列堆叠，零横向溢出 |
| **空目录冷启动** | `⚡` 仅保留「粘贴微信/纪要」「本周三问（需先放数据）」；**绝不泄漏示例单号** | `○ 待连账本 · 只读`；副行提示放入目录或打开设置 | `本单台账`/`报价试算` 显诚实空态引导，不造假数字 | 不显示 3 张演示告警卡，不现 `BJ-2026-1201` 等示例 ID |
| **演示数据 vs 实时数据** | 仅根据真实 snapshot 动态生成最急单入口 | 显式区分 `● 演示账本`（琥珀）与 `● 实时账本`（绿），仅读 Host `demo` 事实 | `报价试算` 与 `本单台账` 继承同一账本指纹，零第二套数字 | Hero 顶条轻标演示态，绝不混用 |
| **L1 滞后 / 底表漂移** | `⚡` 菜单内标记「底表已变」提示 | 圆点变琥珀，主行直接显 `L1 滞后 N天` | `本单台账` 顶部轻提示新旧日期差，不改历史消息 | 活跃会话保持非破坏性 Drift Banner |
| **未配置模型** | 照常可打开预填，不假装能发送 | 副行轻提示 `模型待配置`（点击直达设置） | `报价试算` 与 `本单台账` **完全离线可算**，不依赖 LLM！ | `请选择模型` 旁附极克制引导文案 |
| **共享 DSH Profile（`shellMode=shared`）** | 完全透传原生「新会话」按钮，零接管 | 仅作轻提示或不抢占全局（待拍板控制作用域） | 绝不禁用全局终端、绝不抢占非 `deals` 会话的右栏 guide chain | 绝不隐藏普通 coding 会话的权限切换下拉 |

---

## 五、红蓝自审：主动排掉 5 个「看似炫酷、实则翻车」的伪极致方案

1. **伪极致 ①：空白会话强制默认展开右栏，做成「三栏满屏仪表盘」**
   - 为什么会翻车：13 寸笔记本（1280px）扣掉左栏 260px + 右栏 460px 后，中间只剩 560px——直接挤扁 Hero 3 张告警卡和粘贴输入区，把「1 秒粘贴微信即问」变成压抑的后台 ERP 表单。
   - 正确做法：空白会话坚持 `expanded: false` 留白呼吸；老板点「伴读台」、点工具证据芯片，或进入报价压价场景时再丝滑展开。
2. **伪极致 ②：粗暴禁用 `ui-settings-account` 或用 `priority: -1` 硬覆写 `settings.launcher` 来消灭 `... 更多`**
   - 为什么会翻车：实码核验 `ui-settings-account/src/client/index.ts:328-352` 与 `ui-account-notifications/src/client/index.ts:18`——粗暴卸载会同时砍掉 DeepSeek OAuth 登录/登出弹窗、过期提醒和 `accountUi` 服务；如果用 `priority: -1` 硬顶掉 `settings.launcher`，用户连账号登录都找不到入口。
   - 正确做法：**默认方案**保留 `... 更多` 账号通道，在其正上方官方 `sidebar.footer.action` 落「账本护盾与状态舱」；仅在用户明确选择「纯 API Key 私有化模式」时，才在 `tools/harness.patch.yml` 成对禁用 `ui-settings-account` + `ui-account-notifications`，让左下自然回退为极其干净的 `⚙ 设置`。
3. **伪极致 ③：用 CSS / `MutationObserver` 黑魔法改写 `EmptyHero` 的「探索未至之境 预览版」或暴力隐藏 `默认工作区`**
   - 为什么会翻车：深度耦合上游 DOM 类名与渲染时序，DSH 升级即碎，且违背 [AGENTS.md](../../../../AGENTS.md)「按官方边界走」的硬约束。
   - 正确做法：不在本仓硬改 DOM，改为向 DSH 上游提交精准、轻量的扩展位提案（见 §6.2）。
4. **伪极致 ④：在 `cordis.patch.yml` 或共享 profile 里全局禁终端、抢右栏 guide 或改权限默认**
   - 为什么会翻车：会直接打残同一 profile 下开发者的 coding 会话，越界破坏共享环境。
   - 正确做法：禁用终端、收束 `defaultPreset: read-only` 全部只放在独立壳叠加层 [tools/harness.patch.yml](../../../../tools/harness.patch.yml)；客户端接管严格以 `shellMode === 'standalone'` 为门禁。
5. **伪极致 ⑤：在左下绿框浮层塞进「一键修改规则.json」「自动建周报任务」「一键归档所有已结案会话」**
   - 为什么会翻车：正面击穿 V0.1 只读边界（[read-only-until-v1 Note](../../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)）与「绝不自动归档」铁律，也破坏「零心理负担」的信任感。
   - 正确做法：浮层内所有写操作仅限导出增量 `规则.json` 文本供人工核对，或预填草稿进会话由老板亲手确认发送。

---

## 六、分阶段演进路线与 DSH 上游建议清单

### 6.1 统一交付序列映射（已合并为顺序 Issue 01 → Issue 02）

原 `Wave 1–3` 全部范围已收拢进 [Issue 01](../../settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md)（同时预留 Seam #1–#5 接缝），随后由 [Issue 02](../../settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) 纯增量接上连接器、混合账本与双视角配置舱（完整契约见 [统一界面演进与 5 条预留接缝契约](../../../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md)）：

| 归属 Issue | 涵盖原阶段 | 改动面与目标 | 关键验证面 |
|---|---|---|---|
| **Issue 01** | Wave 1 · 止血去噪（P0） | 仅改独立壳 [tools/harness.patch.yml](../../../../tools/harness.patch.yml)：禁用 `ui-sidebar-terminal` + `terminal-controller`，配置 `permission.config.defaultPreset: read-only` 与静态 `🔒 只读保护` | `pnpm probe:overlay` + `pnpm probe:harness` + `pnpm probe:page` + 共享 profile 零影响 |
| **Issue 01** | Wave 2 · 激活双绿框 + Hero 瘦身 + Seam #1/#2/#3/#5 | `sidebar.footer.action`（`LedgerSourceSummary[]` 单源护照，保留 `... 更多`）+ `settings.section`「生意管家」（预留 `dataSourcesEntrySlot`）+ `sidebar.session.action` 分体速启舱 `⊕ 新议题 ｜ ⚡` + Hero 3 卡大号 `tabular-nums` + 分段 `+` 菜单 | `tests/client/` + `probes/v2-page-e2e.ts`（冷启动空态、390px 窄屏、56px 窄轨、浅/深色截图复核） |
| **Issue 01** | Wave 3 · 伴读工作台 + Seam #4 | `deals-dossier`（预留重授权槽）、`deals-sandbox`（`keepMounted: true` + 4 情景 + BigInt 成本条 + 必谈条款）、`files + ui-sidebar-documentpreview` 原生分屏、独立壳 `sidebar.right.tab.guide`、`deals-evidence` 预留双 Tab/来源头、`dsh-client-resources` / `shortcuts` / `context-menu` | `quote-core.ts` 同源断言 + dockkit 2-pane 分屏实机走查 + 独立反例走查 |
| **Issue 02** | 混合账本 + 连接器 + 配置舱 | 100% 长在 Seam #1–#5 上：安全引擎升级、L0 映射与冲突仲裁、Layer 1 零黑话增量、Layer 2 常用接入、Layer 3 AI 代配顾问 × 高级控制台 | 见 [Issue 02](../../settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) |

### 6.2 给 DSH 上游的 2 项精准扩展位提案

1. **`sidebar.right.tab.guide` 透传 `{ sessionId }`**：在 `@deepseek-ai/dsh-client-ui-sidebar-right/src/client/tabs/guide/GuideBody.tsx:179` 将 `renderSlotChain('sidebar.right.tab.guide', {}, options)` 改为传入 `{ sessionId }`，使共享 profile 下的插件可以在 `select()` 内纯函数识别当前会话 `agentPreset`，避免误伤其他角色会话。
2. **新增 `conversation.hero.headline` slot**：在 `@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/EmptyHero.tsx:157-159` 开放标题与徽章的 single/chain 槽位，让垂直产品壳无需 DOM hack 即可把 `探索未至之境 预览版` 替换为品牌化开场语。

---

## 七、5 个关键品味与取舍点（2026-12-21 已全部拍板）

以下 5 项设计选择已于 2026-12-21 确认定稿并固化进 [Issue 01](../../settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md) 与 [统一界面演进与 5 条预留接缝契约](../../../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md)：

| # | 决策点 | 选项 A | 选项 B | 2026-12-21 已拍板结果 |
|---|---|---|---|---|
| 1 | **绿框 1（左上主按钮）形态** | 保留原生 `⊕ 新会话` 样式 + 右侧外挂小 `⚡` 图标 | 独立壳一体式「`⊕ 新议题` \| `⚡`」分体胶囊 | **已拍板 B**：独立壳一体分体胶囊 `⊕ 新议题 ｜ ⚡`（Issue 02 零改动继承） |
| 2 | **绿框 2（左下 `... 更多`）取舍** | 默认保留 `... 更多` 保 DeepSeek OAuth 登录，正上方落「信任与数据源护照」 | 独立壳成对禁用 `ui-settings-account` + `ui-account-notifications`，退回 `⚙ 设置` | **已拍板 A**：保留 `... 更多` 保云账号登录，正上方官方槽位放可扩展「信任与数据源护照」 |
| 3 | **红框移除后的右栏深度** | 仅禁用终端，让右栏自动直开 `工作区文件` | 升级为「本单台账 + 报价试算台 + 原始资料库」三门伴读工作台 + 独立壳定制导览页 | **已拍板 B**：三门伴读工作台 + 独立壳导览页（`deals-evidence` 预留双 Tab/来源头给 Issue 02） |
| 4 | **输入框左下 `工作区内修改 ⌄`** | 仅把底层 `defaultPreset` 设为 `read-only`，保留原生下拉 | 底层锁死 `read-only` + 独立壳 `conversation.input.permission` 渲染不可切换的 `🔒 只读保护` 徽标 | **已拍板 B**：锁死 `read-only` + 静态 `🔒 只读保护`（共享 profile 100% 透传） |
| 5 | **下一步推进方式** | 先产出一份单文件离线可交互 HTML 原型评审手感 | 跳过原型直接拆卡 | **已拍板并完成**：已交付 V4 原型并合流拆出顺序卡 [Issue 01](../../settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md) → [Issue 02](../../settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)，不合并新原型 |

---

## 八、二轮深度推敲增量（从「比上版好」到「10/10 极致指挥舱」的 7 项跃升）

基于首轮 V4 截图目检与 DSH `0.3.0-rc.4` 原生技术审计，二轮推敲聚焦去掉最后 20% 的「原型拼凑感」并拉满真算账与原生协同深度：

1. **绿框 1（左上意图速启舱）精雕**：去除令人困惑的数字角标 `⚡1`（改为极克制的 6px 蓝微点，有暂存便签才显），删除浮层内工程元文案；浮层改为**向右侧展开（`left: 256px`）绝不遮挡侧栏主按钮、导航与会话列表**；56px 窄轨严格对齐 DSH 原生 `SidebarRoot.module.css` 无边框 `36×36` 透明静默几何（仅悬停显底色）。
2. **绿框 2（左下账本护盾舱 → 账本健康与信任护照）**：把演示态圆点从琥珀告警色改为沉静主蓝点（与 `L1 滞后` 琥珀灯彻底语义分离）；底栏主行右侧内嵌**悬停单点 `↻` 快刷**，底部还原纯净 `更多` / `设置`（彻底删除括号工程注释）；浮层向右展开不遮底栏，并升级为包含 **2×2 真实数据源覆盖格**（`L0 经营表` / `L1 纪要` / `周快照` / `口径规则`，点击直跳右栏 `原始资料库` 对应筛选）与 **3 枚可点击底线阈值格**（直跳原生 Settings 规则页）的「信任护照」。
3. **右栏「报价底线试算台」拉满真 `quote-core.ts` 杀手级体验**：补齐 **4 枚一键谈判情景胶囊**（`原报价` / `守 12% 底线价` / `冲 18% 目标价` / `压价 935万+150天`）、**真 BigInt 四维成本结构堆叠条**（直接成本 / 实施人天 / 质保准备 / 垫资与税附 / 毛利，严格匹配不含税收入会计恒等式）与 **真 `computeMustNegotiate` 必谈条款清单**（付款节点 / 范围边界 / 质保范围 / 账期 / 报价水平）。
4. **右栏「原始资料库」与「本单台账」彻底告别工程师感**：CSV 文件默认渲染为带吸顶表头与 `tabular-nums` 的只读电子表格（可切回原始文本，直观对应 DSH 原生 `ui-sidebar-documentpreview` FortuneSheet/ExcelJS 能力），Markdown 文件结构化排版；「本单台账」列出真实 `已发现` / `待核实` 风险清单与关联会话；修复证据芯片排序优先级（**报价/商机/回款主表排第 1 枚**，历史项目对比表排后）；激活页签渲染后自动滚动可见，`原文高亮` 页签自带关闭按钮与「分屏对照原表」一键跳转。
5. **中央画布博物馆级纯净化与「一卡双路」**：把原型演示按钮「试贴压价微信」移出老板真实输入框工具栏（收归顶部评审条），统一空白 Hero 与活跃会话的纯净输入栏；打磨 3 张 Hero 决策卡文案彻底消灭孤字换行；每张卡提供 **一卡双路**（点卡面主体填入对话，点右下 `试算 →` / `台账 →` / `原件 →` 直开右栏工作台）。
6. **Paste-to-Sandbox 实参透传闭环**：在输入框粘贴客户压价微信（如 `935 万 / 质保 3 年 / 垫资 150 天 / 预付 20%`）触发 BigInt 即时预演后，点击「**带参数展开试算台 →**」直接把 4 个实参灌进右栏试算器，真正做到「左聊压价、右算底线」零重复输入。
7. **原生触发菜单与右键直达补全**：原型直接演练 DSH 原生 `ui-input-trigger` + `ui-commands`（输入框键入 `/` 或 `@` 或点 `+` 弹出 `MenuSurface` 风格命令与业务对象锚定菜单）以及 `ui-context-menu`（右键任意事项会话一键直达右栏 `本单台账 / 报价试算 / 原文资料`），与 §2.2 技术审计逐条对齐。
