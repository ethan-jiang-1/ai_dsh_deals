# Agent Note: Minke UI/UX 1.0 (V12) 左栏「知识地图 + 数据助手」外部源头工作台与对话活体联动

Status: implemented

## Problem

在 2026-12-30 V11 方案 A 将独立壳左栏拆分为 4 项（`眼前生意` / `资料账本` / `生意规矩` / `接入与高级`）后，用户实机审阅指出两处体验断点：

1. **「接入与高级」把底层技术语言直接推到老板主导航**：主视图默认平级暴露 `Streamable-HTTP MCP`、`服务英文标识`、`凭据变量名` 与「高级控制台」，对忙碌的老板造成明显技术压迫感；同时「资料账本」偏重文件清单，老板难以一眼看清 AI 已经理解了公司哪几块生意家底、还有哪块是盲区。
2. **外部数据源头与对话运行态割裂**：若为了去技术化而过度隐藏外部连接，老板会误以为资料只能堆在本机文件夹，看不到数据可以来自共享/同步目录、办公云文档（Data Connector）、公司业务系统（MCP）与外接只读 Agent；且当「数据助手」切换离线镜像、触发 Rug-Pull 安全暂停或处于待授权状态时，对话输入框缺乏即时状态提示与深链回跳上下文。

## Decision

经 [Minke UI/UX 1.0 研究题](../../../_backlog/_archived/research/boss-knowledge-map-and-data-assistant/README.md) 深度推敲、独立红蓝对抗 8 项裁决与离线 HTML 基线 7 场景 CDP 模拟后，落地 [Minke UI/UX 1.0 (V12) 实施卡](../../../_backlog/_archived/settled_issues/2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md)（**部分取代** [`2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md`](2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md) 中 `deals-ledger` / `deals-integrations` 的命名与内部布局；保留 V11 4 项独立壳面板 ID、Minke 品牌与双形态小须鲸 LOGO、40 独立壳 / 27 `shared` 槽位隔离与多面板持久化）：

1. **左栏 4 项按老板心智定名且零开发版本号**
   - 保持面板 ID 与顺序零破坏：`deals`（`order: 5`，`眼前生意` / `Deals`）、`deals-ledger`（`order: 10`，`知识地图` / `Knowledge Map`）、`deals-rules`（`order: 15`，`生意规矩` / `Deal Rules`）、`deals-integrations`（`order: 20`，`数据助手` / `Data Assistant`）。生产侧栏品牌保持纯净 `Minke 生意管家` / `Minke`，不外露开发版本号（`V12`/`1.0`）。
2. **`deals-ledger` 升维为「知识地图」**
   - [`config-hub-view.ts`](../../../packages/dsh-deals-butler/src/client/config-hub-view.ts) 首屏基于真实 `snapshot` 与远端源状态确定性推导出 5 块生意家底覆盖卡（目标与签单账 / 在途商机与报价盘 / 回款与实收账 / 客户往来与风险信号 / 历史参照与周度变化）及 SVG 看清度环；原有本机目录条与 `LineageCardView` 收纳至默认折叠的 `<details data-testid="hub-sources-lineage">`，空目录保留冷启动两步引导。
   - 知识地图可见面在 ZH/EN 下严格保持 21 词 `BOSS_BANNED_JARGON`（含 `MCP` / `CRM` / `.json` / `.csv`）0 命中且 EN 0 中文泄漏。
