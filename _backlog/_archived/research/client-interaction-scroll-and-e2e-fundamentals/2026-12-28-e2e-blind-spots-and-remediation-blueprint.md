---
topic: client-interaction-scroll-and-e2e-fundamentals
intent: 提炼 5 个结构性根因，并给出长远做对的 L1 客户端底座原语、L2 真 DSH 契约门禁与 L3 浏览器物理不变量引擎（测试架构 3.0 第 5 根支柱）蓝图
---

# 结构性根因与长远 L1 / L2 / L3 架构治理蓝图

本文不再停留在“逐条修 50 个表面 bug”的补丁思维，而是回答一个更根本的工程问题：**为什么一个拥有 1,247 条全绿测试、4 套亚线性引擎不变量、14 条 L2 AST 门禁的仓库，客户端基础交互（滚动、点击命中、视口可见性、真暗色对比、刷新保活、`shared` 零污染、按按钮反馈）却全面失守？以及怎样从 L1/L2/L3 一次做对、彻底杜绝同类问题再生？**

结论很直白：本仓已经在 `engine/` 与 `tools/` 上建成了高水准的「同一事实一个 owner + 真 DSH schema 冒烟 + 亚线性不变量 + 14 条 AST 门禁」体系；**但 `src/client/`（31 文件 / 30 个 `.ts` 共 26,356 行）与浏览器端 E2E 几乎完全缺失这套架构**。

---

## 一、五个真正的结构性根因

### 1. 影子客户端契约 + 四层自我印证的假绿闭环

