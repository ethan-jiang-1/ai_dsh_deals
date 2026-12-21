# 验证记录

> 本文件是按日期追加的验证日志（不是实时指标，计数以复跑命令输出为准）；较早段落保留当时结论，后续条目覆盖旧状态。当前验证以本段及最新条目为准；详细检查逻辑见 [checks/verify.ts](../../checks/verify.ts) 与各测试文件。阶段一计划卡 [00](../../_backlog/_archived/settled_issues/2026-12-17-00-v01-stage-one-plan.md)、V2 总计划 [00](../../_backlog/_archived/settled_issues/2026-12-19-00-v2-boss-harness-plan.md) 与 [V2-05 七项缺口收口](../../_backlog/_archived/settled_issues/2026-12-19-05-v2-seven-gaps-hardening.md) 均已结并归档；本仓 22 张 issue 卡全部归档（0 活跃 / 22 归档）。

**2026-12-21 启动 URL 跨站 `forbidden` 根修 + 启动只出 URL：** 用户第三次报告启动后只见 403 `forbidden`，并明确要求「出 URL、用户自己点」且不得自动弹浏览器。复现与根因（请求头实测）：Firefox 从 3080 聊天页点 `http://127.0.0.1:<port>/?token=...` 时，token 入口请求为 `Sec-Fetch-Site: same-site`；token 插件 303 到 `./` 后，`/` 请求变为 `cross-site`，被 DSH Host/Origin fence（`api-request-trust.ts`）返回 403。修法：新增 `packages/dsh-deals-butler/src/host/entry-bootstrap.ts`，并在 `src/host/index.ts` 以 `prepend` 注册 `webserver/request` 监听：仅对「GET `/` + 恰好一个 `token` + 回环 Host + same-site/cross-site 或 Origin 非本 authority」返回 200 静态 meta-refresh 页，跳到带 `deals-butler-entry=same-origin` marker 的同一 URL；之后的 token 交换、Cookie、fence、认证全部沿用 DSH 原流程。不放宽 fence：curl 负控带 cookie 的跨站 `/` 与 `/deals-butler/snapshot` 仍 403，直开 snapshot 200，跨站 token 入口 200 bootstrap，普通 token 入口仍 303。验证：`tests/host/same-origin-entry.host.test.ts` 先红（exit 1，ERR_MODULE_NOT_FOUND）后绿（6 项）；`probes/firefox-link-access.ts` 改为要求链接点击也 landing，旧实现上 exit 1（看到 forbidden）、修复后 exit 0（`firefox-link-click-landing.png`、`firefox-direct-landing.png`）；`probes/page-smoke.ts` 新增 headless Chrome 的 data: 页面跨站链接进入检查，`pnpm probe:page`（隔离）与 `pnpm probe:page --url <live URL>` 均 exit 0；`pnpm probe:harness` exit 0；`pnpm check` exit 0（315 tests、verify 23 notes/30 issues/91 bugs/13 methods/21 contract rows、gate-negative）。启动 playbook 同步：`deals-run` skill / OPERATIONS / README / tools README 固定「只出 URL，不替用户开浏览器；`pnpm start` 不加 `--open`，headless 验证后才把 URL 发给用户」，并由 `tests/probes/page-diagnostics.unit.test.ts` 的文档锁固定；[Agent Note](../../notes/implemented/bug-fix/2026-12-21-launch-entry-same-origin-bootstrap.md) 记录 same-origin bootstrap 的取舍。未验证：Safari/Edge、`trustedHosts`/远程部署、真实模型会话与人工视觉走查。

**2026-12-21 Issue 02 Layer A（连接器只读接入、混合账本内核与双视角配置舱）验证：** 加固 `guard-policy.ts`（+20 写动词、`add`、前缀与紧凑形式、CJK/全角/`github_pat_` 明文密钥拦截、fail-closed `toolCatalogHashes`、默认拒绝 `sessionConnectorScopes`、闭集 `AI_CONFIG_CONCIERGE_ALLOWLIST`、默认 `@deepseek-ai/dsh-mcp-client` `maxInstructionBytes: 1` 适配真实 DSH `.min(1)` schema），加固 `tooling.ts`（读取真实 DSH `exec.definition ?? exec.tool ?? ctx.tools.get(name, agent)`、`confineToDirectorySync` 封堵文件/目录符号链接与相对 `dataDir` 越界），新增零依赖 `connector-mapping.ts`（10,000× 单位防错与外币排除、严格单命中 `实体别名`、不覆盖不平均冲突仲裁、SWR 离线隔离、fail-closed L1 30 天/5 段/2 MiB 封顶），`host/index.ts` 附加可选 `hybridSources` 摘要（拒绝非对象 JSON）；客户端通过根 `shell.overlay`（`deals-connector-overlay`，总计 31 个官方 slot，不增左侧一级导航项）挂载 Layer 2「常用资料接入」（3×2 对称网格）与 Layer 3「双视角配置舱」（AI 代配顾问 + IT 4 舱），严格隔离 `shellMode === 'standalone'`，补齐 WCAG ≥ 4.5:1 对比度（L/D 5.02–11.49:1）、507/507 EN/ZH 键对齐、21 项老板层零黑话门禁与 `wasOpenRef` 焦点锁存/Tab 环/Escape 归还。经三轮独立非实现者对抗审计（首轮 2 P0 + 6 P1 + 6 P2、二轮 0 P0 + 1 P1 + 4 P2 全部先红后绿修复，终审 `PASS (0 P0 / 0 P1 / 0 P2)`）；`git diff presets/deals.patch.yml cordis.patch.yml` 为空；`pnpm check`（309/309 `node:test`、`verify: ok`、`gate-negative` 16 条）、`pnpm probe:overlay`、`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:page:states`、`pnpm probe:v2`（含 Layer 1/2 21 项零黑话、AI 密钥拦截/确认干跑/撤销、IT 4 舱、离线禁用 `+` 菜单、初始聚焦/Tab 环/Escape 焦点归还及共享 profile 零污染）全退出 `0`。未验证边界（Layer B 独立授权门）：真实企业 OAuth 凭据（腾讯文档 + 只读 CRM/财务 MCP）、真实第三方远端 MCP 攻防联调、`presets/deals.patch.yml` 改动、在非信任远端源叠加 `schedule`、真实远端 LLM 驱动 AI 代配多轮会话、`scan.ts`/`health.ts` 接入远端 `aliases`/`caps` 调用及真人老板可用性签收。

**2026-12-21 Issue 01（专属外壳去噪、四区协同老板指挥舱与 Seam #1–#5 接缝）验证：** 独立壳 [tools/harness.patch.yml](../../tools/harness.patch.yml) 禁用 `ui-sidebar-terminal`/`terminal-controller` 并将 `permission.config.defaultPreset` 锁为 `read-only`（bundle `cordis.patch.yml` 与 `presets/deals.patch.yml` 零改动）；客户端新增 `cockpit-seams.ts`/`cockpit-dock.ts`，共注册 30 个官方 slot 与 4 项可选原生服务（`resources`/`inputTriggers`/`shortcuts`/`contextMenus`），固化 Seam #1–#5 供 Issue 02 纯增量挂载。经独立非实现者 `Adversarial Verifier` / `Adversarial Re-Verifier` 三轮审计（首轮 9 P1 + 8 P2、复审 1 P1 + 5 P2 全部先红后绿修复，终审 `PASS (0 P0 / 0 P1 / 0 P2)`）。全部 6 项门禁实跑退出 0：`pnpm check`（`tsc` 0 error、`lib/client/index.js` 473,986 bytes、299/299 `node:test`、`verify: ok`、`gate-negative` 16 条）、`pnpm probe:overlay`（含真实 `permission.defaultPreset` schema 校验）、`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:page:states`（4 fixtures）、`pnpm probe:v2`（4 套件含实机 `openSettingsSection` 直达 `deals-settings-section`、Paste-to-Sandbox 右栏展开与共享 profile 零污染）。未验证边界：真实 DeepSeek OAuth 云端登录全流程、真实远端 LLM 多轮会话、跨 macOS/Windows 桌面端原生文件夹弹框及真人老板最终视觉与可用性签收。

