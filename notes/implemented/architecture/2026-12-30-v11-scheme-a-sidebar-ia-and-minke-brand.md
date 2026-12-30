# Agent Note: V11 方案 A 侧栏四项分层重构与 Minke 品牌/小须鲸 LOGO 升级

Status: implemented

## Problem

在 2026-12-30 用户基于 V10 实机截图的反馈中，虽然 V10 已把业务设置从左下角和全局设置弹窗收口到了左栏「管家设置」3 Tab 页，但界面仍然存在两处结构性体验摩擦与一处命名冲突：

1. **蓝框三层套娃过挤且频率倒挂**：左栏红框 `sidebar.panellist` 只放了 2 项（`眼前生意`、`管家设置`）大量闲置，而中间「管家设置」顶栏、一级 3 Tab 与子页二/三级 Tab 叠加拥挤；更严重的是，老板高频查底必看的「已读资料与账本状态」在首屏被 5 张「暂未启用」办公软件灰卡片压到折叠线以下，本机/云端查底、业务规矩调教与低频 IT 运维混在同一个单入口里。
2. **外部产品代号冲突**：原对外代号 `ORCA` 与既有知名软件撞名，需要更换为辨识度高且无冲突的产品名称与配套图标体系。

## Decision

经 [V11 研究题](../../../_backlog/_archived/research/v11-sidebar-ia-and-settings-tiering/README.md) 对 DSH `0.3.0-rc.4` `dsh-client-ui-sidebar` 源码核实、A/B/C 三方案原型横评与方案 A 二轮精修并由用户拍板后，落地 [V11 实施卡](../../../_backlog/_archived/settled_issues/2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md)（**部分取代** [`2026-12-29-v10-navigation-and-composer-ux.md`](2026-12-29-v10-navigation-and-composer-ux.md) 中左栏单入口「管家设置」3 Tab 页的排布决定；保留 V10 输入框去噪、原生 `+` 融合、`ui-permission` 禁用与 `shared` 隔离策略）：

1. **左栏红框 4 项按使用频次分层直达（方案 A 精修版）**
   - `registerDynamicConfigHubPanel`（[`cockpit-dock.ts`](../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts)）在 `createStandaloneSlotController` 内挂载 3 个独立 `main` 面板与 `sidebar.panellist` 条目，连同既有 `deals`（`order: 5`）构成 4 项一等侧栏：
     - `deals`（`order: 5`，`眼前生意` / `Deals`）：日常盯盘。
     - `deals-ledger`（`order: 10`，`资料账本` / `Ledger`）：高频查底。`sidebar.panellist.trailing` 遵守 DSH `wide` 契约——宽侧栏健康/演示态显示实时已读总件数，56px 窄轨隐藏多位数字防压图标，异常/滞后/过期态在宽窄轨均显状态点。页内首屏直接呈现本机资料条（含 `+ 接入办公软件 / 企业系统 →` 轻入口）+ 已连云端源管理（有才显）+ `LineageCardView`；空目录冷启动呈现两步引导卡（`ledger-cold-empty`）替代死零数字。
     - `deals-rules`（`order: 15`，`生意规矩` / `Deal Rules`）：中频业务调教。独立呈现 6+1 类生意原型与多角色规程工作室 + 折叠旧版全局规则。
     - `deals-integrations`（`order: 20`，`接入与高级` / `Connections`）：低频接入与 IT 运维。`sidebar.panellist.trailing` 仅在隔离/待授权/过期态亮告警点；页内仅两档切换（`连接外部来源` ｜ `高级控制台（IT）`），将未安装办公软件收进默认折叠的紧凑列表（`quiet-office-connectors`），IT 视图顶部显式呈现人群提示条（`it-audience-bar`）。
   - 彻底撤除蓝框一级横向 Tab（`.dbt-hub-tabs` / `.dbt-hub-tab` 样式同步清理），移动端底栏升级为 4 格均分（`眼前生意 | 资料账本 | 生意规矩 | 接入`）。
   - 独立壳活跃槽位由 `35` 增至 `40`（`27` 静态 - `1` `settings.section` + `14` 动态独立壳），`shared` 宿主仍严格保持 `27` 静态槽位零新增与零品牌接管；`registerDynamicConfigHubPanel` 使用单一活跃集合守卫注销，确保宿主与测试桩下每个 disposer 最多执行一次。
