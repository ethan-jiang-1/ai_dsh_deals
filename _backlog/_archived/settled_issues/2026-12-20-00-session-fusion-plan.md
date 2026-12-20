---
status: 已结
opened: 2026-12-20
---

# 会话融合总计划：新会话自然融合与活议题会话管理

> 立卡：2026-12-20 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [架构 Note](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md)、[ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md)、[EVIDENCE.md](../../../docs/design/EVIDENCE.md)、[OPERATIONS.md](../../../docs/operations/OPERATIONS.md)、[VERIFICATION.md](../../../docs/verification/VERIFICATION.md)、[CONTRACT-TEST-MAP.md](../../../docs/verification/CONTRACT-TEST-MAP.md) 与 [ROADMAP.md](../../../docs/product/ROADMAP.md)

**问题与期望结果：** 当前点击左侧「新会话」（或左上角品牌区）会掉回 DSH 默认 `standard` 编程助手与 `default-workspace`，`SHELL_CSS` 整块隐藏 `[data-sidebar-workspace-header]` 导致搜索框与归档筛选失踪且窄栏搜索成死按钮，唯一空白草稿槽迫使子页暴露 `draftMode` 下拉框，标题因套话前缀撞脸，全文历史检索默认关闭，首页账本与会话之间缺少对象级双向回链与底表漂移感知，底层仍停留在 Chat-First 而非 Matter-First。期望基于 [session-management-fusion 研究](../research/session-management-fusion/README.md) 与已完成三轮打磨的离线可交互原型 [session-fusion-prototype.html](../research/session-management-fusion/prototype/session-fusion-prototype.html)，按 `01 → 04` 有序落地到 `packages/dsh-deals-butler/` 与专属启动壳 `tools/harness.patch.yml`，把「新会话」改造为轻量化「活议题发起台」，并把「会话管理」升级为「零整理的活水代谢系统」。
**当前情况：** 研究文档已完成本仓与运行版 `@deepseek-ai/dsh@0.3.0-rc.4` 的 7 处源码级根因核对、4 项伪突破排雷、11 组官方槽位盘点与 7 类逃逸面预演；离线原型已完成 Round 3 打磨（`390,233` 字节，内嵌 `deals-workspace/生意管家` 56 份已验证原件与真实 `quote-core.ts` BigInt 算账引擎，headless Chrome CDP 实测 `0` JS 异常、`0` 外部请求、`10` 张截图已目视复核）。2026-12-20 用户明确授权静默自主规划并完整落地本序列（`00–04` 翻为 `待落地`，按推荐方案收口；严守不改 `presets/deals.patch.yml`、不碰全局/共享 profile、不创建真实 `schedule`、不引入外部运行时 npm 依赖、不 `git commit`/`git push`）。
**未决问题：** 无阻塞拍板项；按推荐方案实施 Phase 1 侧栏增强与全部核心闭环（Phase 2 `sidebar.workspaces` 接管保持为后续独立选项）。
**下一步：** 按 `01 → 04` 顺序先红后绿实施，跑 `pnpm check:full`、非实现者反例走查并收口归档。

## 已知与未决