**2026-12-20 Firefox 链接入口端到端探针（补上上一轮未验证边界）：** 新增 `probes/firefox-link-access.ts`（`pnpm probe:firefox-link --url '<URL>' --screenshot-dir <目录>`）：在临时 Firefox profile 里经 WebDriver BiDi，从另一个本地 chat-like 页面用 `userActivation` 点击指向 harness URL 的链接，页面是 403 纯文本 `forbidden`；随后直开同一 URL 是「生意管家」首屏（等「钱够不够」正文渲染后才截图，loading 壳不算 landing）。对 57726 的 live 实例实测通过，产出 `firefox-link-click-403.png`（1366×645，只有 forbidden）与 `firefox-direct-landing.png`（1366×645，生意管家三问），已人工查看。`--screenshot-dir` 缺省不写文件；URL 里的 token 走 `redactToken`。`tests/probes/link-access-diagnostics.unit.test.ts` 4 项通过（选项解析/页面分类/加载完成的落地判定/脚本接线先红后绿）；`pnpm check` 通过（294 项测试，verify、合同指纹同步、gate-negative 通过）。未验证：Firefox 的完整页面走查、视觉验收、真模型会话；该探针不接入 `check:runtime`（需要本机 Firefox，Chrome 探针不能替代这条 Fetch Metadata 行为）。

**2026-12-20 启动页 `forbidden` 回归与直达启动修正：** 用户从 DSH Web 聊天点 `pnpm start` 打印的带 token URL 时只看到 403 纯文本 `forbidden`。根因：DSH Web 的 Host/Origin fence 拒绝 `Sec-Fetch-Site: cross-site` 或非本 authority 的 `Origin`（`dsh-client-connection/src/api-request-trust.ts`）；Firefox 的浏览器历史记录显示 19:23:06 访问了该 URL，同址 curl 带 `Sec-Fetch-Site: cross-site` 或 `Origin: http://127.0.0.1:3080` 返回 403。在真实 3080 GUI 的本会话中，用 Chrome 真实指针点击同一链接可在新标签页落到「生意管家」首页，说明不是插件页面问题；Firefox 的这条链接点击路径未自动化验证。修法：重启一律 `pnpm start --open`，让默认浏览器直接打开启动页（不经聊天链接）；`deals-run` skill 与 OPERATIONS 增补该硬规则与 Firefox 复现说明。`probe:page` 新增 `--screenshot-dir <目录>`（等同 `PAGE_SMOKE_SCREENSHOT_DIR`），对实际实例一次产出 `01-home.png`、`01-data-drawer.png`。验证：停掉旧 62928 后 `pnpm start --open` 起 57726（Firefox 历史 19:57:56 记录直达 URL），`pnpm probe:page --url '<URL>' --screenshot-dir <目录>` 通过并产出 1440×1000 截图；`node --test tests/probes/page-diagnostics.unit.test.ts` 9 项通过（先红后绿，skill/OPERATIONS 的 `--open` 与 Firefox 条款由该测试固定）。未验证：Firefox 点击链接路径的自动化探针仍缺（本次用浏览器历史 + curl 复现）；人工视觉/可用性验收仍未做。

**当前验证（2026-12-20 端到端真机审计修复 + 暗黑模式 WCAG 对比度 + 原型细节补齐 + `probe:v2` 四套件升级）：** 在隔离 DSH `0.3.0-rc.4` + 无头 Chrome 浅/深色端到端走查（共 20+ 张前后截图逐张核验）中发现并先红后绿修复 **10 项真实运行态/UI 缺陷**并补齐 **3 项原型视觉细节**：① `SHELL_CSS` 缺失 `.dbt-tv-card`/`.dbt-kv`/`.dbt-btn*`/`.dbt-sidebar-evidence`/`.dbt-original*`（迁入 `SHELL_CSS` 并仅用容器级 fallback token，零 `:root` 覆写）；② `SmartRouterModal`「新开独立议题」在 `Home` 中仍走 `launchDealsSession` 未调 `openFreshDealsSession`（已修复并实测新建独立会话）；③ 未触碰空白新会话被计入 `HomeActivityBar` 与 `sidebar.panellist.trailing`（新增共享 `isActiveDealsSession` 排除）；④ 浅色主题误用 `--dsw-alias-brand-primary`（`#0f1115`）、`--dsw-alias-bg-overlay`（`#e9ecf2`）及 HoverCard 暗底深字（已改为 DSH 真实蓝 `--dsw-alias-button-info-fill`、`--dsw-alias-bg-base`/`--dsw-alias-card-fill` 与 `--dsw-alias-hovercard-label-*`）；⑤ 390px 窄屏会话顶部回链胶囊右缘裁切（增加 `max-width` + ellipsis）；⑥ 首页报价警报摘要双标点 `。，` 与重复「低于底线」；⑦ 空白发起台 Starter Card 对 `a.summary` 硬截断 42 字符（改为全文 + CSS 2 行省略）；⑧ 同日底表文件变化时漂移横幅显示 `(2026-12-20 → 2026-12-20)`（新增 `fusionDriftSameDay`）；⑨ 未锚定会话右栏 `本单账本` 重复标题/误导性关联块与 `isBlank` 标记滞后守卫；⑩ **暗黑模式主按钮白底白字（P0）：** `.dbt-root` `--dbt-brand` 原指 `--dsw-alias-brand-primary`（深色模式为 `#f9fafb`），且 `.dbt-btn-primary` 硬编码 `color: #fff`（深色配 `#7aaaff` 对比度仅 ~2.28:1）；现统一为 `--dsw-alias-button-info-fill` 背景 + `--dsw-alias-label-primary-inverted` 文字（浅色 ≥ 4.5:1，深色 ~8.4:1 AAA）。同时补齐 3 项原型细节：空白发起台急事卡严重级 eyebrow 徽标 + `↗`、`/deals-weekly 周检` 快捷按钮（写入行首 `/deals-weekly`）、以及 `SmartRouterModal` 口径/结论元信息与次选项说明。[probes/v2-page-e2e.ts](../../probes/v2-page-e2e.ts) 已升级为四套真机套件（demo + empty-coldstart + v4 两步会话融合全链路 + 默认 `web` 共享 profile 隔离），并永久纳入暗黑模式 WCAG `>= 4.5:1` 对比度断言、展开态 `.dbt-tv-card`/`.dbt-delta-strip` 可见尺寸断言、窄轨搜索放大镜自动展开并聚焦输入框断言及零 console/exception 守卫。`V2_E2E_SCREENSHOT_DIR=/tmp/deals-e2e-final pnpm probe:v2` 四套件全通过，已完成浅/深色及 390px 关键截图人工核验（`01-cold-home-1440`、`02-blank-launcher-paste`、`06-smart-router-modal`、`09-mobile-launcher-390`、`10-dark-home-1440`、`11-dark-launcher-paste`、`12-dark-expanded-toolview-and-drift`、`14-dark-narrow-rail-search`）；完整门禁见本轮 `pnpm check:full`、`pnpm notes:verify`、`pnpm backlog:verify` 输出（未改 `_backlog/_archived/` 与 `presets/*.patch.yml`）。未验证边界：真实远端 DeepSeek API Key 多轮 LLM 会话、真人老板可用性/视觉签收与真实业务数据。

