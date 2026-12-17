---
topic: ux-ui-v1-prototype
intent: DSH 0.3.0-rc.2 界面载体、导航与会话能力的第一版 UX/UI 设计依据
---

# DSH 0.3.0-rc.2 界面载体、导航与会话能力

> 只读调研。运行版本：`@deepseek-ai/dsh` 0.3.0-rc.2（`$DSH/package.json`，`DSH_PROFILE=web`）。本文 `$DSH` 指 `/Users/bowhead/.nvm/versions/node/v24.23.0/lib/node_modules/@deepseek-ai/dsh`；包路径均在 `$DSH/node_modules/@deepseek-ai/` 下。实时证据来自本会话 `cordis_inspect` 的 client `Service` / `Slots` / `Theme` provider；源码与文档为第一来源。未修改 profile、未安装、未启动服务。

## 研究问题

第一版「生意管家」计划以 root-scoped 的老板周报面板（钱够不够 / 哪单要出事 / 这笔报价能不能接）为入口，需要确认 DSH 0.3.0-rc.2 实际提供的：主面板与侧栏、会话跳转与 preset 选择、证据文件打开、会话内富结果、会话内面板与空白页/输入区槽位、主题 token 与布局约束。

## 结论摘要

| 能力 | 可用 API / slot | 状态 | 对第一版含义 |
|---|---|---|---|
| 主面板 | `main`（keyed，root） | 可用，已注册 | 周报三问可放这里；无 Session 绑定 |
| 侧栏入口 | `sidebar.panellist`（list，root） | 可用，已注册 | 入口 id 必须等于 `main` key |
| 侧栏数字/指示 | `sidebar.panellist.trailing`（list，root，inline） | 可用，未注册 | 只能非交互内容（如计数） |
| 从面板开/选会话 | `ctx.uiWorkspace.startSession` / `connectWorkspace` / `openWorkspace` | 可用，已有官方插件用法 | 「问管家」= 导航到 Conversation，不能内嵌聊天 |
| 指定 deals preset | `StartSessionOptions.agentPreset` | 可用 | Host 组合 preset；空白会话按 preset 复用/新建 |
| 预填问题 | `StartSessionOptions.prompt` + `whenDraftExists` | 可用 | 只预填草稿，不自动发送；默认 `keep` |
| root 面板取 workspace | `useWorkspaces`、`useSessions` 标准 props | 可用 | 无公开「当前 workspace」getter；可传 `undefined` 继承 |
| 打开工作区文件/右侧栏预览 | `ctx.sidebarRight.openResource` 等 | 仅会话内可用 | root 面板无 on-screen Session，右侧栏不渲染 |
| 读工作区文件 | `remote.workspaceFiles.*`、`useResource<'file'>` | 需 Session id 授权 | root 面板无天然 session 授权；当前宿主路由是现成路径 |
| 会话内工具富卡片 | `tool.call.toolview`（keyed，session） | 可用且文档化 | 以 wire name 注册；无 key 走通用卡片 |
| 会话内自定义节点 | `conversation.chat.node` + `uiConversation.events.register` | 可用 | 用于自定义 Conversation 节点，不是任意工具结果入口 |
| 会话内面板 | `conversation.session.panel.section` | 可用 | 只能加到内置 Session 面板；无独立持久面板 |
| 空白页/输入区 | `conversation.hero.frame`、`conversation.composer.dock`、`conversation.input.dock` 等 | 可用（需 Session） | `hero.frame` 是 HOC；`composer.dock` 是推荐的低风险位置 |
| 主题 | 14 个 `--dsw-alias-*` / `--dsw-specific-*` 颜色 token | 可用 | 当前插件颜色变量全部在列；`--dsh-frame-top-clearance` 是布局几何变量 |
| 证据抽屉 | 面板内自绘，或 `shell.overlay` | 可用（自绘） | 不能复用宿主右侧栏文件预览 |

## 1. 主面板与侧栏

