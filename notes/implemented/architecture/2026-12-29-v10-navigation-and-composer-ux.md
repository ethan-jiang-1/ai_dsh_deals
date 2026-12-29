# Agent Note: V10 导航归位与输入框去噪（左栏「管家设置」3 Tab 页、旧入口退场与原生 `+` 融合）

Status: implemented

## Problem

在 2026-12-29 用户实机截图反馈中，尽管界面已历经 V1–V9 与 V9.1 体检，仍存在两处信息架构错位：

1. **业务设置入口寄居错位**：`deals-settings-section` 以 `order: -5` 霸占宿主全局「设置」弹窗首位，点开却只是「打开『资料与规程』→」的二跳广告牌；真正的入口 `deals-ledger-dock` 躲在左下角 `sidebar.footer.action` 工具条；中间全幅 `main` 面板 `deals-config-hub` 顶栏又常驻假弹窗式 `← 返回` 按钮，让人误以为它是模态弹窗而非与「眼前生意」并列的常驻工作区。
2. **会话输入框红框噪音与伪按钮**：输入框底栏左到右并排 `[+]`、`[🔒 只读保护]`、`[📖 快捷]`。`[🔒 只读保护]` 外观像可点胶囊却点不动（False Affordance），且把产品级只读不变量重复糊在每轮输入下方；`[📖 快捷]` 与 DSH 原生 `[+]` 撞车、图标复读、暴露程序员斜杠指令，并在单源默认态保留大量空壳占位；`[◫ 伴读台]` 实线边框也与 DSH 原生幽灵按钮视觉割裂。

## Decision

经 [V10 研究题](../../../_backlog/_archived/research/v10-navigation-and-composer-ux/README.md) 盘点 V1→V9.1 谱系、产出离线可交互原型并由用户拍板全部 4 项决策后，本 Note 正式落盘以下架构决定（**部分取代** [`2026-12-21-executive-shell-cockpit-and-seams.md`](2026-12-21-executive-shell-cockpit-and-seams.md) Seam #1/#2/#5 独立壳展示策略、[`2026-12-21-v6-1-fullwidth-workspace-config-hub.md`](2026-12-21-v6-1-fullwidth-workspace-config-hub.md) 「否决放进 `sidebar.panellist`」与左下角唯一入口、以及 [`2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md`](2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) `sidebar.panellist === 1` 与延续 V4 输入框布局）：

1. **左栏「管家设置」与中间 3 Tab 全幅页**
   - `registerDynamicConfigHubPanel`（[`cockpit-dock.ts`](../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts)）在 `createStandaloneSlotController` 内同步挂载并显式销毁 `main`（`deals-config-hub`）、`sidebar.panellist`（`order: 10`，中文 `管家设置` / 英文 `Butler Settings`）与 `sidebar.panellist.trailing`（仅在 `error`/`warn`/`lag`/`expired` 态渲染状态点并附 `.dbt-sr-only` 可访问文本；冷启动 `DATA_EMPTY`/`DATA_DIR_NOT_FOUND` 保持平静无红点）。`setConfigHubMounted(true)` 严格留在 `main` `slots.inject` 回调内。
   - [`config-hub-view.ts`](../../../packages/dsh-deals-butler/src/client/config-hub-view.ts) 收口为 3 Tab：`资料来源与清单 | 生意规矩 | 高级接入`（`sources | rules | advanced`），历史 `'lineage'` 在 `connector-model.ts` 内归一化至 `'sources'`。Tab 1 同屏渲染 `ConnectorIntakeView` 与 `LineageCardView`，原始文件名与路径折叠进 `<details data-testid="lineage-raw-paths">`（`summary` 仍参与老板黑话与 EN 零 CJK 校验）。
   - 页头保留只读承诺徽标与 `deals-ledger-quick-refresh`（注入 `SNAPSHOT_URL` 单源、补齐 `@keyframes dbt-spin` 及 `prefers-reduced-motion`、卸载清理与 `mountedRef` 守卫，仅当刷新后 `loadState.status` 非 `stale`/`error` 且无 `snapshotError` 时显示绿勾）；挂载时调用 `ensureRemoteSynced()`。
   - 仅当携带 `originLabel` 深链跳入（如单子抽屉）时显示轻量上下文返回条（`config-hub-context-return` / `config-hub-return-btn`）；普通左栏直点或切离 `deals-config-hub` 时自动清空 `deepLinkOrigin`。
2. **旧入口彻底退场（零双门）与 `shared` 隔离**
   - 移除 `sidebar.footer.action`（`deals-ledger-dock`），将 `clearAllTimers` 迁至 `registerCompanionTabs`。
   - [`dsh-bridge.ts`](../../../packages/dsh-deals-butler/src/client/dsh-bridge.ts) 抽出内部 `createShellModeSlotController`，同时供 `createStandaloneSlotController` 与 `createSharedOnlySlotController` 复用。`registerSettingsSection` 改为 `createSharedOnlySlotController` 并在 `index.ts` 中由 `ctx.effect` 统一管理销毁：独立壳下全局「设置」弹窗回归 4 项，`shared` 宿主保留轻量只读摘要且不挂载 `管家设置`。