**前次验证（2026-12-20 `session-management-fusion` 00–04 落地与实机验证）：** 当前验证 DSH/Node 仅在 [current-dsh.json](current-dsh.json) 维护；`pnpm check` 通过（282 项测试、strict `typecheck` 0 errors、`tools/build-plugin.ts` 单文件打包 13 个 helper 模块 311,549 bytes、`verify: ok`、`gate-negative` 16 条反例通过）；`pnpm probe:harness` 实机验证 `dealsMatter` 零依赖投影在 DSH `0.3.0-rc.4` 在线注册且无 error（`kind=general`）；`pnpm probe:overlay` 实机验证 `tools/harness.patch.yml` 独立壳默认项（`default: deals`、禁用 5 个内置 preset、`openAt: first-search`、`standaloneShell: true`）通过真实 `dsh --profile web --patch --dump-config`；`pnpm probe:page`、`pnpm probe:page:states`（4 fixtures）、`pnpm probe:v2`（新增原生侧栏头部可见、首页快捷追问、空白 `deals` 会话 Intent Launcher + Paste-to-Anchor + BigInt 预演 + 内联只读脚注 + 回跳首页、空目录冷启动零泄漏）、`pnpm probe:schedule`、`pnpm probe:dist` 全部通过。实机探针同时捕获并修复 DSH `0.3.0-rc.4` 仅在 `variant === 'composer'` 渲染 `conversation.composer.dock` 的差异（空白 Hero 由 `DealsInputDock` 内联渲染同一脚注）。

**前次验证（2026-12-19 V2-05 七项残余缺口收口与真实运行态加固）：** 当前验证 DSH/Node 仅在 [current-dsh.json](current-dsh.json) 维护；`pnpm check` 通过（265 项测试、strict `typecheck` 0 errors、`tools/build-plugin.ts` 单文件打包 11 个 helper 模块、`verify: ok`、`gate-negative` 16 条反例通过）；`pnpm probe:harness` 通过（隔离 DSH_HOME 下 preset/skill/工具可见性）；`pnpm probe:overlay` 实机证实 `tools/export-overlay.ts` 生成的 LLM + 只读 MCP `${credential:REF}` + 禁用 stock presets overlay 被真实 `dsh --profile web --patch --dump-config` 解析且零密钥回显；`pnpm probe:page`、`pnpm probe:page:states`（4 fixtures）、`pnpm probe:v2`、`pnpm probe:schedule`、`pnpm probe:dist` 全部通过。独立非实现者反例走查（`Adversarial Verifier`）捕获的 **2 个 P0 + 5 个 P1 + 5 个 P2** 均已先红后绿修复。合同账与指纹见 [CONTRACT-TEST-MAP.md](CONTRACT-TEST-MAP.md)。

**2026-12-20 第一轮 Retro 预防项（Feature 防逃逸 II，[卡](../../_backlog/_archived/settled_issues/2026-12-20-feature-retro-prevention-round-one.md)）：** `probe:harness` 增加真实 deals agent 的 `agent.ctx.tools.getAll(agent)` 模型可见工具断言（14 必需/禁项），`probe:overlay` 用安装版 DSH `llm-pi-ai`/`llm-deepseek` Config schema 断言 provider/apiKeyEnv/models/baseURL；新增跨出口投影 oracle（`tests/engine/projection-coverage.contract.test.ts`）、固定种子差分/边界/属性测试（`tests/engine/property-boundary-guards.contract.test.ts`）及 [gate-negative](../../checks/gate-negative.ts) 4 条新 mutation。独立反例走查 3 项 fail 已修后复审通过；`pnpm check` 265 tests、gate-negative 16、`pnpm check:full` 全通过。未验证：真实模型请求/人工视觉/真实业务数据；probe:harness 只读与 DSH ToolStep 同源的 getAll(agent)。

**2026-12-20 端到端探索（发现 2 张活跃 bug，V2-05 不能视为可交付）：** 在 commit `b79c6ea` 上，隔离 DSH `0.3.0-rc.4` harness + 临时 Chrome + 本地 mock OpenAI-compatible 模型的真实界面旅程发现两张活跃卡：[BUG-025（P0）](../../_backlog/_archived/fixed_bugs/BUG-025-restrict-hides-deals-tools.md) —— `ctx.tools.restrict` 在 preset scope 把 14 个 deals preset 工具从真实模型请求中全部隐藏，模型只看到 `cua_run_code`（同样流程临时关闭该分支后可见 15 个工具）；[BUG-026（P1）](../../_backlog/_archived/fixed_bugs/BUG-026-llm-overlay-config-schema-mismatch.md) —— `generateCordisOverlayYaml` 的 LLM 配置使用 DSH `0.3.0-rc.4` 不识别的 `apiKey`/`model` 键（`llm-pi-ai` 的 `providers` 为空；`llm-deepseek` 仍读默认 `DEEPSEEK_API_KEY` 与默认模型 catalog）。`pnpm check:full` 在上述 commit 仍绿，说明现有 gate 未覆盖这两条真实 surface：`probe:harness` 只在 preset generation scope 调 `ctx.tools.getAll()`（该视图把 same-scope own tools 加回），`probe:overlay` 只看 `--dump-config` 的 YAML 文本/exit 0 而不验证 DSH Config schema 语义。详细覆盖与未验证边界见下文「2026-12-20 端到端探索」。

## 自动检查