- `main` 是 root 作用域的 keyed slot，注册字段只有必填 `key`；catalog 写明「The reserved `conversation` key hosts the Conversation; other keys receive no Session binding.」（live `Slots.listSubTree(root="main")`）。`main` 的 owner props 为空；标准 props 含 `useSessions`、`useWorkspaces`、`usePanelInfo`、`useResource`、`useTheme` 等，但不含 `useSession`/`useChat`/`sessionId`（`docs/subsystems/slots.md:145-170`）。
- 当前插件在 `main` 注册 `key: 'deals'`，并注册 `sidebar.panellist` 的 `id: 'deals'`、`order: 5`、`label: () => t('panel')`；`main` 注册不带 owner props（`packages/dsh-deals-butler/src/client/index.js:1079-1090`）。
- `sidebar.panellist` 是 root 作用域的 list slot，注册字段 `id`、`order`、`label`；侧栏自己拥有按钮，label 是可见文字、可访问名和折叠态 tooltip。其组件收到的 owner props 是 `{ size: number; active: boolean }`（`SidebarPanelIconOwnerProps`）。同一 `id` 指向 `main` 的对应 key；选一个没有 `main` 注册的 id 会抛错且不改变选择。没有任何 panel 注册时，整段导航列表不渲染（`dsh-client-ui-sidebar/README.md:42-46`；`src/client/contract/slots.ts:50-61,115-129`）。
- 当前插件给 `sidebar.panellist` 注册的组件是 `Icon({ size = 16 })`，只用了 `size`，没有用 `active`（`.../client/index.js:602,1090`）。
- 图标没有单独的 metadata 字段：`sidebar.panel.icon` Factory 拥有 `sidebar.panellist` 列表，按 `id`、`size`、`active` 渲染已注册组件，侧栏行与 More 菜单共用（`sidebar/README.md:85`；`docs/subsystems/slots.md:13`）。label 只用于行标题/可访问名，图标完全由组件决定。
- `sidebar.panellist.trailing` 是 root 作用域的 list slot，`inline: true`，用同一个 panel `id` 注册，owner props 是 `{ wide: boolean; active: boolean }`。catalog 与 README 都明确：它是「非交互」的行内内容（例如计数），渲染在行按钮内部，文字会成为按钮的可访问描述，装饰部分必须 `aria-hidden`，不能包含可交互元素；展开时排在标题后、悬停让位给 unpin 操作，折叠 rail 时叠在图标右上角（`sidebar/README.md:44`；`sidebar/src/client/contract/slots.ts:53-61,123-129`；live `Slots.listSubTree(root="sidebar.panellist.trailing")`）。当前插件未注册。
- 若要给侧栏加「More」菜单，应使用 `sidebar.panellist.actions`（root list）；但一旦有注册，侧栏会出现 More 且普通面板可被 unpin，行内会出现 unpin 操作（`sidebar/README.md:46`）。第一版不必碰。

## 2. 会话跳转与 preset 选择

- `ctx.uiWorkspace`（Client service，`dsh-client-ui-workspace`）方法签名（live `Service.listService(service="uiWorkspace")` 与 `src/client/navigation.ts:42-155`）：
  - `openSession(target: SessionTarget): void`
  - `openWorkspace(workspaceId, beforeOpen?: (sessionId) => void, options?: Pick<StartSessionOptions,'agentPreset'>): Promise<void>`
  - `connectWorkspace(workspaceId, options?: Pick<StartSessionOptions,'agentPreset'>): Promise<SessionId>`
  - `startSession(workspaceId?: WorkspaceId, options?: StartSessionOptions): void`
