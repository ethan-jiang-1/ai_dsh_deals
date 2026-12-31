# 路线图与当前状态

> 这是 V0.1 的工程路线图，不是交付承诺。产品意图见 [PRODUCT.md](PRODUCT.md)；下一步具体问题在 [_backlog/issues](../../_backlog/issues/README.md)。

## 当前阶段

**2026-12-31（V12 现实走查整改）：** [V12 后真机逐页走查](../../_backlog/_archived/research/ui-1-0-reality-e2e-audit/README.md) 的 R-01…R-09 落地为 4 张归档 issue：[数据源台账单一真源](../../_backlog/_archived/settled_issues/2026-12-31-v12-source-ledger-single-truth.md)、[e2e 快照契约恢复](../../_backlog/_archived/settled_issues/2026-12-31-e2e-snapshot-contract-en-sweep.md)、[Escape/离线/过渡边界](../../_backlog/_archived/settled_issues/2026-12-31-v12-escape-offline-transition-boundaries.md)、[EN 侧栏字形](../../_backlog/_archived/settled_issues/2026-12-31-v12-en-sidebar-glyph.md)（[Note](../../notes/implemented/architecture/2026-12-31-v12-reality-audit-remediation.md)）。数据助手默认 tab 试改后回退（11 个既有 client 测试以 MCP 为默认工作台），留用户拍板；R-10 新会话状态条按设计边界记录不改。`US-V8-11`/`US-V8-14` 复绿，`--scenario all` 仍需 `--inspector` 且 `US-V8-12-shared` 凭据门仍红（既有）。

**2026-12-31（Minke UI/UX 1.0 / V12：知识地图 + 数据助手）：** [Minke UI/UX 1.0 (V12)：左栏「知识地图 + 数据助手」升级、外部源头工作台与对话活体联动落地](../../_backlog/_archived/settled_issues/2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md)（支撑研究 [boss-knowledge-map-and-data-assistant](../../_backlog/_archived/research/boss-knowledge-map-and-data-assistant/README.md) 同变更归档，[UI/UX 1.0 架构 Note](../../notes/implemented/architecture/2026-12-31-minke-ui-ux-1-0-knowledge-map-and-data-assistant.md)）已落地并双归档：独立壳左栏 4 项升级为老板心智定名（`眼前生意` / `知识地图` / `生意规矩` / `数据助手`，EN：`Deals` / `Knowledge Map` / `Deal Rules` / `Data Assistant`，面板 ID 与 40/27 槽位零破坏，侧栏纯净无开发版本号）；`deals-ledger` 升维为 5 块生意家底覆盖图 + 可折叠已读原件（严格 0 命中 21 词 `BOSS_BANNED_JARGON` 且 EN 0 CJK 泄漏）；`deals-integrations` 重构为三段式「数据助手」（紧凑 4 源头交互筛选条 + 已接入源头控制中枢含离线镜像开关/同步/OAuth 撤权与接入 `dialog-focus-trap.ts` LIFO 栈的单源详情抽屉 + 3-Tab 统一接入台含微信/软件商交办单与完整 OAuth 3 步向导 + 页底默认折叠的 4-Tab IT 安全护栏，亮暗全 DOM WCAG AA ≥ 4.5:1）；复用 `conversation.composer.dock` 落地对话 ↔ 数据助手 1 行活体状态条与 `deepLinkOrigin` 返回上下文（零改 `presets/deals.patch.yml`、`cordis.patch.yml` 与 Host 路由）；`待落地` 卡归零，唯一活跃卡仍为连接器 Layer B Phase B2（`等人拍板`，见 [_backlog/issues](../../_backlog/issues/README.md)）。