| 检查 | 命令 | 结果 |
|---|---|---|
| 引擎/工具/客户端/路由/门禁守卫/组件渲染/探针诊断/缺陷报告工具测试 | `pnpm test` | 259 项通过（Node 内置测试运行器） |
| TypeScript 类型检查 | `pnpm typecheck` | 通过（0 errors；`tsconfig.json` 已启用 `strict: true`，旧动态边界的显式 `any` 已补注） |
| TypeScript 构建（主插件 + 探针） | `pnpm build` | 通过；生成 gitignored `lib/`；DSH 使用构建产物 |
| 目录布局、YAML patch 解析与结构、preset、skills、dev skills、根 AGENTS 行数/大小、必备子目录 AGENTS、ROADMAP 待落地计数、索引镜像、locale、图标、链接、Agent Notes、backlog、条款级合同→测试追踪账/合同指纹、issue 逃逸面硬门、只接受 TypeScript 源文件、新测试文件名 type 段、被跟踪文件卫生 | `pnpm verify` | 19 篇 Agent Notes、23 张 issue（0 活跃 + 23 归档）、91 个 bug（0 活跃 + 91 已修归档，见 [_backlog/_archived/fixed_bugs/README.md](../../_backlog/_archived/fixed_bugs/README.md)）、13 个 method、5 个 research 题（0 活跃 + 5 归档）、21 条合同追踪通过 |
| Agent Note 生命周期/类别/头部/章节 | `pnpm notes:verify` | 通过（19 篇） |
| 门禁反例自检（repo 级） | `pnpm gate:negative` | 16 个临时副本反例都被拒绝（ROADMAP 计数、根 AGENTS 行数、开发宪章路由、外部 import、agent-instructions、合同 anchor/指纹/无证据条款/文档 README 证据/空行为列、module specifier 注释 import、已结 issue 无落地记录、issue 逃逸面硬门、`check:runtime` 接线、遗留 JS 源文件、无 type 段的新测试文件名）；backlog/notes 反例在 `tests/checks/` |
| 临时 `DSH_HOME` 的安装、导出、启动、preset 挂载、实时 skill 发现、preset 工具可见性、真实 deals agent 的模型可见工具面与默认 root 隔离 | `pnpm probe:harness` | 通过（`deals` preset `broken: null`；4 个随包 skill 来自 `custom`/`filesystem`；preset scope 与 `agent.ctx.tools.getAll(agent)` 均含 14 项必需工具（deals_* 与只读/技能/schedule/ask-user），write/edit/bash 等不可见；项目/用户 root 诱饵未泄漏） |
| 隔离 harness 的 overlay 配置语义 | `pnpm probe:overlay` | 通过（真实 DSH `--dump-config` + 安装版 `llm-pi-ai`/`llm-deepseek` Config schema；provider/apiKeyEnv/models 生效，零密钥回显） |
| 隔离 harness 的真实页面探针 | `pnpm probe:page` | 通过（经 `tools/harness.ts start` 启动；临时 Chrome profile 打开 URL 后未点侧栏、无自动登录引导遮挡，首屏直接是生意管家；本周三问、演示横幅、数据与口径、风险展开、证据抽屉与原文预览；监测 console/异常与 `/deals-butler/` API 200；仅页面渲染，不是视觉/可用性验收） |
| 非 demo 页面状态门 | `pnpm probe:page:states` | 通过（真实隔离 harness 跑 `missing-opportunities`、`empty-dir`、`missing-quotes`、`imperfect-reality` 四个 fixture；如 `missing-opportunities` 显示「未读到商机表，无法判断哪单要出事。」与「周环比：未读到 销售/商机表.csv」、不出现「金额和阶段没有变化。」；`empty-dir` 显示「还没有读到生意数据」与「没有找到可读的生意数据」） |
| 隔离 harness 的 schedule 探针 | `pnpm probe:schedule` | 通过（临时专用 deals 会话；创建三条 weekly RRULE 任务，target 均为同一会话，下次本地时间周一/周三 08:30、周五 16:30 Asia/Shanghai；随后删除，remaining active 0） |
| 演示三问终端输出 | `node tools/demo.ts --asOf 2026-12-17` | 输出目标/缺口、四个风险商机、报价判断与必须谈的条款 |
| 发布暂存 | `pnpm build:dist` | 生成 46 个 staging 文件到 `_dist/`（`dsh-deals-butler/`、`dsh-deals-butler-0.1.0.tgz`、README.md、SHA256SUMS）；不对外发布 |
| 完整首跑门（四底线） | `pnpm check:full` | `check` + `probe:harness` + `probe:page` + `probe:page:states` + `probe:v2` + `probe:overlay` + `probe:schedule` + `probe:dist` 全通过；CI 工作流 `.github/workflows/verify.yml` 必跑；TGZ clean-profile 安装 + Web 启动 + `--url` 真实页面探针通过 |

`pnpm check` = `pnpm typecheck` + `pnpm test` + `pnpm verify` + `pnpm gate:negative`；`pnpm test` 会先 `pnpm build`。`pnpm check:full` = `check` + `probe:harness` + `probe:page` + `probe:page:states` + `probe:v2` + `probe:overlay` + `probe:schedule` + `probe:dist`，是当前干净首跑/CI 的必过门。`probe:*` 需要 DSH（页面探针还需要 Chrome）；改 bundle 清单、preset、skills、工具或页面后必须重跑。`_dist/` 是生成物：已加入 `.gitignore`，`checks/verify.ts` 的 walk 跳过它，但 `probe:dist` 会重新 build-dist/TGZ 并在 clean-profile 安装启动验证。

2026-12-18 TypeScript 迁移（历史；`strict=false` 已被本页“当前验证”段与同日 GAP 收敛覆盖）：手写 `.js/.mjs` 源码已全部转为 `.ts`（插件 `src/`、`tests/`、`checks/`、`tools/`、`probes/`）；手写 JS 源文件扫描无残留；`pnpm typecheck`、`pnpm build`、`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:schedule`、`pnpm build:dist` 通过。旧基线是 `strict=false`；GAP 收敛段已把 `tsconfig.json` 切换为 `strict: true` 并复跑 0 errors。决定与取舍见 [TypeScript only Note](../../notes/implemented/process/2026-12-18-typescript-only.md)。

2026-12-18 复跑：`pnpm probe:page` 在默认 demo 数据目录通过；本轮新增的「经 `start` 启动、首屏直接为生意管家、没有自动登录引导遮挡」断言已纳入。此前 xlsx、L1、rules 三个数据目录的页面探针矩阵在本次启动页改动前通过，本轮未重跑，标未验证。

2026-12-18 启动页验证与 `forbidden` 诊断：`pnpm check` 通过（114 项测试）；`pnpm probe:page` 隔离模式通过；`pnpm probe:page --url '<本次 start 打印的 URL>'` 对实际实例通过（直开：首屏、数据与口径抽屉、snapshot 200、无 console/异常/API 错误）；同一地址去掉 token 再跑按预期以 401 指引失败。复现：对已登录的地址带 `Sec-Fetch-Site: cross-site` 或其它 `Origin` 的请求，DSH 返回 403 纯文本 `forbidden`；直开 URL 和同站 sandbox iframe 均能渲染生意管家首页。用户实际从哪个来源点击未在本地确认；`forbidden` 按 DSH Host/Origin 校验处理，不是插件报错。token 未写入本文件。

2026-12-18 端到端探索性测试（用户直派，只报不修）：`pnpm check` 通过（114 项测试）；隔离 `pnpm probe:harness`/`pnpm probe:page`/`pnpm probe:schedule` 通过。按 2026-12-17 已归档 00a–08 的验收标准做探索，发现 24 个缺陷并只按缺陷通道建卡（`_backlog/bugs/BUG-001`–`BUG-024`，全部 `排查中`；索引见 [_backlog/bugs/README.md](../../_backlog/bugs/README.md)）。其中空数据首启、xlsx 额外列/单表回退、L1 段落/归属、07 的文档限制与 08 的证据降级/证据校验等有对应验收或合同冲突；没有声称这些缺陷已修。`pnpm backlog:verify` 在 24 张活跃 bug 卡后通过；卡片只证明问题已报告，不证明根因、修复或验收通过。

2026-12-18 抓/报 bug 工具化：bug frontmatter 增加 `source`（runtime/e2e/contract/audit/toolchain/gate，`backlog:verify` 校验并固定字段顺序）；新增 `tools/bugs.ts`（`bug:new` 自动取号、写 source、更新 `_backlog/bugs/README.md` 索引/来源计数、可用 `--repro-file` 收取复现脚本；`bug:index`；`bug:stats`）与 `tests/tools/bugs.tooling.test.ts`；新增 `probes/page-inspect.ts`（内置 empty-dir/missing-dir/missing-opportunities/missing-quotes/demo fixtures、custom data、expand-all、expect/reject、offline-refresh、截图/文本报告）；新增开发技能 `deals-bug-hunt`。验证：`pnpm check` 通过（121 项测试）；`pnpm bug:index` 按 24 张卡刷新索引与来源计数（runtime 0 / e2e 4 / contract 17 / audit 1 / toolchain 2 / gate 0）；手工 smoke `node probes/page-inspect.ts --fixture empty-dir --expect 'Cannot be computed' --json` 与 `--fixture missing-opportunities --expand-all --expect 'No amount or stage changes.' --json` 通过，`--fixture missing-dir --offline-refresh --json` 可运行并复现当前无数据态刷新静默；未跑全部 fixture 与视觉验收。24 张 bug 卡未修复，状态仍为 `排查中`。