- `StartSessionOptions extends DraftInitializationOptions { agentPreset?: string }`；`DraftInitializationOptions = { prompt?: string; clearPreviousDraft?: boolean; whenDraftExists?: 'replace' | 'append' | 'keep' }`（`navigation.ts:35-39`；`dsh-client-ui-conversation/src/client/contract/input.ts:250-265`）。`prompt` 只写入未发送的草稿，不会发送（`.../input/facade.ts:355-370`）。默认 `whenDraftExists` 是 `keep`（除非 `clearPreviousDraft: true`），所以已有草稿时只给 `prompt` 可能被保留而不生效；要替换必须显式 `whenDraftExists: 'replace'`。
- `startSession` 的 workspace 选择顺序：显式 `workspaceId` → 当前 Session 所在 Workspace → 最近活跃 Workspace（按各 workspace 内 Session 的 `updatedAt` 取最大；无 Session 时用 workspace `createdAt`）→ 都没有则清到空白 New Session 页；若同时要求初始化草稿，则提示 `draft.workspaceRequired` 并返回（`navigation.ts:373-404,623-642`）。
- 空白会话复用：`connectWorkspace` 取「在该 Workspace、未归档、`blank`、`cwd === workspace.path`、且未记录 preset 或记录的就是请求 preset」的第一个空白会话；Host 在可复用时会复用它，否则新建。相同 Workspace + preset 的并发调用共享一次尝试（`navigation.ts:224-286`）。Host 组合请求的 preset，否则用默认 preset；Host 拒绝（如 `agent-preset/not-found` / `invalid`）会抛错或显示 Workspace notice（`navigation.ts:295-307`；`sidebar`/`ui-workspace` 源码）。
- 有现成的「从全局面板带 preset 开新会话」官方用法：agent-preset 插件在 Plugins 页的 Add 菜单里调用 `scope.uiWorkspace.startSession(undefined, { clearPreviousDraft: false, agentPreset: 'cordis' })`（`dsh-client-ui-agent-preset/src/client/index.ts:240-245`；其 README:58）。这证明 root 全局面板可以调用 `startSession` 并把主列导航到 Conversation；对 `deals` preset 可用同样的 `{ agentPreset: 'deals' }` 形式（preset id 见 `packages/dsh-deals-butler/presets/deals.patch.yml` 的 `id: deals`）。
- `sessions.create(opts?: { workspaceId?, cwd?, sessionId?, agentPreset? }): Promise<SessionId>` 也在 `ISessions` 契约中，`ClientSessions` 实现了它（`dsh-api-session-controller/src/client/contract/sessions.ts:99-111`；`src/client/sessions/service.ts:255,456-467`），但本会话 live inspect 的 `sessions` 方法目录没有列出 `create`（连同 `refresh`/`subagentAddress`/`scopeOf`/`sessionOf` 也未列）。以契约源码为准，但使用前应对运行实例再确认；且 `create` 只创建，不负责打开，需另配 `uiWorkspace.openSession` 或 `openWorkspace`。
- `openSession(sessionId)` 只负责选中并显示已有会话，不会创建；`connectWorkspace` 只解析/创建并返回 SessionId，不负责导航；`openWorkspace` 才创建（或复用）并导航（`navigation.ts:224-286,313-338`）。因此「打开最近一次 deals 会话」需要先用 `useSessions`/`useWorkspaces` 找到 id，再 `openSession`；这属于 root 面板可见的数据。
- root 面板如何拿 workspace id：每个槽位都有标准 prop `useWorkspaces`，快照为 `{ items: WorkspaceView[]; archivedSessionIds; pinnedSessionIds; state; phase; error }`，`WorkspaceView` 含 `workspaceId`、`path`、`sessionIds`（`dsh-api-workspace-controller/src/client/model.ts:34-43`；`service.ts:48-50`）。`useSessions` 快照含每个 Session 的 `cwd`、`blank`、`updatedAt`、`projectionValues.agentPreset`。当前/最近 workspace 的解析在 `UiWorkspaceService` 内部（`mainReference` 私有），没有公开 getter；root 面板可直接传 `undefined` 让 `startSession` 继承，或自己按路径/标题匹配 workspace，再或按 `recentWorkspace` 同一逻辑计算最近 workspace（后者是根据源码的推断）。`usePanelInfo` 只给出 `activePanelId`（`null` = Conversation），不是当前 Session id（`dsh-client-ui-layout/src/client/service.ts:19-22`）。

## 3. 证据文件打开

