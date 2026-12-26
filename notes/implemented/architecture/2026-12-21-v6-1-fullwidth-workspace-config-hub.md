# Agent Note: V6.1 全幅「资料与配置中心」主面板、左下角图标直达与设置弹窗瘦身

Status: implemented

## Problem

DSH 原生「设置 → 生意管家」弹窗内容区宽度仅约 530px。此前在 `settings.section` 中直接渲染双列已读血缘与业务规则表单，同时在点击「管理常用资料来源」时叠开全屏遮罩模态层（`shell.overlay`），导致 3 类实机问题：① `.dbt-lineage-grid` 依赖 `@media (max-width: 960px)` 在 1440px 屏幕的 530px 弹窗里强排双列引发右列裁切折行；② `.dbt-nav-tab` 样式仅定义在首页 `.dbt-root` 下，在设置弹窗内退化为原生灰按钮；③ 设置弹窗上再叠遮罩形成双层弹窗。另一方面，如果把全局资料与规则配置放进单会话顶栏（`conversation.view` 的 `对话 | 决策研判` 旁），又会产生「单笔交易作用域 vs 全局工作区作用域」错位，且首页态不可见。

## Decision

基于已核实的 DSH `0.3.0-rc.4` 原生 `dsh-client-ui-layout`（`MainPanel` 通过 `renderSlot('main', {}, { entryKey: activePanelId })` 渲染，不强制在 `sidebar.panellist` 露头）与 `dsh-client-ui-settings`（`SettingsSectionOwnerProps` 向 `settings.section` 传入 `props.close()`）机制，采用三点一体布局：

1. **左下角图标直达入口（`sidebar.footer.action` · `deals-ledger-dock`）：** 保留原槽位 ID，不增加顶部 `sidebar.panellist` 一级导航，也不在底部叠加第二个卡片；宽轨展示 `sliders` 图标徽标 + 「资料与配置」+ 只读标 + 实时数据源/表文档摘要与快捷刷新/高级齿轮，60px 窄轨展示带状态点的 `sliders` 图标按钮；单次点击直接调用 `connectorStore.openConfigHub('sources')` 切入满屏配置页，并记录跳入前的 `previousPanelId`（`null` 表示上次会话，`'deals'` 表示本周三问）供顶部 `← 返回` 精准回退。
2. **独立壳动态注册全幅 `main` 主面板 `deals-config-hub`（`src/client/config-hub-view.ts`）：** 仅在 `shellMode === 'standalone'` 下动态挂载并在切回 `shared` / 卸载时销毁（共享 profile 零注册零污染）；顶栏提供 4 个横向大 Tab——`常用资料接入`（内联 `ConnectorIntakeView`，零遮罩、21 项零黑话与 EN 零中文）、`已读账本与来源`（内联 `LineageCardView`，`@container` 自适应 2 列零裁切 + 冷启动安全）、`业务规则口径`（`RulesStudioView` 宽屏左右双栏 + 真 BigInt 试算与增量 `规则.json` 导出）与 `高级与 AI 代配`（内联 `ConfigBayView`，AI 代配顾问 + IT 4 舱）。单会话顶栏保持清爽 2 Tab（`对话 | 决策研判`）。
3. **瘦身版 `settings.section` 桥接（`deals-settings-section`）：** 清除 530px 弹窗内的血缘双列、规则编辑器与旧文案，仅保留摘要卡、2×2 紧凑 KPI 与分区直达按钮；点击先调用原生 `props.close?.()` 关闭设置弹窗，再通过 `openConfigHub(tab)` 进入全幅工作区，彻底消除双层弹窗。

## Alternatives considered

**在单会话 `conversation.view` 顶栏新增第 3 个「配置」Tab（`对话 | 决策研判 | 配置`）。** 空间虽够，但配置属于全局工作区作用域而非某单笔交易，易误导用户认为改动只针对当前商机，且首页态无该顶栏；拒绝。

**继续扩大或覆盖 DSH 原生设置弹窗宽度（CSS hack）。** 强改上游设置弹窗尺寸会破坏通用设置/模型/预设等原生弹窗版式并随 DSH 升级脆弱断裂；拒绝，改用原生 `main` 面板与 `SettingsSectionOwnerProps.close()` 合法组合。

**在顶部 `sidebar.panellist` 增加第二项主导航「资料与配置」。** 违背「顶部保持唯一『本周三问』核心经营入口」原则，且不如左下角图标入口符合桌面软件配置习惯；拒绝。

## Consequences

- 资料接入、已读账本、业务规则与高级配置全部统一收口至唯一满屏工作区 `deals-config-hub`（注：入口统一命名「资料与规程」、独立壳首页去重入口与浅色顶栏详见 [V9 跨页体验收口与单锚点导航](2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)）。
- `SHELL_CSS` 纳入 `.dbt-hub-*`、`.dbt-lineage-*` 与 `@container` 规则，1440px 与 390px 均零水平溢出；Tab 2 文案采用「已读账本与来源」避开 `BOSS_BANNED_JARGON` 中的「血缘」，确保 Tab 1 视口零黑话。
- 维持 32 个静态官方 slot（`deals-config-hub` 为 standalone 动态 `main` 槽位）与零 `presets/deals.patch.yml` 改动；真人浏览器最终视觉与跨屏手感签收仍列为未验证边界。