**2026-12-30（V11 方案 A 侧栏四项分层 + Minke 品牌与小须鲸 LOGO）：** [V11 方案 A 侧栏四项分层重构与 Minke 品牌/小须鲸 LOGO 升级](../../_backlog/_archived/settled_issues/2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md)（支撑研究 [v11-sidebar-ia-and-settings-tiering](../../_backlog/_archived/research/v11-sidebar-ia-and-settings-tiering/README.md) 同变更归档，[V11 架构 Note](../../notes/implemented/architecture/2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md)）已落地并双归档：独立壳左栏 `sidebar.panellist` 升级为按频次分层的 4 项直达（`眼前生意` order 5 / `资料账本` order 10 / `生意规矩` order 15 / `接入与高级` order 20，活跃槽位 27 静态 / 40 独立壳，`shared` 零污染），彻底移除蓝框一级横向 Tab、首屏直出已读账本并折叠未安装办公软件灰卡、支持 56px 窄轨隐藏数字计数与 V10→V11 主视图持久化平滑迁移；品牌与图标全链路升级为 **Minke 生意管家 / Minke**（L1 线条小须鲸用于侧栏 `BrandMark`，L2 蓝青几何小须鲸徽章用于 `icon.svg`/`FAVICON_SVG`/`HeroBrandMark`/`assets/hero-{dark,light}.svg` 与 `README.md`，零改 `presets/deals.patch.yml` 与 `cordis.patch.yml`）；`待落地` 卡归零，唯一活跃卡仍为连接器 Layer B Phase B2（`等人拍板`，见 [_backlog/issues](../../_backlog/issues/README.md)）。

**2026-12-30（连接器 B2-0 · 企业 IdP 异构就绪 · B2-2 本地红队）：** [连接器 B2-0：OAuth 2.1 契约、`*:cli` 作用域遮蔽、原生账号槽与统一 `tools/mock-mcp/` 套件](../../_backlog/_archived/settled_issues/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md)（[B2-0 架构 Note](../../notes/implemented/architecture/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md)）与企业 IdP 异构就绪、B2-2 本地红队及 7 路真浏览器 E2E（`564498a`，[检查点](../../_backlog/_archived/research/connector-data-intake-and-hybrid-ledger/2026-12-30-enterprise-idp-readiness-and-ax-cutover.md) · [架构 Note](../../notes/implemented/architecture/2026-12-30-connector-enterprise-idp-readiness-and-redteam.md)）已落地：统一 `tools/mock-mcp/` 扩展至 6 场景（含 Split-Origin 带路径 Issuer 的 OIDC-only/无 DCR `enterprise-oidc` 与 `legacy-no-prm`）、No-DCR 向导回调复制/`clientId`/`scope`、SDK 对齐发现与 IPv4-mapped IPv6 SSRF 防护、`share`/`export` 外发拦截、38 颗变异牙与 `pnpm check:full` exit 0（1468/1468 tests、118 gate-negative）；`待落地` 卡仍为 0 张，唯一活跃卡仍是连接器 Layer B Phase B2（`等人拍板`，见 [_backlog/issues](../../_backlog/issues/README.md)）。

**2026-12-30（连接器 MVP+）：** [连接器 MVP+：内置模拟企业 MCP 实证、真混合账本闭环与 V10 接入落地](../../_backlog/_archived/settled_issues/2026-12-30-connector-mvp-plus-sim-mcp-and-hybrid-ledger.md)（[架构 Note](../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)；共享支撑研究 [connector-data-intake-and-hybrid-ledger](../../_backlog/_archived/research/connector-data-intake-and-hybrid-ledger/README.md) 已随本地工程收尾归档）已落地归档：新增零依赖标准 MCP `2025-03-26` Streamable-HTTP 模拟企业服务端（`tools/mock-mcp/server.ts` / `pnpm mcp:sim`，双异构 `cn-erp` + 2 页分页 `en-saas`、6 写陷阱计数、6 对抗模式）、独立深模块 `src/engine/connectors/` + 零依赖叶模块 `remote-cache-core.ts` 贯通 9 出口混合/纯云端（0 本地 CSV）账本、owner-only 同源防 CSRF 托管路由（`ctx.mcpManager.register()` + `creds.resolve()` + `.history/` 单事务整包回滚）、`deals-tools` 四层活体防线（动态 `restrict` + 持久 `session-scopes.json` + 0 字节指令清洗 + `post-execute` 32 KiB 包裹与 Rug-Pull 整服熔断）及 V10 真接入向导（清零 `yonyou_fin` 假模板，零改 `presets/deals.patch.yml`）；`待落地` 卡归零（唯一活跃卡仍为连接器 Layer B Phase B2 等人拍板，见 [_backlog/issues](../../_backlog/issues/README.md)）。