- **root 面板没有可用的宿主文件查看器 API。** 右侧栏的 `ctx.sidebarRight`（`openResource` / `openTab` / `openContent`）全部操作「on-screen Session」；`mounted` 在全局 `main` 面板占据主列时为 `undefined`，`openResource`/`openTab` 在无 Session surface 时抛 `sidebarRight: no session surface is mounted`。`rightbar.session` 也只在 Conversation 被选中时渲染；README 明确「No surface without a session. State is keyed by session id, so the hero screen shows nothing on the right.」（`dsh-client-ui-sidebar-right/src/client/service.ts:224-234,402-407,918-925`；`README.md:63,154`；`dsh-client-ui-layout/README.md:65`）。
- `workspaceFiles` 是 Host 服务，但每个方法都把 Session 身份带上 wire：`remote.workspaceFiles.read(sessionId, path, range, signal)`、`stat`、`readBytes`、`list`、`search`、`changes`。文件资源地址是 `dsh-resource://file/session/<sessionId>/<path>`；`absolute/<path>` 没有授权 Session，会以 `workspace-file/unknown-workspace` 失败（`dsh-api-workspace-files/README.md:28,39,95-97`）。Client 侧 `useResource<'file'>(address)` 也依赖该地址（标准 prop 可见，但 root 面板没有 Session 绑定）。因此 root 面板若想读证据文件，要么让用户/插件先确定一个授权 Session id（不属于 root 面板的天然上下文），要么由插件自己的 Host 路由提供内容；后者正是当前 `/deals-butler/snapshot` 的做法（`packages/dsh-deals-butler/src/host/index.js:52-108`）。
- **会话内**有文件打开能力：Chat 节点与 toolview 的 owner props 都含 `openFile(path, options?)`，Chat 的实现是 `fileAddressFor(sessionId, directory, path)` 后调用 `ctx.sidebarRight.openResource(url)`（`dsh-client-ui-chat/src/client/apply.ts:284-300`；`.../contract/slots.ts:63,251,358`；`dsh-client-ui-tool/README.md:40-54`）。另有 `deliverables.file.actions`（session list）用于按授权的 Session 事件坐标打开交付文件，以及 `sidebar.right.pane.tab` 的 `files` 页面与 `sidebar.files.*` Factory（`dsh-client-ui-deliverables/README.md`；`dsh-client-ui-sidebar-files/README.md`）。这些都不是 root 面板能直接调用的。
- 原生打开：`remote.desktopFiles.open({ path, action? })`（以及 `applications`、`canOpen`）可把已校验的 Host 路径交给桌面应用，仅桌面可用且要求文件系统映射；它不是产品内文件预览（`dsh-api-workspace-files/README.md:39,93-101`；`dsh-client-ui-open-in-app/src/client/index.ts:49`）。
- 结论：v1 的证据查看若要留在 root 面板，必须在面板内自绘（或放进 root 作用域的 `shell.overlay` 浮层），内容由插件 Host 路由提供；无法调用宿主右侧栏文件预览。

## 4. 会话内富结果

- `tool.call.toolview`：keyed slot，session 作用域，key 是 wire tool name（含自定义工具），未注册的 key 走通用卡片；注册后替换该工具的默认卡片。它由 `conversation.chat.node` 的 `tool-call` 节点通过 `tool.call.toolview` 分派（live `Slots.listSubTree(root="tool.call.toolview")`；`dsh-client-ui-tool/README.md:12,40-54,80`）。
- toolview 收到的 owner props：`callId`、`toolName`、`phase`（`'preparing' | 'start' | 'result'`）与对应 `block`（`PreparingToolCall` / `StartedToolCall` / `ToolResultNode`）、可选 `cwd`/`home`、`openFile`、`loadImage`、`inspect`、`useDisclosure`；`block` 提供 `name`、惰性 `args` 读取器、`argsRaw`、`callId`、`parentCallId`、`subCalls`，result 还含 `content`、`isError`、`error`、`meta`、`call`、`callTime`（`dsh-client-ui-tool/src/client/contract/slots.ts:15-25,54-86`；`dsh-client-ui-conversation/src/client/contract/records.ts:163-190,283-312`）。注册组件不拿 `ctx`，只能通过 props 与注入工厂拿数据（`dsh-client-ui-tool/README.md:40-54`）。
- 该机制有文档：`docs/cookbook/adding-a-tool.md:94-98` 说明 Web Client 不消费 `presentCall`/`presentResult`，Client 插件按 wire tool name 注册 `tool.call.toolview`，从 `ToolCallBlock` 的 arguments、content、error、metadata、PTC `parentCallId` 与 Session 路径事实派生组件；`output.presentationMeta` 可把有界的结构化结果事实写进 `result.meta`，供回放时使用。文档也要求对畸形/不支持的输入回退通用行。因此三问答案若将来在会话内用富卡片呈现，`tool.call.toolview` 是按 wire name 注册的正规路径；未找到正式的稳定性承诺，只有包 README/槽位 catalog 的契约与替换风险标注。
- `conversation.chat.node`：keyed，key 为固定 `ChatNodeKind` 表；自定义节点需先用 `ctx.uiConversation.events.register(definition)` 注册一个 Conversation 节点定义（`kind`、`target`、`match`、`start`/`update`、`buildViewNode`），再在 `conversation.chat.node` 以该 `kind` 注册渲染器（`docs/subsystems/conversation.md:150-260`；`references/practices.md:38`）。它面向自定义 Session 事件，不是渲染任意工具结果的通用入口；对既有工具结果应使用 `tool.call.toolview`。另外 `conversation.chat.turnTail`（list，session）可在 Turn 末尾加卡片，`conversation.chat.assistant-actions`（list，session）可加助手消息动作。
- 结论：三问工具结果未来可直接用 `deals_overview` / `deals_health` / `deals_quote` 的 wire name 注册 toolview；无需新增 Session 事件类型（`practices.md:21` 也限制新事件类型）。是否要这样做留待设计。