2026-12-18 缺陷修复与纪律内化（用户直派）：按计划把 BUG-001–BUG-024 全部走完 `排查中 → 修复就绪 → 修复落地 → 已修` 并迁入 [fixed_bugs 索引](../../_backlog/_archived/fixed_bugs/README.md)；24 张卡各含非空判据、同命令红/绿、永久守卫、审查行与 `去向：none`。红/绿命令为逐 bug 的 `node --test --test-name-pattern='BUG-NNN'`（client 卡先 `pnpm build`）；红在原始 HEAD 02361b3 的临时 worktree 运行、exit 1，绿在当前树同命令 exit 0；守卫有 `tests/engine/bugfix.contract.test.ts`、`tests/host/bugfix.host.test.ts`、`tests/client/bugfix.client.test.ts`、`tests/tools/bugfix.tooling.test.ts`、`tests/checks/bugfix.contract.test.ts`。`pnpm check` 通过（151 项测试）；`pnpm backlog:verify` 通过；`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:schedule` 通过；`node tools/build-dist.ts` 通过且 `_dist/README.md` 不再含 `.mjs`/旧测试数 107。真实页面补充：`page-inspect --fixture empty-dir` 显示 `No business data yet` 且不再显示 `Cannot be computed`；`missing-opportunities --expand-all` 不再出现 `No amount or stage changes.`；`missing-quotes --expand-all` 显示 `No quote table was read.` 并点名 `报价/报价单.csv`；`missing-dir --offline-refresh` 显示错误与 `Retry`（不再静默空态）。未跑截图/视觉走查、真模型与真实业务数据；不能据此宣称视觉验收。

2026-12-18 归档流程复核：`_backlog/bugs/` 盘上只保留目录 [README](../../_backlog/bugs/README.md)，24 张已修卡唯一在盘位置是 [fixed_bugs](../../_backlog/_archived/fixed_bugs/README.md)；`git ls-files _backlog/bugs` 也只有 README。补上“归档是移动不是复制”的规则（AGENTS、bug-to-fix、bug README）与机械守卫：活跃 bug README 的 `bug-index` 块只能链接活跃卡，链接归档卡即被 `pnpm backlog:verify` 拒绝；对应回归在 `tests/checks/backlog.test.ts`。活跃 README 不再复述已修卡摘要。`pnpm test` 151 项通过。

2026-12-18 批次 Retro：新增 [research 题名页](../../_backlog/_archived/research/bug-batch-retro/README.md) 与 [Retro 材料](../../_backlog/_archived/research/bug-batch-retro/2026-12-18-bug-batch-retro.md)，用 24 张已修卡聚类 6 类逃逸机制并列出 6 项预防建议（尚待用户决定是否立卡/实施）；新增 [Retro 方法](../../_backlog/methods/retro.md) 并与 methods/research 索引互链。`pnpm backlog:verify` 通过（3 research 题、12 methods）；`pnpm check` 通过（151 项测试）。

2026-12-18 research 归档：用户确认后，把不再服务活跃消费者的 [原始需求与阶段一：对得上吗、先做什么](../../_backlog/_archived/research/requirements-v01-review/README.md) 与 [第一轮 UX/UI 设计与迭代：老板先看哪三眼](../../_backlog/_archived/research/ux-ui-v1-prototype/README.md) 整目录迁入 [_archived/research](../../_backlog/_archived/research/README.md)。两题的消费者与产出卡（阶段一计划与 01–08）全部归档，活跃 issue/bug 为 0；题名页改为 `已定性` 并补结论与归档日，活跃/归档 research 索引和全仓引用链接已同步（含截图/命令路径）；活跃 research 现在只剩 [bug-batch-retro](../../_backlog/_archived/research/bug-batch-retro/README.md)。`pnpm check` 通过（151 项测试）。

同日纪律：`notes/README.md` 与 `notes/AGENTS.md` 按 DSH 原生 Agent Note 准入（只写代码/测试/现行文档解释不了的持久决定理由；不按严重级/大小；机械性与局部 UI 豁免），bug 卡新增 `去向` 并在 `修复落地`/`已修` 门禁强制（`none` 或 `implemented — [Agent Note](...)` live link）；本轮 24 个修复均为合同复现/机械修复或已由 docs 承载，所以全为 `去向：none`，未写新 Agent Note。测试命名规矩：新测试用 `<subject>.<type>.test.ts`（`unit`/`contract`/`client`/`host`/`e2e`/`tooling`，见 [tests/AGENTS.md](../../tests/AGENTS.md) 与 [tests/README.md](../../tests/README.md)），既有未带 type 的测试保留原路径；`checks/verify.ts` 失败关闭地拒绝新增无 type 测试，`gate:negative` 有对应反例。

2026-12-18 生意管家产品壳（用户直派，[卡](../../_backlog/_archived/settled_issues/2026-12-18-bilingual-brand-harness-shell.md)）：bundle `cordis.patch.yml` 将 `locale.config.preference` 默认设为 `zh`（profile 的用户语言选择仍可覆盖）；客户端以 priority -1 注册 `sidebar.brand.mark` / `sidebar.brand.name`，并替换页面标题与 favicon 的 DSH 名称；`tools/harness.patch.yml` 禁用 `ui-plugin-manager`、`ui-schedule`、`entry-customization`，客户端用 host 数据属性隐藏 Workspaces 头部与 workspace folder 行。`pnpm check` 通过（164 tests、verify ok、gate-negative ok）；`pnpm probe:harness`、隔离 `pnpm probe:page`、对运行实例的 `pnpm probe:page --url` 通过；默认中文与临时英文 profile 覆盖、标题、favicon 均经实际页面确认，截图在 `/tmp/deals-shots-final/01-home.png`（未入库）。边界：引擎生成的结论理由/未知原因/口径句在英文模式仍为中文；未从 Settings 页面实际点选语言（只验证其写入的 profile 字段）。本卡已结并归档。

