# issues/ · 还没结束的问题

一文件一张卡。先找已有问题；缺陷记在 [bugs](../bugs/README.md)。完整流程与关闭条件在 [backlog 入口](../README.md)；本区子树指令 = [门牌](../AGENTS.md)。

## 活跃清单

当前阶段以 [ROADMAP 当前阶段](../../docs/product/ROADMAP.md#当前阶段) 为唯一正本；每张卡是否有 `待落地` 状态看下面的卡片 frontmatter。索引表里的类型、状态和结论倾向由 `pnpm backlog:verify` 对照卡片检查。

执行顺序：**`两头 Schema、多角色回执闭环、双编辑行为测与零泄题 Eval 加固（Wave 1–4）` 与 `V9 跨页体验收口、单锚点导航、人机唯一编码与底层缺陷闭环` 均已结并归档（2026-12-26）**，此前 `V8 眼前生意盘与渐进深潜`、`V7.2 双模式联审会签与规程工作室`、`Multi-Role Workflow (Part A + B)`、`Phase 2`、`01 → 02`（Layer A）、会话融合序列 `00–04`、V2 序列 `00–05`、阶段一 `00/00a/01–08` 与两张 Feature 防逃逸卡均已结并归档，见 [_archived/settled_issues](../_archived/settled_issues/README.md)。Layer B（真实企业 OAuth 凭证、改 `presets/deals.patch.yml`、写入共享 profile、远端 `schedule`）保持为按户独立授权门。

| 卡 | 类型 | 状态 | 结论倾向 |
|---|---|---|---|
| [连接器 Layer B（Phase B2）：按户授权的真实企业连接试点与隔离 AI 代配实测](2026-12-21-connector-layer-b-live-wiring.md) | Feature | 等人拍板 | 未定 |

当前活跃 issue `1` 张（`待落地` 卡 `0` 张）。

## 最近归档

- [What & Eval 第四轮 A2-5：取消每卡强制「经验内化」，改回人工勾选 Retro](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-5-optional-retro.md) — 已结；删 step6/0 强制内化，改 human-gated Retro；1363/1363；双轴 PASS。

- [What & Eval 第四轮 A2-4：拆 agent-notes 的固定行号/空行排版锁](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-4-agent-notes-typography.md) — 已结；仅拆空行/行号锁，保 Status 语法/唯一与章节骨架；1362/1362；双轴 PASS。

- [What & Eval 第四轮 A2-3：拆 AGENTS 行/字节上限与 ROADMAP 待落地句式正则](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-3-agents-roadmap-locks.md) — 已结；删 70/80L+8KiB 上限与 ROADMAP 句式门，保留 required/路由/链接；gate 106；1361/1361；双轴 PASS。

- [What & Eval 第四轮 A2-2：verification-current sourceDigest 只哈希代码/配置/4 份契约，不再哈希散文](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-2-digest-prose-scope.md) — 已结；digest 仅 code/config/4 契约（+嵌套 AGENTS/README 排除）；prose 不 stale；1360/1360；双轴 PASS。

- [What & Eval 第四轮 A2-1：拆掉 contract-map 的 4 份合同 SHA-256 指纹锁](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-1-contract-map-fingerprints.md) — 已结；删 4 合同 SHA 指纹锁/--print-fingerprints，保留 anchor/证据/覆盖门；gate 109→108；1360/1360；双轴 PASS。

- [What & Eval 第四轮 A1-4：--record 写侧计数缺省不得默认 0](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-a1-4-record-cli-counters.md) — 已结；`requireSummaryInt` 收紧 record 3 计数 + diagnostic 7 字段；正控/非法值/record 不变/诊断覆盖；1360/1360；双轴 PASS。

- [What & Eval 第四轮 A1-3：清零 probes 的 120 处独立 waitFor 吞超时并扩 rule 12](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-a1-3-swallowed-waits.md) — 已结；120 standalone `.catch` 清零，rule 12 扩 waitFor*/withDeadline（无豁免），check:runtime/e2e 同基线，1358/1358，双轴 PASS。

- [What & Eval 第四轮 A1-2：gate-invariants 的 8 次 cold verify 子进程改同进程 runVerify](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-a1-2-gate-invariants-inprocess.md) — 已结；`runVerify(temp,{only})` 规则剪裁后单文件 42.93→6.03s，18/18；1357/1357；双轴 PASS。

- [What & Eval 第四轮 A1-1：verified 评测证据缺 timeout/error/input-required 计数时不能默认 0](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-a1-verified-counter-fail-open.md) — 已结；verified 三项计数改严格非负整数（缺省/字符串/负数/小数全红）；1357/1357；双轴通过。

- [What & Eval 第四轮 E3：让 S9 可证伪——读 res.text 并要求 completed 回执](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-e3-s9-falsifiable.md) — 已结；S9 读 `res.text` 要求同一 outcome 的 `状态 completed` + completed step 回执；missing-ctx.subagents 由绿→红；`pnpm test` 1354/1354；双轴 PASS。

- [What & Eval 第四轮 E2：把 home 的重复读表接到 loadWorkspaceLedger 单源](../_archived/settled_issues/2026-12-29-what-and-eval-round-4-e2-home-single-source.md) — 已结；一次 `loadWorkspaceLedger` 后 9 表全 1×、rules 7→1；`pnpm test` 1353/1353；双轴 PASS。

- [What & Eval 第三轮：给 1,340 个全绿测试补上边界牙齿](../_archived/settled_issues/2026-12-28-what-and-eval-round-3-test-teeth.md) — 已结；20 个语义变异抽检 quote-core 只杀死 6 个 → 补 10 个真边界公开 seam 行为测，新增 `checks/test-teeth.ts` + `pnpm test:teeth`（10 个固定 canary 变异全杀，约 7.8s）；`pnpm test` 1349/1349、双轴 PASS。

- [What & Eval 第二轮第一刀：gate-negative 收窄 mustSpawn 的规则面，把 109 变异压进 60 秒](../_archived/settled_issues/2026-12-28-what-and-eval-round-2-e1-gate-negative-speed.md) — 已结；`checks/verify.ts` 新增 fail-closed `--only`，`gate-negative` 13 条 mustSpawn 子进程只传所需规则；109 变异 86.3s→50.3s（同命令 pnpm），`pnpm check:full` exit 0；双轴 PASS。

- [What & Eval 工程重置 Wave 5：Runtime AI Eval v2（修步数/存档/能力切片/双档/裁判）](../_archived/settled_issues/2026-12-28-05-what-and-eval-wave-5-runtime-ai-eval-v2.md) — 已结；`N1/N2` 分离发现步/业务步/死循环（18/18 自检过）、共享脱敏 `redactSecrets`/`hasResidualSecret`（去 `/g` 根治 fail-open）、四态证据取消 14 天机械改日期并保留 `triggerDigest` 与 Release `12+ pass^3` 硬门槛、失败回流 CLI、18 场景 5 条能力切片覆盖 `deals_audit_workflow(mode="live")` 与全部 7 形态、多轮 `turns[]` Seam、真跨厂商互换盲评 `compare-cli.ts --live`（`redirect: 'error'`、缺凭据退码 `2`）、Tier 3 五维老板品味量表与共享 profile `cua_run_code` 防护测试；双轴终审（Standards `89c057ec` ∥ Spec `0e7d176b`）均 `PASS`，支撑研究题整目录归档，详见 [架构 Note](../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)

- [What & Eval 工程重置 Wave 4：深模块试点 `ledger/`、结构化消息码消解 117 处中文正则与会话单源 Store](../_archived/settled_issues/2026-12-28-04-what-and-eval-wave-4-ledger-i18n-and-session-store.md) — 已结；Pilot 3 `src/engine/ledger/`（3 入口无环 DAG + 7 个 `lib/*.ts`，保留 `BUG-523` 口径 B、不动点 `relatedEntityIds`、V0.2 `EvidenceLocator` fail-closed）、`src/engine/i18n-codes.ts` 清零全部 14+1 个非 locale 客户端文件的 175 处中文反译 + Rule 8 `no-client-chinese-reverse-translator` + EN 篡改证明测、`src/client/session-store/` 按 `(sessionId, snapshotVersion, scope)` 隔离并彻底删除全局 `focusAnchorId`/`focusAnchorOwner`（`cockpit-dock.ts` 5 处透传 `sessionId`）；双轴终审（Standards `bb6b4720` ∥ Spec `3191fcc9`）均 `PASS`，详见 [架构 Note](../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)

- [What & Eval 工程重置 Wave 3：深模块试点 `src/engine/policy/` 与 `src/engine/workflow/`](../_archived/settled_issues/2026-12-28-03-what-and-eval-wave-3-policy-and-workflow-deep-modules.md) — 已结；Pilot 1 `src/engine/policy/`（6 个 `lib/` 文件 192–591L + `index/loader/store` 3 入口，全仓清零 `respectInputThresholds` 双标志协议，`tooling.ts`/`host/index.ts`/`quote.ts`/`archetype-hub-view.ts` 统一消费 `EffectivePolicy` / `mutateCompanyOverlay`）、Pilot 2 `src/engine/workflow/` + `deal-clause-text.ts`（13 个 `lib/` 文件 106–543L + `contract/index/runner` 3 入口，`SubagentRunnerPort` 双 adapter、单轨 preflight 与 `abortPromise` 竞速）、删除 5 个旧扁平文件并登记 `ARCHIVED_MOVED_PATHS`、`module-boundaries.ts` Rule 4 扩展 5 浏览器安全根传递检查、`gate-negative.ts` 新增 `workflow/lib/gates.ts` 变异；双轴复审（Standards `81297f7f` ∥ Spec `5b015680`）均 `PASS`（0 P0/0 P1），经验已内化，详见 [架构 Note](../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)

- [What & Eval 工程重置 Wave 2：拆日历炸弹、清零非包 any、统一 Chrome CDP 与精简 methods](../_archived/settled_issues/2026-12-28-02-what-and-eval-wave-2-cliffs-probes-and-methods.md) — 已结；清零非包 356 处显式 `any` 并删除棘轮 JSON（14/14 规则零容忍）、清空 `LEGACY_*` 白名单并收编 53 份测试（23 无类型 + 22 批名 + 8 前缀绕过）配 `CONSOLIDATED_GUARD_REDIRECTS` fail-closed 重定向、拆 `E2E-ASSET-MAP.md` 精确行数锁、统一 `probes/shared/cdp-driver.ts` + `cloneReusableProfile()` 并去重 `check:runtime`（`empty-dir` 3→2、`shared` 2→1，`check:runtime` `2m08.92s` + `probe:dist` `1m22.21s`，较基线 `4m32s` 省 `~61s`）、`test-architecture.ts` 预筛与不动点闭包、`_backlog/methods/` `14→7` 份；Wave 1–2 经验已内化至 `CODING_STANDARDS.md`/子树 `AGENTS.md`/`deals-issue-landing`，双轴审查 P1/P2 全修，详见 [架构 Note](../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)

- [What & Eval 工程重置 Wave 1：门禁减负提速、深模块入口锁、双轴审查与控制面消冲突](../_archived/settled_issues/2026-12-28-01-what-and-eval-wave-1-gates-speed-and-review-spine.md) — 已结；`verification-current.ts` 跳过 `_backlog/research/` 非 `.ts` 文件、`backlog.ts` 二次熔断支持 `L1|L2`、`module-boundaries.ts` 升至 10 条 AST 规则（含 Rules 8–10 深模块入口与 `lib/` ≤800 行锁 + `realpathSync`）、`checks/verify.ts` 导出 `runVerify` 供 `gate-negative.ts` 进程内提速（105 变异 `115.0s`）、落地 `CODING_STANDARDS.md` 并消解控制面冲突；Fresh-Context `Spec ∥ Standards` 双轴审查 10 项发现全修，详见 [架构 Note](../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)

- [客户端契约底座、基础交互修复、L2 静态/真 DSH 门禁与浏览器物理不变量引擎](../_archived/settled_issues/2026-12-28-client-interaction-scroll-and-e2e-fundamentals.md) — 已结；L1 `dsh-bridge.ts`/`interaction-primitives.ts`/统一 `body` 主题层与 `body[data-ds-dark-theme]` + `useSyncExternalStore`、L2 `checks/rules/client-contracts.ts`（7 规则 + 8 变异）与 AST 版 `dsh-contract-smoke.ts`（240 `--dsw-*`/138 `SlotMap`/6 `ISidebarRight`）、L3 第 5 支柱 `interaction-invariants.ts`（7 物理不变量 × 9 类表面含 5 右栏子表面 × 4 视口 × 真亮暗双主题，纳入 `pnpm check:runtime`），揪出并修 7 个真运行态缺陷（含 `replaceGuideTab` React #321），二轮独立只读审查 `PASS (0 P0 / 0 P1 / 0 P2)`，零改 `presets/deals.patch.yml`，详见 [架构 Note](../../notes/implemented/architecture/2026-12-28-client-contract-primitives-and-browser-invariants.md)

- [对外发布级根部 README、品牌叙事升级与视觉门面重塑](../_archived/settled_issues/2026-12-28-public-readme-and-brand-showcase.md) — 已结；纯中文 9 段根部 `README.md`（风格 A 为骨 + C 为魂 + B 补防坑）、蓝青账本母题明暗双态 Hero SVG（`5.2 KiB`）与 5 张合成演示 `1440×900` 实拍图（`161–212 KiB`，批准并登记顶层 `assets/`）、补齐仓根 MIT `LICENSE` 并同步两包清单/`package-manifest.contract.test.ts`/`AGENTS.md`/包内 README/`locale/{zh,en}.json` 简介/`dist-readme.template`（保留 `@local/` 与 `private: true`，零改 `presets/deals.patch.yml`），见 [process Note](../../notes/implemented/process/2026-12-28-public-readme-assets-and-mit-license.md)

- [三面散文卫生、评测尺子修复与“先证有效再动手”治理落地](../_archived/settled_issues/2026-12-27-three-plane-prose-and-agent-control-hygiene.md) — 已结；S1–S5 与决策项 A 全量落地（修复 `behavior-eval` 6 项 P0/P1 尺子缺陷、触发面精确收窄、非劣效消融与模型可见串 `assertNoExamWords`；DSH `0.3.0-rc.4` 原生 `deployment:persona-prefix` 子角色隔离零泄漏；`deals.patch.yml` 2 行协调；11 块坏 JSDoc + Rule #12 零容忍 + `gate-negative` 正则变异 + `E2E-ASSET-MAP` 真校验；归档 `bug-sweep-2026-12-27`、清洗 `triggers.md`、清零 `notes/implemented/` 21 处旧路径 + 2 条零误报 L2 守卫；消解 `ARCHITECTURE.md`/`OPERATIONS.md` 矛盾并刷新指纹；落首篇 `notes/rejected/process/` 负知识与 EVOI 分级边界；独立只读审查 1 P1 + 5 P2 + 2 细节全修），见 [负知识 Note](../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)

- [两头 Schema、多角色回执闭环、双编辑行为测与零泄题 Eval 加固（Wave 1–4）](../_archived/settled_issues/2026-12-26-shape-data-and-evals-hardening.md) — 已结；Wave 1 左头真漏洞修复（`l1.ts` 原型污染封口+AST 门禁、`snapshot.ts` 原子发布与 `format===1`、畸形 `数据源映射.json` 透传、`isDealCanvasMeta`/`isValidQuoteAdjuster` 真解析）与右头冷启动/去跳过/5 项 `gate-negative` 变异补齐、Wave 2 全 6 条 v2 副角色回执接入+`evidence-verified` 重试剥离+单步超时/3+ 波次传递止停+6 流程 CLI 夹具、Wave 3 迁删 `tests/helpers/hunt2/`（53 文件）+`wave*`/`phase*` 批次命名封禁+`explain-the-number` 基准+零考场词 10 场景 `behavior-eval` 与 `meta.triggerDigest` 双向绑定、Wave 4 持久化 `schemaVersion: 1`+4 处可辨识联合与 `RawDealAnalyzeInput` 分离+`schema-boundary.ts` 去货架全接线+`any` 棘轮压降至 `1,042`+Skill/流程去 `How`（严格零改 `presets/deals.patch.yml`）；独立只读对抗审查首轮 `1 P0 / 4 P1 / 5 P2` 全修、二轮 `PASS`，详见 [架构 Note](../../notes/implemented/architecture/2026-12-26-shape-data-and-evals-hardening.md)

- [V9 跨页体验收口、单锚点导航、人机唯一编码与底层缺陷闭环](../_archived/settled_issues/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) — 已结；Wave A 引擎 5 项隐性缺陷清零与零影子 `resolveArchetypeIdAlias`（`01`/`01-fixed-delivery`/`fixed-delivery` 与 26 条条款编码全链路同源）、Wave B 单层抽屉内钻原文（零双抽屉硬叠）与浅色一体「资料与规程」（Tab 1 本机主卡、Tab 2 中文精确守恒、Tab 3 百分数 `%` 输入与旧 `规则.json` 收折、Tab 4 干净空态 + opt-in 演练）、Wave C 左栏单锚点全局导航（首页 3 层视觉焦点 + 390px 移动底栏）、`决策研判` 真 BigInt 利润拆解桥/三条达线谈判路径并自动收起右栏防重影、右栏直达 `本单台账 | 业务资料 (N)`（零新增静态 slot 守住 `33`、零暴露 `AGENTS.md`、零改 `presets/deals.patch.yml`）；独立只读对抗审查首轮 `1 P0 / 4 P1 / 4 P2 / 3 Nit` 全部先红后绿修复、二轮复审 `PASS`，14 张隔离实机截图目视复核，详见 [V9 架构 Note](../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)

- [V8 眼前生意盘与渐进深潜：去周报节拍、补齐全盘资金底座、无损桥接 V6.1/V7.2 专业流程](../_archived/settled_issues/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) — 已结；Host 派生跨季 `snapshot.dealBoard`（纯 BigInt/整数分、未排期 `¥840万`、历史 `actualMarginBps`、L1 `contractId` 合同级证据与 `health.ts` 对齐）、L0 眼前生意盘（清单/四列看板、`V8_L0_BANNED_JARGON` 零黑话、钱包与单卡精确对齐 `¥3300万`）、L1 简明账与 L2/L3 无损直通 V6.1/V7.2（静态 slot `33`、零改 `presets/deals.patch.yml`）及 Day 0 零表冷启动；独立对抗审查 `1 P0 / 5 P1 / 6 P2` 全部先红后绿修复，5 张真机截图复核，详见 [V8.2 架构 Note](../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md)

- [V7.2 双模式联审会签与规程工作室：前台纯净跑单 ⇄ 后台独立规程工作室](../_archived/settled_issues/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md) — 已结；全 6 类生意 v2 多角色流水线齐平与真实翻锁、`workflow-audit-core.ts` 与 `dealsAudit` 会话投影、前台纯净会签单 × `deals-session-desk` 合一、后台独立深色顶栏工作室（静态 slot `33`、可点检视、`05` MOQ 扫盘、老板一键保存/撤销/恢复）、owner-only 同源防 CSRF 保存路由（AI 零写权限，零改 `presets/deals.patch.yml`）；独立对抗审查 `0 P0 / 7 P1 / 8 P2 / 6 Nit` 全修，详见 [V7.2 架构 Note](../../notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md) 与 [老板专属保存 Note](../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)

- [显性多角色协作 Workflow 与确定性 Gate（统一 Part A + Part B）：v2 契约、DSH 原生 `ctx.subagents` 运行器、分角色守卫与双视角投影](../_archived/settled_issues/2026-12-24-explicit-multi-role-workflows-part-a.md) — 已结；Host 平面直连 `ctx.subagents`（零改 `presets/deals.patch.yml`）、局部性优先 `roles/*.md` + `_shared/roles/` 起手模板、双层锁 Gate 与 4 个闭集 `hostOperators`、`deals_audit_workflow`（静态 slot `33`）、4 命令 CLI（`wf:check`/`explain`/`dry-run`/`scaffold`）、伴生模板 v2 示例；独立对抗审查 2 P0 / 4 P1 / 6 P2 全修，详见 [Agent Note](../../notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md)

- [6+1 类生意显性化 Phase 2：DSH 原生扩展服务、`/deal` 命令弹窗、点选确认卡与 L4 实证](../_archived/settled_issues/2026-12-24-archetype-phase-2-dsh-native-extension.md) — 已结；Host `ctx.provide('dealsArchetypes')` + 零依赖伴生模板 `packages/dsh-deals-companion-template/`（`assertValidEvaluationResult()` 注册/运行期双校验 + `registryDigest` 无假漂移）、`deals` 作用域 `/deal` 零 LLM 命令 + 客户端 `commandUi.decorate`（检查 `RemoteResult` 且不提前 `dismiss`）、零 `zod` `deals_review_action` 确认卡（无 `writes: true`）、L4 对比脚手架与 5 分钟真人走查清单（零改 `presets/deals.patch.yml`；独立对抗审计 0 P0 / 5 P1 / 8 P2 全修），详见 [Agent Note](../../notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md)

- [单一内核蓝图叠加与全出口同口径收口（零假阈值与 8 KiB 原子降级）](../_archived/settled_issues/2026-12-24-single-owner-blueprint-overlay-across-exits.md) — 已结；`evaluateDealEconomics`/`quote-core.ts` 原生消费可选叠加层并删第二套 verdict switch、原子 8 KiB `blueprintOverlay`、打通画布/回放/`composite`/`deals_quote`/首页晨报/`QuoteSandboxPanel`/成本条与 `01-fixed-delivery` 来源、接通 4 条警戒线并移除死阈值 `defaultFundingDays`、对齐 7 处 `experience.json`（零改 `presets/deals.patch.yml`；独立对抗审计 0 P0 / 5 P1 / 4 P2 全部先红后绿修复），详见 [Agent Note](../../notes/implemented/architecture/2026-12-24-single-owner-blueprint-overlay-across-exits.md)

- [6 类生意显性化 Phase 1：文件系统知识地图、闭集定制内核、动态 Skill 与配置工作台](../_archived/settled_issues/2026-12-23-explicit-archetype-blueprints-phase-1.md) — 已结；随包 `archetypes/`（7 目录 + `MAP.md` + schema + 零漂移样例）、薄执行核 `declarative-eval.ts`/`blueprint-loader.ts` + `ledgerSignature`、只读 `deals_archetypes` + 可选阈值注入、`ArchetypeSkillProvider`（`opaque` 内联 ≤ 6 KiB、仅落 `deals` 私有层）、Host `snapshot.archetypes` 投影与 `deals-config-hub` Tab 3 双视角工作台，零改 `presets/deals.patch.yml`；独立只读对抗审计检出 0 P0 / 6 P1 / 3 组 P2 全部先红后绿修复，详见 [Agent Note](../../notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md)

- [防逃逸 4.0：TS-AST 门禁底座、L1 病灶重切、极值驱动与 L4 盲测底座](../_archived/settled_issues/2026-12-23-stop-recurring-bugs-v4.md) — 已结；单卡四波次（Wave 1 TS-AST 门禁 + `code-invariants` 6 规则棘轮 + 二次熔断 + `RULE-ENFORCER-MAP.md`；Wave 2 `schema-boundary.ts` + 4 类债务清零 + 白名单翻转 + `finalizeDealEvaluation()` + `SnapshotLoadState` + 两级 `Map` 证据缓存；Wave 3 极端对抗 PBT + 跨出口 oracle + 真 DSH Schema + 只读 `harness:doctor` + `FEATURE-MAP.md` + cleanup 存活断言 + 工具链防假绿；Wave 4 opt-in `probe:l4` 真 DSH v4 日志解析 + 零考场词 6+2 场景 + Tier 2 盲评协议原语）；四波独立破壁审查共拦截修复 54 项问题，详见 [Agent Note](../../notes/implemented/process/2026-12-23-stop-recurring-bugs-v4.md)

- [连接器 Layer B · Phase B1.5：无外部 OAuth 门槛的端到端运行态闭环](../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-5-e2e-wiring.md) — 已结；`engine/remote-cache.ts` 安全只读消费 `缓存/L0/` 与 `缓存/L1/`（逐段无符号链接 + `O_NOFOLLOW` + BigInt 安全整数跨源冲突）、`/deals-butler/evidence` 返回 `provenanceHeader` 与 32 KiB 截断、配置中心全线接活 DSH `0.3.0-rc.4` `saveServer`/`setServerEnabled`/`removeServer`/`probe`/`connectorAccounts`（3 参数 arity + `display.phase` + 零静默假存）与本地只读 Mock MCP 实机探针 `pnpm probe:connector`（两轮对抗终审 `PASS (0 P0 / 0 P1 / 0 P2)`）
- [V6.1：全幅「资料与配置中心」主面板、左下角图标直达与设置弹窗瘦身](../_archived/settled_issues/2026-12-21-v6-1-fullwidth-workspace-config-hub.md) — 已结；独立壳动态 `main` 主面板 `deals-config-hub`（4 Tab：常用资料接入 / 已读账本与来源 / 业务规则口径 / 高级与 AI 代配）、左下角 `deals-ledger-dock` 图标一步直达（宽/60px 窄轨）与瘦身 `settings.section`（原生 `props.close()` 跳转零双层弹窗），补全暗黑 `--dbt-*` 作用域重绑定与 1440px/390px 零溢出（三轮对抗终审 `PASS (0 P0 / 0 P1 / 0 P2)`）
- [连接器 Layer B · Phase B1：混合账本引擎接线与 DSH 远端 RPC 接入](../_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md) — 已结；`engine/data.ts` 消费 `数据源映射.json`（CSV + `.xlsx` + 10,000× 单位守卫 + 保留已有标准列）、`scan.ts`/`health.ts` 接入 `aliases`/`l1Caps`、`ledger-signature.ts` 纳入映射与守卫策略指纹、客户端经 Cordis 严格 `ctx.inject(['remote.*'])` 接入真实 `pluginManager`/`connectors.watchServers`/`mcpManager.probe` 与 `snapshot.hybridSources`（Phase B2 保留按户独立授权门）
- [V6.1：自适应单型经济引擎、`deals_analyze_deal` 与双语决策画布](../_archived/settled_issues/2026-12-21-v6-adaptive-deal-economics-and-canvas.md) — 已结；6 类封闭正交纯 BigInt 经济核（`#1` 直连 `quote-core.ts`、`#2–#5` 补全税负/现金流/不变 MOQ、`#6 composite` 递归实算与防跨包跳变、`#6 general-fallback` 反自欺）、只读工具 `deals_analyze_deal`（`schemaVersion: 2` ≤ 8 KB）、`dealsCanvas` 投影（`summary: false`）、32 静态官方 slot + standalone `uiConversation.views.register` 原生跨视图聚焦、双语 6 积木画布与 EN 零中文/零黑话门禁（三轮对抗终审 `PASS (0 P0 / 0 P1 / 0 P2)`）

- [02：连接器只读接入、混合账本引擎与双视角配置舱（含 AI 代配顾问）](../_archived/settled_issues/2026-12-21-02-connector-intake-hybrid-ledger-and-config-bay.md) — 已结（Layer A）；加固只读防火墙与默认 `dsh-mcp-client`（`maxInstructionBytes: 1`）、混合账本映射/别名/冲突仲裁/SWR/L1 封顶、31 个官方 slot（根 `shell.overlay`）、Layer 2/3 双视角与 21 项老板层零黑话门禁；三轮对抗审计终审 `PASS (0 P0 / 0 P1 / 0 P2)`，Layer B 独立授权门不变
- [01：专属外壳去噪、四区协同老板指挥舱与连接器预留接缝](../_archived/settled_issues/2026-12-21-01-executive-shell-cockpit-and-connector-seams.md) — 已结；独立壳除终端与默认只读锁、30 个官方 slot 与 4 项可选原生服务、Seam #1–#5 接缝就绪；独立非实现者三轮复核终审 `PASS (0 P0 / 0 P1 / 0 P2)`，6 项门禁/探针全通过

- [会话融合总计划：新会话自然融合与活议题会话管理](../_archived/settled_issues/2026-12-20-00-session-fusion-plan.md) — 已结；`01–04` 全部落地归档，独立反例走查 5 P1 + 7 P2 修复并经 `pnpm check:full` 验证
- [会话融合-01：专属壳默认 deals 预设、撤除侧栏 CSS 遮蔽与全文检索恢复](../_archived/settled_issues/2026-12-20-01-session-shell-defaults-and-search.md) — 已结；`tools/harness.patch.yml` 默认 `deals` + 禁用 5 内置预设 + `openAt: first-search` + `standaloneShell: true`，撤除 `SHELL_CSS` 遮蔽并隔离共享 profile
- [会话融合-02：新会话活议题发起台、粘贴即识别与待发便签（Draft Tray）](../_archived/settled_issues/2026-12-20-02-intent-launcher-and-paste-to-anchor.md) — 已结；原生 Hero 发起台、Paste-to-Anchor BigInt 即时试算、`Draft Tray` 与对象前置标题（保留 `/deals-weekly` 行首）
- [会话融合-03：对象级智能续聊路由、首页↔会话双向回链与底表漂移灯](../_archived/settled_issues/2026-12-20-03-smart-router-bidirectional-links-and-drift.md) — 已结；零依赖 `dealsMatter` 投影、`ledgerSignature`、`SmartRouterModal`、顶栏回首页锚点、`本单账本` 与非破坏性 Drift Banner / `compareRows`
- [会话融合-04：侧栏活水代谢增强（Phase 1 槽位增强 / Phase 2 按事聚合卷宗）](../_archived/settled_issues/2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) — 已结；Route C 一期 4 个官方非交互槽位、跨出口计数一致性、结案只提示不自动归档与 44 会话规模回归
- [Feature 防逃逸 II：第一轮 67-bug Retro 的测试资产、门禁与流程](../_archived/settled_issues/2026-12-20-feature-retro-prevention-round-one.md) — 已结；真实 DSH 边界探针（真实 deals agent 工具面 + overlay Config schema）、跨出口投影 oracle、属性/差分边界套件、gate-negative 4 类 mutation、客户端状态机测试协议与流程回填
- [V2-05：七项残余缺口收口与真实运行态加固](../_archived/settled_issues/2026-12-19-05-v2-seven-gaps-hardening.md) — 已结；小数人天与 48h 临期警报、单源 `data-dir.ts` 防父目录/符号链接越界、`ctx.tools.restrict` + 热读 `ctx.tools.guard` 双层防线、增量 `规则.json` 导出、`ctx.inject(['sidebarRightTabs'])` 响应式注册、宿主主题跟随与双语零漏网、管理员 CLI `tools/export-overlay.ts`；独立反例走查 2 P0 + 5 P1 + 5 P2 全修

- [V2 总计划：老板的第一分钟（DSH 原生定制化 Harness）](../_archived/settled_issues/2026-12-19-00-v2-boss-harness-plan.md) — 已结；`01–04` 全部落地归档（Layer B 真实外接/改 preset/真实 `schedule` 保留独立授权门）
- [V2-04：外部工具默认拒绝只读守卫、定制口子与不完美现实态](../_archived/settled_issues/2026-12-19-04-v2-readonly-guard-and-customization-ports.md) — 已结；Layer A 默认拒绝守卫（含 camelCase/`load_tools`）、`财务/应收对账.csv` 双轨对账、`来源状态.json` 滞后穿透与 DSH overlay YAML 导出
- [V2-03：会话上下文桥、结构化工具账本卡与右侧原文工作台](../_archived/settled_issues/2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md) — 已结；`presentationMeta`、`tool.call.toolview`、`sidebarRight.openContent`、`workspaceBinding` 与草稿保护会话桥
- [V2-02：老板第一分钟晨报与防自欺报价沙盒面板](../_archived/settled_issues/2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) — 已结；跨表警报卡、`-10%..30%` 动态标尺、防自欺报价沙盒、430px 停靠证据工作台与冷启动空态
- [V2-01：报价内核单源（共享零依赖 quote-core.ts）](../_archived/settled_issues/2026-12-19-01-v2-quote-core-shared-engine.md) — 已结；零依赖 `quote-core.ts`/`rules-core.ts` 与 `tools/build-plugin.ts` 单文件打包
- [Feature 防逃逸：把 24-bug Retro 变成测试资产、门禁与流程](../_archived/settled_issues/2026-12-19-feature-escape-prevention.md) — 已结；条款级合同—测试账 + 合同指纹、issue 逃逸面/反例走查硬门、非 demo 页面状态门、单 owner 与 Retro 回访
- [生意管家产品壳：默认中文、双语界面、品牌与侧栏清理](../_archived/settled_issues/2026-12-18-bilingual-brand-harness-shell.md) — 已结；默认中文、品牌与侧栏清理、固定 UI 文案双语；英文引擎正文为已明示的未决边界
- [阶段一计划：从框架到第一次可用的三问](../_archived/settled_issues/2026-12-17-00-v01-stage-one-plan.md) — 已结；阶段一 00a/01–08 全部归档；真实数据/授权/真实用户 schedule 创建等列为未验证
- [验收指标的记录与统计载体](../_archived/settled_issues/2026-12-17-07-acceptance-metrics.md) — 已结；V0.1 纸面/JSON 模板与只读统计工具，不自动记录/不落本地账本/不做 UI；真实试验与自动信号后置
- [每周三次主动开口的落地方式](../_archived/settled_issues/2026-12-17-06-weekly-rhythm.md) — 已结；专用会话 `this_session`、周一/周三 08:30、周五 16:30 的创建流程写入 skill/OPERATIONS，隔离 schedule 探针验证后删除；未替老板创建真实任务
- [引擎、证据与回放的加固](../_archived/settled_issues/2026-12-17-08-engine-evidence-hardening.md) — 已结；评审缺口负向回归、overview/quote 规则警告、重复 ID 去重提示、回放事实复核
- [L1：邮箱、飞书与会议纪要的只读采证边界](../_archived/settled_issues/2026-12-17-05-l1-evidence-intake.md) — 已结；`原始资料/L1/` 本地只读导出进入 M2，关键词派生、来源类型与跳过原因；远程连接器后置
- [L0：直接读取老板现有的 Excel 工作簿](../_archived/settled_issues/2026-12-17-04-l0-xlsx-direct-read.md) — 已结；同名 `.xlsx` 受限直读，xlsx 优先/CSV 兼容，证据带 sheet/row/columns
- [证据从面板点开真实原文](../_archived/settled_issues/2026-12-17-03-evidence-open-original.md) — 已结；证据抽屉原地打开文档/表格行/快照条目，owner-only 只读 `/deals-butler/evidence`
- [首页三问与生意管家会话的数据源绑定](../_archived/settled_issues/2026-12-17-02-home-workspace-binding.md) — 已结；`DEALS_DATA_DIR` 统一首页与会话工具，无 UI 变化
- [第一版 UX 实现：把本周三问落进 DSH 面板](../_archived/settled_issues/2026-12-17-01-first-version-ux.md) — 已结；真实 DSH 面板与证据/数据抽屉见 [设计演进](../_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)
- [规则阈值与财务口径的校准](../_archived/settled_issues/2026-12-17-00a-rule-threshold-calibration.md) — 已结；V0.1 沿用默认规则作为显式假设，业务校准按 trigger 延后
- [研发 backlog 工作流落地](../_archived/settled_issues/2026-12-17-backlog-workflow-adoption.md) — 已结；持久决定载体改为 DSH 原生 Agent Notes
- [生意管家 V0.1 框架初始交付](../_archived/settled_issues/2026-12-17-v01-framework-initial-delivery.md) — 已结；验证边界见 [验证记录](../../docs/verification/VERIFICATION.md)
- [第一版 UX/UI 原型与界面方向](../_archived/settled_issues/2026-12-17-ux-ui-v1-prototype.md) — 已结；设计回顾留在 research，执行见 01
- [后续内容迭代：框架交付评审遗留](../_archived/settled_issues/2026-12-17-post-framework-review-iteration.md) — 已结；拆分并入 01 与 08

## 写一张卡

文件名为 `YYYY-MM-DD-<slug>.md`。有序序列的活跃卡在日期后编号（如当前 V2 序列 `00` 总计划 + `01–04` 执行卡，历史阶段一为 `00/00a/01–08`）；序号与依赖顺序以对应总计划卡为准。设计/汇总输入并入研究或已有执行卡后归档，不留在活跃区。开头先让下一位读者知道：解决什么、现在什么情况、还缺什么、下一步是什么。讨论中的事实、假设和建议分别写清。

`Feature` 表示可观察行为会变，`Task` 表示要交出代码、文档、配置或结论；还分不清就写 `未定`。新卡参考骨架：

```markdown
---
status: 推敲中
opened: YYYY-MM-DD
---

# <标题>

> 立卡：YYYY-MM-DD ｜ 状态：推敲中 ｜ 类型：未定 ｜ 结论倾向：未定 ｜ 可关闭：否

**问题与期望结果：** 什么情况引出问题，用户应得到什么，怎么算完成。
**当前情况：** 已经确定什么。
**未决问题：** 还缺什么事实或选择。
**下一步：** 谁来做什么，或等待什么具体条件。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 相关 Agent Note、`docs/GLOSSARY.md` 或所属文档的核对结果

## 方案与取舍

## 逃逸面清单

（Feature / 行为改动开工前按 [逃逸面清单](../methods/escape-surface.md) 填；纯文档/形状卡写「不适用 — 理由」。）

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | |
| 状态 | |
| 边界 | |
| 多出口 | |
| 信任边界 | |
| 漂移 | |

## 真实面

（opened ≥ 2026-12-25 必填：真实 DSH 挂载/工具可见/配置 schema 与真实页面由哪条 probe 覆盖；未验证的写原因。）

## 验收标准

## 落地记录

（开工时写开始日期、范围与预期触及面；实现后写变更、逐条验收结果、验证命令、审查与未验证边界；收口时补 `json issue-evidence` 和 `审查：` 行。）

## 反例走查

（Feature 卡收口前由非实现者填写：日期/执行者、试过的输入/状态/命令、结果、发现、未覆盖。）

## 关闭条件
```

**结论倾向**是状态行上的闭集值（`pnpm backlog:verify` 检查）：`未定 | 现在做 | 以后做 | 不做 | 并入已有`。它是推敲期的出口命名，不是状态；`frontmatter.status` 仍是当前阶段的唯一家。`现在做` 且票齐 → `待落地`（准备进开发，不是授权）。`## 验收标准` 描述做成什么样算合格；它不是授权，也不要求未来检查已经执行。

**已结 issue 的逃逸面硬门（opened ≥ 2026-12-19）：** 所有该日及之后 `opened` 的 `已结` issue 卡必须有 `## 逃逸面清单`（六格）与 `## 反例走查`（执行者/命令/结果/发现/未覆盖）；纯文档/形状卡写「不适用 — 理由」。`pnpm backlog:verify` 会拒绝缺项的卡，不按 `类型` 自报豁免；旧卡按历史卡豁免。见 [逃逸面清单](../methods/escape-surface.md)。

**真实面字段（opened ≥ 2026-12-25）：** 所有该日及之后 `opened` 的 issue 卡（任何状态）必须有非空 `## 真实面`，写明真实 DSH 挂载/工具可见/配置 schema 与真实页面由哪条 probe 覆盖，或写「未验证 — 原因」。它只检查形状，不证明该 probe 真跑过。

**落地记录与 `json issue-evidence`：** 有 `## 落地记录` 的 `待落地` 卡开工后保持活跃，收口时在记录里放：

````json issue-evidence
{
  "changes": ["<仓内文件路径>", "<对应测试/文档路径>"],
  "criteria": [
    { "criterion": "<验收标准>", "result": "pass", "evidence": "<命令/产物>" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 }
  ],
  "unverified": ["<没有观察到的边界>"]
}
````

`result` 只能是 `pass`、`fail`、`blocked`、`human-pending`；有 `fail`/`blocked` 的卡不能关。`已结` 卡还需要 `审查：通过 — …` 或 `审查：跳过 — 理由`。行为改动先在落地记录里写红样例/BDD 场景与失败信号，再写绿证据（纯文档/形状改动写明豁免理由）；agent 行为按 [开发宪章](../../CHARTER.md) 在模型/页面真实可见面取证。旧卡没有 `## 落地记录` 的不回填。方法见 [issue 落地](../methods/issue-to-landing.md)。

## 状态生命周期

frontmatter `status` 是当前阶段的唯一家；状态行 `状态：` 镜像它。翻转表与守卫 = [_backlog/AGENTS](../AGENTS.md) 与 [backlog 入口](../README.md)。新卡字段顺序固定为 `status`、`opened`；离开活跃区时只改本目录内的 `status`（归档时改为 `已结`/`叫停`）并保留正文。

## frontmatter

```yaml
---
status: 推敲中
opened: YYYY-MM-DD
---
```

| 字段 | 内容 |
|---|---|
| `status` | 活跃区：`推敲中` / `待落地` / `等人拍板`；归档区：`已结` / `叫停` |
| `opened` | 立卡日，与文件名日期与状态行一致 |

## 🔒 只有用户能判定触发

状态行带 🔒 的卡，agent 只报告和建议，不自行判定触发、删卡或实施。