3. **`deals-integrations` 重构为三段式「数据助手」工作台**
   - **上区（紧凑 4 源头聚焦条 + 已接入源头控制中枢）**：[`config-bay-view.ts`](../../../packages/dsh-deals-butler/src/client/config-bay-view.ts) 以 4 列交互筛选卡呈现四类源头（`共享/同步目录`、`办公云文档 Data Connector`、`公司业务系统 MCP`、`外部专业助手 Agent`），联动下方控制中枢；控制中枢统一承载真实 `offlineMode` 离线镜像开关、`全部同步`（`wizard-sync-btn`）、带 `revokeOAuthGrant` 勾选的整包撤销（`wizard-undo-btn`）以及每条外部源的右侧「源头详情抽屉」（`assistant-source-detail-drawer` 接入 [`dialog-focus-trap.ts`](../../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts) LIFO 模态栈，支持 `Escape`/Tab 焦点锁/焦点恢复，展示允许与拦截工具明细，区分自建托管源与宿主接管源防误删）。同步移除 [`connector-intake-view.ts`](../../../packages/dsh-deals-butler/src/client/connector-intake-view.ts) `office-compact` 中的重复云端源列表。
   - **中区（3-Tab 统一接入台）**：Tab 1 `共享目录与云办公（Data Connector）`、Tab 2 `公司业务系统（MCP）`（支持「直接连接外部系统」与「发微信请 IT / 软件商开通」切换，完整保留既有 `probe` / OAuth 3 步含 No-DCR 与 `inspect-live` / 3 行预览 / `commit` 及全部 `wizard-*` 契约，点击待授权源自动切回直连子页，柔化向导字段文案）、Tab 3 `外接只读 Agent`（三道只读安检门 + 走标准只读 MCP 通道挂载）。
   - **底区（静默 IT 运维护栏折叠条）**：默认折叠为单行状态条，动态展示真实红队防护数 `{passed}/{total}` 或隔离源数 `{count}`；展开后原地呈现完整 4-Tab IT 控制台，默认老板视图 0 底层运维黑话外露。
4. **对话 ↔ 数据助手活体联动**
   - [`cockpit-seams.ts`](../../../packages/dsh-deals-butler/src/client/cockpit-seams.ts)、[`connector-model.ts`](../../../packages/dsh-deals-butler/src/client/connector-model.ts) 与 [`session-fusion.ts`](../../../packages/dsh-deals-butler/src/client/session-fusion.ts) 复用既有 `conversation.composer.dock` 槽位（零新增槽位）：当存在安全暂停源、离线镜像开启或待授权源时，在对话输入框上方实时渲染 1 行轻量提示条（`deals-chat-connector-status`，含 `alert`/`status` 语义），点击「前往数据助手」携带会话标题作为 `deepLinkOrigin` 并渲染上下文感知返回条。

## Alternatives considered

- **在老板层彻底抹除「Data Connector / MCP / 外接 Agent」所有来源概念**：虽能隐藏技术词，但会导致用户误以为管家仅支持本机拖拽文件，无法建立「数据留在外部源头、助手只读接入」的心智；因此在知识地图保持 0 技术词，而在数据助手用人话括号自然引出四类外部源头。
- **保留 V11 顶部双视角按钮平级切换「连接外部来源 | 高级控制台（IT）」**：会把高危运维入口放在老板主视线顶部；下沉为页底默认折叠的「IT 运维与安全护栏」状态条后，日常老板零打扰，异常隔离态仍可一步直达。
- **为对话状态条新增独立 DSH 槽位**：会打破 40 独立壳 / 27 `shared` 槽位基线；直接复用 `conversation.composer.dock` 与单源 `CockpitSeamExtensions.chatConnectorStatus` 零新增槽位且与已有 `deals-excluded-sources-bar` 自然协同。
- **将「撤销 / OAuth 撤权」继续留在 Tab 2 直连向导侧栏**：切到 Tab 1、Tab 3 或交办单子页时无法撤回上次变更；上提至控制中枢顶栏后全 Tab 随时可撤且消除重复同步按钮。

## Consequences

- **收益**：老板侧栏形成「看生意 → 看家底 → 定规矩 → 接数据」闭环；数据助手明确传达外部源头与只读边界，同时保持 0 运维黑话外露、亮暗主题全 DOM WCAG AA ≥ 4.5:1、390px 零溢出与 LIFO 弹窗栈无障碍合规；既有 7 路零作弊真浏览器连接器 E2E（含 OAuth/OIDC/No-DCR/Rug-Pull/Undo）零破坏通过。
- **代价与诚实边界**：`deals-ledger` 原始 `LineageCardView` 默认折叠在 `<details>` 内，查原始明细需点击展开 1 次；零修改 `presets/deals.patch.yml`、`cordis.patch.yml`、15 条 Host 路由与后端安全守卫；Phase B2 真实外部企业 OAuth 授权试点、物理隔离 AI 对话代配副手、真实远端 LLM 多轮会话与人工桌面端视觉终审仍保持独立授权门与未验证边界。
