# triggers.md · 活触发条件索引

> 这是可选的短索引，不是计划池、授权来源或额外检查门。只登记工作中自然可见、容易遗漏且一旦出现会改变既有决定的具体观察；完整理由留在 owner 卡片、Agent Note 或文档。空表是合法状态。

| 对象 | 当前决定 | 具体观察（出现位置） | owner |
|---|---|---|---|
| 一键数据目录之外的多公司/当前工作区 | V0.1 用单一公司目录 + `DEALS_DATA_DIR`；首页与会话工具默认读同一目录 | 老板要求多公司切换、当前工作区自动发现或会话内面板 → 重新评估 root `main` 面板与会话上下文（需要新的决定/卡） | [V0.1 单一公司数据目录](../notes/implemented/architecture/2026-12-17-single-company-data-directory.md) |
| L0 数据入口 | 受限 `.xlsx` 直读已由 04 交付（`src/engine/xlsx.ts`，xlsx 优先/CSV 兼容） | 老板真实工作簿出现支持矩阵之外的特性（合并单元格、隐藏行列、公式无缓存求值、1904 日期系统或单工作簿多表）→ 扩展 DATA-CONTRACT 支持矩阵与测试 | [L0 Excel 直读](_archived/settled_issues/2026-12-17-04-l0-xlsx-direct-read.md) |
| L1 远程连接器 | 本地只读导出已由 05 接入；邮箱/飞书连接器未接入 | 老板授权真实邮箱/飞书来源或要求自动拉取 → 先做权限/保留期/撤回与 prompt-injection 工具面评审（schedule/通用只读 fs），再决定连接器 | [L1 采证边界](_archived/settled_issues/2026-12-17-05-l1-evidence-intake.md) |
| 周节奏 | 流程/隔离验证已交付（06）；未替老板创建真实任务 | 老板明确要求「每周三次主动开口」或进入稳定试点 → 在专用生意管家会话里用 `this_session` 创建三条 schedule，并用首两轮验证目标 preset / 会话选择正确 | [周节奏落地](_archived/settled_issues/2026-12-17-06-weekly-rhythm.md) |
| 财务与风险口径 | V0.1 使用 `规则.json` + Layer 1 `定制叠加/archetypes/` + 随包蓝图默认作为显式假设；老板/财务尚未确认 | 老板/财务给出毛利率底线、阶段概率、停滞天数、质保/垫资口径，或否定默认值 → 更新规则文件/定制叠加并使每条判断的假设可追溯 | [规则阈值校准](_archived/settled_issues/2026-12-17-00a-rule-threshold-calibration.md) |
| 采纳与证据指标 | V0.1 纸面模板/只读统计工具已交付；不自动记录点击/采纳、不落账本 | 老板要求按验收指标回看三个月、自动记录采纳/点击或本地存储 → 先取得用户明确同意与保留期/撤回设计，再另开卡 | [验收指标载体](_archived/settled_issues/2026-12-17-07-acceptance-metrics.md) |
| DSH 版本 | 本包声明 `engines.dsh`，当前验证版本只在 [current-dsh.json](../docs/verification/current-dsh.json) 维护 | DSH 升级后出现 `incompatible-version`、preset 加载失败或 client slot 变化 → 先读运行版本文档与变更说明，再跑 L1/L2 挂载核实，不先用版本豁免绕过 | [运营手册](../docs/operations/OPERATIONS.md) · [Agent Note](../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md) |
| 页面视觉与真实 preset 会话 | 隔离 harness、headless Chrome 探针与 Story Charter 已覆盖页面打开/状态/交互；真人视觉/可用性签收（`OP-06`）与真实双厂商模型回合（`AR-04`）仍未验证 | 取得真人审阅或真实模型凭据时 → 按验证记录逐项核对浅/深色、窄屏、证据折叠、刷新/失败态与真实 12 场景 `behavior-eval` `pass^3`；发现缺陷引用旧交付卡建新卡或修复 | [验证记录](../docs/verification/VERIFICATION.md) |
| 连接器 Phase B2（真实企业外部接入与隔离 AI 代配实测） | Layer A + Phase B1 + Phase B1.5 无外部 OAuth 门槛的本地到 DSH RPC、`缓存/L0/`、`provenanceHeader` 与本地 Mock MCP 闭环已全部归档；Phase B2 暂挂 `等人拍板` | 首家试点具备真实腾讯文档 OAuth 账号或真实只读 CRM/财务 MCP 端点，或用户决定授权修改 `presets/deals.patch.yml` 接入隔离版 AI 代配 LLM / 开展远端 `schedule` Prompt Injection 评审 → 唤醒 Phase B2 卡按户分步落地 | [连接器 Layer B（Phase B2）](issues/2026-12-21-connector-layer-b-live-wiring.md) · [Phase B1.5 架构 Note](../notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md) |
| 单型与工作流引擎簇深化（Candidate 1） | 6 个核心引擎文件（约 `10,002` 行，实时列表见 [deep-modules-and-layout 调研归档](_archived/research/deep-modules-and-layout-adoption/README.md)）暂不做无 Spec 的大挪动（已完成破环与 `workflow-contract.ts` 瘦身 `-126.8 KiB`） | V0.2 M3 标前判断或下一条触及单型/工作流内核的真实 Spec 到来时 → 先按归档蓝图做 Phase 0（消除 2 处源码 grep 耦合 + fresh 会话 `Design It Twice`），再用 Facade/Strangler 渐进深化 | [deep-modules-and-layout 调研归档](_archived/research/deep-modules-and-layout-adoption/README.md) |
| Node 运行时版本（24.x → 26.x） | `engines.node` 对齐上游 DSH `^24.22.3 \|\| >=26.13.1`，CI 与本地统一跑 Node 24.x 并启用临时目录 `NODE_COMPILE_CACHE`；暂不升级到 Node 26 | 满足任一条件再重评估：24.x 临近维护期结束（支持周期需要）/ 上游 DSH 默认运行时切到 26 且 vendor 产物要求 26 / 出现确证依赖 26 才能解决的问题 | [compile-cache 与 Node 策略 Note](../notes/implemented/process/2026-12-27-node-compile-cache-and-runtime-policy.md) |