2. **向后兼容深链路由与主视图持久化**
   - [`connector-model.ts`](../../../packages/dsh-deals-butler/src/client/connector-model.ts) 单源导出 `LEDGER_PANEL_ID` / `RULES_PANEL_ID` / `INTEGRATIONS_PANEL_ID` / `CONFIG_PANEL_IDS` 与 `panelIdForHubTab()` / `isConfigPanelId()`；`openConfigHub('sources'|'lineage'|'rules'|'advanced', ...)`、`openCommonIntake()`、`openConfigBay()`、`openOAuthForServer()` 及过期官方源 `reconnectAction` 统一精准落位，切离全部 3 面板时自动清空 `deepLinkOrigin`。
   - [`dsh-bridge.ts`](../../../packages/dsh-deals-butler/src/client/dsh-bridge.ts) `createMainViewPersistenceController` 支持 `CONFIG_PANEL_IDS` 数组持久化（刷新保持停留在 `deals-ledger` / `deals-rules` / `deals-integrations`），并自动将旧版 V10 `localStorage` 值 `panel:deals-config-hub` 平滑升级路由至 `deals-ledger`。
3. **Minke 品牌与双形态小须鲸 LOGO 体系**
   - 对外品牌名升级为 **`Minke 生意管家`**（ZH）/ **`Minke`**（EN）；保留底层包名 `@local/dsh-deals-butler`、preset 名称 `生意管家`（`presets/deals.patch.yml` 零改动）与工作区目录 `deals-workspace/生意管家/` 不变。
   - 双形态图标按尺寸分工：[`helpers.ts`](../../../packages/dsh-deals-butler/src/client/helpers.ts) `Icon` 新增 `minke`（L1 极简线条小须鲸，`data-icon="minke"`）用于 `16–24px` 侧栏 `BrandMark` 与 `plug` 用于 `接入与高级`；新增 `MinkeBadgeIcon`（L2 蓝青几何小须鲸徽章，`data-brand="minke-badge"`）用于空会话 Hero 标志（[`session-fusion.ts`](../../../packages/dsh-deals-butler/src/client/session-fusion.ts)），与 [`icon.svg`](../../../packages/dsh-deals-butler/icon.svg)、`FAVICON_SVG`、[`assets/hero-dark.svg`](../../../assets/hero-dark.svg)、[`assets/hero-light.svg`](../../../assets/hero-light.svg) 及 [`README.md`](../../../README.md) 保持品牌视觉一致。

## Alternatives considered

- **方案 B（左栏仅保留「眼前生意 + 资料账本」，把「生意规矩」与「接入与高级」塞回左下角设置）**：重演 V6.1/V9 拆裂感与「设置藏入口」问题，用户需要重新找规矩和连接器。
- **方案 C（维持左栏 2 项、页内左树分组目录）**：保留了双层侧栏（DSH 左栏 + 页内左树），在 1200px 笔记本屏幕与窄屏上压缩主内容宽度，且仍未用活左栏红框原生空间。
- **单形态 L2 实心徽章硬缩到 16px 侧栏**：在 16–22px 侧栏尺寸下内部几何块糊成一团；双形态分工（L1 线条用于 16–24px、L2 蓝青徽章用于 36px+ 与 Hero/Favicon）在各尺寸下都锐利统一。
- **同步重命名 npm 包名与 preset 名**：破坏现有 DSH profile 安装记录与 `bundle.ts` preset 契约，收益为零；仅升级产品呈现品牌与 LOGO 零破坏迁移。

## Consequences

- **收益**：蓝框拥挤与频率倒挂彻底根除（`deals-ledger` 首屏直达已读账本、`deals-integrations` 收纳未安装灰卡与 IT 运维、`deals-rules` 专注业务调教）；独立壳与 `shared` 隔离零回归；刷新保留当前 V11 面板并兼容 V10 旧持久化键值；Minke 品牌与小须鲸 LOGO 贯穿侧栏、Hero、Favicon、包图标与 README，彻底规避 `ORCA` 商标冲突。
- **代价与诚实边界**：独立壳左栏 `sidebar.panellist` 由 2 项增至 4 项、活跃动态槽位 `35 → 40`；`presets/deals.patch.yml`、`cordis.patch.yml` 与后端只读守卫零改动；真实外部企业 OAuth 授权（Phase B2）、真实在线 LLM 多轮会话与人工桌面端视觉终审仍保持未验证边界。
