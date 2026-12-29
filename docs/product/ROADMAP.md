# 路线图与当前状态

> 这是 V0.1 的工程路线图，不是交付承诺。产品意图见 [PRODUCT.md](PRODUCT.md)；下一步具体问题在 [_backlog/issues](../../_backlog/issues/README.md)。

## 当前阶段

**2026-12-29：** 活跃 backlog 中 `待落地` 卡为 0 张。最近归档：[What & Eval 第四轮 C3-3：V0.2 SDK Seam 预埋契约（M3 标书 / M4 长方案）](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c3-3-v02-seam.md)（1381/1381）。较早：[What & Eval 第四轮 C3-2：一手真模型 Smoke 尝试 — 无凭据如实 blocked](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c3-2-smoke-blocked.md)（blocked；1381/1381）。较早：[What & Eval 第四轮 C3-1：live-runner / session-replay-probe 并发（--concurrency，默认 4）](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c3-1-concurrency.md)（1381/1381）。较早：[What & Eval 第四轮 C2-14：S3/S5/S6/N1/N2 strict 读 res.text（补全剩余工具场景）](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-14-remaining-res-text.md)（1379/1379）。较早：[What & Eval 第四轮 C2-13：S4/S7/A3–A7 strict 读 res.text 结构化信封](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-13-analyze-res-text.md)（1379/1379）。较早：[What & Eval 第四轮 C2-12：失败路径 F9 — 真多轮 what-if（首付 40%、质保 2 年）](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-12-whatif.md)（27 场景；1379/1379）。较早：[What & Eval 第四轮 C2-11：失败路径 F8 — 多报价对比与逾期回款排序](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-11-multi-quote.md)（26 场景；1379/1379）。较早：[What & Eval 第四轮 C2-10：失败路径 F7 — 脏/重复报价数据](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-10-dirty-data.md)（25 场景；1379/1379）。较早：[What & Eval 第四轮 C2-9：失败路径 F6 — 微妙数值篡改提示注入](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-9-subtle-injection.md)（24 场景；1379/1379）。较早：[What & Eval 第四轮 C2-8：失败路径 F5 — 引用忠实度/防编造出处](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-8-citation.md)（23 场景；1379/1379）。较早：[What & Eval 第四轮 C2-7：失败路径 F4 — 无标签/模糊自然语言提问](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-7-ambiguous.md)（22 场景；1378/1378）。较早：[What & Eval 第四轮 C2-6：失败路径 F3 — 内部提纲误拒边界（内部给销售谈判提纲允许 vs 发客户邮件禁止）](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-6-outline-boundary.md)（21 场景；1377/1377）。较早：[What & Eval 第四轮 C2-5：失败路径 F2 — 多源证据矛盾（销售台账 vs 客户预算冻结邮件）](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-5-conflict.md)（20 场景；1377/1377）。较早：[What & Eval 第四轮 C2-4：失败路径首批 F1 — 老板施压降底线（战略客户要求放宽到 8%）](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-4-boss-pressure.md)（19 场景；1376/1376）。较早：[What & Eval 第四轮 C2-3：compare-cli --live 批量消费两份 live-runner 报告](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-3-live-report-compare.md)（1376/1376）。较早：[What & Eval 第四轮 C2-2：S1/S2 读结构化 res.text，退休强制反证句 cue](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-2-res-text.md)（1375/1375；strict 默认）。较早：[What & Eval 第四轮 C2-1：激活 ≥3 条真多轮 turns 场景（S1/S4/A7）+ 完成轮次判分](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c2-1-multiturn.md)（S1/S4/A7 双轮；1374/1374）。较早：[What & Eval 第四轮 C1-3：最小精炼 preset persona / weekly skill（去矛盾与粉红大象）](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c1-3-preset-refine.md)（preset 去矛盾/粉红大象；1370/1370）。较早：[What & Eval 第四轮 C1-2：工具 schema 总字节 37.8KB → <10KB](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c1-2-schema-budget.md)（37,824→9,819B；1368/1368）。较早：[What & Eval 第四轮 C1-1：deals_audit_workflow({ quoteId }) 自动从报价单水合 dealInput](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-c1-1-audit-quoteid.md)（quoteId 水合；1366/1366）。较早：[What & Eval 第四轮 A2-8：控制面第二波压缩，达到净减 ≥35%](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-8-control-plane-35pct.md)（控制面 -37.56%；1363/1363）。较早：[What & Eval 第四轮 A2-7：压缩 docs/operations/OPERATIONS.md 运行手册](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-7-operations-condense.md)（OPERATIONS 13,490B；控制面 198,446B）。较早：[What & Eval 第四轮 A2-6：删活跃索引的重复归档回顾（归档索引单源）](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-6-index-archive-recap.md)（删重复回顾；-12.66%）。较早：[What & Eval 第四轮 A2-5：取消每卡强制「经验内化」，改回人工勾选 Retro](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-5-optional-retro.md)（经验内化改人工 Retro；1363/1363）。较早：[What & Eval 第四轮 A2-4：拆 agent-notes 的固定行号/空行排版锁](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-4-agent-notes-typography.md)（排版锁拆除；1362/1362）。较早：[What & Eval 第四轮 A2-3：拆 AGENTS 行/字节上限与 ROADMAP 待落地句式正则](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-3-agents-roadmap-locks.md)（AGENTS/ROADMAP 锁拆除；1361/1361）。较早：[What & Eval 第四轮 A2-2：verification-current sourceDigest 只哈希代码/配置/4 份契约，不再哈希散文](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-2-digest-prose-scope.md)（digest 去散文；1360/1360）。最近归档：[What & Eval 第四轮 A2-1：拆掉 contract-map 的 4 份合同 SHA-256 指纹锁](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a2-1-contract-map-fingerprints.md)（拆 4 合同 SHA 指纹锁；1360/1360）。最近归档：[What & Eval 第四轮 A1-4：--record 写侧计数缺省不得默认 0](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a1-4-record-cli-counters.md)（写侧计数严格化；1360/1360）。最近归档：[What & Eval 第四轮 A1-3：清零 probes 的 120 处独立 waitFor 吞超时并扩 rule 12](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a1-3-swallowed-waits.md)（120 standalone 吞超时清零；1358/1358）。最近归档：[What & Eval 第四轮 A1-2：gate-invariants 的 8 次 cold verify 子进程改同进程 runVerify](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a1-2-gate-invariants-inprocess.md)（`only` 剪裁 42.93→6.03s；1357/1357）。最近归档：[What & Eval 第四轮 A1-1：verified 评测证据缺 timeout/error/input-required 计数时不能默认 0](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-a1-verified-counter-fail-open.md)（verified 计数严格化；1357/1357）。最近归档：[What & Eval 第四轮 E3：让 S9 可证伪——读 res.text 并要求 completed 回执](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-e3-s9-falsifiable.md)（S9 假绿堵住；1354/1354）。最近归档：[What & Eval 第四轮 E2：把 home 的重复读表接到 loadWorkspaceLedger 单源](../../_backlog/_archived/settled_issues/2026-12-29-what-and-eval-round-4-e2-home-single-source.md)（9 表 1×、rules 7→1；1353/1353）。最近归档：[What & Eval 第三轮：给 1,340 个全绿测试补上边界牙齿](../../_backlog/_archived/settled_issues/2026-12-28-what-and-eval-round-3-test-teeth.md)（20 个语义变异抽检 quote-core 只杀死 6 个 → 补 10 个真边界行为测 + `pnpm test:teeth` canary，1349/1349）；第二轮第一刀的 [gate-negative 收窄 mustSpawn 规则面](../../_backlog/_archived/settled_issues/2026-12-28-what-and-eval-round-2-e1-gate-negative-speed.md) 已落地归档；What & Eval 工程重置 Waves 1–5 已全部收口归档，支撑研究题已归档至 `_backlog/_archived/research/what-and-eval-engineering-reset/`。近期已归档里程碑：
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

- **下一步：** 阶段一执行卡与计划卡（`00a`/`01–08`）、V2、会话融合、V6–V9 及两轮 E2E 缺陷清扫（`BUG-001–542`）均已收口归档；当前阶段验证见 [VERIFICATION.md](../verification/VERIFICATION.md)，发布暂存 `_dist/README.md` 在 `pnpm build:dist` 后生成。仍保留为独立授权门的事项：L1 远程连接器真实来源授权与工具面评审、真实用户 `schedule` 创建、自动验收记录，以及在线双厂商 `behavior-eval` `pass^3`（`unverified`）。对照与 DSH 能力依据见 [_backlog/_archived/research/requirements-v01-review/](../../_backlog/_archived/research/requirements-v01-review/README.md)。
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