**2026-12-29（V10）：** [V10 导航归位与输入框去噪](../../_backlog/_archived/settled_issues/2026-12-29-v10-navigation-and-composer-ux.md)（支撑研究 [v10-navigation-and-composer-ux](../../_backlog/_archived/research/v10-navigation-and-composer-ux/README.md)，[V10 架构 Note](../../notes/implemented/architecture/2026-12-29-v10-navigation-and-composer-ux.md)）已落地并双归档：独立壳左栏「眼前生意」正下方新增「管家设置」（中间 3 Tab 全幅页，合并资料来源与已读清单、折叠原始路径、仅深链显示返回条、告警型 trailing 状态点），彻底退场左下角 `deals-ledger-dock` 与全局「设置」二跳页（系统设置回归 4 项，`shared` 保留轻量摘要），禁 `ui-permission` 并移除死胶囊/重复 `[📖 快捷]`，以 `commandUi.register` 融入原生 `+` 菜单并按方案 A 呈现多源排除条、无框幽灵 `伴读台`；`待落地` 卡归零（唯一活跃卡仍为连接器 Layer B 等人拍板）。

**2026-12-29：** Post-Round-4 根机制重置研究 [what-and-eval-root-mechanics-reset](../../_backlog/_archived/research/what-and-eval-root-mechanics-reset/README.md) 及其 5 张正交切片卡（Wave 0 `16f3143` → Wave 1A `b54d078` → Wave 1B `21dc052` → Wave 1C `aef2b61` → Wave 2）已全部收口归档；当前唯一活跃卡为连接器 Layer B（等人拍板，见 [_backlog/issues](../../_backlog/issues/README.md)）。历史归档全清单统一收口于 [_backlog/_archived/settled_issues/README.md](../../_backlog/_archived/settled_issues/README.md)；双篇持久 Note 见 [架构决定](../../notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md) 与 [否决捷径](../../notes/rejected/process/2026-12-29-goodharting-export-sharding-prose-regex-eval-and-review-skip.md)。近期里程碑：
- [What & Eval 第三轮：给 1,340 个全绿测试补上边界牙齿](../../_backlog/_archived/settled_issues/2026-12-28-what-and-eval-round-3-test-teeth.md)（研究 [what-and-eval-round-3-test-teeth](../../_backlog/_archived/research/what-and-eval-round-3-test-teeth/README.md)）。
- [What & Eval 工程重置 Wave 5：Runtime AI Eval v2（修步数/存档/能力切片/双档/裁判）](../../_backlog/_archived/settled_issues/2026-12-28-05-what-and-eval-wave-5-runtime-ai-eval-v2.md)（`N1/N2` 步数与死循环分离、18 场景 5 切片覆盖 `deals_audit_workflow(mode="live")` 与全部 7 形态、四态证据取消 14 天机械改日期、共享脱敏失败回流 CLI、多轮 `turns[]` Seam、真跨厂商 `compare-cli.ts --live`［缺凭据退码 `2`］、Tier 3 五维老板品味量表与共享 profile `cua_run_code` 防护测）。
- [What & Eval 工程重置 Wave 4：深模块试点 `ledger/`、结构化消息码消解 117 处中文正则与会话单源 Store](../../_backlog/_archived/settled_issues/2026-12-28-04-what-and-eval-wave-4-ledger-i18n-and-session-store.md)（`ledger/` 3 入口无环 DAG 保留 `BUG-523` 口径 B 与 V0.2 `EvidenceLocator` fail-closed、`i18n-codes.ts` 清零 175 处非 locale 客户端中文反译 + Rule 8 + EN 篡改证明测、`session-store/` 删全局 `focusAnchorId`/`focusAnchorOwner` 并按 `(sessionId, snapshotVersion, scope)` 隔离）。
- [What & Eval 工程重置 Wave 3：深模块试点 `src/engine/policy/` 与 `src/engine/workflow/`](../../_backlog/_archived/settled_issues/2026-12-28-03-what-and-eval-wave-3-policy-and-workflow-deep-modules.md)（Pilot 1 `policy/` 6 个 `lib/` 文件 + 3 入口清零 `respectInputThresholds`、Pilot 2 `workflow/` + `deal-clause-text.ts` 13 个 `lib/` 文件 + `SubagentRunnerPort` 双 adapter + 单轨 preflight 与 `abortPromise`、Rule 4 扩至 5 浏览器安全根、双轴复审 `PASS`、经验已内化）。
- [What & Eval 工程重置 Wave 2：拆日历炸弹、清零非包 any、统一 Chrome CDP 与精简 methods](../../_backlog/_archived/settled_issues/2026-12-28-02-what-and-eval-wave-2-cliffs-probes-and-methods.md)（非包 356 `any` 清零且棘轮退役、53 份测试收编与 `CONSOLIDATED_GUARD_REDIRECTS`、`probes/shared/cdp-driver.ts` + `cloneReusableProfile()`、`check:runtime` 2m08.92s + `probe:dist` 1m22.21s 较基线省 ~61s、`_backlog/methods/` 14→7、经验内化杠杆落地）。
- [What & Eval 工程重置 Wave 1：门禁减负提速、深模块入口锁、双轴审查与控制面消冲突](../../_backlog/_archived/settled_issues/2026-12-28-01-what-and-eval-wave-1-gates-speed-and-review-spine.md)（支撑研究 [what-and-eval-engineering-reset](../../_backlog/_archived/research/what-and-eval-engineering-reset/README.md) 已整目录归档；[架构 Note](../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)）。
- [客户端契约底座、基础交互修复、L2 静态/真 DSH 门禁与浏览器物理不变量引擎](../../_backlog/_archived/settled_issues/2026-12-28-client-interaction-scroll-and-e2e-fundamentals.md)（支撑研究 [client-interaction-scroll-and-e2e-fundamentals](../../_backlog/_archived/research/client-interaction-scroll-and-e2e-fundamentals/README.md)，[架构 Note](../../notes/implemented/architecture/2026-12-28-client-contract-primitives-and-browser-invariants.md)，正式取代 2026-12-25 `source: e2e <5%` 停止线）。
- [三面散文卫生、评测尺子修复与“先证有效再动手”治理落地（S1–S5 + 决策项 A）](../../_backlog/_archived/settled_issues/2026-12-27-three-plane-prose-and-agent-control-hygiene.md)（支撑研究 [three-plane-prose-and-agent-control-hygiene](../../_backlog/_archived/research/three-plane-prose-and-agent-control-hygiene/README.md)，[负知识 Note](../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)）。
- [两头 Schema、多角色回执闭环、双编辑行为测与零泄题 Eval 加固（Wave 1–4）](../../_backlog/_archived/settled_issues/2026-12-26-shape-data-and-evals-hardening.md)（支撑研究 [shape-data-and-evals-adoption](../../_backlog/_archived/research/shape-data-and-evals-adoption/README.md)，[架构 Note](../../notes/implemented/architecture/2026-12-26-shape-data-and-evals-hardening.md)）。
- [V9 跨页体验收口、单锚点导航、人机唯一编码与底层缺陷闭环](../../_backlog/_archived/settled_issues/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)（支撑研究 [v9-ux-coherence-and-surface-audit](../../_backlog/_archived/research/v9-ux-coherence-and-surface-audit/README.md)，[V9 Note](../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)）。
- [V8 眼前生意盘与渐进深潜](../../_backlog/_archived/settled_issues/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md)（[V8.2 Note](../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md)）。
- 同仓已完成 [轻盈 E2E（2026-12-25）](../../_backlog/_archived/settled_issues/2026-12-25-lightweight-e2e-adoption.md)、[V7.2 双模式联审与工作室（2026-12-24）](../../_backlog/_archived/settled_issues/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md)、[多角色 Workflow（2026-12-24）](../../_backlog/_archived/settled_issues/2026-12-24-explicit-multi-role-workflows-part-a.md)、[6+1 类生意 Phase 1–2](../../_backlog/_archived/settled_issues/2026-12-24-archetype-phase-2-dsh-native-extension.md) 与 [防逃逸 4.0（2026-12-23）](../../_backlog/_archived/settled_issues/2026-12-23-stop-recurring-bugs-v4.md)。阶段一（00a/01–08）、V2、会话融合及连接器 Layer A / Phase B1–B1.5 均已归档；Layer B Phase B2 真实企业 OAuth、改 `presets/deals.patch.yml`、写入共享 profile 与真实 `schedule` 创建保持独立授权门。