## 5. 会话内面板、空白页与输入区

- `conversation.session.panel.section`：list，session 作用域，注册 `id`、`order`、必填 `label`；owner props 为 `{ presentation: 'docked' | 'overlay'; dismissOverlay: () => void }`。它用于「静态环境或工作区上下文」分区，空内容时整节（含标题）不显示；内置 Environment 永远排第一；读者可拖拽排序（`dsh-client-ui-session-panel/README.md:50-55`；`src/client/slots.ts:70-108,221-239`；live inspect）。`conversation.session.panel.section.actions`（keyed by section id）是标题尾部只读内容，不是控制按钮。实时工作列表应使用 `sessionPanelActivities` 服务（`README.md:57-95`）。该面板只存在于 Chat View；窄屏/无空间时以 overlay 出现；trajectory View 不显示（`README.md:39-41`）。
- `conversation.session.panel.details` 与 `.fold` 不是 slot，而是 root 作用域的 Component Factory：`details` 是行 hover card 内容（`title`/`status`/`lines`/`facts`），`fold` 是折叠列表控制（`expanded`/`label`/`name`/`onToggle`），用 `renderFactorySlot` 渲染（`src/client/slots.ts:93-108,155-188`；`README.md:93-95`；本会话对这两个名字的 slot 查询返回 unavailable，与源码一致）。
- 「在会话里加一个持久面板」的可用方式是：在 Session 面板加一个 `conversation.session.panel.section`，或注册一个右侧栏 tab type（`ctx.sidebarRightTabs.register({ id, kind, patterns?, title, ... })`，body 注册到 `sidebar.right.pane.tab`，key 为 type id），并用 `ctx.sidebarRight.openTab/openResource` 在 on-screen Session 打开（`dsh-client-ui-sidebar-right/README.md:83-97`）。两者都要求当前有 Session 且 Conversation 在主列；没有独立的「插件全局会话内面板」。
- 会话级入口还可放 `conversation.session.header.actions`（list，session）或 `conversation.session.header.utilities`（list，session）；`conversation.session.header.corner` 是 single 座位（live `Slots.listSubTree(root="main")` 的子树；`docs/subsystems/slots.md:230-260`）。这些只在 Conversation 的会话头部出现，与 root 面板无关。
- 空白页/输入区相关：
  - `conversation.hero.frame`：HOC，root 作用域，包裹 Conversation 滚动体，owner prop `{ hero: boolean }` 表示是否空白独立首页；注册 `id`/`key`/`order`，可包裹或替换 children（live `Slots.listSubTree(root="conversation.hero.frame")`；`docs/subsystems/slots.md:271`）。不是专用「首页内容 list」，使用需谨慎。
  - `conversation.hero.options`：list，session 作用域，New Session 行内右侧的紧凑选项，只有存在 Session 时才渲染（live inspect）。
  - `conversation.hero.agentPreset`（single，session-maybe）与 `conversation.hero.workspace` 是已占用座位（agent-preset/workspace 包拥有），不是增量内容位。
  - `conversation.composer.dock`：list，session 作用域，输入框卡片下方的环境条目；固定浮层必须 portal 到 document.body；`references/ui-plugin.md:5` 把它列为简单插件可优先选的「有分配空间」槽位（live inspect）。
  - `conversation.input.dock`：list，session 作用域，输入框上方全宽条目，owner props `{ session: SessionSnapshot; input: InputState }`；适合横幅/快捷问题条（live inspect）。
  - `conversation.input.left` / `conversation.input.right`（list，session）是输入框工具行的紧凑控件；`conversation.input.placeholder`（chain，session）可给空编辑器提供非交互提示（live inspect）。
  - 这些 session 槽位需要存在 Session；完全无 Workspace/Session 的纯空白页没有 composer。按 preset 显示内容需要插件自己用 `useProjection`/会话数据判断 preset（推断，未在官方文档找到「preset 专属槽位」机制）。

