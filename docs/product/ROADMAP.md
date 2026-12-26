# 路线图与当前状态

> 这是 V0.1 的工程路线图，不是交付承诺。产品意图见 [PRODUCT.md](PRODUCT.md)；下一步具体问题在 [_backlog/issues](../../_backlog/issues/README.md)。

## 当前阶段

**2026-12-26：** 活跃 backlog 中 `待落地` 卡为 0 张。[两头 Schema、多角色回执闭环、双编辑行为测与零泄题 Eval 加固（Wave 1–4）](../../_backlog/_archived/settled_issues/2026-12-26-shape-data-and-evals-hardening.md) 已完成 Wave 1–4 全量落地、独立只读对抗审查（首轮 `1 P0 / 4 P1 / 5 P2` 全部先红后绿修复、二轮复审 `PASS`）、全套运行态探针与 `pnpm check` 验收并归档（严格零改 `presets/deals.patch.yml`、删 `tests/helpers/hunt2/`、显式 `any` 棘轮降至 `1,042`），支撑研究题 [shape-data-and-evals-adoption](../../_backlog/_archived/research/shape-data-and-evals-adoption/README.md) 同步归档，持久决定见 [架构 Note](../../notes/implemented/architecture/2026-12-26-shape-data-and-evals-hardening.md)。同日 [V9 跨页体验收口、单锚点导航、人机唯一编码与底层缺陷闭环](../../_backlog/_archived/settled_issues/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) 已完成 Wave A → Wave D 全量落地、独立只读对抗审查（首轮 `1 P0 / 4 P1 / 4 P2 / 3 Nit` 全部先红后绿修复、二轮复审 `PASS`）、14 张隔离实机高分截图目视复核与归档（静态 slot 严格保持 `33`、`sidebar.panellist === 1`、零改 `presets/deals.patch.yml`），支撑研究题 [v9-ux-coherence-and-surface-audit](../../_backlog/_archived/research/v9-ux-coherence-and-surface-audit/README.md) 同步归档，持久决定见 [V9 架构 Note](../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)。此前 [V8 眼前生意盘与渐进深潜：去周报节拍、补齐全盘资金底座、无损桥接 V6.1/V7.2 专业流程](../../_backlog/_archived/settled_issues/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) 已完成 Wave 1–3 全量落地、独立对抗审查（`1 P0 / 5 P1 / 6 P2` 全部先红后绿修复）、5 张真机截图目视复核与归档（静态 slot `33`、零改 `presets/deals.patch.yml`），支撑研究题 [owner-and-cfo-deal-centric-ux](../../_backlog/_archived/research/owner-and-cfo-deal-centric-ux/README.md) 同步归档，持久决定见 [V8.2 架构 Note](../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md)。**2026-12-25：** 当日 `待落地` 卡为 0 张。[轻盈 E2E 采纳：Story Charter 探索、断言下沉与真实面门禁](../../_backlog/_archived/settled_issues/2026-12-25-lightweight-e2e-adoption.md) 已落地并归档（Task，Owner 决策；W1–W4 + BUG-423；依据见 [研究题](../../_backlog/_archived/research/lightweight-e2e-adoption/README.md)）。**2026-12-24：** 当日 `待落地` 卡为 0 张。[V7.2 双模式联审会签与规程工作室](../../_backlog/_archived/settled_issues/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md) 已完成 5-Wave 全量落地并通过独立对抗审查（`0 P0 / 7 P1 / 8 P2 / 6 Nit` 全部先红后绿修复）与归档（全 6 类生意 v2 多角色流水线齐平与真实翻锁、浏览器安全 `workflow-audit-core.ts` 与 `dealsAudit` 投影、前台纯净会签单 × `deals-session-desk` 合一、后台深色顶栏工作室（静态 slot `33`、可点检视、`05` 4 档 MOQ 扫盘、一键保存/撤销/恢复）与 owner-only 同源防 CSRF 保存路由；AI 零写权限、零改 `presets/deals.patch.yml`），详见 [V7.2 架构 Note](../../notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md) 与 [老板专属保存 Note](../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)。[显性多角色协作 Workflow 与确定性 Gate（统一 Part A + Part B）](../../_backlog/_archived/settled_issues/2026-12-24-explicit-multi-role-workflows-part-a.md) 已落地并通过独立对抗审查（`2 P0 / 4 P1 / 6 P2` 全部修复）与归档（零改 `presets/deals.patch.yml`、Host 平面直连 `ctx.subagents`、局部性优先 `roles/*.md`、双层锁 Gate 与 4 命令 CLI），详见 [Agent Note](../../notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md)；[6+1 类生意显性化 Phase 2：DSH 原生扩展服务、`/deal` 命令弹窗、点选确认卡与 L4 实证](../../_backlog/_archived/settled_issues/2026-12-24-archetype-phase-2-dsh-native-extension.md) 已完成四块交付、独立对抗审计（`0 P0 / 5 P1 / 8 P2` 全部先红后绿修复）与归档，详见 [Agent Note](../../notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md)；[单一内核蓝图叠加与全出口同口径收口](../../_backlog/_archived/settled_issues/2026-12-24-single-owner-blueprint-overlay-across-exits.md) 已于同日完成修复与归档。**2026-12-23：**（[6 类生意显性化 Phase 1：文件系统知识地图、闭集定制内核、动态 Skill 与配置工作台](../../_backlog/_archived/settled_issues/2026-12-23-explicit-archetype-blueprints-phase-1.md) 已完成五波落地、独立对抗审计修复并归档，零改 `presets/deals.patch.yml`，详见 [Agent Note](../../notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md)；Phase 3 仍保留独立 preset 授权门）；[防逃逸 4.0：TS-AST 门禁底座、L1 病灶重切、极值驱动与 L4 盲测底座](../../_backlog/_archived/settled_issues/2026-12-23-stop-recurring-bugs-v4.md) 已完成 Wave 1–4 落地并经四波独立破壁审查修复归档；见 [Agent Note](../../notes/implemented/process/2026-12-23-stop-recurring-bugs-v4.md) 与 [归档调研](../../_backlog/_archived/research/stop-recurring-agentic-bugs/README.md)；在线 LLM `pass^3` / 异厂商盲评仍保持 opt-in 待模型凭据实跑。**2026-12-21：**（[连接器 Layer B · Phase B1.5：无外部 OAuth 门槛的端到端运行态闭环](../../_backlog/_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-5-e2e-wiring.md)、[V6.1：全幅「资料与配置中心」主面板、左下角图标直达与设置弹窗瘦身](../../_backlog/_archived/settled_issues/2026-12-21-v6-1-fullwidth-workspace-config-hub.md)、[V6.1：自适应单型经济引擎、`deals_analyze_deal` 与双语决策画布](../../_backlog/_archived/settled_issues/2026-12-21-v6-adaptive-deal-economics-and-canvas.md) 与 [连接器 Layer B · Phase B1：混合账本引擎接线与 DSH 远端 RPC 接入](../../_backlog/_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md) 均已于 2026-12-21 全部落地并通过独立反例走查与实机探针归档，详见 [Phase B1.5 架构 Note](../../notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md)、[V6.1 配置中心架构 Note](../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md)、[V6.1 画布架构 Note](../../notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md) 与 [Phase B1 架构 Note](../../notes/implemented/architecture/2026-12-21-connector-phase-b1-live-wiring.md)；此前 [01：专属外壳去噪、四区协同老板指挥舱与连接器预留接缝](../../_backlog/_archived/settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md) 与 [02：连接器只读接入、混合账本引擎与双视角配置舱（含 AI 代配顾问）](../../_backlog/_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md)（Layer A）均已于 2026-12-21 落地归档，详见 [架构 Note 01](../../notes/implemented/architecture/2026-12-21-executive-shell-cockpit-and-seams.md) 与 [架构 Note 02](../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md)；Layer B Phase B2 真实企业 OAuth 凭证、改 `presets/deals.patch.yml`、写入共享 profile 与非信任远端 `schedule` 保持为按户独立授权门，见 [活跃卡](../../_backlog/issues/2026-12-21-connector-layer-b-live-wiring.md)）。**2026-12-20：** 会话融合序列 [00 总计划](../../_backlog/_archived/settled_issues/2026-12-20-00-session-fusion-plan.md) 及执行卡 `01–04` 已于 2026-12-20 全部落地并经独立反例走查 5 P1 + 7 P2 修复与 `pnpm check:full` 归档，详见 [架构 Note](../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md)；Phase 2 `sidebar.workspaces` 卷宗与 DSH 上游 `EmptyHero` / `SidebarRoot` 品牌按钮扩展位保留为后续选项；[Feature 防逃逸 II：第一轮 67-bug Retro 的测试资产、门禁与流程](../../_backlog/_archived/settled_issues/2026-12-20-feature-retro-prevention-round-one.md) 已结归档（真实 DSH 边界探针、跨出口投影 oracle、属性/差分边界套件、门禁 mutation 与客户端状态机测试协议）；**2026-12-19：** V2 序列 [00 总计划](../../_backlog/_archived/settled_issues/2026-12-19-00-v2-boss-harness-plan.md)、执行卡 `01–04` 与 [V2-05 七项残余缺口收口](../../_backlog/_archived/settled_issues/2026-12-19-05-v2-seven-gaps-hardening.md) 已于 2026-12-19 全部落地并通过独立反例走查与 `pnpm check:full` 归档；Layer B 真实外部连接器/凭证、改 `presets/deals.patch.yml` 与创建真实 `schedule` 继续保持为按户独立授权门。**2026-12-20 端到端探索发现的 2 张 bug 卡已修复归档：** [BUG-025（P0）](../../_backlog/_archived/fixed_bugs/BUG-025-restrict-hides-deals-tools.md) `ctx.tools.restrict` 把 deals 工具从真实模型请求隐藏、[BUG-026（P1）](../../_backlog/_archived/fixed_bugs/BUG-026-llm-overlay-config-schema-mismatch.md) LLM overlay 字段不生效；详见 [验证记录](../verification/VERIFICATION.md#2026-12-20-端到端探索覆盖面发现与未验证边界)。阶段一 00a/01–08 与计划卡均已归档。2026-12-18 用户直派 [生意管家产品壳：默认中文、双语界面、品牌与侧栏清理](../../_backlog/_archived/settled_issues/2026-12-18-bilingual-brand-harness-shell.md)，已结并归档（默认中文、品牌、侧栏清理与固定 UI 文案双语；英文引擎正文仍为已明示的未决边界）。2026-12-19 用户批准并按本仓流程落地 [Feature 防逃逸：把 24-bug Retro 变成测试资产、门禁与流程](../../_backlog/_archived/settled_issues/2026-12-19-feature-escape-prevention.md)，已结并归档（条款级合同—测试账 + 合同指纹、issue 逃逸面/反例走查硬门、非 demo 页面状态门、单 owner 与 Retro 回访）。`待落地` 只表示票齐，不是实施授权。当前默认不自行开始内容迭代；用户直派/明确授权，或矩阵允许的 P1/P2 缺陷修复是例外。用户 2026-12-17 已要求按阶段一计划落地全部活跃 issue 并授权 owner 决定流程与产品取舍；00a 已结（V0.1 沿用默认假设，业务口径校准按 trigger 延后），01 已结并归档（本周三问简报与证据/数据抽屉落地），02 已结并归档（`DEALS_DATA_DIR` 统一首页与会话工具，无 UI 变化），03 已结并归档（证据抽屉原地打开原文），04 已结并归档（受限 xlsx 直读，真实工作簿未验证），05 已结并归档（`原始资料/L1/` 本地只读导出进入 M2；真实邮箱/飞书连接器与来源授权未做），08 已结并归档（回归测试、规则警告、重复 ID 与回放事实复核），06 已结并归档（schedule 创建流程与隔离探针；真实用户任务仍等明确请求），07 已结并归档（V0.1 纸面/只读验收载体；自动记录/本地账本/真实试验后置），阶段一计划 00 已结并归档（00a/01–08 全部收口）；外部来源授权、真实用户 schedule 创建仍需明确请求/来源。内容迭代范围和授权边界见 [_backlog/README.md](../../_backlog/README.md)。

- **下一步：** 2026-12-17 用户要求按阶段一计划推进；01 已结并归档（真实 DSH 首页、证据抽屉、数据与口径与演示事实），02 已结并归档（`DEALS_DATA_DIR` 统一首页与会话工具）。08 已结并归档，06 已结并归档，07 已结并归档；阶段一执行卡与计划卡全部收口；最终验证见 [VERIFICATION.md](../verification/VERIFICATION.md)，发布暂存 `_dist/README.md` 在 `pnpm build:dist` 后生成。L1 远程连接器另需来源授权与工具面评审，真实用户 schedule 创建需明确请求，自动验收记录需用户同意。其他执行卡按 [阶段一计划](../../_backlog/_archived/settled_issues/2026-12-17-00-v01-stage-one-plan.md) 的顺序和各自前置门推进。对照与 DSH 能力依据见 [_backlog/_archived/research/requirements-v01-review/](../../_backlog/_archived/research/requirements-v01-review/README.md)。
- **缺陷通道：** 发现 P1/P2 缺陷可以建 bug 卡；卡到 `修复就绪` 且不触碰 [AGENTS.md 操作权限矩阵](../../AGENTS.md#操作权限矩阵) 右侧、门禁/验收合同、公共行为等需用户决策的面时，可按矩阵自授权修复。P0 或需用户决策的触碰面转 `等人拍板`。
- **不允许：** 没有用户授权时，不自行开始内容迭代、不自行改门禁或公共行为；只读查证可以随时做，但写仓库仍按上面两类授权。

此段是当前状态的唯一正本；卡片状态变化时同步这里，`pnpm verify` 会校验 `待落地` 计数。

## V0.1 · 只读、只判断、不生成

> 执行顺序与阶段边界以 [阶段一计划](../../_backlog/_archived/settled_issues/2026-12-17-00-v01-stage-one-plan.md) 为准；下面的「尚未交付」是技术缺口摘要，不是执行顺序。

**已落地的框架（本次交付）**

- DSH bundle `@local/dsh-deals-butler`：Host 只读路由（快照 + 按证据 ID 打开原文）、client 本周三问简报（证据与数据口径抽屉、演示事实）、agent preset、预设内工具、随包 skills、双语元数据与图标；`DEALS_DATA_DIR` 统一首页与会话工具的数据目录。
- 确定性引擎：CSV 与受限 xlsx 解析、L1 本地导出关键词派生、整数分/基点算账、M1 生意总览、M2 商机体检、M5 报价算账、证据与未知结构、原文摘录校验、证据原文读取、重复 ID/规则警告、本地周快照；周节奏创建流程与隔离 schedule 探针；V0.1 验收纸面模板与只读统计工具。
- L0 演示工作区与数据合同；Node 内置测试；`pnpm verify` 包含布局、YAML patch/preset、技能、Agent Notes 与 backlog 检查；参考仓 backlog 只做推敲。
- 插件交付自己的独立 harness：`tools/harness/harness.ts` 用隔离 `DSH_HOME` 与专用 profile 安装/启动完整 Web harness，不触碰全局 DSH；全局 `web` profile 未被修改。
- 安装、启动与可用边界见 [VERIFICATION.md](../verification/VERIFICATION.md)；`pnpm probe:page` 做隔离 harness 的页面渲染探针，视觉/可用性仍需人工确认，没有人工视觉走查时不声称页面已视觉验证。

**尚未交付（活跃 backlog）**

1. 邮箱/飞书连接器的只读采证与真实来源授权（本地 `原始资料/L1/` 导出已由 [05](../../_backlog/_archived/settled_issues/2026-12-17-05-l1-evidence-intake.md) 交付；权限/保留期/撤回与 prompt-injection 工具面评审仍未做）。
2. 真实用户明确要求后的三条 schedule 创建与首两轮验证（06 已交付创建流程/隔离探针；未替老板创建）。
3. 自动采纳信号、证据点击率、真实验收试验与 M3/M4 指标（V0.1 纸面模板/只读统计工具已交付；自动记录/本地存储需用户同意后另开卡）。
4. 框架交付评审遗留的首页信任项已由 [01](../../_backlog/_archived/settled_issues/2026-12-17-01-first-version-ux.md) 交付；引擎/证据与回放回归项由 [08](../../_backlog/_archived/settled_issues/2026-12-17-08-engine-evidence-hardening.md) 交付；原汇总见 [归档](../../_backlog/_archived/settled_issues/2026-12-17-post-framework-review-iteration.md)。

## V0.2 · M3 标前判断

- 读取招标文件（此时开始处理 PDF）、历史中标、资质库。
- 输出投/不投/有条件投的三条理由（带页码）、指向性条款清单、废标风险清单、预估投入与建议报价区间。
- 重点在「帮你别投」；不放宽 V0.1 的只读边界。

## V0.3 · M4 方案生产线

- 基于历史方案、产品规格、案例与 M7 的项目记忆生成可投方案初稿。
- 每条参数标注出处；生成物必须在证据约束下，不编造参数。
- 对外签字、盖章、提交仍由人完成。

## V1.0 · M6 / M7

- M6 承诺对账：方案承诺与实际交付进度对账。
- M7 记忆沉淀：客户账、项目账、判断账；把「当时为什么」变成可复用资产。
- 在此之前不做多租户，不为产品化改架构；先把一家公司跑通。

## 产品化 / 多租户（更后面）

需要新的 Agent Note：租户隔离、数据权限、模型适配器、私有化部署（sandbox + 本地存储）、CRM/财务系统写回审批。V0.1 不设计这些。

## 完成判断

- 一个功能是否交付，看证据而非口号：`pnpm test`、`pnpm verify`、独立 harness 安装、真会话/真页面观察。
- 用户未确认的业务口径（阈值、回款/质保/垫资假设）仍使用 [00a](../../_backlog/_archived/settled_issues/2026-12-17-00a-rule-threshold-calibration.md) 记录的默认假设，不把默认值说成已定；校准触发见 [_backlog/triggers.md](../../_backlog/triggers.md)。
- 预算/时间的节奏以用户决定为准；本文件只给版本顺序与范围。
