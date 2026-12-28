# Agent Note: 客户端契约底座、统一主题原语与第 5 支柱浏览器物理不变量引擎

Status: implemented

## Problem

实测截图暴露的「中栏/右栏滚不动、输入框消失、按钮没反应」背后，四轨审计与隔离无头 Chrome 复现挖出 5 个结构性断层：

1. **影子客户端契约与暗色主题四层假绿闭环**：DSH `0.3.0-rc.4` 的真实暗色切换为 `body[data-ds-dark-theme]`，全部 240 个 `--dsw-*` 令牌定义在 `body`；而插件旧样式在 `:root` 冻结浅色并写死规则 `[data-theme="dark"]`，单测用正则锁死死规则，E2E 的 `setColorScheme()` 又人工注入假 `data-theme="dark"` 并吞超时，导致真实暗色下行动卡等 4 个表面跌破 WCAG AA（最低 `1.04:1`）。`client-types.ts` 与部分测试还存在真实 DSH 不存在的 `setExpanded`、`sidebarRight.expanded`、`initializeDefault().value` 影子 API。
2. **缺少 L1 单一 owner 交互原语**：`src/client/` 重复手写剪贴板复制（拒绝时谎报「已复制」）、草稿覆盖（破坏已有草稿）、非 Portal 浮层（被祖先堆叠上下文裁切）、`SmartRouterModal` 续聊丢弃 `rp.prompt`、未守卫中文 IME Enter、右栏滚动容器失配，以及 `shared` 模式 5 面品牌/落点劫持与活跃会话刷新被踢回首页。
3. **L2 静态门禁「后端强、前端盲」**：`checks/rules/code-invariants.ts` 面向引擎/安全/Host 的规则完备，而客户端契约规则仅 1 条（`no-raw-escape-keydown`）；`probes/dsh/dsh-contract-smoke.ts` 零校验客户端 `--dsw-*` 令牌、注册 `SlotMap` 名称与 `ISidebarRight` 成员。
4. **测试架构 3.0 缺少第 5 支柱**：既有浏览器探针大量使用 `.click()` / `scrollIntoView()` 合成操作，并存在 `hitTest()` 坐标 clamp 与缺节点静默跳过，导致 0 次真实滚轮滚动校验与 0% 右栏子表面覆盖。
5. **历史 `source: e2e <5%` 停止线构成幸存者偏差**：[轻盈 E2E 采纳卡](../../../_backlog/_archived/settled_issues/2026-12-25-lightweight-e2e-adoption.md) 将历史 `source: e2e` 占比 `<5%` 设为停止加 E2E 的门槛，误把「能不能滚、点不点得中、输入框在不在视口内、WCAG 对比度、空 SVG、零异常、reload 与 shared 隔离」等**确定性物理不变量**和主观审美混为一谈。

## Decision

建立 L1/L2/L3 三层闭环，并**正式取代** 2026-12-25 轻盈 E2E 采纳卡中的「`source: e2e <5%` 即停止加 E2E」停止线（同时完整保留「算账/文案/状态机下沉 `tests/`」「不把主观审美塞进 CI」的纪律）：

1. **L1 宿主网关、统一主题与槽位壳**
   - 新增 [`dsh-bridge.ts`](../../../packages/dsh-deals-butler/src/client/dsh-bridge.ts) 作为真实 DSH `0.3.0-rc.4` 客户端服务唯一网关（`createStandaloneSlotController`、`createMainViewPersistenceController`、`openRightbarTab`、`openRightbarResourceSplit` 刻意省略冲突的 `destination` 以保全 `preferNewPane: true`、`toggleRightbar`、`replaceGuideTab` 仅收顶层读取的 `tabInfo` 快照）。
   - 合并 [`styles.ts`](../../../packages/dsh-deals-butler/src/client/styles.ts) 为统一样式表 `SHELL_CSS`（`CSS = SHELL_CSS`），所有 `--dbt-*` 移至 `body`，死 `[data-theme="dark"]` 全切 `body[data-ds-dark-theme]`，新增单源高对比度令牌 `--dbt-brand-text` / `--dbt-danger-text` / `--dbt-warn-text`（浅色 `--dbt-warn-text` 为 56% mix、`6.40:1` on `#fff` / `5.64:1` on 16% tint；`.dbt-btn-primary` / `.dbt-menu-check.is-on` 浅色 `5.66:1` / 暗色 `5.20:1`）。
   - 全部 5 个跨槽位 store 订阅切换为工厂选定的 `React.useSyncExternalStore`（`hookReact` 同步实现垫片），消除 React 19 + `SlotOutlet` 下兄弟槽位 `lanes: 32` 渲染停滞。
2. **L1 交互原语与控件收口**
   - 新增 [`interaction-primitives.ts`](../../../packages/dsh-deals-butler/src/client/interaction-primitives.ts)（真 `await` `copyTextWithFeedback`、非破坏性带反馈 `insertDraftWithFeedback`、走 `useDocumentPortal()` 且带 `rAF` + `ResizeObserver` 重测与浅比较的 `<PortalPopover>`、`isImeEnter`、`useInstanceId`、`createRightbarNavigationHelper`、`<RightbarScrollPane>`），并加固 `dialog-focus-trap.ts`。
   - `SmartRouterModal` 改用 `pendingSeedDraftIds` + `cancelPendingSeedPrompt`，在目标会话消费前不删除 `autoParkedDraftId`；`deal-command-ui.ts` 改为单一 `ctx.inject(['commandUi'])` 防重复装饰抛错；`evidence-workbench.ts` 以 `reloadTick` 取代 `setTimeout` 重试；`customization-view.ts` 与 `cockpit-dock.ts` 完成复制失败提示、取消旧反馈定时器及全部 standalone-only 槽位统一接入 `createStandaloneSlotController`。