## 6. 主题、字体与布局

- `cordis_inspect` client `Theme.listTokens` 当前返回 14 个颜色 token，全部 `requiresLightAndDark: true`：`--dsw-alias-bg-base`、`--dsw-alias-bg-layer-1`、`--dsw-alias-bg-layer-2`、`--dsw-alias-bg-overlay`、`--dsw-alias-border-l1`、`--dsw-alias-border-l2`、`--dsw-alias-brand-primary`、`--dsw-alias-label-primary`、`--dsw-alias-label-secondary`、`--dsw-alias-state-error-primary`、`--dsw-alias-state-idle-primary`、`--dsw-alias-state-success-primary`、`--dsw-alias-state-warn-primary`、`--dsw-specific-sidebar-fill`。列表只含颜色，不含字号、间距或圆角 token。
- 指导：插件应使用 `--dsw-alias-*` 主题 token，字面颜色只用于 artwork；复制同类宿主页面的间距、字号与行模式；不要 `require('@deepseek-ai/dsh-client-ui-primitives')` 或其他 Client 包，自己写控件并沿用 `--dsw-alias-*`；不要用 iframe 嵌入 Host 提供的 HTML 页（会丢主题 token、明暗切换与 `ctx.locale`）；不要替换应用根或向 `document.body` 追加第二个应用（`references/practices.md:31-38`；`references/ui-plugin.md:9-13`；`references/verification.md:5-7`）。
- `ui-theme` 提供主题/字号/字体设置，并发布 `--dsh-content-font-size`、`--dsh-code-font-size`、`--dsh-font-family-*` 等；字体字号由宿主设置控制（`dsh-client-ui-theme/README.md:28,34,68,92`）。主题 README 引用的 `docs/web-styling.md` 在本 npm 安装中未随包提供，无法核对其中圆角/间距细节。
- 当前插件使用的 CSS 变量：12 个 `--dsw-alias-*`（均在 token 列表内）加 `--dsh-frame-top-clearance`。后者不是颜色 token，是 layout 在根元素上发布的框架顶部预留高度（macOS 48px / Windows 标题栏高度），供 main 面板里的入口页做顶部内边距（`dsh-client-ui-layout/README.md:43,47`；`AppFrame.module.css:102-114`）。当前插件没有字面颜色；字号使用 10.5–26px 的字面 px，未接 `--dsh-content-font-size`，因此宿主字号设置不会缩放该页面（据 `.../client/index.js:204-511` 与 theme README 推断）。

## 7. 约束