- [client-types.ts:386-496](../../../../packages/dsh-deals-butler/src/client/client-types.ts#L386-L496) 大量使用 `[key: string]: unknown`、`UnknownRecord` 与虚构方法（`setExpanded`、`expanded.getSnapshot`、`initializeDefault().value`、死 `layout.nav`/`router`/`i18n`），切断了与真实 `@deepseek-ai/dsh` `0.3.0-rc.4` 的类型契约。
- **暗色主题四层假绿闭环是典型标本**：产品 CSS 在 `:root` 冻结 `--dbt-*` 浅色回落并在 [styles.ts:857](../../../../packages/dsh-deals-butler/src/client/styles.ts#L857) 写死规则 `[data-theme="dark"]` → 单测 [w4-client-contract-hardening.client.test.ts:31-35](../../../../tests/client/w4-client-contract-hardening.client.test.ts#L31-L35) 正则锁死这条死规则 → E2E [session.ts:944-960](../../../../probes/e2e/session.ts#L944-L960) 人工注入假 `data-theme="dark"` 并吞超时 → 真实 DSH 暗色模式（`body[data-ds-dark-theme]`）下 **4 个页面直接塌陷，行动卡「暂不处理」对比度仅 `1.04:1`**。
- 同样的自我印证也发生在 `sidebarRight` 上：[navigation-desk-and-rightbar.client.test.ts:53-60](../../../../tests/client/navigation-desk-and-rightbar.client.test.ts#L53-L60) mock 了真实 DSH 不存在的 `setExpanded` 与 `expanded`。

### 2. `src/client/` 缺失 L1 单一 Owner 原语

`engine/` 早已严格执行「同一事实一个 owner」，但 `src/client/` 缺少覆盖以下 6 条横切面的基础原语：宿主服务网关、单一主题/样式表与槽位布局壳、剪贴板/草稿/弹窗/IME 反馈原语、跨面导航与瞬态状态生命周期、零死按钮契约、以及 `standalone`/`shared` 壳隔离边界。结果每新增一个页面或 tab，都在重新复制粘贴同样的滚动锁死、非 portal 裁切、漏改锚点、静默 `catch` 与暗色回落坑。

### 3. L2 静态与真 DSH 契约门禁「后端强、前端盲」（14 条 vs 1 条）

- [code-invariants.ts](../../../../checks/rules/code-invariants.ts) 的 14 条 AST 规则几乎全面向安全、算账与后端，客户端 UI 规则仅 **1** 条（`no-raw-escape-keydown`）；`no-silent-catch-in-host-tools` 放行 `src/client/` 带任意注释的空 `catch {}`。
- [dsh-contract-smoke.ts](../../../../probes/dsh/dsh-contract-smoke.ts) 已经用安装版 DSH 的真 `snapshotJsonValue` 与 JSON Schema oracle 把 Host/Tools 锁得很死，但对 **Client slot 契约、`ISidebarRight` 参数面、以及 `design-platform.css` 的 240 个真实 `--dsw-*` 令牌零校验**。

### 4. 测试架构 3.0 缺失第 5 根支柱——真实浏览器物理交互与滚动不变量引擎

[测试与性能架构 3.0 Note](../../../../notes/implemented/testing/2026-12-22-test-and-performance-architecture-v3.md) 为引擎、工具、状态机与守卫建了 4 套恒定代码量的不变量引擎，却在浏览器层留白：

| 验证层 | 现状规模 | 量化失明点 |
|---|---|---|
| 客户端单测（`tests/client/`） | 38 文件 | **0** JSDOM / **0** 浏览器 / **0** 布局引擎（`27` 处 `renderToStaticMarkup`、`19` 处纯 JS `mount()`、`23` 处 `vm.runInNewContext`） |
| 浏览器探针 + E2E（`probes/browser/` + `probes/e2e/`） | 7 探针 + 8 文件（16 Charter） | **215 次合成 DOM `.click()` vs 0 次真实 CDP 鼠标点击**（`mousePressed/mouseReleased`）；**0 次 CDP `mouseWheel`**；**0 次 `scrollHeight > clientHeight` 或 `scrollTop` 变化断言**；全仓仅 **4** 处 `elementFromPoint`（16 Charter 中仅 **1** 处）；**0% 右栏交互覆盖**（从未打开 `deals-dossier-tab`/`deals-sandbox-tab`/`deals-companion-guide`/`dossier-subtab-files`/`evidence-split-original-btn`）；且 `probes/e2e/runner.ts` 未进 `pnpm check:runtime` |
| 探针 helper 主动掩盖缺陷 | [session.ts:1056-1066,1158-1179](../../../../probes/e2e/session.ts#L1056-L1066) | `session.click()` 先强调 `scrollIntoView()` 再 `.click()`（掩盖滚不动与裁切）；`hitTest()` 静默将视口外坐标 clamp 进屏幕；`checkOverflow()` 只查横向 `scrollWidth`，不查纵向裁切与输入框可见性 |
| 历史 `<5%` 停止线与二分误判 | [2026-12-25 轻盈 E2E 采纳卡](../../settled_issues/2026-12-25-lightweight-e2e-adoption.md)、[E2E-ASSET-MAP.md](../../../../docs/verification/E2E-ASSET-MAP.md) | 历史 `source: e2e` 仅 `8/422`（`1.9%`）触发「`<5%` 停止加 E2E」——典型**幸存者偏差**（不测物理交互 → 抓不到 E2E bug → 继续缩减 E2E）；同时把「能不能滚、点不点得中、输入框在不在屏内、按钮有没有反馈」这些**确定性物理不变量**误归为“主观视觉审美”免责区 |

### 5. 夹具与视口维度失真

- [v2-page-e2e.ts:775-862](../../../../probes/browser/v2-page-e2e.ts#L775-L862) 只灌 **1 轮 2 行回复**，[seeder.ts](../../../../probes/e2e/seeder.ts) 只灌 **2 轮短回复**，从未让活跃会话产生垂直溢出——`.dbt-hero-calm-frame` 打断滚动链并把输入框推出视口 2,383px 的 P0 因此长期隐身。
- 视口只覆盖 `1440×900/960` 与 `390×844` 两端，漏掉了老板笔记本最常见的 **`1346×779` / `1280×720` / `1366×768`**（本次截图正是 `1346×779` CSS 像素）。

---

## 二、长远做对的 L1 客户端底座架构（6 个单一 Owner 原语）

全部设计严守仓内硬约束：**零新增运行时 npm 包、不 require Harness Client 包、零循环依赖（过 `checks/rules/module-boundaries.ts` 与 `tools/build/build-plugin.ts`）、不改 `presets/*.patch.yml`、不碰 `~/.dsh`**。所有原语均为纯 TS 工厂（零顶层 `import React`）。所有细枝末节均按 DSH 原生契约与第一性原理定案，不再留散碎待议项。

### L1-1 · 唯一宿主契约网关：`packages/dsh-deals-butler/src/client/dsh-bridge.ts`（拟新增）

- **收口全部命令式 DSH 调用**：废除 `client-types.ts` 中宽松 `[key: string]: unknown` 与虚构方法（`setExpanded`/`expanded`/`initializeDefault().value`/死 `layout.nav`/`router`/`i18n`），让 `dsh-bridge.ts` 成为客户端触达 DSH 服务的唯一边界。
- **逐项对齐真实 DSH `0.3.0-rc.4`**：
  - `sidebarRight` 仅使用真 `mounted` / `isExpanded()` / `toggleExpanded()` / `openTab` / `openContent` / `openResource`（并统一 `isRightbarMounted` 守卫 + 错误返回值透出）。
  - `DealsCompanionGuide` 改用 `props.useTabInfo().tab.actions.openTab(kind, { replaceTab: true })` 真替换「开始」页。
  - `EvidenceSidebarTab` 分屏去掉互斥的 `destination: 'sidebar'`，统一走 `openResource(addr, { preferNewPane: true })`；修复空串 `content === ''` 误回落判断。
  - `workspaces.initializeDefault()` 读 `res?.workspaceId`；`remote.commands.execute` 格式化 `rr.error.message`；`/sandbox` `onPick` 返回 `{ text: '' }` 干净删除输入 token 并补 `matchEnter`；`shortcuts` 补 Linux 默认键与 `{ status: 'pass' }`；移除 90 行死代码 `openSettingsSection`；补全 `index.ts` 与 `deal-command-ui.ts` `inject` 声明。
  - 收敛 `ensureChatViewAcceptsReturn` 与 `promoteSessionDeskInspectionTarget` 的内部属性突变并确保卸载还原。
- **独立壳隔离与刷新保活状态机（一次性消除 `shared` 五面劫持与刷新回首页）**：
  - `sidebar.brand.mark`、`sidebar.brand.name`、`conversation.hero.brand.mark`、`sidebar.right.tab.guide`、`document.title`、`link[rel="icon"]` **全部仅在 `shellMode === 'standalone'` 时动态注册**，`shared` 模式零污染、零抹标。
  - `conversation.input.placeholder` 移除 `select()` 内的外部可变快照读取，改由稳定注册/订阅控制并校正 `priority`。
  - 订阅 `ctx.layout.panelInfo` 持久化 `dsh.deals.lastMainView`（`'panel:deals' | 'panel:deals-config-hub' | 'conversation'`）：仅在独立壳冷启动（无已保存会话视图或上次停留在面板）时 `selectPanel(PANEL_ID)`；若用户刷新时处于 `'conversation'`，绝不调 `selectPanel`，交还 DSH 原生 `UiWorkspaceService.restoreSelection()` 无损恢复原会话。

### L1-2 · 单一统一样式表 + `body` 真实主题层 + DSH 布局槽壳

- **合并 `CSS` 与 `SHELL_CSS` 为单一文档头样式表**：彻底消灭跨页样式跳变（5 组重复覆盖）与直接进会话/配置页时丢失 3 个共享类（`.dbt-compact-list`/`.dbt-evidence-type`/`.dbt-ruler-marker-stress`）的问题。
- **将 `--dbt-*` 单源定义移至 `body`（删 `:root` 与 26 类脆弱白名单）**：与 DSH `design-platform.css` 同节点，全站组件及一切 `useDocumentPortal()` 挂到 `document.body` 的弹层天然同步亮/暗色，永不再漏类。
- **修正真实暗色选择器与幽灵令牌**：全站 `[data-theme="dark"]` 改为 `body[data-ds-dark-theme]`；将 13 处 `--dsw-alias-state-warning-primary` 与 2 处 `--dsw-alias-state-warn-strong` 替换为真实 `--dsw-alias-state-warn-primary` / `--dsw-alias-state-warn-label`；将 `--dsw-alias-button-info-text` 替换为 `--dsw-alias-label-primary-inverted`（暗色自动切深色字，彻底修好 `2.33:1`）。
- **四套按结构防死锁的 DSH 槽位布局壳**：
  1. `DealsHeroFrame` 严格对齐官方 `PixelWhale.tsx`：仅 `props.hero === true` 时渲染 `display: contents` + `position: absolute; inset: 0; z-index: -1; pointer-events: none` 底纹；非 hero 直接透传 `props.children`。
  2. `DealsSessionDeskView` 严格对齐官方 `TrajectoryView.tsx:575`：根节点挂 `data-conversation-composer-overlay=""`（自动隐 `.widthHandle`、消 `.scrollBody` 双重滚动），底留白 `calc(var(--dsh-composer-height, 152px) + 24px)`，修复内嵌 sticky 证据卡与 `max-height`，自动收起右栏 `useEffect` 依赖 `[sessionId]`。
  3. 共享 `<RightbarScrollPane>` 壳：强制 `flex: 1 1 auto; min-height: 0; min-width: 0; overflow-y: auto; align-content: start`（含冷启动空态 padding），统一包住 `DealsSandboxTab`、`DealsCompanionGuide`、`EvidenceSidebarTab`、`DealsDossierTab`。
  4. `sidebar.panellist` 显式包裹 `({ size = 16 }) => h(Icon, { name: 'briefcase', size })`，根除空 `<svg></svg>`。
- **响应与可访问性基线统一**：统一 `--dsh-frame-top-clearance` 安全区与 `flex: 0 0 auto` 顶栏；统一 z-index 层级（移动抽屉 `> 40` 高于 `.dbt-mobile-bottom-nav`，`ConfigHubView` 改 flex 列布局防底栏悬停，补齐移动底栏激活态与返回按钮）；补齐 `ArchetypeHubView` 16+ 失配 CSS 类并删死规则；给 6 处 Grid 容器补 `min-width: 0`、`.dbt-v8-pay-table` 包横向滚动、极值 `.dbt-ruler-tag` 做边界钳制、EN `.dbt-cf-signed-grid` 改弹性列；补齐全站 `:focus-visible`、6 处输入 `aria-label`、暗色蒙层对比度与禁用原因可视化。

### L1-3 · 共享交互、反馈、浮层与焦点原语：`packages/dsh-deals-butler/src/client/interaction-primitives.ts`（拟新增）

- **`copyTextWithFeedback(text)`**：全站 4 处复制唯一入口，真实 `await` + 捕获 Promise 拒绝 + 返回结构化 `{ ok, error }`，彻底根除未捕获 `NotAllowedError` 与谎报「已复制」。
- **`insertDraftWithFeedback(ctx, store, opts)`**：全站草稿写入唯一入口，自动聚焦目标会话编辑器、在研判页时切回对话、将输入框滚入视野、**不静默覆盖已有非空草稿**（保留并显式提示追加/替换），提供按钮短暂「已填入」确认；`SmartRouterModal`「继续原会话」复用同一原语无损带入 `rp.prompt`（多关联会话列出全部供选）。
- **`<PortalPopover>`**：统一走 `props.useDocumentPortal()` 挂到 `document.body`（逃出 `.overlayLayer` / `.sidebarCol` / `.composerSeat` 裁切与堆叠上下文），自动视口钳制、resize/scroll 重算、`role="menu"` 自动聚焦与上下箭头导航，覆盖 `DealsConnectorOverlay`、`DealsInputQuickMenu`、`DealsNewSessionAction`、`DealsFooterLedgerDock`。
- **`isImeEnter(ev)`**：全站 4 处 Enter 提交统一守卫，消除拼音确认候选词误提交。
- **`useInstanceId`**：消除多挂载 `DealCanvasPanel` / `QuoteSandboxPanel` 重复 DOM `id`。
- **焦点与证据基础件加固**：`dialog-focus-trap.ts` 补 `<summary>` 并过滤闭合 `<details>` / `[hidden]` / `display: none` 后代；4 处证据查看器统一失败重试按钮与 `scrollTop = 0` 重置；`DealsFooterLedgerDock` 刷新按钮加完成轻反馈；`DealsCompanionToggleButton` 补 `aria-expanded`。

### L1-4 · 统一导航、瞬态状态清理与零死按钮契约

- 所有跨面打开右栏/抽屉的跳转统一走单一导航 helper，原子同步「锚点 + `sandboxPrefill` + `rightbarSubView: 'ledger'` + overlay 场景 `dismissOverlay()`」，彻底修好 Hero「试算 →」开错报价单与「台账 →」停在旧子视图。
- 切换会话/锚点/报价时统一重置瞬态 UI 状态（`selectedFile`、`showBattleCard`、`battleCopied`）；`DealsDossierTab` 文件行就地展开或 `scrollIntoView`；`QuoteSandboxPanel` 四个情景胶囊全量重置全部 5 项参数（含 `personDays` 与 `advancePct`）；`DealBriefDrawer` 消除双重焦点恢复并滚动沙盒入视野。
- **结构性零死按钮契约**：`DealCanvasPanel` 在 `!onOpenEvidence` 时将芯片降级为 `<span>`；`DealsActionCardBody` 在 `!props.act` 时禁用按钮并红显报错；`ConnectorIntakeView` 渲染 `state.rpcError`、两弹层支持点击遮罩关闭、异步 RPC 加 in-flight disabled 防重入、删自定义 MCP 加确认；`ConfigBayView` Undo 栈按真实栈顶语义展示；`ArchetypeHubView` 禁忙态卡片、补 `aria-invalid` 就地报错、按真实 diff 算 `hasDraftEdits`、窄屏点步骤后 `scrollIntoView`；`CustomizationStudio` 同列报复制错、`targetBelowFloor` 禁导出、`reset` 仅 dirty 时可点；`Day0ColdStart` 与 `ask-draft-lifecycle` 透出失败原因；`DealsInputDock` 空输入与未解析条款给明确提示。

---

## 三、长远做对的 L2 静态与真 DSH 客户端契约门禁（抹平 14 vs 1 不对称）

### 3.1 新增客户端静态门禁 `checks/rules/client-contracts.ts`（拟新增，接入 `checks/verify.ts` + `checks/gate-negative.ts`）

| 规则 ID | 拦截哪整类缺陷 | 扫描范围 |
|---|---|---|
| `no-phantom-dsh-client-api` | 禁虚构 `setExpanded`/`expanded.getSnapshot`/`initializeDefault().value`、禁 `sidebarRight.openTab(..., { replaceTab: true })`、禁 `openResource` 同传 `preferNewPane` 与 `destination` | `src/client/`、`tests/client/` |
| `no-fake-dark-theme-selector` | 零容忍禁 `[data-theme="dark"]` 与 `setAttribute('data-theme', ...)`，强制使用真实 `body[data-ds-dark-theme]` | `src/client/`、`tests/client/`、`probes/` |
| `no-root-dbt-token-freeze` | 禁在 `:root` 下定义 `--dbt-*`（必须跟 DSH 同挂 `body`） | `src/client/styles.ts` |
| `no-undefined-dbt-class` | 校验 `src/client/*.ts` 中所有字面量 `dbt-*` 类名均在 `styles.ts` 定义（根绝 `ArchetypeHubView` 类 16 处失配） | `src/client/` |
| `no-raw-clipboard-write` | 禁在 `copyTextWithFeedback` 之外直调 `navigator.clipboard.writeText` | `src/client/` |
| `no-unguarded-enter-submit` | 要求 `key === 'Enter'` 提交回调必经 `isImeEnter` / `isComposing` 守卫 | `src/client/` |
| `no-unscoped-standalone-brand` | 强制 `sidebar.brand.*`、`conversation.hero.brand.mark`、`document.title`、`favicon` 与启动默认 `selectPanel` 受 `standalone` 门控 | `src/client/` |

每条规则均在 `checks/gate-negative.ts` 配 1 条破坏变异负控，同步登记 [RULE-ENFORCER-MAP.md](../../../../docs/verification/RULE-ENFORCER-MAP.md)。

### 3.2 扩展真 DSH 契约冒烟 `probes/dsh/dsh-contract-smoke.ts`（常驻 `pnpm check:runtime`）

复用 `resolveInstalledDshPackageDir()`（零新增运行时依赖、零私有路径）：
1. 直接解析安装版 `@deepseek-ai/dsh-client-ui-theme/src/styles/design-platform.css`，**断言 `src/client/` 引用的 100% `--dsw-*` 令牌均真实存在于安装版 DSH**；
2. 核对 `src/client/` 注册的全部 slot 名与 `dsh-bridge.ts` 声明的宿主服务方法在安装版 `@deepseek-ai/dsh` 源码中真实存在，彻底终结客户端影子契约。
3. 同步清理 [navigation-desk-and-rightbar.client.test.ts](../../../../tests/client/navigation-desk-and-rightbar.client.test.ts) 与 [w4-client-contract-hardening.client.test.ts](../../../../tests/client/w4-client-contract-hardening.client.test.ts) 中的虚构 mock 与死正则。

---

## 四、长远做对的 L3 浏览器验证底座：测试架构 3.0 第 5 根支柱

不引入 Playwright/Puppeteer，直接升级现有零依赖 CDP 栈（[session.ts](../../../../probes/e2e/session.ts) + [seeder.ts](../../../../probes/e2e/seeder.ts) + [oracles.ts](../../../../probes/e2e/oracles.ts) + [page-runtime-guard.ts](../../../../probes/shared/page-runtime-guard.ts) + [wait-for.ts](../../../../probes/shared/wait-for.ts)）：

### 4.1 拆除既有量具假绿
- 修复 `setColorScheme()`：删除 `document.documentElement.setAttribute('data-theme', scheme)`，改为仅切 `Emulation.setEmulatedMedia`（或真实 DSH 外观设置），**强断言 `document.body.hasAttribute('data-ds-dark-theme') === (scheme === 'dark')`**，超时直接失败（禁 `.catch()` 吞掉）。
- 修复 `hitTest()`：禁止静默将视口外坐标 clamp 到屏幕内，出界直接返回 `ok: false`。

### 4.2 新增物理交互原语（`E2eSession`）
- `realClick(selector)`：断言可见 + 位于视口内 + 未被祖先 `overflow: hidden/clip` 裁切 + `elementFromPoint(cx, cy)` 真命中后，发 CDP `mouseMoved → mousePressed → mouseReleased`（**严禁调用 `scrollIntoView()` 掩盖缺陷**）。
- `wheelScroll(selector, deltaY)`：发真 CDP `mouseWheel` 并断言 `scrollTop` 真实位移且可回滚。
- `assertInViewport(selector)`、`assertNotClipped(selector)`。

### 4.3 恒定代码量的通用页面不变量巡检器（`auditSurfaceInvariants()` + `mode=long_thread&turns=12`）

扩展 `seeder.ts` 新增 `mode=long_thread&turns=12`（含 `deals_quote` + `deals_audit_workflow` + `deals_analyze_deal` + `DealsActionCardBody` + Drift Banner），在以下矩阵上用同一套恒定不变量代码自动巡检：
- **页面面**：Home、DealBriefDrawer、ConfigHub 4 Tab、Blank Hero、12 轮长对话活跃会话、Decision Desk、Rightbar 4 Tab（含 `业务资料` 与 `分屏`）、`shared` 模式、冷启动空态；
- **视口**：`1346×779`（高频笔记本）、`1440×900`、`1024×700`、`390×844`（移动抽屉）；
- **主题**：亮色 + **真** `body[data-ds-dark-theme]`。

自动断言 **7 条物理不变量**：
1. 任意 `scrollHeight > clientHeight` 的滚动区必须响应真 `mouseWheel`；
2. 关键输入框/首要操作/返回按钮必须位于视口内且无祖先裁切；
3. 双主题可见文本对比度 ≥ WCAG AA `4.5:1`（根绝 `1.04:1` / `2.33:1` / `3.13:1`）；
4. 零空 `<svg>` 图标；
5. 零横向溢出（含 `390×844` 移动抽屉叠层高于底栏）；
6. 点击可见启用按钮零未捕获异常/未处理 Promise 拒绝、且产生可观测状态或错误反馈（零死按钮、零假「已复制」）；
7. DSH 契约不变量（刷新活跃会话不跳回首页、`shared` 模式零 5 面劫持、Guide `+` 替换标签、证据分屏真增 pane、`/sandbox` 选后清空 token）。

纯几何/滚动/对比度断言沉淀至 [oracles.ts](../../../../probes/e2e/oracles.ts) 并配负控单测（`tests/probes/`）。新探针 `probes/browser/interaction-invariants.ts`（目标 ~20–25s）按 [probes/README.md](../../../../probes/README.md) 准入标准连续 3 次真跑全绿后，纳入 `pnpm check:runtime` 并登记 [E2E-ASSET-MAP.md](../../../../docs/verification/E2E-ASSET-MAP.md)。

### 4.4 废止 `<5%` 停止线的幸存者偏差
用一篇新 Agent Note 正式取代 2026-12-25 的「`source: e2e <5%` 即停止加 E2E」规则：保留「数据/算账/状态机下沉 `tests/`」「不把主观视觉审美塞进 CI」的正确纪律，同时把**确定性物理浏览器不变量（滚动、命中、可见性、真暗色对比度、真实 DSH 槽位契约）**确立为测试架构 3.0 第 5 根常驻支柱。

---

## 五、四阶段落地路线图与唯一待授权事项

| 阶段 | 核心交付 | 退出门槛 |
|---|---|---|
| **阶段 1 · L1 底座与 DSH 宿主契约归位** | `dsh-bridge.ts`、单一统一样式表 + `body` 令牌层 + `body[data-ds-dark-theme]` + 3 幽灵令牌替换、4 套槽位布局壳（`DealsHeroFrame`/`DealsSessionDeskView`/`RightbarScrollPane`/`sidebar.panellist` 图标）、`standalone` 动态隔离与刷新保活状态机 | 先红后绿；`shared` 零劫持、刷新保会话、中右栏真滚动、真暗色 0 低对比 |
| **阶段 2 · L1 交互原语与全量控件/状态收口** | `interaction-primitives.ts`（复制/草稿/Portal 浮层/IME/`useInstanceId`/`dialog-focus-trap`）、导航与瞬态状态清理、零死按钮降级、`ConfigHub` / `ArchetypeHub` / `CustomizationStudio` 健壮性 | 先红后绿；零未捕获 rejection、零假「已复制」、零丢 prompt、零错目标、零失配类 |
| **阶段 3 · L2 静态与真 DSH 客户端契约门禁** | `checks/rules/client-contracts.ts`（7 条规则）+ `checks/gate-negative.ts` 7 条变异 + `probes/dsh/dsh-contract-smoke.ts` 校验真 `design-platform.css` 令牌与 slot/service + 清理影子 mock/死正则 + 同步 `RULE-ENFORCER-MAP.md` | `pnpm verify` 与 `pnpm gate:negative`、`pnpm probe:dsh-contract` 全绿 |
| **阶段 4 · L3 第 5 支柱浏览器不变量引擎与全链收口** | 修复 `probes/e2e/session.ts` + 物理原语 + `long_thread` 夹具 + `probes/browser/interaction-invariants.ts` 连续 3 次真跑入 `pnpm check:runtime` + 架构 Agent Note + 独立只读非实现者审查 + 缺陷归档 | `pnpm check:full` 全绿 + 真实浏览器双主题多视口证据落盘 |

### 唯一需要 Owner 确认的授权（无细枝末节）

按本仓 [AUTHORIZATION.md](../../../../docs/operations/AUTHORIZATION.md) 操作权限矩阵，以下两项属于门禁合同变更，需你明确点头：
1. **授权执行阶段 1–4 整体 L1/L2/L3 长远治理方案**（不改动 `presets/*.patch.yml`、零新增运行时 npm 包、不碰 `~/.dsh`）；
2. **授权修改门禁合同**：在 `checks/rules/` 与 `checks/gate-negative.ts` 新增客户端 7 条 L2 门禁，并将新浏览器物理不变量探针纳入 `pnpm check:runtime`。

其余全部实现与交互语义均已按 DSH 原生契约与第一性原理定案，一旦确认即可直接从阶段 1 按先红后绿一鼓作气彻底收口。
