---
topic: client-interaction-scroll-and-e2e-fundamentals
intent: 全量对账本仓 36 处 DSH slot 注册、25 项客户端服务调用与 96 处 catch 块，逐项核验安装版 DSH 0.3.0-rc.4 源码契约
---

# DSH 槽位契约、命令式服务调用与静默吞错全量对账

本材料以本仓 `packages/dsh-deals-butler/src/client/` 全部客户端源码与安装版 DSH `0.3.0-rc.4`（包名 `@deepseek-ai/*`）真实源码为双侧依据，按「slot 注册 → 服务调用 → 吞错 `catch`」三层逐项核对，剥离一切靠记忆或 mock 掩盖的影子契约。

## 一、36 处 Slot 注册（23 种 DSH Slot）全景对账

| # | 位置 | Slot 名（DSH kind） | 关键注册参数 / 组件 | 安装版 DSH 契约参照 | 结论 |
|---|---|---|---|---|---|
| 1 | [index.ts:318-320,1830-1833](../../../../packages/dsh-deals-butler/src/client/index.ts#L1830-L1833) | `sidebar.brand.mark` (`single`) | `priority: -1`, `BrandMark` | `@deepseek-ai/dsh-client-ui-sidebar/src/client/contract/slots.ts:72-86` | **P0（五面劫持之一）**：静态无条件注册且 **`BrandMark` 根本未检查 `shellMode === 'standalone'`**；装入普通 `shared` DSH web profile 会直接替换官方侧栏图标（应改动态 standalone 注册） |
| 2 | [index.ts:322-332,1834-1838](../../../../packages/dsh-deals-butler/src/client/index.ts#L1834-L1838) | `sidebar.brand.name` (`single`) | `priority: -1`, `BrandName` | 同上 | **P0（五面劫持之二）**：同上，`BrandName` 未检查 `shellMode`；`shared` 模式实测直接将官方品牌名劫持为 `"生意管家"`（`document.title` 与 `link[rel="icon"]` 在 [index.ts:1789-1805](../../../../packages/dsh-deals-butler/src/client/index.ts#L1789-L1805) 同样无条件劫持） |
| 3 | [index.ts:1839-1849](../../../../packages/dsh-deals-butler/src/client/index.ts#L1839-L1849) | `main` (`keyed`) | `key: 'deals'`, `Home`；启动时若 `activePanelId === null` 无条件调 `selectPanel(PANEL_ID)` | `@deepseek-ai/dsh-client-ui-workspace/src/client/navigation.ts:183-185,449-476`、`@deepseek-ai/dsh-client-ui-layout/src/client/stores.ts:15-16,117` | **P0（刷新劫持 + 五面劫持之三）**：DSH `UiWorkspaceService` 把当前会话持久化到 `localStorage['dsh.sessions.current']` 并以 `panel: 'preserve'` 恢复，而 `LayoutState` 不持久化 `activePanelId`（刷新恒为 `null`）；启动即 `selectPanel('deals')` 导致**活跃会话刷新（`Cmd+R`/F5）必被劫持回首页**，且在 `shared` 模式下强行把用户从官方对话页拉走（实测 `landedOnDealsHomePanel: true`）。正解：仅 `standalone` 执行，并用 `dsh.deals.lastMainView`（`'panel:deals' \| 'panel:deals-config-hub' \| 'conversation'`）跟随 `panelInfo` 持久化，刷新会话时不调 `selectPanel` 让 DSH 原生恢复 |
| 4 | [index.ts:1850-1856](../../../../packages/dsh-deals-butler/src/client/index.ts#L1850-L1856) | `sidebar.panellist` (`list`) | `id: 'deals', order: 5`, 直接传 `Icon` | `@deepseek-ai/dsh-client-ui-sidebar/src/client/SidebarRoot.tsx:83` | **P0**：DSH 仅传 `{ size, active }`，不传 `name`，`Icon`（[helpers.ts:323-391](../../../../packages/dsh-deals-butler/src/client/helpers.ts#L323-L391)）渲染出**空 `<svg></svg>`**（用户截图左栏「眼前生意」左侧图标空白） |
| 5 | [index.ts:1879-1940](../../../../packages/dsh-deals-butler/src/client/index.ts#L1879-L1940) | `shell.overlay` (`list`) | `id: 'deals-connector-overlay'`, `DealsConnectorOverlay` | `@deepseek-ai/dsh-client-ui-layout/src/client/AppFrame.module.css:398-406`、`SettingsRoot.tsx:73-75,267` | **P1**：未走 `props.useDocumentPortal()`；`.dbt-overlay-backdrop`（[styles.ts:2646-2652](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2646-L2652)）虽写 `z-index: 120`，仍被困在 `.overlayLayer`（`z-index: 20`）堆叠上下文内，低于全屏右栏（`40`）、浮动面板（`60`）与移动抽屉（`70/71`） |
| 6–10 | [toolview.ts:795-811](../../../../packages/dsh-deals-butler/src/client/toolview.ts#L795-L811) | `tool.call.toolview` (`keyed` ×5) | `deals_overview/health/quote/analyze_deal/audit_workflow` | `@deepseek-ai/dsh-client-ui-tool/src/client/tool/ToolCallTree.tsx:22-56` | OK（布局符合 `.callRow`；但 `DealsAnalyzeToolView` 透传 `undefined` 给 `DealCanvasPanel` 引发死按钮，见材料 2） |
| 11–12 | [toolview.ts:812-821](../../../../packages/dsh-deals-butler/src/client/toolview.ts#L812-L821) | `sidebar.right.pane.tab` + `.title` (`keyed` ×2) | `key: '@local/dsh-deals-butler/evidence'`, `EvidenceSidebarTab` | `@deepseek-ai/dsh-client-ui-sidebar-right/src/client/shell/SidebarRight.module.css:202-209` | **P0**：`.tabBody` 为 `overflow: hidden` flex 列容器；`.dbt-sidebar-evidence`（[styles.ts:1696](../../../../packages/dsh-deals-butler/src/client/styles.ts#L1696)）缺 `flex: 1 1 auto; min-height: 0; overflow-y: auto` 且忽略 `useTabInfo().tab.actions` |
| 13 | [session-fusion.ts:630-795](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L630-L795) | `sidebar.session.action` (`hoc`) | `id: 'deals-new-session'`, `DealsNewSessionAction` | `@deepseek-ai/dsh-client-ui-sidebar/src/client/contract/slots.ts` | **P1**：`.dbt-quick-launch-popover`（[styles.ts:2152-2161](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2152-L2161)）未走 `useDocumentPortal()`，被困在 `.sidebarCol` 内受窄屏抽屉 transform 与裁切影响 |
| 14 | [session-fusion.ts:797-806](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L797-L806) | `conversation.hero.brand.mark` (`single`) | `priority: -1`, `DealsHeroBrandMark` | `@deepseek-ai/dsh-client-ui-conversation/src/client/contract/slots.ts` | **P0（五面劫持之四）**：`shared` 模式在 `priority: -1` 返回 `null` 不会回退官方实现，实测**直接抹空官方首页鲸鱼徽标（`heroMarkInnerHtml: ""`）**（应改动态 standalone 注册） |
| 15 | [session-fusion.ts:809-825](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L809-L825) | `conversation.input.placeholder` (`chain`) | `priority: 10, select`, `DealsInputPlaceholder` | `@deepseek-ai/dsh-client-ui-slots/src/client/index.ts:302-312` | **P1**：`select(owner)` 外部读取 `sessions.list.getSnapshot()`，违反 `ChainSelect` 纯函数契约（异步到达不会重新选举）；且 `priority: 10`（升序）优先级低于默认 `0` |
| 16 | [session-fusion.ts:829-1114](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L829-L1114) | `conversation.input.dock` (`list`) | `id: 'deals-intent-dock'`, `DealsInputDock` | `@deepseek-ai/dsh-client-ui-conversation/src/client/queue/QueueDock.module.css:4-17` | **P2**：`.dbt-drift-banner`（[styles.ts:1905](../../../../packages/dsh-deals-butler/src/client/styles.ts#L1905)）与 `.dbt-intent-launcher`（[styles.ts:1711](../../../../packages/dsh-deals-butler/src/client/styles.ts#L1711)）缺 `var(--dsh-composer-card-max-width)` 对齐与 side clearance |
| 17 | [session-fusion.ts:1118-1138](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L1118-L1138) | `conversation.composer.dock` (`list`) | `id: 'deals-composer-dock'`, `DealsComposerDock` | `@deepseek-ai/dsh-client-ui-conversation/src/client/contract/slots.ts` | OK |
| 18 | [session-fusion.ts:1141-1174](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L1141-L1174) | `conversation.session.header.actions` (`list`) | `id: 'deals-anchor-capsule'`, `DealsSessionHeaderAnchor` | `@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/ConversationHeader.tsx` | OK（仅点击 `sr.openTab` 静默 `catch`，见第三节） |
| 19 | [session-fusion.ts:1177-1281](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L1177-L1281) | `conversation.session.panel.section` (`list`) | `id: 'deals-ledger'`, `DealsSessionPanelLedger` | `@deepseek-ai/dsh-client-ui-session-panel/src/client/slots.ts:223-228` | **P1**：忽略 `props.presentation` 与 `props.dismissOverlay()`；窄屏 overlay 模式下点击跳转后浮层面板不会自动收起，遮挡目标内容 |
| 20 | [session-fusion.ts:1499-1534](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L1499-L1534) | `sidebar.panellist.trailing` (`list`) | `id: 'deals', order: 10`, `DealsPanellistTrailing` | `@deepseek-ai/dsh-client-ui-sidebar/src/client/SidebarRoot.tsx:314` | OK（忽略 `props.active`，可接受） |
| 21–23 | [session-fusion.ts:1537-1635](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L1537-L1635) | `sidebar.session.row.{leading,trailing,hover}` (`list` ×3) | `deals-matter-{glyph,drift,digest}` | `@deepseek-ai/dsh-client-ui-workspace/src/client/rows/Rows.tsx:396-410,646-665` | OK |
| 24 | [cockpit-dock.ts:422-555](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L422-L555) | `sidebar.footer.action` (`list`) | `id: 'deals-ledger-dock'`, `DealsFooterLedgerDock` | `@deepseek-ai/dsh-client-ui-sidebar/src/client/SidebarRoot.module.css:862-887` | **P1/P2**：`.dbt-ledger-popover`（[styles.ts:2152-2161](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2152-L2161)）未 portal；`.footerActions` 为横向 flex 行，`.dbt-ledger-dock` 写 `width: 100%` 会挤压同槽兄弟插件 |
| 25 | [cockpit-dock.ts:567-583](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L567-L583) | `conversation.input.permission` (`single`) | 动态 standalone 注册 `priority: -1` | `@deepseek-ai/dsh-client-ui-permission-presets` | OK（动态启停范式正确，#1/#2/#14 应对齐此写法） |
| 26 | [cockpit-dock.ts:614-621](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L614-L621) | `conversation.hero.frame` (`hoc`) | `id: 'deals-hero-frame'`, `DealsHeroFrame` | `@deepseek-ai/dsh-client-ui-conversation/README.zh.md:77`、`ConversationContent.tsx:221-233`、`PixelWhale.tsx:41-59` | **P0**：忽略 `props.hero`，在**所有阶段**包裹 `display: block; width: 100%; height: 100%` 的 `.dbt-hero-calm-frame`（[styles.ts:2266-2269](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2266-L2269)），打断 `.body (flex)` → `.scrollBody (flex: 1; min-height: 0; overflow-y: auto)` 约束链，直接导致中栏对话与决策研判滚不动、底部输入框被推出视口 |
| 27 | [cockpit-dock.ts:626-784](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L626-L784) | `conversation.input.left` (`list`) | `id: 'deals-quick-menu'`, `DealsInputQuickMenu` | `@deepseek-ai/dsh-client-ui-conversation/src/client/contract/slots.ts:314-318`、`ConversationRoot.module.css:672-681` | **P1**：`.dbt-input-popover`（[styles.ts:2162-2176](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2162-L2176)）未 portal 到 `document.body`，被困在 `.composerSeat`（`z-index: 9; will-change: transform`）与 `.row`（`container-type: inline-size`）内；`.is-below` 还会被 `.root[data-phase='active'] { overflow: hidden }` 裁切 |
| 28 | [cockpit-dock.ts:786-825](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L786-L825) | `conversation.input.right` (`list`) | `id: 'deals-companion-btn'`, `DealsCompanionToggleButton` | `@deepseek-ai/dsh-client-ui-conversation/src/client/contract/slots.ts` | **P1**：调用不存在的 `sr.setExpanded(false)` / `sr.expanded.getSnapshot`（仅靠 runtime guard 回落 `toggleExpanded`） |
| 29–32 | [cockpit-dock.ts:1671-1684](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1671-L1684) | `sidebar.right.pane.tab` + `.title` (`keyed` ×4) | `dossier` / `sandbox` | `@deepseek-ai/dsh-client-ui-sidebar-right/src/client/shell/SidebarRight.module.css:202-209` | **P0**：`DealsDossierTab` 有独立 `.dbt-dossier-scroll` 滚动正常；**`DealsSandboxTab`**（`.dbt-sidebar-sandbox`，[styles.ts:2444](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2444)）缺 `flex: 1 1 auto; min-height: 0; overflow-y: auto`，溢出被 `.tabBody` 裁死 |
| 33 | [cockpit-dock.ts:1686-1692](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1686-L1692) | `sidebar.right.tab.guide` (`chain`) | `priority: -1, select`, `DealsCompanionGuide` | `@deepseek-ai/dsh-client-ui-sidebar-right/src/client/tabs/guide/GuideBody.tsx:136-140`、`GuideBody.module.css:9-19` | **P0/P1**：三处违背：(1) `select()` 外部读可变 `store.getSnapshot().shellMode`，异步切换后不重选（应动态 standalone 注册）；(2) `.dbt-companion-guide` 缺滚动容器；(3) 传布尔 `{ replaceTab: true }` 给 `ctx.sidebarRight.openTab` |
| 34 | [cockpit-dock.ts:1701-1789](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1701-L1789) | `settings.section` (`list`) | `id: 'deals-butler', order: -5`, `DealsSettingsSection` | `@deepseek-ai/dsh-client-ui-settings-general/src/client/SettingsRoot.tsx:86-99` | OK（正常使用 `props.close()`；但 [cockpit-dock.ts:330-424](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L330-L424) 留有 90+ 行死代码 `openSettingsSection` 轮询不存在的 DOM 属性） |
| 35 | [cockpit-dock.ts:2021-2027](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L2021-L2027) | `conversation.view` (`list`) | 动态 standalone `deals-session-desk`, `DealsSessionDeskView` | `@deepseek-ai/dsh-client-ui-trajectory/src/client/TrajectoryView.tsx:575`、`ConversationRoot.module.css:396-405,699-733` | **P0/P1**：缺 `data-conversation-composer-overlay=""`（导致 DSH 10px `.widthHandle` 拖拽条压在研判卡上抢点击、`.viewArea` 双重滚动、sticky `.dbt-desk-evidence-card` 失效），底部硬编码 `padding-bottom: 84px`；另存在两处内部属性突变（见第二节） |
| 36 | [cockpit-dock.ts:2078-2082](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L2078-L2082) | `main` (`keyed`) | 动态 standalone `deals-config-hub`, `DealsConfigHubPanel` | `@deepseek-ai/dsh-client-ui-layout/src/client/AppFrame.tsx` | OK（动态启停正确；内部 topbar clearance 与移动底栏问题见材料 2） |

*(共 36 处 `register()` 调用、23 种独立 slot 名称。)*

---

## 二、25 项客户端命令式 DSH 服务调用与 `inject` 审计

### 2.1 `inject` 声明严重不足

[index.ts:1718](../../../../packages/dsh-deals-butler/src/client/index.ts#L1718) 静态仅声明 `inject: ['slots', 'locale', 'layout']`，以下服务未经过声明或 `ctx.inject([...])` 生命周期门控，直接以 `ctx.get(...) ?? ctx.*` 裸取：

- `sidebarRight`（`cockpit-dock.ts`、`session-fusion.ts`、`session-desk-view.ts`、`toolview.ts`）
- `sessions`（`cockpit-dock.ts`、`session-fusion.ts`、`session-desk-view.ts`、`deal-command-ui.ts`）
- `workspaces` 与 `uiWorkspace`（`index.ts`、`session-fusion.ts`、`session-bridge.ts`）
- `conversation`（`cockpit-dock.ts`、`session-desk-view.ts`）
- `uiConversation`（`session-desk-view.ts:366` 位于 `ctx.inject` 外）
- `remote`（[deal-command-ui.ts:195](../../../../packages/dsh-deals-butler/src/client/deal-command-ui.ts#L195) 仅 inject `['commandUi']`，未声明 `'remote'`）
- `shortcuts`（仅出现在死代码 `openSettingsSection`）

### 2.2 逐项服务调用核验与实锤失配

| 服务与方法 | 本仓调用点 | 安装版 DSH 参照 | 结论与根因 |
|---|---|---|---|
| `sidebarRight.openTab(kind, opts)` | [cockpit-dock.ts:1542,1551,1561](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1542-L1562) | `@deepseek-ai/dsh-client-ui-sidebar-right/src/client/service.ts:165-177,519-528` | **P0 API 失配**：传布尔 `{ replaceTab: true }`，而 `ISidebarRight.openTab` 要求 `replaceTab?: TabId`（字符串 ID），导致 `layout.tabs[true]` 为 `undefined`，「开始」页永远残留；须改为 `useTabInfo().tab.actions.openTab(kind, { replaceTab: true })` |
| `sidebarRight.openResource(addr, opts)` | [toolview.ts:311-318](../../../../packages/dsh-deals-butler/src/client/toolview.ts#L311-L318) | `service.ts:189-197,476-488` | **P0 API 失配**：同时传 `{ preferNewPane: true, destination: 'sidebar' }`；`destination !== undefined` 会走 `placeIn()` 并**直接丢弃 `preferNewPane`**，「分屏对照原表」永远不会分屏 |
| `sidebarRight.setExpanded` / `.expanded.getSnapshot` | [cockpit-dock.ts:798-804](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L798-L804)、[session-desk-view.ts:493-501](../../../../packages/dsh-deals-butler/src/client/session-desk-view.ts#L493-L501) | `service.ts:221-310` | **P1 虚构 API**：真实 `ISidebarRight` 无 `setExpanded` 与 `expanded` observable（仅 `isExpanded()` / `toggleExpanded()`）；更糟的是 [navigation-desk-and-rightbar.client.test.ts:53-60](../../../../tests/client/navigation-desk-and-rightbar.client.test.ts#L53-L60) mock 了这两个不存在的方法，且 [w4-client-contract-hardening.client.test.ts:31-35](../../../../tests/client/w4-client-contract-hardening.client.test.ts#L31-L35) 锁死了 `[data-theme="dark"]` 死正则，两者共同用影子契约巩固假绿 |
| `sidebarRight.openTabIn(sid, kind)` | [cockpit-dock.ts:1939,1957](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1939-L1958) | `service.ts:436-445` | **P1 `@internal` 静默空转**：非公开接口；目标会话未 adopt 时静默返回不抛错，直接 `return` 且不切换会话 |
| `sidebarRight.openContent(kind, content, opts)` | [cockpit-dock.ts:893](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L893)、[toolview.ts:145,374,583](../../../../packages/dsh-deals-butler/src/client/toolview.ts#L374) | `service.ts:200-206,249-256` | **P2 缺守卫**：签名匹配，但 4 处均未检查 `isRightbarMounted` 或处理抛错 |
| `inputTriggers.registerSource`（`/sandbox`） | [cockpit-dock.ts:1854-1859](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1854-L1859) | `@deepseek-ai/dsh-client-ui-input-trigger/src/client/MenuView.tsx:169-172`、`controller.ts:481-492` | **P1 行为缺陷**：DSH `MenuView` 绑 `onMouseDown`（非 `onClick`）以保留编辑器焦点；实测用**真实 CDP `mousePressed`/`mouseReleased`** 点击 `/sand` 候选后，`DealsSandboxTab` 确实打开（`sandboxTabFound: true`），但 `controller.execute()` 对 `'handled'` 直接 `return false` 不改动 token span，导致 **`/sand` 永久滞留在输入框**；改为返回 `{ text: '' }` 即可触发 `actx.bail(actx, 'slash/input-insert-text', { text: '', span })` 干净清除（对比 `/week` 与 `@江北` 正常替换）。另缺 `matchEnter`，直接回车会把 `/sandbox` 当普通文本发给模型 |
| `workspaces.initializeDefault()` | [session-fusion.ts:714-715](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L714-L715) | `@deepseek-ai/dsh-api-workspace-controller/src/client/service.ts:59-64,144-148` | **P1 返回结构失配**：DSH 直接返回 `WorkspaceView \| undefined`（`res.workspaceId`），而非 `{ value?: { workspaceId } }`，目前仅靠 fallback 碰巧运行 |
| `uiConversation.views.entries()` / `definitions` | [session-desk-view.ts:123-169](../../../../packages/dsh-deals-butler/src/client/session-desk-view.ts#L123-L169) | `@deepseek-ai/dsh-client-ui-conversation/src/client/conversation/definition-registry.ts:6-67` | **P1 脆弱内部突变**：`ensureChatViewAcceptsReturn` 原地篡改内置 `chat` 定义的 `accepts` 且卸载不清理；`promoteSessionDeskInspectionTarget` 直接改写受保护的 `v.definitions`、调私有 `v.refresh()`、原地 `unshift` 缓存数组 |
| `shortcuts.register(...)` | [cockpit-dock.ts:1890-1915](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1890-L1915) | `@deepseek-ai/dsh-client-shortcuts/src/binding.ts:94-112` | **P2 边界缺陷**：缺 `desktop:linux`/`web:linux` 默认键；无条件返回 `{ status: 'handled' }` 而非不适用时返回 `{ status: 'pass' }` |
| `remote.commands.execute(sid, line, [])` | [deal-command-ui.ts:201-208](../../../../packages/dsh-deals-butler/src/client/deal-command-ui.ts#L201-L208) | `@deepseek-ai/dsh-api-session-controller/src/client/sessions/remotes.ts:18` | **P1 错误序列化失真**：`String(rr.error)` 将 `{ code, message }` 对象转为 `"[object Object]"`；且未 inject `'remote'` |
| `remote.connectors.listServers` | `connector-model.ts:1661` | `@deepseek-ai/dsh-client-ui-connectors/lib/typert.remote-client.d.ts:11-26` | **P2 死回退**：DSH 不存在 `listServers`（当前走 `watchServers`） |
| 其余已验证匹配项 | `sidebarRight.{mounted,isExpanded,toggleExpanded}`、`sidebarRightTabs.register`、`workspaces.{list,create}`、`sessions.{create,list,scope}`、`uiWorkspace.{startSession,openSession}`、`conversation.input.for(actx).setDraft`、`contextMenus.register`、`resources.register`、`commandUi.decorate`、`actionCards.register`、`layout.{selectPanel,panelInfo}`、`locale.{register,bind,subscribe}`、`remote.pluginManager.*`、`remote.connectors.{watchServers,saveServer,setServerEnabled,removeServer}`、`remote.mcpManager.probe`、`remote.connectorAccounts.watch` | 各包源码 / `.d.ts` | 签名匹配（注：`contextMenus` 内部调用了有缺陷的 `openTabIn`） |

### 2.3 遗留死代码

- `openSettingsSection`（[cockpit-dock.ts:330-424](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L330-L424)）：共 90+ 行零调用死函数，内部轮询根本不存在的 `[data-section-id]` / `[data-settings-section]` DOM 属性、匹配本地化 `aria-label="账号菜单"` 并派发合成快捷键。

---

## 三、用户触发动作的静默吞错 `catch` 清单

全仓 `src/client/` 检索出 96 处 `catch`，其中用户点击/提交动作上**直接吞错或给出错误反馈**的高危点共 14 处：

1. **[config-bay-view.ts:69-76](../../../../packages/dsh-deals-butler/src/client/config-bay-view.ts#L69-L76)**（`handleCopyBrief`）：`void navigator.clipboard.writeText(...)` 未接 `.catch()`，且同步 `setCopiedBrief(true)`——**实测同时触发未捕获 Promise Rejection 并谎报「已复制」**。
2. **[sandbox-view.ts:483](../../../../packages/dsh-deals-butler/src/client/sandbox-view.ts#L483)**（`复制底牌`）、**[deal-brief-drawer.ts:975](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts#L975)**（`复制话术提纲`）、**[archetype-hub-view.ts:680](../../../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts#L680)**（`handleCopy`）：剪贴板失败静默重置，无任何错误提示（对比 `customization-view.ts:410` 有 `copyStatus === 'err'`）。
3. **[cockpit-dock.ts:1939,1957](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1939-L1958)**（会话右键菜单打开台账/沙盒）：吞掉 `openTabIn` 与 fallback `safeOpenRightTab` 失败。
4. **[toolview.ts:316](../../../../packages/dsh-deals-butler/src/client/toolview.ts#L316)**（证据页 `分屏对照原表`）：吞掉 `openResource` 异常，无提示。
5. **[cockpit-dock.ts:289,300](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L289-L300)**（`safeOpenRightTab` / `safeToggleRightbar`）：全部调用方丢弃 `false` 返回值，失败完全静默。
6. **[cockpit-dock.ts:811](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L811)**（底部 `伴读台` 按钮）：吞掉开关右栏异常。
7. **[session-fusion.ts:1000,1096,1166,1238](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L1000)**（Hero 卡片、预检条、页头胶囊、会话面板按钮打开右栏）：4 处各自吞错无提示。
8. **[session-desk-view.ts:359,371,377](../../../../packages/dsh-deals-butler/src/client/session-desk-view.ts#L359-L377)**（`sendDraftAndReturnToChat`）：`openView('chat', ...)` 失败时静默留在研判页。
9. **[cockpit-dock.ts:916](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L916) 与 [1514](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1514)**（`DealsDossierTab` / `DealsSandboxTab` 写入草稿）：失败回退 `store.setPendingSeedPrompt(sid, text)`，但已挂载活跃会话若未触发重新消费，草稿永远不出现。
10. **[deal-board-view.ts:774](../../../../packages/dsh-deals-butler/src/client/deal-board-view.ts#L774)**（`Day0ColdStart.submit`）：保留草稿但吞掉拒绝错误，不显示 `res.message`。
11. **[ask-draft-lifecycle.ts:44,103](../../../../packages/dsh-deals-butler/src/client/ask-draft-lifecycle.ts#L44)**：保留草稿但吞掉 `launch()` 拒绝错误，抽屉/首页追问无错误提示。
12. **[session-fusion.ts:579,596,721](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L721)**（`+ 新会话` 与快捷启动）：`initializeDefault().catch(() => {})` 失败后最长干等 3 秒定时器再静默降级。
13. **[connector-model.ts:2145,2164,2196-2197](../../../../packages/dsh-deals-butler/src/client/connector-model.ts#L2145)**（`selectPanel` 切换主面板）：失败静默 `/* noop */`。
14. **[cockpit-dock.ts:1717](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1717)**（设置页跳转 `props.close()`）与 **[index.ts:1166,1178](../../../../packages/dsh-deals-butler/src/client/index.ts#L1166)**（`localStorage` 读写摸底勾选失败静默丢弃持久化）。

---

## 四、DSH 暗色主题与 `--dsw-*` 令牌契约对账（四层自我印证假绿闭环）

这是本次深挖最具代表性的系统性契约失配——**产品 CSS、单测、E2E 探针三处同时假设了一个根本不存在的 DSH 暗色选择器 `[data-theme="dark"]`，彼此印证制造了“暗色对比度全部通过”的假绿闭环**。

### 4.1 安装版 DSH `0.3.0-rc.4` 的真实主题契约

- **暗色选择器是 `body[data-ds-dark-theme]`，而非 `html[data-theme="dark"]`**：见 `@deepseek-ai/dsh-client-ui-theme/src/boot-theme.ts:42`（`document.body.toggleAttribute('data-ds-dark-theme', dark)`）与 `@deepseek-ai/dsh-client-ui-layout/src/client/theme-presenter.ts:19,86-90`（`DARK_ATTRIBUTE = 'data-ds-dark-theme'`，`html` 上只写 `data-ds-theme-source`）。
- **全部 240 个 `--dsw-*` 令牌均定义在 `body` 与 `body[data-ds-dark-theme]`，而非 `:root`**：见 `@deepseek-ai/dsh-client-ui-theme/src/styles/design-platform.css:4,90,331`。因此任何经 `props.useDocumentPortal()` 挂到 `document.body` 的弹层天然继承全部最新主题令牌；相反，写在 `:root` 下的 `--dbt-*` 永远读不到 `--dsw-*`，**永久冻结在浅色回落值（`#0f1115` / `#fff`）**。
- **逐词对账 `styles.ts` 与 `design-platform.css`（240 个真实令牌），共检出 3 个不存在的幽灵令牌**：
  - `--dsw-alias-state-warning-primary`（13 处：[styles.ts:2806-3183](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2806-L3183)）：真实 DSH 仅提供 `--dsw-alias-state-warn-primary` / `--dsw-alias-state-warn-label` / `--dsw-alias-state-warn-secondary` / `--dsw-alias-state-warn-tertiary`（`design-platform.css:297-300,452-455`）。
  - `--dsw-alias-state-warn-strong`（2 处：[styles.ts:2326,2335](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2326-L2335)）：同上不存在。
  - `--dsw-alias-button-info-text`（1 处：[styles.ts:3414](../../../../packages/dsh-deals-butler/src/client/styles.ts#L3414)）：暗色下真实 `--dsw-alias-button-info-fill` 变为亮蓝 `rgb(122,170,255)`（`design-platform.css:370`），幽灵令牌回落 `#ffffff` 导致对比度塌到 `2.33:1`；DSH 真实反色文本令牌 `--dsw-alias-label-primary-inverted` 在暗色下自动切深色 `rgb(53,54,56)`（`design-platform.css:261,416`）。

### 4.2 四层闭环是如何互相掩盖的

| 层 | 位置 | 做了什么 | 后果 |
|---|---|---|---|
| 1. 产品 CSS | [styles.ts:857,1407-1434,1463](../../../../packages/dsh-deals-butler/src/client/styles.ts#L1401-L1470) | 在 `:root` 冻结 `--dbt-*` 浅色回落；再打一个 26 类名补丁白名单（漏掉 `.dbt-ac-card` 与 `.dbt-tv-canvas-wrap`）；并在 `:857` 写死规则 `[data-theme="dark"]` | 真实 DSH 暗色下白名单外元素退回浅色 `#0f1115` 字色，`.dbt-ac-card .dbt-btn` 跌到 `1.04:1` 几乎隐身 |
| 2. 客户端单测 | [w4-client-contract-hardening.client.test.ts:31-35](../../../../tests/client/w4-client-contract-hardening.client.test.ts#L31-L35) | 直接用正则断言 CSS 中必须包含 `[data-theme="dark"] .dbt-v8-urgent-card.is-warn .dbt-v8-urgent-meta` | 把死规则锁成“必须保留的契约” |
| 3. E2E 量具 | [session.ts:944-960](../../../../probes/e2e/session.ts#L944-L960) | `setColorScheme()` 人工注入 `document.documentElement.setAttribute('data-theme', scheme)`，且暗色切换等待超时被 `.catch()` 静默吞掉 | 历史全部“暗色对比度通过”都在一个真实用户永远不会看到的伪 DOM 属性下跑出的假绿 |
| 4. 真实运行态 | 隔离 Chrome 仅启 `prefers-color-scheme: dark`（不注入假 `data-theme`） | 实测 `body[data-ds-dark-theme]: true`、`html[data-theme]: null`、`:root --dbt-ink: #0f1115` | 当场抓出 4 个页面 WCAG AA 低对比缺陷（`1.04:1` / `2.33:1` / `3.13:1` / `3.14–3.63:1`，详账见材料 2） |

*(注：`@deepseek-ai/dsh-client-ui-theme/src/client/index.ts` 同时导出了标准 `--dsw-*` token 清单 `BUILTIN_INSPECT_TOKENS`，`design-platform.css` 可作为 L2 真契约门禁的机器可读唯一事实源，零运行时依赖。)*