1. **root 面板无 Session 上下文**：`main` 的非 `conversation` key 不绑定 Session（live catalog）；`useSession`、`useChat`、`useConversation`、`useInput`、`sessionId`、`useProjection` 都只在 session/session-maybe 槽位出现。root 面板只能通过 `useSessions`/`useWorkspaces` 看到列表。
2. **右侧栏/文件预览与会话绑定**：全局面板占据主列时 `sidebarRight.mounted` 为 `undefined`，`openResource`/`openTab` 抛错，右侧栏不渲染；不能在 root 面板直接打开证据文件或宿主文件树。
3. **文件读取需要 Session 授权**：`workspaceFiles` 所有方法都带 Session id，`absolute/<path>` 地址失败；root 面板要展示证据，最直接的是沿用插件自己的 Host 只读路由（当前 owner-only `/deals-butler/snapshot`）。
4. **不能嵌入聊天**：主列同一时间只有一个 `main` 面板；插件无法在自定义面板里放 Conversation，也不能让右侧栏在无 Session 时出现。「问管家」只能是跳转（`uiWorkspace.startSession`/`openSession`）。
5. **preset 与空白会话**：`startSession` 会复用空白会话而不是保证新建；已有非空草稿时默认 `keep`，`prompt` 可能不生效；preset 不在 Host roster 会被拒绝；`startSession` 返回 `void`，要拿 Session id 需用 `connectWorkspace`/`openWorkspace`。`sessions.create` 存在于契约但 live inspect 方法目录未列出，使用前需再确认。
6. **槽位所有权**：必须 `ctx.slots.inject(key, () => ctx.slots.register(...))`；`main` 的 `conversation` key、`sidebar`、`conversation.chat.aside`、`conversation.hero.agentPreset` 等是宿主已占用/保留位置，替换会遮蔽宿主 UI。`sidebar.panellist.trailing` 只能非交互内容。
7. **客户端清单**：`package.json` 的 `dsh.client` 声明 `platform`、`immediately`、`inject`（只排序激活），`./client` 导出是 `window.__ModuleLoader__.load` 的懒工厂，id 必须等于包名；不能重复装 React；非基线运行时导入需声明 `dsh.client.external`（`references/ui-plugin.md:3-13`；`packages/dsh-deals-butler/package.json:38-46`）。当前插件 `inject: ['slots','locale']`，若要用 `uiWorkspace`/`sessions` 等需相应注入。
8. **多分区周报、证据抽屉、追问入口本身都可做**：多分区只是同一 `main` 组件内部组织；证据抽屉可在面板内自绘或使用 root 的 `shell.overlay`（live slot：frame-wide floating layer，list，root）；追问入口必须走会话跳转。难点是它们不能在 root 面板里复用会话级 UI（右侧栏、composer、会话面板）。

## 当前插件现状（对照）

- Client：`window.__ModuleLoader__.load({ id: '@local/dsh-deals-butler', ... })`；`inject: ['slots','locale']`；在 `main` 注册 `key: 'deals'`，在 `sidebar.panellist` 注册 `id: 'deals'`、`order: 5`、`label` 与 `Icon` 组件；未使用 `sidebar.panellist.trailing`，未注册任何会话槽位或 toolview（`packages/dsh-deals-butler/src/client/index.js:1-6,1072-1091`）。
- Host：`ctx.webServer.register` 一个 `kind: 'exact'`、`auth: 'required'`、owner-only 的只读 GET `/deals-butler/snapshot`，不接收路径参数，不写回（`packages/dsh-deals-butler/src/host/index.js:52-108`）。这是 root 面板当前唯一的数据入口。
- 面板页脚只有「需要解释或追问时，在新会话里选择『生意管家』」的静态文案（`.../client/index.js:184,1009-1013`），没有调用 `uiWorkspace` 的代码。
- 客户端清单 `dsh.client`：`platform: 'web'`、`immediately: true`、`inject` 顺序依赖 locale/layout/sidebar；`./client` 导出在 `package.json:38-46`。未使用 iframe。

## 对第一版 UX/UI 的含义（事实层面，不做视觉方案）

- 三问周报放 root `main` 面板是 DSH 现有机制的常规用法；当前实现已经覆盖主面板、侧栏入口、owner-only Host 路由与双语。
- 当前页脚只有文案「需要解释或追问时，在新会话里选择『生意管家』」（`client/index.js:184,1009-1013`），没有可点击的会话入口。若第一版要「问管家」，可用 `ctx.uiWorkspace.startSession(undefined, { agentPreset: 'deals', prompt, whenDraftExists: 'replace' })` 之类的跳转+预填，而不是嵌入聊天；若需要拿到新会话 id，用 `connectWorkspace`/`openWorkspace`。工作区可通过 `useWorkspaces` 选择后显式传入。
- 证据查看若要一键打开原文，第一版只能做成面板内证据抽屉/浮层，文件内容需由插件 Host 路由提供（或先建立会话再用 session 授权读取）；不能承诺打开宿主右侧栏文件预览。
- 侧栏可加一个非交互计数/状态（`sidebar.panellist.trailing`），但它不能点击；交互入口只能是侧栏的 panel 行本身或面板内按钮。
- 将来若要在会话里呈现三问富卡片，用 `tool.call.toolview` 以 `deals_*` wire name 注册是文档化路径；需要从 `block` 的 `args`、`content`、`meta` 取数据并处理 preparing/start/result 三个阶段。
- 主题应继续只用 `--dsw-alias-*` token（当前已满足），顶部内边距可继续用 `--dsh-frame-top-clearance`；字体是字面 px，与宿主字号设置不一致（事实）。

