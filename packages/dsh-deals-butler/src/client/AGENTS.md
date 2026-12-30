# AGENTS.md — Web 首页面板

`src/client/index.ts` 是 DSH client 模块：通过 `window.__ModuleLoader__` 取 `react`，注册 `main` 与 `sidebar.panellist` slot，locale namespace `dealsButler`。面板只读、不读浏览器本地文件；唯一客户端计算是复用零依赖 `src/engine/` 契约与纯计算叶模块的无状态试算与预览。界面结构与 slot 映射见 [ARCHITECTURE.md](../../../../docs/design/ARCHITECTURE.md)，端到端浏览器断言见 [v2-page-e2e.ts](../../../../probes/browser/v2-page-e2e.ts)。

## 硬约束

- 不引入外部 npm 包，不 require Harness Client 包，不塞 iframe/HTML/自绘应用根；只用 DSH `--dsw-alias-*` 主题 token 与宿主字体/字号；全部 `--dbt-*` 必须定义在 `body`（严禁 `:root` 冻结或写死 `[data-theme="dark"]`），暗色统一跟随真实 `body[data-ds-dark-theme]`，对比度令牌使用单源 `--dbt-brand-text` / `--dbt-danger-text` / `--dbt-warn-text`。
- 宿主服务与槽位生命周期统一经 [`dsh-bridge.ts`](../../../../packages/dsh-deals-butler/src/client/dsh-bridge.ts)（`createStandaloneSlotController`、`createSharedOnlySlotController`、`createMainViewPersistenceController`、`openRightbarResourceSplit` 不传冲突 `destination`、`replaceGuideTab` 仅收顶层读取的 `tabInfo` 快照）；剪贴板、非破坏草稿写入、`PortalPopover`、IME Enter 守卫、实例 ID 与右栏滚动/导航统一经 [`interaction-primitives.ts`](../../../../packages/dsh-deals-butler/src/client/interaction-primitives.ts)。
- 跨槽位 external store 订阅统一走工厂选定的 `React.useSyncExternalStore`（避免 React 19 `SlotOutlet` 下 sibling slot `lanes: 32` 停滞）；`sidebar.right.tab.guide` 等 `chain` 槽位必须带纯 `select`。会话态统一走 `session-store/index.ts`（按 `(sessionId, snapshotVersion)` 隔离，禁止全局 `focusAnchorId`/`focusAnchorOwner`；回首页交接走 `requestHomeReveal`/`consumeHomeReveal`；右栏子视图必读 `store.rightbarSubViewForSession(sessionId)`；证据缓存键含 `scope`）。
- 非 locale 客户端文件严禁中文正则反译或中文判决/风险/定位字符串比较（Rule 8 `no-client-chinese-reverse-translator`），统一经 `src/engine/i18n-codes.ts` 结构化载荷与 `locales.ts` `formatStructuredMessage` 渲染。
- `tools/build/build-plugin.ts` 把 `src/client/*.ts` 打包为单文件 `lib/client/index.js`：子模块禁止顶层 `import React`，统一经 `create*(React, ui)` 工厂初始化；仅可 runtime import 无 `node:*` 的 `engine/` 叶模块（`checks/rules/module-boundaries.ts` 硬拦传递 `node:*`）。
- 老板默认视图严过 jargon 门禁（`V8_L0_BANNED_JARGON` / `WORKFLOW_BOSS_BANNED_JARGON`），英文模式零中文泄漏；`shared` 壳保持 `27` 静态槽位只读且禁保存，独立壳动态挂载 `deals-ledger`/`deals-rules`/`deals-integrations` 与 Minke 品牌（`BrandMark` L1 `Icon('minke')` + `HeroBrandMark` L2 `MinkeBadgeIcon`，共 `40` 活跃槽位）并在切回 `shared` 时完整销毁；`createMainViewPersistenceController` 支持 `CONFIG_PANEL_IDS` 多面板持久化与旧 `panel:deals-config-hub` 平滑升级；工作区资料子视图严禁暴露 `AGENTS.md`/`README.md`。
- 只读 UI 与真连接向导：不放当前不能兑现的按钮、假模板（已彻底移除静态 `yonyou_fin`）、假会话或假 LLM 入口；演示标记由 Host `demo` 事实给出，空目录冷启动不得泄漏演示字样或示例 ID。连接器 Host 交互经 `connector-host-api.ts` + `connector-oauth-flow.ts` + `connector-model.ts`（`renderFactorySlot` 经 `DealsConfigHubPanel` / `DealsConnectorOverlay` / `ConfigHubView` 透传到 `connector.account`，`deals-ledger` 仅用 `presentation: 'status'` 保零黑话、`deals-integrations` 用 `presentation: 'section'` 并默认折叠未安装办公软件，保留既有 `state.official` 5 张卡片；单调 `hostRuntimeEpoch`、`hostActionPending` 互斥、单会话隔离 `sessionExclusionsBySession` 与 `isCheckedForSession(sid)`），状态横幅须严格本地化零黑话，远端原文 `OriginalContent` 同时识别顶层与 `provenanceHeader.truncated`。
- 未知、缺数据、演示数据、沙盒脏输入（`.stale`）与无有限解（`unsolvable-notice`）必须显式可见；读不到就说读不到，不显示「没有风险」。
- 展开/折叠、430px 停靠证据工作台、弹窗栈焦点与 `Escape`（统一走 `dialog-focus-trap.ts`）、顶栏防裁切、标尺防重叠、390px 窄屏无横向溢出必须通过 `probes/browser/v2-page-e2e.ts`。
- 数据目录完整路径放「数据与口径」，不占首屏；多报价保留完整列表与可切换沙盒对象；`DealArticle` 第一个 `<button>` 保留为证据入口（兼容 `page-smoke.ts`）。
- 启动默认页：仅当 `ctx.layout.panelInfo.getSnapshot().activePanelId === null` 时调用 `ctx.layout.selectPanel('deals')`，不抢占用户已打开的面板。

## 测试与验收

- `tests/client/`：view-model、ReactDOMServer 渲染、`t()` 双语字典检查、沙盒脏输入/无解/冷启动与有状态组件 `mount()` 行为测试。
- `pnpm probe:page`、`node probes/browser/page-states.ts`、`node probes/browser/v2-page-e2e.ts`、`pnpm probe:invariants`（第 5 支柱物理不变量）与 `pnpm probe:connector`（零作弊模拟企业 MCP Hybrid + Pure-Cloud 双 pass E2E）验证隔离 harness 真页面；L2 契约由 `checks/rules/client-contracts.ts`（11 规则，含 `no-unknown-icon-name` 与 `no-unlabeled-icon-button`）与 `pnpm probe:dsh-contract`（真 DSH `--dsw-*`/`SlotMap`/`ISidebarRight`）把关；视觉/人工可用性仍按 [首页浏览器检查单](../../../../docs/verification/VERIFICATION.md#首页浏览器检查单) 单列。