3. **输入框红框重做与多源方案 A**
   - [`tools/harness/harness.patch.yml`](../../../tools/harness/harness.patch.yml) 禁用 `ui-permission`（不影响后端 `permission.defaultPreset: read-only` 与 `deals-guard` 双层守卫），客户端 `conversation.input.permission`（`priority: -1`）在独立壳返回 `null` 作双保险。
   - 移除 `conversation.input.left`（`deals-quick-menu`）及 `inputTriggers` 重复的 `/` 源 `deals-commands`（保留 `@` 源 `deals-anchors`）。通过 DSH 原生 `ctx.commandUi.register`（[`deal-command-ui.ts`](../../../packages/dsh-deals-butler/src/client/deal-command-ui.ts)）注册 `deals-weekly`（`replace` 模式确保行首 `/deals-weekly`）、`deals-sandbox`、`deals-anchor`（异步 `setTimeout(..., 0)` 避开 `PopupSelectController.settle()` 竞态并在 `disposeAll()` 清理定时器句柄）与条件可见 `deals-sources`；事件回调内惰性构建 `makeHostCtx()` 以避免在 Cordis `attach()` 阶段提前触发服务 getter。
   - 多源方案 A：`DealsComposerDock`（`conversation.composer.dock`）与 `deals-sources` 直接消费 `inputMenuSourcesSection.items` 单一事实源并过滤 `item.checked === false && !item.disabled`（防止 `expired`/`offline` 禁用源误显排除条或反转 `sourceToggleOverrides`）；全选默认态返回 `null`，排除时显示可恢复的 `deals-excluded-source-chip`（恢复按钮热区 ≥ `24×24px`）。
   - `.dbt-companion-btn` 统一为无框幽灵按钮并保留 `[aria-expanded="true"]` 激活态。
4. **双轴审查与零弱化收口**
   - 独立 Fresh-Context `Spec`（`5dcc45ee`）∥ `Standards`（`8cc5d1e9`）双轴审查检出 2+6 项实证 P1 与 5 项 P2（禁用源误显排除条、`registerSettingsSection` 订阅泄漏、`ConfigHubView` 刷新假成功与硬编码 URL、`deals-anchor` 定时器未清理、缺失 `@keyframes dbt-spin`、`setConfigHubMounted` 时机过早、EN 冒号及过宽测试/探针掩码、EN 命令正则错误、`dbt-panellist-trailing-status` 缺 CSS 等），连同 `v2-page-e2e` 实机捕获的 Cordis 惰性 getter 回归均已修清；测试清理使 `tests/` 显式 `any` 从 `1580` 降至 `1575`，并同步收紧只降不升棘轮 `MAX_TESTS_EXPLICIT_ANY`。
   - 零修改 `presets/deals.patch.yml`、`cordis.patch.yml` 与 `probes/e2e/charters.ts`。

## Alternatives considered

- **维持 V6.1/V9 左下角 `deals-ledger-dock` 与全局 `settings.section` 首位二跳页**：延续双入口与「设置弹窗广告牌」错位，未解决用户反馈 1。
- **保留 4 Tab（拆分「资料接入」与「已读资料」）**：两个 Tab 同属资料心智且在默认态增加一次切换犹豫；合并后 3 Tab 更利落且兼容历史 `'lineage'` 入参。
- **多源方案 B（在 `[+]` 右侧新增 `资料源 (N)` 幽灵按钮）**：高频多源切换少一次点击，但默认多源态工具栏多一个按钮；用户拍板方案 A 保持输入框极简。
- **改 `presets/deals.patch.yml` 隐藏权限按钮**：触及受保护的 preset 声明且无法覆盖宿主 UI 层；改在隔离 `tools/harness/harness.patch.yml` 禁用 `ui-permission` 更干净且不破坏后端 `read-only` 沙箱。

## Consequences

- **收益**：独立壳静态槽位 `29 → 27`，活跃动态槽位合计 `35`（`shared` 零污染、全局设置回归 4 项、输入框零死胶囊零撞车、原生 `+` 菜单直接呈现老板人话经营指令）；`pnpm check:full`（`1394/1394`、`verify ok`、`gate-negative 114/114`、`test-teeth 25/25`、全部 9 个运行时探针、`build-dist` 197、`dist-smoke`）与 `pnpm e2e:charters`（16）全部 exit 0；`tests/` 显式 `any` 棘轮收紧至 `1575`。
- **遗留与诚实边界**：样式表与 `locales.ts` 中仍有少量历史 V9 孤立菜单规则/未用 key（本次未做大扫除）；`probes/browser/connector-live-e2e.ts` 在前置 `remoteCache.conflicts` 审计处因既有夹具/日期偏移失败，未走到本次修改的 2 行 `管家设置` 导航点击；真实远端 LLM 多轮会话、真实企业 OAuth 连接器流与人工视觉/可用性验收保持未验证。