- **当前防腐加固（2026-12-26）：** 围绕只读 15 维体检缺口完成 Waves 1–6（`src/engine/` 显式 `any` 清零、`schema: 2` 三锁棘轮 + 5 条零容忍 AST 门、闭集 `mistake-classes.json`、12 场景 `behavior-eval` 与 14 天过期制、探针 `waitFor`/`waitForDom`/`waitForFrames` 去 `sleep()`、20 例 DSH schema 差分矩阵与伴生模板安装校验）。在线双厂商 LLM `behavior-eval` 仍诚实标注为 `unverified`。

- **下一步：** **Round 4 收口（2026-12-29）：** 12 ID 全部落地或放弃；追令切片 B2-6/B3-2/B4-2 已落；研究题已归档；当前 `待落地` 卡 0 张，唯一活跃卡为连接器 Layer B（等人拍板）。下一轮从 0 待落地开始，已放弃项见 [最终取舍](../../_backlog/_archived/settled_issues/2026-12-29-round-4-final-disposition.md)。 阶段一执行卡与计划卡（`00a`/`01–08`）、V2、会话融合、V6–V9 及两轮 E2E 缺陷清扫（`BUG-001–542`）均已收口归档；当前阶段验证见 [VERIFICATION.md](../verification/VERIFICATION.md)，发布暂存 `_dist/README.md` 在 `pnpm build:dist` 后生成。仍保留为独立授权门的事项：L1 远程连接器真实来源授权与工具面评审、真实用户 `schedule` 创建、自动验收记录，以及 Tier 2 跨厂商盲评 / Tier 3 人工抽验（`unverified`）；单厂商 27 场景 behavior-eval 质量门槛已 verified。对照与 DSH 能力依据见 [_backlog/_archived/research/requirements-v01-review/](../../_backlog/_archived/research/requirements-v01-review/README.md)。
- **缺陷通道：** 发现 P1/P2 缺陷可以建 bug 卡；卡到 `修复就绪` 且不触碰 [AGENTS.md 操作权限矩阵](../../AGENTS.md#操作权限矩阵) 右侧、门禁/验收合同、公共行为等需用户决策的面时，可按矩阵自授权修复。P0 或需用户决策的触碰面转 `等人拍板`。
- **不允许：** 没有用户授权时，不自行开始内容迭代、不自行改门禁或公共行为；只读查证可以随时做，但写仓库仍按上面两类授权。

此段是当前状态的唯一正本；卡片状态变化时可顺带同步这里（`pnpm verify` 不再校验 `待落地` 计数）。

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
