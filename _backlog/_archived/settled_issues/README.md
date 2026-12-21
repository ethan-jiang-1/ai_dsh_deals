# settled_issues/ · 已有结论的问题

归档的问题卡。这里记录问题讨论历史，不表示相应实现已通过交付验收；实施证据由卡上指向的下游记录负责。

| 卡 | 结论与去向 | 日期 |
|---|---|---|
| [研发 backlog 工作流落地](2026-12-17-backlog-workflow-adoption.md) | backlog 工作流落地；持久决定按后续用户指示改为 DSH 原生 Agent Notes | 2026-12-17 |
| [生意管家 V0.1 框架初始交付](2026-12-17-v01-framework-initial-delivery.md) | 框架 bundle、引擎、独立 harness 与 Agent Notes 门禁落地；见 [验证记录](../../../docs/verification/VERIFICATION.md) | 2026-12-17 |
| [第一版 UX/UI 原型与界面方向](2026-12-17-ux-ui-v1-prototype.md) | 设计输入并入研究和 01；设计演进见 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md) | 2026-12-17 |
| [后续内容迭代：框架交付评审遗留](2026-12-17-post-framework-review-iteration.md) | 拆分并入 01 与 08 | 2026-12-17 |
| [规则阈值与财务口径的校准](2026-12-17-00a-rule-threshold-calibration.md) | 已结；V0.1 沿用默认规则作为显式假设，业务阈值/财务口径校准延后，触发条件见 [triggers](../../triggers.md) | 2026-12-17 |
| [第一版 UX 实现：把本周三问落进 DSH 面板](2026-12-17-01-first-version-ux.md) | 已结；真实 DSH「本周三问」简报、证据抽屉、数据与口径、演示事实；见 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md) 与 [验证记录](../../../docs/verification/VERIFICATION.md) | 2026-12-17 |
| [首页三问与生意管家会话的数据源绑定](2026-12-17-02-home-workspace-binding.md) | 已结；`DEALS_DATA_DIR` 统一首页 Host 路由与会话 `deals_*` 工具；无 UI 变化 | 2026-12-17 |
| [证据从面板点开真实原文](2026-12-17-03-evidence-open-original.md) | 已结；证据抽屉原地打开原文，owner-only 只读 `/deals-butler/evidence` 按 `evidenceId` 解析；见 [证据规则](../../../docs/design/EVIDENCE.md#打开原文) 与 [设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md) | 2026-12-17 |
| [L0：直接读取老板现有的 Excel 工作簿](2026-12-17-04-l0-xlsx-direct-read.md) | 已结；受限自写 xlsx 读取器，xlsx 优先/CSV 兼容，表格证据带工作表/行/列；真实工作簿未验证 | 2026-12-17 |
| [L1：邮箱、飞书与会议纪要的只读采证边界](2026-12-17-05-l1-evidence-intake.md) | 已结；本地 `原始资料/L1/` 只读导出与关键词派生进入 M2；远程连接器/授权后置 | 2026-12-17 |
| [引擎、证据与回放的加固](2026-12-17-08-engine-evidence-hardening.md) | 已结；回归测试、规则警告、重复 ID、回放事实复核；不改口径/只读边界 | 2026-12-17 |
| [每周三次主动开口的落地方式](2026-12-17-06-weekly-rhythm.md) | 已结；专用会话 `this_session` 创建流程、无数据/Host 不在边界、隔离 schedule 探针；未替老板创建真实任务 | 2026-12-18 |
| [验收指标的记录与统计载体](2026-12-17-07-acceptance-metrics.md) | 已结；V0.1 纸面/JSON 模板与只读统计工具；不自动记录/不落账本/不做 UI；真实试验后置 | 2026-12-18 |
| [阶段一计划：从框架到第一次可用的三问](2026-12-17-00-v01-stage-one-plan.md) | 已结；00a/01–08 全部归档；阶段一收口；真实数据/授权/真实用户 schedule 创建等 human-pending | 2026-12-18 |
| [生意管家产品壳：默认中文、双语界面、品牌与侧栏清理](2026-12-18-bilingual-brand-harness-shell.md) | 已结；默认中文、品牌槽、页面标题/favicon 与侧栏清理；固定 UI 文案双语，英文引擎正文明示为未决边界；见 [验证记录](../../../docs/verification/VERIFICATION.md) | 2026-12-18 |
| [Feature 防逃逸：把 24-bug Retro 变成测试资产、门禁与流程](2026-12-19-feature-escape-prevention.md) | 已结；条款级合同—测试账 + 合同指纹、issue 逃逸面/反例走查硬门、非 demo 页面状态门、单 owner 与 Retro 回访；见 [验证记录](../../../docs/verification/VERIFICATION.md) | 2026-12-19 |
| [V2-01：报价内核单源（共享零依赖 quote-core.ts）](2026-12-19-01-v2-quote-core-shared-engine.md) | 已结；零依赖 `quote-core.ts` / `rules-core.ts` 单源与 `tools/build-plugin.ts` 客户端打包；见 [架构 Note](../../../notes/implemented/architecture/2026-12-19-client-stateless-quote-sandbox.md) | 2026-12-19 |
| [V2-02：老板第一分钟晨报与防自欺报价沙盒面板](2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) | 已结；动态 0–3 警报、`-10%..30%` 标尺、防自欺报价沙盒、430px 停靠证据工作台与冷启动空态；见 [验证记录](../../../docs/verification/VERIFICATION.md) | 2026-12-19 |
| [V2-03：会话上下文桥、结构化工具账本卡与右侧原文工作台](2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md) | 已结；`presentationMeta`、`tool.call.toolview`、`sidebarRight.openContent`、`workspaceBinding` 与草稿保护；见 [架构 Note](../../../notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md) | 2026-12-19 |
| [V2-04：外部工具默认拒绝只读守卫、定制口子与不完美现实态](2026-12-19-04-v2-readonly-guard-and-customization-ports.md) | 已结；Layer A 默认拒绝守卫、双轨应收对账、L1 滞后穿透与 overlay YAML 导出（Layer B 保持独立授权门）；见 [架构 Note](../../../notes/implemented/architecture/2026-12-19-default-deny-mcp-guard-and-customization.md) | 2026-12-19 |
| [V2 总计划：老板的第一分钟（DSH 原生定制化 Harness）](2026-12-19-00-v2-boss-harness-plan.md) | 已结；`01–04` 全部落地归档，独立反例走查 4 P1 + 6 P2 全部修复；Layer B 保持按户独立授权门 | 2026-12-19 |
| [V2-05：七项残余缺口收口与真实运行态加固](2026-12-19-05-v2-seven-gaps-hardening.md) | 已结；7 项残余缺口全部落地（`restrict`+`guard` 双层防线、小数人天、48h 临期警报、单源工作区防越界、增量规则导出、`ctx.inject` 右栏注册、宿主主题/双语零漏网与 `tools/export-overlay.ts` CLI），独立反例走查 2 P0 + 5 P1 + 5 P2 全部先红后绿修复；见 [架构 Note](../../../notes/implemented/architecture/2026-12-19-default-deny-mcp-guard-and-customization.md) | 2026-12-19 |
| [Feature 防逃逸 II：第一轮 67-bug Retro 的测试资产、门禁与流程](2026-12-20-feature-retro-prevention-round-one.md) | 已结；真实 DSH 边界探针、跨出口投影 oracle、属性/差分测试资产、门禁 mutation 与客户端状态机测试协议；见 [验证记录](../../../docs/verification/VERIFICATION.md) | 2026-12-20 |
| [会话融合-01：专属壳默认 deals 预设、撤除侧栏 CSS 遮蔽与全文检索恢复](2026-12-20-01-session-shell-defaults-and-search.md) | 已结；独立壳 overlay 默认 `deals` / 禁用 5 内置预设 / `openAt: first-search` / `standaloneShell: true`，撤除 `SHELL_CSS` 遮蔽并隔离共享 profile；见 [架构 Note](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md) | 2026-12-20 |
| [会话融合-02：新会话活议题发起台、粘贴即识别与待发便签（Draft Tray）](2026-12-20-02-intent-launcher-and-paste-to-anchor.md) | 已结；原生 Hero 发起台、Paste-to-Anchor BigInt 即时试算、`Draft Tray` 与对象前置标题（保留 `/deals-weekly` 行首）；见 [架构 Note](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md) | 2026-12-20 |
| [会话融合-03：对象级智能续聊路由、首页↔会话双向回链与底表漂移灯](2026-12-20-03-smart-router-bidirectional-links-and-drift.md) | 已结；零依赖 `dealsMatter` 投影、`ledgerSignature`、`SmartRouterModal`、顶栏回首页锚点、`本单账本` 与非破坏性 Drift Banner / `compareRows`；见 [架构 Note](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md) | 2026-12-20 |
| [会话融合-04：侧栏活水代谢增强（Phase 1 槽位增强 / Phase 2 按事聚合卷宗）](2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) | 已结；Route C 一期 4 个官方非交互槽位、跨出口计数一致性、结案只提示不自动归档与 44 会话规模回归；见 [架构 Note](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md) | 2026-12-20 |
| [会话融合总计划：新会话自然融合与活议题会话管理](2026-12-20-00-session-fusion-plan.md) | 已结；`01–04` 全部落地归档，独立反例走查 5 P1 + 7 P2 修复并经 `pnpm check:full` 验证（Phase 2 卷宗留作后续选项）；见 [架构 Note](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md) | 2026-12-20 |
| [01：专属外壳去噪、四区协同老板指挥舱与连接器预留接缝](2026-12-21-01-executive-shell-cockpit-and-connector-seams.md) | 已结；独立壳除终端与 `defaultPreset: read-only`、30 个官方 slot 与 4 项可选原生服务、Seam #1–#5 接缝就绪（三轮对抗复核 `PASS (0 P0 / 0 P1 / 0 P2)`）；见 [架构 Note](../../../notes/implemented/architecture/2026-12-21-executive-shell-cockpit-and-seams.md) | 2026-12-21 |
| [02：连接器只读接入、混合账本引擎与双视角配置舱（含 AI 代配顾问）](2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) | 已结（Layer A）；加固防火墙与默认 `dsh-mcp-client`（`maxInstructionBytes: 1`）、混合账本映射/别名/冲突/SWR/L1 封顶、31 个官方 slot（根 `shell.overlay`）、Layer 2/3 双视角与 21 项老板层零黑话门禁（三轮对抗复核 `PASS (0 P0 / 0 P1 / 0 P2)`，Layer B 保持按户独立授权门）；见 [架构 Note](../../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md) | 2026-12-21 |