3. **L2 静态契约与真 DSH 冒烟**
   - 新增 [`checks/rules/client-contracts.ts`](../../../checks/rules/client-contracts.ts)（7 条 TS-AST 零容忍规则：`no-phantom-dsh-client-api`、`no-fake-dark-theme-selector`、`no-root-dbt-token-freeze`、`no-undefined-dbt-class`、`no-raw-clipboard-write`、`no-unguarded-enter-submit`、`no-unscoped-standalone-brand`），接入 `checks/verify.ts`、`checks/rules/docs-and-links.ts`、`RULE-ENFORCER-MAP.md` 与 `checks/gate-negative.ts`（+8 变异）。
   - 扩展 [`probes/dsh/dsh-contract-smoke.ts`](../../../probes/dsh/dsh-contract-smoke.ts) 基于 TS AST 直接对照安装版 DSH `design-platform.css`（240 个 `--dsw-*`）、`SlotMap`（138 个槽位）与 `ISidebarRight`（6 项成员），彻底杜绝正则误删 `https://` 与漏检非可选链调用。
4. **L3 第 5 支柱浏览器物理不变量引擎**
   - 在 [`probes/e2e/oracles.ts`](../../../probes/e2e/oracles.ts) 沉淀 5 个纯函数物理 oracle（滚动须支持 `requireChecked`/`requireOverflow` 拒空检）；修复 [`probes/e2e/session.ts`](../../../probes/e2e/session.ts)（真实 `body[data-ds-dark-theme]` 切换、删 `hitTest` clamp、解析 CSS Color 4 `color(srgb ...)`、修正 `assertNotClipped` 遵守 `position: fixed` 包含块、新增 CDP `realClick`/`wheelScroll`/`assertInViewport`/`assertNotClipped`）；扩展 [`probes/e2e/seeder.ts`](../../../probes/e2e/seeder.ts) `mode=long_thread&turns=12` 并在末轮附 `action-card`。
   - 新增 [`probes/browser/interaction-invariants.ts`](../../../probes/browser/interaction-invariants.ts)（`pnpm probe:invariants`，纳入 `pnpm check:runtime`），以恒定代码量巡检 7 条物理不变量 × 9 类表面（含全部 5 个右栏子表面：`dossier`、`files`、`evidence-split`、`guide`、`sandbox`）× 4 视口（`1346×779`、`1440×900`、`1024×700`、`390×844`）× 真实亮暗双主题；零 `sleep()`、零静默跳过、零 `.tv-card` 回落。

### 本轮真实浏览器与审查揪出并修复的 7 个运行态真缺陷

1. `Home` 初始化与 `ensureLoaded()` 竞态导致Refresh 按钮停留在 `读取中…`（`index.ts`）。
2. `DealBriefDrawer` 二次 `Escape` 在 `activeElement === BODY` 时丢失焦点恢复目标（`deal-brief-drawer.ts` + `index.ts`）。
3. React 19 `SlotOutlet` 下 sibling slot `useState+useEffect` 订阅停滞于 `lanes: 32`，切换为 `useSyncExternalStore` 解决（5 个客户端文件）。
4. `sidebar.right.tab.guide` 缺少 `select: () => true` 触发 DSH `chain` 槽位抛错并阻断后续 `deals-config-hub` 注册（`cockpit-dock.ts`）。
5. `DealsComposerDock` 在 `shellMode === 'standalone'` 早退前漏调用 `readSummary` 触发 React Error #300（`session-fusion.ts`）。
6. `deal-command-ui.ts` 双重 `ctx.inject()` 在异步注入下会触发 `/deal` 重复装饰崩溃（独立审查 P1 #1）。
7. `replaceGuideTab()` 在 `onClick` 内调用 React Hook `props.useTabInfo()` 触发 Minified React error #321（`dsh-bridge.ts` + `cockpit-dock.ts`，由新增的 `rightbar-guide` → `rightbar-sandbox` 真实点击捕获）。

## Alternatives considered

- **逐点修补 50+ 散落症状**：无法阻止后续新页面复发影子契约、暗色假绿与滚动断链。
- **保留 `<5%` 停止线只补单测**：单测和假注入永远无法观测真实 DSH CSS 令牌解析、`chain` 槽位抛错、React #300/#321 钩子崩溃与 `lanes: 32` 停滞。
- **引入 Playwright / Puppeteer**：违背仓内零外部运行时 npm 包硬约束，且现有零依赖 CDP 底座已足够支撑物理不变量检查。
- **在 `决策研判` 隐藏输入框而非挂 `data-conversation-composer-overlay=""`**：偏离官方 `TrajectoryView` 交互契约。

## Consequences

- **收益**：客户端与真实 DSH `0.3.0-rc.4` 的契约断层被 L1 单源原语、L2 AST 门禁 + 真 DSH 冒烟、L3 第 5 支柱物理不变量三层锁死；本轮首轮即实证揪出 7 个真运行态缺陷并通过独立只读审查二轮 `PASS (0 P0 / 0 P1 / 0 P2)`。
- **成本**：`pnpm check:runtime` 新增一项约 50–90s 的真实 Chrome 不变量探针（恒定代码量，不随需求增长膨胀）；`presets/deals.patch.yml` 保持零改动。
- **仍未验证边界**：真实双厂商在线模型 `behavior-eval` `pass^3`（无凭据，保持 `unverified`）、真实企业生产经营数据与真人最终视觉审美/可用性签收。