- **历史 Agent Note、术语与否决边界核对：**
  - [会话桥接、presentationMeta 与右栏证据联动](../../../notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md)：已确立 `evidenceIdOf` 单一事实源、有界 `output.presentationMeta`、`sidebarRight.openContent`（避免 `openTab` 刷新后空参数）与 `launchDealsSession` 目录校验；`03` 须在其基础上增量扩展，不推翻既有契约。
  - [客户端无状态报价沙盒](../../../notes/implemented/architecture/2026-12-19-client-stateless-quote-sandbox.md)：客户端仅允许打包零依赖 `quote-core.ts` 做无状态试算；`02` 的粘贴即时试算预览与 `03` 的漂移 Delta 对比均须复用该内核，禁止另抄影子算术。
  - [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：所有金额、毛利与比例使用整数分/基点或 BigInt；`02` 的 `parseWanToCents` 与试算预览禁止浮点金额。
  - [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：不写回 CRM/财务/邮箱、不对外发送、不自动创建 `schedule`；本地写入仅 `deals_snapshot`。
  - [单一公司数据目录](../../../notes/implemented/architecture/2026-12-17-single-company-data-directory.md)：首页与会话工具读同一 `DEALS_DATA_DIR`；`01` 的专属壳默认工作区与 `03` 的漂移灯须核对 `evidenceRouteCompatible`。
  - [证据原文按 ID 从只读 Host 路由提供](../../../notes/implemented/architecture/2026-12-17-evidence-open-by-route.md)：`evidenceId` 只解析当前快照证据集，不扩为通用文件 API。
  - [隔离验证与 profile 操作授权](../../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：禁止修改共享/全局 DSH profile；改 `presets/*.patch.yml`、公共行为与写已有 profile 须单独明确授权。
  - [Feature 防逃逸](../../../notes/implemented/process/2026-12-19-feature-escape-prevention.md)：`opened ≥ 2026-12-19` 的已结卡必须含六格 `## 逃逸面清单` 与非实现者 `## 反例走查`。
  - [生意管家产品壳（已归档）](2026-12-18-bilingual-brand-harness-shell.md)：`SHELL_CSS` 隐藏 `[data-sidebar-workspace-header]` 与 `[data-row-key^="workspace:"]` 的历史来源；`01` 将按决定正式撤除该遮蔽以恢复原生搜索与归档。
  - 术语对齐 [GLOSSARY.md](../../../docs/GLOSSARY.md) 与研究主文档（`活议题发起台`、`待发便签`、`对象级智能路由`、`底表漂移灯` 属交互概念，定稿后按需回填术语表）。
- **研究输入：** [研究题名页](../research/session-management-fusion/README.md) · [主研究文档](../research/session-management-fusion/2026-12-20-session-management-fusion.md) · [原型说明](../research/session-management-fusion/prototype/README.md) · [离线 HTML 原型](../research/session-management-fusion/prototype/session-fusion-prototype.html)。
- **7 处已核对源码根因摘要：** ① `agent-preset-registry.default: standard` + 无参 `startSession()` 导致身份穿帮；② `SHELL_CSS` 整块隐藏搜索框与归档筛选且窄栏放大镜成死按钮；③ 单空白会话复用迫使暴露 `draftMode` 下拉框；④ `请用「生意管家」只读…` 套话前缀导致标题撞脸；⑤ `session-query-sqlite.openAt: never` 默认关闭全文检索；⑥ 首页与会话仅单向跳转、缺反向徽标与底表漂移感知；⑦ Chat-First 与 Matter-First 底层范式错位。

### 执行 Agent 速查导航

| 序号 / 卡片 | 必读研究段落 | 原型参考、避坑表与截图 | 主要仓内源码与门禁 |
|---|---|---|---|
| [01 专属壳默认预设与搜索恢复](2026-12-20-01-session-shell-defaults-and-search.md) | [§1.5 空间与共享边界](../research/session-management-fusion/2026-12-20-session-management-fusion.md#15-信任防呆空间体验与共享-dsh-用户视角) · [§二 源码级诊断](../research/session-management-fusion/2026-12-20-session-management-fusion.md#二源码级诊断7-处结构性割裂全部核对实码) · [§五.1 Host 配置](../research/session-management-fusion/2026-12-20-session-management-fusion.md#51-配置与-host-侧原生能力) | [原型迁入避坑表](../research/session-management-fusion/prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · [07-phase1-slot-xray.png](../research/session-management-fusion/prototype/screenshots/07-phase1-slot-xray.png) · [08-current-pain-contrast.png](../research/session-management-fusion/prototype/screenshots/08-current-pain-contrast.png) · [09-dark-theme-rail.png](../research/session-management-fusion/prototype/screenshots/09-dark-theme-rail.png) | [tools/harness.patch.yml](../../../tools/harness.patch.yml) · [styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts) · [client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) · [probes/harness-smoke.ts](../../../probes/harness-smoke.ts) · [probes/page-smoke.ts](../../../probes/page-smoke.ts) |
| [02 活议题发起台与粘贴即识别](2026-12-20-02-intent-launcher-and-paste-to-anchor.md) | [§1.2 触发场景](../research/session-management-fusion/2026-12-20-session-management-fusion.md#12-老板发起对话的-3-种真实触发场景不是只有一种) · [§3.1 五大设计原则](../research/session-management-fusion/2026-12-20-session-management-fusion.md#31-五大突破性设计原则) · [§3.2 二三轮增量](../research/session-management-fusion/2026-12-20-session-management-fusion.md#32-二轮深度推敲增量已在可交互-html-原型中具象表达) | [原型迁入避坑表](../research/session-management-fusion/prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · [sessions-model.ts](../research/session-management-fusion/prototype/sessions-model.ts) · [app.ts](../research/session-management-fusion/prototype/app.ts) · [01-launcher-phase2-light.png](../research/session-management-fusion/prototype/screenshots/01-launcher-phase2-light.png) · [02-paste-to-anchor-light.png](../research/session-management-fusion/prototype/screenshots/02-paste-to-anchor-light.png) · [10-mobile-390.png](../research/session-management-fusion/prototype/screenshots/10-mobile-390.png) | [session-bridge.ts](../../../packages/dsh-deals-butler/src/client/session-bridge.ts) · [quote-core.ts](../../../packages/dsh-deals-butler/src/engine/quote-core.ts) · [client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) · [package.json](../../../packages/dsh-deals-butler/package.json) |
| [03 智能路由、双向回链与漂移灯](2026-12-20-03-smart-router-bidirectional-links-and-drift.md) | [§3.1 五大设计原则](../research/session-management-fusion/2026-12-20-session-management-fusion.md#31-五大突破性设计原则) · [§五 投影与边界](../research/session-management-fusion/2026-12-20-session-management-fusion.md#五dsh-030-rc4-原生能力底座实盘盘点与-4-处上游边界) | [原型迁入避坑表](../research/session-management-fusion/prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · [03-active-session-evidence.png](../research/session-management-fusion/prototype/screenshots/03-active-session-evidence.png) · [04-drift-banner-12-20.png](../research/session-management-fusion/prototype/screenshots/04-drift-banner-12-20.png) · [05-brief-smart-router.png](../research/session-management-fusion/prototype/screenshots/05-brief-smart-router.png) | [host/index.ts](../../../packages/dsh-deals-butler/src/host/index.ts) · [presentation-meta.ts](../../../packages/dsh-deals-butler/src/tools/presentation-meta.ts) · [toolview.ts](../../../packages/dsh-deals-butler/src/client/toolview.ts) · [CONTRACT-TEST-MAP.md](../../../docs/verification/CONTRACT-TEST-MAP.md) |
| [04 侧栏活水代谢与按事聚合卷宗](2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) | [§1.4 3个月压力](../research/session-management-fusion/2026-12-20-session-management-fusion.md#14-三个月后的规模压力测试80-条会话的真实世界) · [§3.1 五大设计原则](../research/session-management-fusion/2026-12-20-session-management-fusion.md#31-五大突破性设计原则) · [§四 伪突破排雷](../research/session-management-fusion/2026-12-20-session-management-fusion.md#四反复推敲与红蓝自审主动排掉-4-个诱人但必翻车的伪突破) | [原型迁入避坑表](../research/session-management-fusion/prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · [06-scale-3months-search.png](../research/session-management-fusion/prototype/screenshots/06-scale-3months-search.png) · [07-phase1-slot-xray.png](../research/session-management-fusion/prototype/screenshots/07-phase1-slot-xray.png) · [01-launcher-phase2-light.png](../research/session-management-fusion/prototype/screenshots/01-launcher-phase2-light.png) | [client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) · [styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts) · [tests/client/](../../../tests/client/client-module.test.ts) |

### 跨卡交接契约（01 → 02 → 03 → 04 上下文接力）

每张子卡收口时须把下列契约保持稳定，避免后续会话重新猜接口或重复造轮子：

| 交接边 | 上游交付的稳定接口 / 事实 | 下游直接消费点 |
|---|---|---|
| `01 → 02` | 专属壳 `tools/harness.patch.yml`（默认 `deals`、`openAt: first-search`）、已撤除 `SHELL_CSS` 的侧栏容器、共享 profile 隔离守卫（仅专属模式接管 `sidebar.session.action`） | `02` 在此之上挂载空白 `deals` 会话槽位，直接复用受信任 `expectedWorkspaceDir` 与 `isStandaloneDealsShell` 判断 |
| `02 → 03` | `parseWanToCents` / 泛化 `detectPasteAnchors` / `previewPastedQuote`（调用 `quote-core.ts`）、`Draft Tray` 待发便签泊车 API、对象前置 `buildQuoteHandoffPrompt` / `buildDealHandoffPrompt`（保留 `/deals-weekly` 行首） | `03` 首页 Quick-Ask 复用同一 Paste-to-Anchor；智能路由跨页跳转复用同一 Draft Tray 泊车机制，彻底退休 `draftMode` UI |
| `03 → 04` | `/deals-butler/snapshot` 的 `ledgerSignature`、`output.presentationMeta` 的有界 `anchorId` / `anchorType` / `ledgerSignature`、唯一共享会话派生 helper（含 `isSessionDrifted` 与活跃/待拍板/未读计数） | `04` 侧栏徽标（`panellist.trailing` / `leading` / `trailing` / `hover` 及可选 Phase 2 卷宗）与 `03` 首页活跃汇总条严格共用同一派生 helper，确保数字零漂移 |

### 已拍板结论（2026-12-20 用户授权自主按推荐方案完整落地）

1. **独立生意管家壳（`tools/harness.patch.yml`）的预设纯度（`01`）：** 仅在 `tools/harness.patch.yml`（绝不写入 bundle `cordis.patch.yml`）将 `agent-preset-registry.config.default` 设为 `deals`，禁用 `preset-standard / chat / ptc / minimal / cordis`，设置 `session-query-sqlite.config: { path: ':memory:', openAt: 'first-search' }`（保留完整双键），并设置 `deals-butler.config: { standaloneShell: true }`。
2. **侧栏会话管理的突破尺度（`04`）：** 采用 **路线 C Phase 1**——撤除 `SHELL_CSS` 恢复搜索与归档、开启按需全文检索，用官方 `sidebar.panellist.trailing` / `sidebar.session.row.{leading,trailing,hover}` / `sidebar.session.action` 补齐经营语义；Phase 2（`sidebar.workspaces` 全量接管）保留为后续独立评估项。
3. **点击左侧「新会话」的理想落点（`02`）：** 留在 DSH 原生 Conversation 空白 Hero 页，通过 `conversation.hero.brand.mark` / `conversation.input.placeholder` / `conversation.input.dock` / `conversation.composer.dock` 改造成轻量化「活议题发起台」；非 `deals` 会话全部礼貌放行返回 `null`。
4. **两处 DSH 上游壳行为取舍（Option A）：** 不做脆弱 CSS/DOM hack 篡改 `EmptyHero` 主标题或 `SidebarRoot` 品牌按钮，诚实记录为 DSH 上游扩展位需求。
5. **公共契约扩展授权（`03`）：** `/deals-butler/snapshot` 增加 `ledgerSignature` 与 `shellMode`；`deals_overview` / `deals_health` / `deals_quote` 的有界 `output.presentationMeta` 增加可选 `anchorType` / `anchorId` / `anchorLabel` / `ledgerSignature`（保持 `output.render` 逐字节不变，`schemaVersion: 1`，`rows <= 8`，`evidenceChips <= 12`，`excerpt <= 160`），`toolview.ts` 兼容可选 `compareRows <= 4`；通过零外部依赖 duck-typed `{ parse }` 校验器在 `ctx.sessionProjections` 注册 `dealsMatter` 投影（已在 DSH `0.3.0-rc.4` `dsh-session-projection/src/index.ts:231,710,737` 与 `dsh-session-data/src/state.ts:357` 核实运行期仅调用 `.parse()`）；**不修改** `presets/deals.patch.yml`。

### 开工前两项隔离运行态技术实测（进 `03`/`04` 前必做）

1. **独立会话创建能力**：验证 `sessions.create` / `uiWorkspace.startSession` 在唯一空白会话已有未发草稿时，能否新建独立会话而不静默覆盖原草稿。
2. **零依赖摘要投影校验**：验证 DSH 运行版 `ctx.sessionProjections.register()` 能否接受零外部依赖的 duck-typed `{ parse }` 校验器（遵循硬约束 4 禁止运行时引入 `zod`）；若不能，回退为 owner-only Host 只读投影路由 `/deals-butler/session-matters` 或纯客户端 `useSessions()` 派生。

## 方案与取舍

### 执行顺序（01 → 04）

顺序以本卡和执行卡文件名前缀 `01–04` 为准，不在别处维护第二份顺序。

| 序号 | 执行卡 | 类型 | 依赖 / 前置门 | 主要触及面 | 授权门 | 完成时的可观察结果 |
|---|---|---|---|---|---|---|
| 01 | [专属壳默认预设与搜索恢复](2026-12-20-01-session-shell-defaults-and-search.md) | Feature | `00` 决策 #1 获批 | `tools/harness.patch.yml`、`src/client/styles.ts`、`src/client/index.ts`、`probes/` | 非 preset 源文件 + 专属壳 overlay（禁碰共享 profile） | 独立壳新建会话默认落入 `deals` + 受信任工作区；搜索框与归档菜单恢复且窄栏搜索可用；共享 profile 不被劫持 |
| 02 | [活议题发起台与粘贴即识别](2026-12-20-02-intent-launcher-and-paste-to-anchor.md) | Feature | 依赖 `01`；受决策 #3/#4 约束 | `src/client/`、`tests/client/` | 非 preset 源文件；不改 `presets/deals.patch.yml` | 空白 `deals` 会话显示一行脉搏/3 枚活急事/Paste-to-Anchor BigInt 即时试算/无缝 Draft Tray；非 `deals` 会话放行；`/deals-weekly` 行首触发完整保留 |
| 03 | [智能路由、双向回链与漂移灯](2026-12-20-03-smart-router-bidirectional-links-and-drift.md) | Feature | 依赖 `02` + 2 项隔离技术实测 + 契约扩展授权 | `src/host/`、`src/tools/presentation-meta.ts`、`src/client/`、`docs/` | 公共输出 `presentationMeta`/快照字段扩展须用户确认 | 首页卡片显关联会话徽标并弹对象路由浮层；会话顶栏回链首页、右栏本单账本；底表变旧时呈现非破坏性漂移提醒与对比复算 |
| 04 | [侧栏活水代谢与按事聚合卷宗](2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) | Feature | 依赖 `03`；受决策 #2 约束 | `src/client/`、`tests/client/` | Phase 1 走官方槽位；Phase 2 接管 `sidebar.workspaces` 须决策 #2 批准 | 2 秒决策摘要卡、类型/状态/漂移标识、悬停操作浮层（以及按决策启用按事聚合卷宗、往期周检退潮与结案建议归档） |

### 明确不做（范围外）

- 不写回 CRM、财务、邮箱或审批系统；不对外发送或生成对外文件；不自动创建 `schedule`。
- 不在 bundle `cordis.patch.yml` 中配置全局默认 preset 或禁用其他预设，不劫持共享 DSH profile。
- 不修改 `presets/deals.patch.yml`；不引入外部运行时 npm 依赖（包括 `zod`）。
- 不自动覆写历史会话旧数字、不擅自替老板自动归档或删除已结案会话、不强行锁死「一单仅一条会话」。
- 不做多级手工文件夹/自定义标签栏/泳道看板（违背「零整理」铁律），不做在首页硬嵌聊天抽屉。

## 逃逸面清单

本卡是顺序与授权总计划，不含可运行代码；具体实现逃逸面由 `01–04` 各自承担，本表登记计划级防线。

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 对齐 [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md)、[EVIDENCE.md](../../../docs/design/EVIDENCE.md)、[DATA-CONTRACT.md](../../../docs/design/DATA-CONTRACT.md) 与 [OPERATIONS.md](../../../docs/operations/OPERATIONS.md)；`03` 扩 `presentationMeta`/快照字段前须获授权并同步 `CONTRACT-TEST-MAP.md`。 |
| 状态 | 覆盖冷启动空态、演示/真实目录、共享 profile、`evidenceRouteCompatible: false`、草稿冲突、底表漂移、已结案与 44+ 条历史会话规模态。 |
| 边界 | 明确列出范围外清单；不把上游 DSH 能力缺口（Hero 主标题 slot、品牌点击）包装成已解决或脆弱 hack。 |
| 多出口 | 执行顺序唯一正本为本卡及 `01–04` 文件名；`待落地` 计数唯一正本为 [ROADMAP.md](../../../docs/product/ROADMAP.md)（由 `pnpm verify` 校验）。 |
| 信任边界 | 专属壳与共享 profile 严格隔离；不新增通用文件 API；不扩写权限、不自动建 `schedule`；不引入外部运行时依赖。 |
| 漂移 | `01–04` 全部收口时须同步 `ROADMAP.md`、`VERIFICATION.md`、`CONTRACT-TEST-MAP.md`、相关 Agent Note 及研究题名页归档状态。 |

## 验收标准

1. **拍板留痕：** 本卡 4 项决定点与 `03` 公共契约扩展授权均有用户明确答复并写回本卡与相关子卡。
2. **前置实测先于编码：** 进 `03`/`04` 前完成 `sessions.create` 与 `sessionProjections` 零依赖校验器的隔离运行态实测，并按真实结果选择实现路径。
3. **子卡有序收口：** `01 → 04` 各自完成六格逃逸面清单、红/绿证据、`json issue-evidence`、非实现者反例走查与 `审查：` 行并归档。
4. **门禁与合同同步：** `pnpm check`、`pnpm probe:harness`、`pnpm probe:page`（及必要 `page:states`）通过；`ROADMAP.md`、`VERIFICATION.md`、`CONTRACT-TEST-MAP.md` 同步且零失效链接。
5. **未验证边界诚实保留：** 真实企业账号多轮 LLM 会话、真人老板实景可用性、3 个月真实历史规模与跨浏览器/读屏验收若未实跑，必须显式记入 `unverified`。

## 落地记录

**开工：** 2026-12-20；**完成：** 2026-12-20。`01 → 04` 全部按推荐方案先红后绿落地，未改 `presets/deals.patch.yml`、未触碰全局/共享 DSH profile、未创建 `schedule`、未引入外部运行时 npm 依赖、未执行 `git commit`/`git push`。

**变更摘要：**
- `01`：`tools/harness.patch.yml` 独立壳默认项（`default: deals`、禁用 5 套内置 preset、`session-query-sqlite: { path: ':memory:', openAt: 'first-search' }`、`standaloneShell: true`）、Host `resolveShellMode`、撤除 `SHELL_CSS` 遮蔽、`sidebar.session.action` 隔离守卫。
- `02`：`session-matter-core.ts` 零依赖 BigInt 工具、空白 `deals` 会话 Intent Launcher + Paste-to-Anchor 即时试算 + 内联只读脚注（解决 DSH `0.3.0-rc.4` `variant === 'hero'` 不渲染 `conversation.composer.dock`）、`Draft Tray`、对象前置标题（保留 `/deals-weekly` 行首）。
- `03`：`ledger-signature.ts` 16 位 SHA-256、`presentation-meta.ts` 有界 `anchor*`/`verdict`/`ledgerSignature`（`output.render` 不变）、零依赖 `dealsMatter` 投影（`probe:harness` 在线实测通过）、`SmartRouterModal`、顶栏回首页锚点、`本单账本`、`HomeActivityBar`/`HomeQuickAskBar`/`MatterReverseBadges` 与非破坏性 Drift Banner / `compareRows <= 4`。
- `04`：Route C Phase 1 侧栏 4 个官方非交互槽位（`sidebar.panellist.trailing`、`sidebar.session.row.{leading,trailing,hover}`）、跨出口计数一致性、结案只提示不自动归档、44 会话规模回归。
- 独立反例走查后修复 5 P1 + 7 P2（Hooks 顺序不变式、`health -> deal`、`SmartRouterModal` 真实泊车防丢、`openFreshDealsSession` 不复用占草稿空白槽、`apply(ctx)` 幂等 `ensureLoaded` 等）。

审查：通过 — 独立非实现方反例走查 `Adversarial Verifier`；首轮发现 0 P0 / 5 P1 / 7 P2，均已先红后绿修复并复跑门禁通过

```json issue-evidence
{
  "changes": [
    "tools/harness.patch.yml",
    "packages/dsh-deals-butler/package.json",
    "packages/dsh-deals-butler/src/engine/session-matter-core.ts",
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/session-bridge.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "probes/harness-preset-probe/index.ts",
    "probes/harness-smoke.ts",
    "probes/overlay-dump-smoke.ts",
    "probes/v2-page-e2e.ts",
    "notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md",
    "docs/design/ARCHITECTURE.md",
    "docs/design/EVIDENCE.md",
    "docs/operations/OPERATIONS.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/product/ROADMAP.md"
  ],
  "criteria": [
    { "criterion": "拍板留痕（5 项决定与契约扩展授权）", "result": "pass", "evidence": "本卡 已拍板结论 段" },
    { "criterion": "两项隔离实测（sessions.create + 零依赖 sessionProjections）", "result": "pass", "evidence": "pnpm probe:harness (dealsMatter kind=general); openFreshDealsSession 单测" },
    { "criterion": "01–04 全部收口归档与独立反例走查", "result": "pass", "evidence": "01–04 已结归档；Adversarial Verifier 0 P0 / 5 P1 / 7 P2 全修" },
    { "criterion": "门禁与合同指纹同步", "result": "pass", "evidence": "pnpm check:full && pnpm notes:verify && pnpm backlog:verify" },
    { "criterion": "未验证边界诚实保留", "result": "pass", "evidence": "unverified 列出真 LLM / 人工视觉 / 真实业务数据" }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 }
  ],
  "unverified": [
    "真实远端 LLM 多轮回合下的 dealsMatter 状态流转与 compareRows 实机展示",
    "真人老板视觉/无障碍/跨浏览器可用性走查",
    "真实公司业务数据/凭据与 3 个月真实历史规模",
    "DSH 上游 EmptyHero 标题与 SidebarRoot 品牌按钮暂无公开扩展 slot"
  ]
}
```

## 反例走查

- **执行者：** `Adversarial Verifier`（独立只读非实现方 `research` 子代理，`daeb5a0d-4d5d-4b7a-81ee-12366746f055`）
- **命令 / 核查面：** 只读检查 `git status`、`git diff`、`find` 手写 JS 扫描、依赖/浮点/DOM/`schedule` grep、逐行审阅全部改动源码与 DSH `0.3.0-rc.4` 真实包源码
- **结果：** 首轮 0 P0 / 5 P1 / 7 P2（`presets/deals.patch.yml` 零改动、零外部运行时依赖、零手写 JS、零自动归档与零 `schedule` 自动创建均通过）；修复后复跑 `pnpm build && pnpm typecheck`、`session-matter` + `session-fusion` + `client-module` + `pnpm check:full` 全部 exit 0
- **发现与处置：** 已先红后绿修复全部 5 P1（Hooks 顺序不变式、`health -> deal` 折叠、`SmartRouterModal` 真实泊车防丢、`openFreshDealsSession` 独立创建防覆盖、`apply(ctx)` 幂等 `ensureLoaded`）与 P2（`focusAnchorId` 计时器拆分、`previewPastedQuote` 禁回退 `quotes[0]`、`dismissedAuto` 重置、`select()` fail-closed、`parseIsoDate` 守卫、`EVIDENCE.md` 指纹范围说明、非粘性 `shellMode` 与 `setRefreshError`）
- **未覆盖：** 子代理自身未跑构建/浏览器命令（由主流程复跑 `pnpm check:full` 补齐）；真实多轮 LLM、真人视觉走查与真实业务数据未验证

## 关闭条件

用户就本计划作出明确拍板，且 `01–04` 按授权范围全部完成并归档（或用户明确调整/叫停本序列）；`去向` 指向 live Markdown 链接载体，`可关闭` 随归档翻为 `是`。