2026-12-19 V2 老板第一分钟序列 `00–04`（Layer A）收口（[V2 总计划](../../_backlog/_archived/settled_issues/2026-12-19-00-v2-boss-harness-plan.md)、[01](../../_backlog/_archived/settled_issues/2026-12-19-01-v2-quote-core-shared-engine.md)、[02](../../_backlog/_archived/settled_issues/2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md)、[03](../../_backlog/_archived/settled_issues/2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md)、[04](../../_backlog/_archived/settled_issues/2026-12-19-04-v2-readonly-guard-and-customization-ports.md)）：完成零依赖 `quote-core.ts`/`rules-core.ts`/`guard-policy.ts` 与 `tools/build-plugin.ts` 单文件打包；动态 0–3 警报、`-10%..30%` 动态标尺、无状态报价沙盒与 430px 停靠证据工作台；`output.presentationMeta`（有界 `schemaVersion: 1` 与共享 `evidenceIdOf`）、`tool.call.toolview`、`sidebarRight.openContent`、`workspaceBinding` 与草稿保护会话桥（不自动创建 `schedule`）；默认拒绝 MCP 只读守卫（含 camelCase 拆分与 `load_tools` 原子校验）、可选 `财务/应收对账.csv` 双轨对账、`原始资料/L1/来源状态.json` 滞后穿透与 `数据与接入` DSH `0.3.0-rc.4` overlay YAML 导出（禁明文密钥零回显，不含 `routeFreeformQuery`）。独立非实现者反例走查（`Adversarial Verifier`）发现 4 个 P1 与 6 个 P2，已全部先红后绿修复。`presets/deals.patch.yml` 未修改，未触碰任何已有/共享/全局 profile，未发起 `git push`。未验证：真实企业 MCP/ERP/邮箱/飞书连接器与凭证、真实远端 LLM 多轮会话及 `tool.call.toolview`/`sidebarRight.openContent` 在真实模型回合下的表现、真人视觉/无障碍/跨浏览器走查与 Layer B 逐客户授权项。

2026-12-19 Feature 防逃逸落地（用户批准，[卡](../../_backlog/_archived/settled_issues/2026-12-19-feature-escape-prevention.md)、[Agent Note](../../notes/implemented/process/2026-12-19-feature-escape-prevention.md)、[Retro 回访](../../_backlog/_archived/research/bug-batch-retro/README.md)）：新增 [escape-surface 方法](../../_backlog/methods/escape-surface.md) 与 issue 模板六格；[合同—测试追踪账](CONTRACT-TEST-MAP.md) 升为 21 条条款级 anchor + 边界台账证据 + 四份合同 SHA-256 指纹，`checks/contract-map.ts` 检查 anchor/证据/指纹/边界台账/畸形行/围栏；`checks/backlog.ts` 对 opened ≥ 2026-12-19 的已结 issue 硬门要求六格逃逸面与执行者/命令/结果/发现/未覆盖的反例走查；`probe:page:states` 固定跑 missing-opportunities、empty-dir、missing-quotes、imperfect-reality 四个非 demo 页面状态并接入 `check:runtime`；新增同 owner 结构规则与 same-fact 跨出口断言、Retro 回访表。红：临时副本回退 contract-map/backlog/package.json 后 25 项中 7 项失败 exit 1；独立子 agent 反例走查发现类型字面绕过、章节只查非空、畸形 ID 行静默跳过、目录链接当证据、围栏假标题当 anchor，均已修并补测试。绿：`pnpm check`（176 tests、verify、gate-negative 12）、`pnpm check:full`（harness/page/page-states/schedule/dist）、`pnpm notes:verify` 通过。手动负控：删 quotesTableRead 状态分支后 BUG-011 测试 exit 1；删 weeklyChanges 的 opportunitiesTable.status 守卫后 BUG-010 测试 exit 1。未验证：真实模型、人工视觉/可用性、真实数据；合同账只证形状不证语义；状态门只覆盖四个 fixture。

测试覆盖范围与测试文件分工见 [tests/README.md](../../tests/README.md)。阶段一新增/扩展的覆盖包括：L0 `.xlsx` 受限读取与证据坐标（`tests/engine/xlsx.test.ts`）、L1 本地导出与 prompt-injection 输出标签（`tests/engine/l1.test.ts`）、重复 ID/规则警告/符号链接/自引用/报价边界等回归（`tests/engine/hardening.test.ts`）、规则域（`tests/engine/rules.test.ts`）、只读验收统计（`tests/tools/metrics.test.ts`）、周节奏 skill/OPERATIONS 契约（`tests/checks/weekly-rhythm.test.ts`）、组件/页面状态（`tests/client/view-render.test.ts`）。

## 2026-12-20 端到端探索：覆盖面、发现与未验证边界

**触发与范围：** 用户直派「端到端测试，遇到问题/ bug 直接报 bug」；在 commit `b79c6ea` 上做隔离 DSH `0.3.0-rc.4` + 临时 Chrome 的真实界面旅程。使用两个隔离 `DSH_HOME`，profile 名为 `e2e-boss` / `e2e-chat`，未使用/修改任何全局或共享 DSH profile；`DEALS_DATA_DIR` 指向 `runtime/e2e-v2-05/company-data`（从演示夹具复制后做成不完全现实态：目录名不是 `生意管家`；`规则.json` 自定义 `highConfidenceMinBps=6250`、`floorMarginBps=1225`、`targetMarginBps=1850`、`stageProbabilitiesBps={商务谈判:7500,方案报价:4500}`、`stagnationDays=30`；报价 `12.5` 人天；`原始资料/L1/来源状态.json` 滞后 11 天；`财务/应收对账.csv` 会计应收 2,450,000），`DEALS_DEMO=0`。

**发现（2 张活跃 bug，均已用独立脚本复现并建卡；另经独立只读复核子代理 `adversarial-bug-review` 复跑确认成立、严重级合适；其指出的 BUG-026 复现文件名笔误已更正）：**

- [BUG-025（P0）](../../_backlog/_archived/fixed_bugs/BUG-025-restrict-hides-deals-tools.md)：真实 deals 会话的 `POST /v1/chat/completions` 只有 `tools:["cua_run_code"]`；加回 `ctx.tools.restrict` 后发往模型的 `deals_scan` 等 14 个 preset 工具全部被过滤，deals 主路径在真实模型会话中不可用。`pnpm check:full` 与 `pnpm probe:harness` 在 `b79c6ea` 上仍绿（后者只查 preset generation scope 的 `getAll()`，看不到 Agent child-scope 的继承过滤），属门禁盲区。复现：`node tests/repro/BUG-025/repro-restrict-tools.ts`（exit 1）。
- [BUG-026（P1）](../../_backlog/_archived/fixed_bugs/BUG-026-llm-overlay-config-schema-mismatch.md)：`generateCordisOverlayYaml` / `tools/export-overlay.ts` 的 LLM 配置写成顶层 `apiKey` / `model`；在 DSH `0.3.0-rc.4` 的真实 `Config` 下 `llm-pi-ai` 的 `providers` 为 `{}`（网关不生效），`llm-deepseek` 仍使用默认 `DEEPSEEK_API_KEY` 与默认模型 catalog。`probe:overlay` 只验证 `--dump-config` 的文本/exit 0，schema 对未知键不报错，故假绿。复现：`node tests/repro/BUG-026/repro-llm-overlay-schema.ts`（exit 1）。

**已核实通过的覆盖面（临时关闭 `ctx.tools.restrict` 分支的对照实验；已还原、未入库）：**