## 未验证 / 未知

- `ctx.sessions.create` 在运行实例上的实际可用性：契约源码与实现存在，但本会话 live inspect 的 `sessions` 方法目录未列出；未在 root 面板里实际调用验证。
- 从 root 面板直接使用 `remote.workspaceFiles.*` 或 `useResource<'file'>` 读取某个已知 Session 的文件：API 形式上允许（需 Session id），但未验证跨面板调用、权限与资源生命周期；且不属于 root 面板的天然上下文。
- `ctx.sidebarRight.openResourceIn(sessionId, ...)` 或类似显式 session 的方法：控制器上有但不在 `ISidebarRight` 公开面，且依赖该 Session 的 store 已 adoption；未验证从 root 面板调用。
- `shell.overlay` 作为证据抽屉的实际布局/焦点/滚动行为；只确认槽位存在与用途说明，未在页面验证。
- `conversation.hero.frame` 是否适合做空白首页 onboarding：只确认 HOC 与 `hero` 标志，未验证具体渲染与可访问性。
- `conversation.session.panel.section` 中放业务周报的体验（面板在 Chat View 才出现、窄屏为 overlay、可被用户拖拽排序、空节隐藏）未做视觉/交互验证。
- 主题 token 列表外的字号/间距/圆角规范：`Theme.listTokens` 只返回颜色；`docs/web-styling.md` 未随 npm 安装提供，无法引用具体规则。
- 当前页面使用 `--dsh-frame-top-clearance` 与字面 px 字号在真实浏览器中的视觉表现未验证（无浏览器控制）。
- 本调研未检查当前 deals 插件在真实会话中注册 toolview 后的表现；只确认槽位与契约存在。

## 主要来源

- 安装：`$DSH/package.json`（0.3.0-rc.2）；`$DSH/docs/subsystems/slots.md`、`$DSH/docs/subsystems/conversation.md`、`$DSH/docs/cookbook/adding-a-tool.md`。
- 侧栏：`$DSH/node_modules/@deepseek-ai/dsh-client-ui-sidebar/README.md`、`src/client/contract/slots.ts`。
- 工作区/会话：`dsh-client-ui-workspace/src/client/navigation.ts`、`dsh-client-ui-layout/README.md`、`dsh-api-workspace-controller/src/client/model.ts`、`dsh-api-session-controller/src/client/contract/sessions.ts`。
- 文件/右侧栏：`dsh-api-workspace-files/README.md`、`dsh-client-ui-sidebar-right/README.md`、`dsh-client-ui-sidebar-right/src/client/service.ts`、`dsh-client-ui-chat/src/client/apply.ts`、`dsh-client-ui-sidebar-files/README.md`。
- 会话内 UI：`dsh-client-ui-session-panel/README.md`、`src/client/slots.ts`、`dsh-client-ui-tool/README.md`、`dsh-client-ui-tool/src/client/contract/slots.ts`、`dsh-client-ui-conversation/src/client/contract/records.ts`。
- 主题/技能参考：`dsh-client-ui-theme/README.md`、`dsh-agent-preset/skills/dsh-doc/references/ui-plugin.md`、`practices.md`、`verification.md`。
- 实时：`cordis_inspect` client `Service.listService`（uiWorkspace、sessions、layout、workspaces）、`Slots.listSubTree`（main、sidebar.panellist、sidebar.panellist.trailing、shell.overlay、tool.call.toolview、conversation.chat.node、conversation.session.panel.section、conversation.hero.frame、conversation.hero.options、conversation.composer.dock、conversation.input.dock）、`Theme.listTokens`。