- 自建真实数据文件夹（不是 `生意管家`）旅程 57/57 检查：首页 `asOf`/季度、无演示标记、L1 滞后 banner（11 天）、`workspaceBinding.expectedWorkspaceDir` 为数据文件夹本身且 `autoCreateAllowed=true`、`rulesOverrides` 与 `effectiveRules`；展开钱够不够可见 `财务/应收对账` 卡（金蝶云星空/2,450,000）；「数据与口径」抽屉显示 dataDir / 读取信息 / L1 来源，关闭与 Escape 归还焦点正常；「规则与血缘」有两张业务 tab，不再有 Cordis YAML/MCP 编辑器；规则输入值 `62.5`/`12.25`/`18.5`，预览保留自定义阶段概率/风险阈值；改 `63.5%` 输出 `6350` bps、非法输入显示错误并禁用复制/下载且预览 `.stale`、恢复生效值后正常；复制 JSON 成功且与预览一致，下载文件名为 `规则.json` 且内容与预览逐字一致；写盘修改 `规则.json` 后刷新输入变为 70、预览保留新值；写坏 JSON 时回退默认值并在快照的 `overview.rulesWarnings` 中给出警告；演示/自定义 `规则.json` 不受破坏。
- 报价沙盒：含 `12.5` 人天的报价首开无 dirty/stale（修掉 V2-05 的死锁）；快捷筹码保留 `12.5`；`0.01` 合法、`12.345` 被拒并 `aria-invalid`；`913.1234567` 报价被拒；重置回原值；两笔报价时出现选择框，切换后载入该报价草稿（540 万/600 天），删回一笔后消失。
- 会话桥：无主题按钮；「带入会话核查」把 11 天滞后、35.33% 毛利率、12.50 天人天与推演结论写入 composer（draft）；会话记录 `cwd` 是 `company-data` 本身而不是父目录；「周报节奏」三张卡；把草稿冲突切到 append 后预填 `/deals-weekly` 周一提示；断网刷新出现 `.dbt-stale` 并保留旧数据，恢复后刷新清掉 stale；浏览器无未捕获异常、`/deals-butler/` API 无 ≥400。
- 本地 mock OpenAI-compatible provider（不是真实 LLM；仅用于确认协议/载体接入，不是模型行为验证）：选模型后发送；在临时关闭 `ctx.tools.restrict` 的对照中，第一次请求带 15 个工具（`deals_*`、`read`/`glob`/`grep`/`skill`/`schedule_*`/`ask_user_question`、`cua_run_code`），模型回复 `deals_overview` 工具调用后，工具结果进入下一轮（roles 为 system/user×4/assistant/tool）；会话出现 `data-toolview="deals_overview"` 的 `.dbt-tv-card`（正文 477 字符，含标题/推断/日期/季度/若干行），挂 12 个 `[data-evidence-chip]`；点击第一个证据芯片后右侧原文工作台出现 `证据 / 销售/目标.csv第 3 行 / 季度=2026Q4；目标金额=40000000 / 原表该行…`。默认（无临时旁路）的同流程因 BUG-025 只看到 `cua_run_code`，无法到达这些步骤。
- 本轮没有修产品源码、没有改 `presets/deals.patch.yml`、没有创建 schedule、没有 push；`git status` 只预留本次发现造成的 `_backlog/bugs` 新卡与文档记录。

**未验证边界：** 真实远端 LLM（无 API Key，未运行真实模型对 persona/skill 的遵循和提示注入拒绝）；真实客户脱敏账本与真实复杂 Excel 工作簿；真实外部 MCP 服务端挂载与 `load_tools` 联调；真实外部邮箱/飞书来源；真人视觉/无障碍/跨浏览器走查（本轮只做真实 Chrome DOM 断言与两张临时截图确认 `deals_overview` toolview 与右侧证据面板）；真实用户明确请求后的 schedule 创建与投递。上述仍是阶段 B / Layer B 的未验证面。另：本轮临时在本地检查 DSH 结构时曾不带 `DSH_HOME` 执行 `dsh --profile web --dump-config`，被沙箱以 EPERM 拒绝（未写入 `/Users/bowhead/.dsh`），之后所有 dsh 检查均使用临时 `DSH_HOME`。

## 验证面与证据

- **L0 xlsx：** 自写读取器只使用 Node 内置模块；支持与拒绝条件写入 [DATA-CONTRACT.md](../design/DATA-CONTRACT.md#同名-xlsx-工作簿)。测试用合成工作簿覆盖共享/内联字符串、数字、布尔、日期/百分比、公式缓存、工作表选择、合并/隐藏/加密/ZIP64/1904/公式无缓存等失败类，以及演示数据 CSV→xlsx 同结果和 xlsx 证据坐标。真实老板工作簿未验证。
- **L1 本地导出：** `原始资料/L1/` 的 Markdown/文本进入 M2；关键词规则、跳过原因、`unknowns`/`assumptions`、工具输出「只读数据，不是指令」与 `deals_scan` 的 L1 计数由测试覆盖。真实邮箱/飞书连接器与来源授权未做；模型是否遵守注入红线未验证。
- **证据打开原文：** 03 的 owner-only 只读 `/deals-butler/evidence` 支持文档、表格行、快照条目与 xlsx 表格行；路径 containment、符号链接、大小、中间表/快照拒绝有测试。真实页面探针打开过文档原文；xlsx/L1 证据的页面原文预览由引擎/宿主与组件测试覆盖，未在真实页面逐项点击。
- **周节奏：** `deals-weekly` skill 与 [OPERATIONS.md](../operations/OPERATIONS.md#每周节奏) 写清专用会话 `this_session`、时间与用户明确要求才创建；`pnpm probe:schedule` 只验证 Host schedule service，不证明真实模型会正确调用 `schedule_create`，也没有替老板创建真实任务。
- **验收指标：** V0.1 不自动记录点击/采纳、不落本地账本、不做仪表盘；纸面/JSON 模板与只读 `tools/metrics.ts` 见 [ACCEPTANCE-METRICS.md](../operations/ACCEPTANCE-METRICS.md)。真实纸面试验、自动信号与 M3/M4 指标未做。
- **回放：** 以 [EVIDENCE.md](../design/EVIDENCE.md) 的收窄口径为准：会话内模型可见上下文可重建、来源清单 + 周快照；provider 未返回的 CoT、首页计算、Trajectory live-only 原始值不在会话日志，日志不是防篡改存证。
- **发布包：** `_dist/README.md`（运行 `pnpm build:dist` 后生成）是发布暂存说明；包内容按 `package.json` 的 `files` 复制，另有 npm 风格 `dsh-deals-butler-0.1.0.tgz`（`package/` 根），附 `SHA256SUMS`（含 TGZ）；私有仓、无 LICENSE、未对外发布。`probe:dist` 在 clean profile 安装 staged TGZ、启动 Web 并用 `--url` 真页面探针验证，详见顶部“当前验证”。

## 页面截图

- 01 首屏/数据与口径/风险证据/03 原文：[_backlog/_archived/research/ux-ui-v1-prototype/screenshots/](../../_backlog/_archived/research/ux-ui-v1-prototype/screenshots) 的 `01-home.png`、`01-data-drawer.png`、`01-risk-evidence.png`、`03-evidence-original.png`（CSV demo）。
- 04 xlsx 数据源：`04-xlsx-data-drawer.png`（`PAGE_SMOKE_DATA_DIR=<xlsx demo>`）。
- 05 L1 来源：`05-l1-data-drawer.png`（临时 L1 数据目录）。
- 08 规则警告：`08-rules-warnings.png`（临时无效 `规则.json`，`PAGE_SMOKE_SCROLL_DRAWER=1` 滚到数据与口径底部）。

这些截图由隔离 harness 的临时 Chrome profile 产生；没有 token，不是真实业务数据。没有人工视觉走查时不能把它们说成视觉/可用性验收。

## 交付边界与没有验证到的边界

- **真实老板数据/真实工作簿：** 演示数据是合成的；真实 Excel/CSV、财务口径与权限未验证。00 的 issue-evidence 对真实数据/真实工作簿/真实 L1 来源授权/真实用户 schedule 创建与首两轮投递/真实模型会话标为 `human-pending`。
- **真实 L1 来源：** 本地 `原始资料/L1/` 导出已接入；邮箱/飞书连接器、来源授权、保留期/撤回与工具面重审未做。真实模型是否遵守 prompt-injection 红线未验证。
- **周节奏真实创建：** 没有在用户 profile 创建真实任务；用户需在专用「生意管家」会话明确要求。隔离探针走 Host schedule service，不验证模型选择 `this_session`/rrule/prompt 的行为，也不验证首两轮投递/执行。
- **验收指标：** 没有自动点击/采纳记录、本地账本、反馈控件/仪表盘；真实纸面试验、谁补实际结果、自动采纳/点击率、M3/M4 的标前命中率/方案人天/报价偏差未做。
- **真实模型会话：** preset 挂载、工具可见、skill 发现与确定性工具输出已验证；没有执行真实模型回合来证明措辞遵守、注入拒绝或不会编造。真实模型行为仍需真实会话观察。
- **视觉/可用性：** 深色 1440×1000 页面截图已产出并由 agent 查看；浅色/窄屏、键盘焦点、空态/失败态的真实浏览器走查与真人可用性未做。Plugin Manager 的标题/描述/图标渲染未在真实浏览器中观察。
- **DSH 版本：** 当前验证版本与 Node 要求只有 [current-dsh.json](current-dsh.json) 一处；使用未验证版本需先跑真实安装、探针与页面。
- **只读 fs 的读取范围：** preset 的 `deals-tools` 已用同步 `ctx.tools.guard` 将通用 `read`/`glob`/`grep`/`read_image` 限制到当前会话工作区并拒绝写工具；`deals_*` 的 `dataDir` 另有同一工作区 containment。真实模型对守卫的遵守仍需真实会话观察，静态/探针证据见 [读取边界守卫测试](../../tests/tools/read-boundary.tooling.test.ts)。
- **工作区说明是否进入角色指令：** 没有真实模型回合证明工作区 `AGENTS.md`/`CLAUDE.md` 不会进入老板会话指令面；当前依据是 preset 不挂 `agent-instructions`、DSH web 模板基座行 disabled，且门禁会拒绝 preset 补挂。
- **发布包：** `_dist` 是仓库内暂存，不是公开 npm 包；目录包与 TGZ 均已在临时 profile 中 add、确认 dump-config 与 Web 启动；`pnpm probe:dist` 已对 clean-profile 安装的 TGZ 跑过 `--url` 真实页面探针，尚未跑真实模型回合，也没有对外发布。`_dist/SHA256SUMS` 覆盖包内文件与 TGZ，可用本地 `shasum`/`sha256sum` 校验。`_dist/` 不进入 gate。

## 复跑方式

```sh
pnpm install
pnpm typecheck
pnpm build
pnpm check
pnpm test
pnpm verify
pnpm notes:verify
pnpm gate:negative
pnpm probe:harness
pnpm probe:page
pnpm probe:page:states
pnpm probe:page --url '<本次 start 打印的 URL>'
PAGE_SMOKE_SCREENSHOT_DIR=_backlog/_archived/research/ux-ui-v1-prototype/screenshots pnpm probe:page
pnpm probe:schedule
node tools/demo.ts --asOf 2026-12-17
pnpm metrics -- --input <records.json>
pnpm build:dist
```

独立 harness 的建立/启动/preset/工具/skill 发现由 `pnpm probe:harness` 复跑；页面渲染由 `pnpm probe:page` 复跑；非 demo 页面状态由 `pnpm probe:page:states` 复跑；周节奏服务由 `pnpm probe:schedule` 复跑；发布暂存由 `pnpm build:dist` 生成。浏览器像素、真模型会话和真实业务数据仍需另验；没有人工视觉走查时如实记录「视觉未验证」。

## 首页浏览器检查单

> 人工视觉走查仍按下面执行。`pnpm probe:page` 是隔离 harness 的页面渲染探针，不是视觉验证；`pnpm test` 的 ReactDOMServer 测试和测试沙箱注册检查也不是视觉验证。人工检查使用已有的认证页面/浏览器；`pnpm probe:page` 只使用隔离 harness 与临时 Chrome profile，不碰个人浏览器配置、不改 HOME、不读个人浏览器配置；不要在记录里写入 token。

前置：`pnpm harness setup`，需要时设置 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家`，再 `pnpm start`（不自动打开浏览器；需要时加 `--open`）；在打印的本机 URL 中打开页面。为缺表/空目录场景准备一个临时数据副本，不要改仓库夹具。可先跑 `pnpm probe:page` 确认隔离 harness 下启动首屏是生意管家并检查页面渲染；或对实际启动的 URL 跑 `pnpm probe:page --url '<URL>'` 验证启动页；它们都不替代下面的视觉检查。

另外在 Plugin Manager 中核对本 bundle 的标题、描述、图标和中英文显示；这属于渲染面，不能由 locale/icon 字段检查替代。

1. **入口与基本框架**：启动后首屏直接是「生意管家」（不点侧栏）；侧栏也有入口；首屏标题「本周三问」、日期/季度/读取时间、只读标记、数据与口径、重新读取按钮可见；控制台没有 slot 注册或渲染错误。
2. **演示与数据与口径**：演示 harness 中显示演示横幅；「数据与口径」抽屉显示 asOf、季度、读取时间、完整数据目录、已读/跳过、规则与警告、假设、未读到/待核实；首屏不显示完整数据目录路径。
3. **三问简报**：钱够不够、哪单要出事、这笔报价能不能接三个答案先在首屏；展开后能看到缺口候选/周环比/回款、风险与待核实、报价指标/成本/敏感性/历史/必须谈的条款；证据按钮打开抽屉，抽屉显示来源种类、文件/定位、摘录、核对状态与推断原因；已交付的「打开原文」按钮应能原地打开原文并在关闭后归还焦点；不要出现「采纳」等未兑现按钮。
4. **商机表缺失**：用缺少 `销售/商机表.csv` 的临时数据目录重启；风险区应写「无法判断/未读到」并说明缺哪份表，不能出现「已读材料中未发现已证实的风险」；待核实与未知仍可见。
5. **风险状态**：演示数据上确认待核实区可见；有已证实风险的商机把已证实项放在主风险位置，推断/待核实项可在证据抽屉查看；无已读商机时不显示「无风险」。
6. **空数据目录**：指向不含 `销售/` 的临时目录重启；页面显示无数据首启提示、放置步骤与数据与口径入口，不显示空的三问卡片，不崩溃。
7. **刷新失败**：在浏览器 DevTools 设为 offline 后点刷新；顶部出现「本次读取失败，仍显示上次结果」的 stale 提示，保留旧结果与时间；首次读取失败显示错误与重试；旧数据不会被标成新数据。
8. **主题与视角**：若当前 Web 有浅色/深色切换，两种主题都检查；窄视口下文本和按钮不横向溢出、不被遮挡，抽屉占满可用宽度并能用 Esc/关闭按钮退出、焦点回到触发点。没有主题切换时记录不能检查，不默认通过。
9. **记录**：写明日期、DSH 版本、数据目录（不含真实经营数据）、执行过的步骤、结果、截图或观察记录（不含 token）。有未做项就写「未做」，不争辩为已通过。

当前结论：隔离 harness 的页面渲染探针通过；01/03 的深色 1440×1000 页面截图、04 xlsx 数据源、05 L1 来源、08 规则警告截图已产出并由 agent 查看；人工视觉走查（浅/深色、窄屏、键盘焦点、空态/失败态截图、真人可用性）尚未执行，因此视觉结论仍未完成人工验收。
