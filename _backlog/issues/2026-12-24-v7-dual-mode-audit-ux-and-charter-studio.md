---
status: 待落地
opened: 2026-12-24
---

# V7.2 双模式联审会签与规程工作室：前台纯净跑单（6 类流程细节按需展开）⇄ 后台独立规程工作室

> 立卡：2026-12-24 ｜ 状态：待落地 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：proposed — [V7.2 界面与体验架构研究](../research/v7-workflow-rigor-and-audit-ux/2026-12-24-v7-workflow-rigor-and-audit-ux.md)

**问题与期望结果：** 多角色显性工作流、双门禁与局部性优先目录已落地（[显性多角色协作 Workflow](../_archived/settled_issues/2026-12-24-explicit-multi-role-workflows-part-a.md)），但当前系统仍有 5 个影响长期极致体验的落差：① 6 类生意中只有 `02`/`06a` 配齐了 v2 多角色联审流水线，其余 4 类（`01`/`03`/`04`/`05`）缺正式多岗核验与真实翻锁对账；② 对话内 `deals_audit_workflow` 只有扁平数字徽标与运行中空白 `加载中…`，老板看不出“规矩严密、关关核查、打回纠偏”；③ `deals-session-desk` 尚未承接多角色联审卷宗与「核验前申报 vs 核验后实锁」反自欺对比；④ 6+1 类生意藏在配置中心 Tab 3 深处且岗位卡片点不开细节，前台「日常跑单」与后台「设计/定制流程」未物理隔离；⑤ 后台定制只能手工复制 JSON 放文件夹，不懂 AI/JSON 的老板体感仍是“只读不能改”。期望在**零改 `packages/dsh-deals-butler/presets/deals.patch.yml`**、零改 `~/.dsh`、零外部运行时依赖、**静态官方 slot 保持 33 个不变**、**业务数据与 AI 工具永远只读**的前提下，按 5-Wave 一次性把 6 类生意 v2 多角色工作流、前台纯净跑单体验与后台独立规程工作室（含老板一键安全保存生效与一键撤销回退）做到极致。

**当前情况：**
- V7.2 研究文档与离线可交互 HTML 底站已完成两轮用户走查与 DSH `0.3.0-rc.4` 实码复核（[研究题名页](../research/v7-workflow-rigor-and-audit-ux/README.md) · [离线底站](../research/v7-workflow-rigor-and-audit-ux/prototype/workflow-audit-desk-v7.html)），Headless Chrome CDP E2E（10 张截图、0 报错、0 外链、0 老板黑话、0 EN 中文、0 溢出、真 BigInt 实算）全部通过。
- 用户于 2026-12-24 明确拍板全量推进（全 6 类生意 v2 多角色工作流齐平 + 后台规程工作室老板专属安全保存/一键回退 + V7.2 双模式极致体验，不再人为拆分阉割）。
- 已完成与本机 `@deepseek-ai/dsh@0.3.0-rc.4` 实码的接缝核验：确认 `StartedToolCall` 传递 `argsRaw: string`、`mintSubagentName()` 生成 `w<seq>-<4hex>-<roleSlug>-a<attempt>`、`deals-config-hub` 已通过动态 `main` 面板挂载（不占静态 33 slot 计数），并锁定 `WorkflowAuditMeta` `schemaVersion: 2`（≤ 16 KiB）与 `dealsAudit` 会话投影契约。

**下一步：** 立即按下方 5-Wave 计划逐波先红后绿实施，每波验收通过并落证后再进入下一波。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [显性多角色协作工作流 Note](../../notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md)：延续局部性优先（Locality-First）目录、双层锁（`invariant` 仅可收紧不可放宽）、`MAX_WORKFLOW_AUDIT_META_BYTES = 16384` 与 `mintSubagentName()` 随机 nonce 命名合同。
  - [V6.1 全幅资料与配置中心 Note](../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md) 与 [V6.1 自适应单型画布 Note](../../notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md)：复用独立壳动态 `main` 面板 `deals-config-hub`、`sidebar.footer.action` 入口与 `dealsCanvas` 同构 `wire: { summary: false }` 会话投影，不另造第三套平行外壳。
  - [V0.1 只读边界](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md) 与 [数字由代码计算](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：绝不写回外部业务系统、绝不由模型或前端近似算钱，前台 `auditDelta` 必须由 Host 真实双跑纯 BigInt 内核算出。
  - **绝不修改 `packages/dsh-deals-butler/presets/deals.patch.yml`** 或 `~/.dsh`。
- **研究依据：** [v7-workflow-rigor-and-audit-ux 题名页](../research/v7-workflow-rigor-and-audit-ux/README.md) · [V7.2 架构研究](../research/v7-workflow-rigor-and-audit-ux/2026-12-24-v7-workflow-rigor-and-audit-ux.md) · [离线 HTML 底站](../research/v7-workflow-rigor-and-audit-ux/prototype/workflow-audit-desk-v7.html)。

## 方案与取舍

按 Repo Owner 长期极致标准，采用**步步为营 5-Wave 推进**（全 6 类生意 v2 多角色流水线齐平 + 老板专属安全保存/回退通道 + V7.2 前后台物理隔离双模式体验），每波先补失败红测试/BDD 场景，再做最小实现至全绿并跑对应门禁：

1. **Wave 1 — 全 6 类生意 v2 多角色工作流齐平 + 宿主真实翻锁算子**：
   - 在 `packages/dsh-deals-butler/archetypes/` 下按局部性优先（Locality-First）为其余 4 类核心生意补齐正式 v2 多角色流水线（各自带 `workflow.json`、`WORKFLOW.md`、`roles/*.md`）：
     - `01-fixed-delivery` → `wf-fixed-delivery-sow-audit`（范围边界审校 ∥ 付款垫资复核 → 宿主纯 BigInt 裁判，失证强翻 `scopeDefined=false`）；
     - `03-recurring-saas` → `wf-saas-retention-sla-audit`（多年锁定期审校 ∥ 实施与 SLA 边界复核 → 宿主纯 BigInt 裁判，失证强翻 `renewalLocked=false`）；
     - `04-time-material` → `wf-tm-utilization-rate-audit`（费率结算与封顶排查 ∥ 闲置垫薪复核 → 宿主纯 BigInt 裁判，查出封顶或失证强翻 `overtimeCappedFree=true`）；
     - `05-milestone-mfg` → `wf-mfg-moq-tooling-audit`（MOQ 保底与 NRE 锁约审校 ∥ 良率账期复核 → 宿主纯 BigInt 裁判，失证强翻 `moqBindingClause=false`）；
     - `06b-general-fallback` 保持诚实的轻量澄清分诊，绝不硬套重流程。
   - 扩展 `src/engine/workflow-gate-core.ts` 的 `evaluate-deal-with-audit` 算子，补齐上述 4 类单型的真实翻锁与 `injectedUnknowns` 归约逻辑，让全部 6 类生意都具备真实的纯 BigInt 反自欺核验能力；同步更新 `deals-archetype-*` 技能与 `archetypes/MAP.md`。
   - **Wave 1 退出门**：`tests/engine/workflow-gate-core.contract.test.ts` 与 `tests/engine/archetype-registry.contract.test.ts` 覆盖全部 6 条 v2 多角色流水线拓扑/翻锁/守恒；`pnpm wf:check --companion` 全绿；`pnpm typecheck && pnpm test` 全绿。

2. **Wave 2 — 联审数据底座 + 老板专属规程保存/回退安全通道（Host + 浏览器安全纯内核）**：
   - 新增零依赖浏览器安全模块 `packages/dsh-deals-butler/src/engine/workflow-audit-core.ts`（零 `node:*`、零 `zod`），定义 `WorkflowAuditMetaV2` 校验守卫（兼容 v1）、`dealsAudit` 会话投影状态/fold 逻辑（有界保留最近 5 条联审卷宗，`wire: { summary: false }`）、以及 `mintSubagentName()` 实时匹配纯函数（正则 `/^w(\d+)-[0-9a-f]{4}-([a-z0-9-]+)-a(\d+)$/` + `childCreatedAt >= callStartedAt` 过滤）。
   - 升级 `src/tools/workflow-runner.ts` 的 `buildWorkflowAuditMeta` 至 `schemaVersion: 2`（严格 `<= 16384B` 确定性五级裁剪）：当上游门禁真实翻落至少 1 个锁约/返点/范围/封顶/MOQ 开关时，由 Host 双跑纯 BigInt 基线产出真实 `auditDelta`；补齐双语 `steps[]`（含 `checks[]`、`lockLevel`、`retryStory`、`skipReasonZh/En`）与 `clarifyQuestions[]`。
   - 在 `src/host/index.ts` 注册 `dealsAudit` 会话投影（与 `dealsCanvas` 同构）。
   - 扩展 `src/engine/blueprint-loader.ts` 的 `buildArchetypeProjection()`：补齐 `pitfalls[]`、`workflowSlots`（5 阶段映射）、每步 ≤ 512B 的老板白话 `roleSummaryByStepId`（零技术标识）、已保存历史快照摘要（用于一键撤销）与只读试算基线（客户端优先匹配真实账本同单型单据）。
   - 新增 `packages/dsh-deals-butler/src/engine/archetype-override-store.ts` 与 owner-only + 同源防 CSRF Host 路由（`POST /deals-butler/archetype-override` 保存 + `POST /deals-butler/archetype-override/reset` 撤销/恢复出厂默认）：
     - 严格区分边界：**业务数据、外部系统与 AI/LLM 工具永远 100% 只读**；仅老板本人在后台工作室显式点击保存时，Host 服务端经真校验器放行（路径死锁 `<dataDir>/定制叠加/archetypes/<slug>/{economics,experience,workflows}.override.json`、`confineToDirectory` + 逐级 `lstat` 禁符号链接、禁止任何 `.md`/脚本、单调锁禁止放宽 `invariant`）、变更前自动备份到 `<dataDir>/定制叠加/.history/`（有界保留最近 10 份）、原子写盘并立即可被下一轮审单读取；
     - 落正式 Agent Note `notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md` 并同步更新 `AGENTS.md` 硬约束 2、`docs/design/ARCHITECTURE.md`、`docs/design/DATA-CONTRACT.md`。
   - **Wave 2 退出门**：`tests/engine/workflow-audit-core.contract.test.ts`、`tests/engine/archetype-override-store.contract.test.ts`、`tests/host/host.test.ts`、`tests/tools/multi-role-workflow-runner.tooling.test.ts` 全绿；`checks/verify.ts` 守住 `workflow-audit-core.ts` 零 `node:*`。

3. **Wave 3 — 前台纯净跑单体验（对话会签单 × V7 决策研判台，零配置噪音）**：
   - 升级 `src/client/toolview.ts` 的 `DealsWorkflowAuditToolView`：
     - `phase: 'start'` 安全解析 `block.argsRaw` 获取 `workflowId`，从 `archetypeProjection` 立即渲染该类生意的真实预设关卡骨架，并订阅父会话 `subagentCatalog` 实时点亮「核查中 / 打回重查中 / 已签收」（彻底告别空白 `加载中…`）；
     - `phase: 'result'` 完整呈现 V7.2 波次会签单（6 种业务印章、并行分审框、单关点击展开进/出门核验清单与三段式打回复盘、反自欺对比带、红线待老板拍板提示、缺料拦停卡、原件直达右栏抽屉），并向后兼容 v1 历史记录；
     - 顶部加「展开联审卷宗 →」（调原生 `props.inspect()`），角落加轻链接「按本类规程执行 · 调整本类规矩 ↗」（`connectorStore.openConfigHub('rules', { archetypeId })`）；前台画面**严禁出现任何配置滑块或条款开关**。
   - 升级 `src/client/session-desk-view.ts`（`deals-session-desk`）：订阅 `dealsAudit` 投影并与 `dealsCanvas` 按 `callId / dealId` 合一呈现——顶部反自欺对比带 + 红线只读拍板草稿按钮（复用 `sendDraftAndReturnToChat`）+ 全量会签关口账本 + 下半屏 V6 实时纯公式谈判画布；支持 `viewRequest.focus = { kind: 'tool-call', callId }` 精准落焦。
   - 同步升级 `DealsAnalyzeToolView` 角落轻链接，让标价快算单据也能一键直达对应生意规程。
   - **Wave 3 退出门**：`tests/client/multi-role-workflow-ui.client.test.ts` 与 `tests/client/session-desk.client.test.ts` 覆盖 6 类 v2 与 v1 兼容渲染、`phase: 'start'` 骨架 + `subagentCatalog` 匹配、前台零配置泄露、老板零黑话、EN 零中文与 `inspect()` 聚焦。

4. **Wave 4 — 后台独立规程工作室（深色顶栏物理隔离 + 一键保存生效 & 一键回退，零增静态 slot）**：
   - 升级 `src/client/config-hub-view.ts` 与 `src/client/cockpit-dock.ts`：保持 `deals-config-hub` 为独立壳动态 `main` 面板（**静态官方 slot 严格保持 33**），强化其为物理隔离的「后台工作室模式」（深色权威模式顶栏 + 左上角显眼 `← 返回日常审单` + 清晰模式徽标），扩展 `connectorStore.openConfigHub('rules', { archetypeId })` 支持从前台单据直达目标单型；左下角 `deals-ledger-dock` 明确呈现「业务账本只读 · 审单规矩可定制」双语义入口。
   - 升级 `src/client/archetype-hub-view.ts`（Tab 3 升级为 V7.2 6+1 规程工作室）：
     - 6+1 生意总图（6 类核心生意全显示为正式多岗联审流程，`06b` 标明未明业态澄清分诊）；
     - 选中任一生意呈现 3 个清晰子页：① **流程与关卡细节**（全 6 类分轮多岗图 + `06b` 澄清轨，**每张卡片均可点击**，右侧/内联检视抽屉展开职责/必核/禁令/进出门禁与 🔒硬底线 vs ⚖️可调标签，`05` 同时含真引擎 4 档 MOQ 扫盘表）；② **算账公式与红线**；③ **定制本类规矩**（全 7 类阈值滑块 + 必谈条款开关 + 全 6 类 v2 可调策略开关与锁死硬底线清单 + 0ms 真 BigInt 标杆单对照 + **「确认保存规矩生效」**直调 Host 安全落盘并自动刷新快照 + **「撤销上次保存 / 恢复出厂默认」** + 折叠的「导出配置文件」供顾问/多机复用）；
     - 修补 `customization-view.ts` 在 `shared` 模式下不隐藏 `ArchetypeHubView` 的降级可读性。
   - **Wave 4 退出门**：`tests/client/client-module.test.ts` 断言静态 slot 仍为 `33`；`tests/client/archetype-hub.client.test.ts` 验证全部 7 类点击检视、定制试算、一键保存/撤销/恢复默认交互、折叠导出 JSON 真过引擎校验、老板零黑话与 EN 零中文。

5. **Wave 5 — 永久门禁、实机页面探针、独立对抗审查与闭环收口**：
   - 在客户端测试与门禁中固化 `WORKFLOW_BOSS_BANNED_JARGON`（既有 21 词 + V7 17 词扩展禁词表），并补齐 `archetype-override` 路由的越权/CSRF/符号链接/非白名单文件/放宽 `invariant` 负向守卫，更新 `docs/verification/CONTRACT-TEST-MAP.md` 与 `docs/verification/RULE-ENFORCER-MAP.md`。
   - 升级 `probes/page-smoke.ts`（`pnpm probe:page`）在真实隔离 DSH harness 中断言：前台日常视图无配置控件泄露、进入后台工作室呈现隔离顶栏与 6+1 规程、点击单关弹出详情抽屉、实机修改阈值并点击「确认保存规矩生效」再撤销恢复默认（清理还原）、390px/1440px 零横向溢出、浅/暗双主题无异常。
   - 跑通 `pnpm check:full`、`pnpm notes:verify`、`pnpm backlog:verify`、`node checks/code-invariants.ts`（零新增 `any`）、`pnpm wf:check --companion`；由独立只读子代理执行对抗审查并先红后绿修净全部 P0/P1；落 Agent Note `notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md`，刷新 `current-verification.json` 并归档本卡与研究目录。

### 明确排除

- 修改 `packages/dsh-deals-butler/presets/deals.patch.yml` 或触碰 `~/.dsh`；
- 任何写回外部系统（CRM/财务/邮箱）或写工作区业务事实表（`原始资料/`、`报价/`、`销售/`、`回款/`、`目标/`）的能力，以及任何向 AI/LLM 开放写 `定制叠加/` 的工具；
- 无真实远端 LLM 凭据下的在线多轮多角色实跑与真人浏览器视觉签收（诚实列为未验证边界）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 计划：全 6 类生意 v2 `workflow.json` 严格过 `workflow.schema.json`；`WorkflowAuditMetaV2` 向后兼容 v1；`dealsAudit` 投影复用 `dealsCanvas` `wire: { summary: false }` 契约；`StartedToolCall.argsRaw` 与 `subagentCatalog` v3 按 DSH `0.3.0-rc.4` 源码对齐；owner-only `POST /deals-butler/archetype-override` & `/reset` 契约写明并在 `ARCHITECTURE.md`/`DATA-CONTRACT.md`/`CONTRACT-TEST-MAP.md` 同步 |
| 状态 | 计划：`phase: 'start'` 骨架 → `subagentCatalog` 实时点亮（含 `childCreatedAt >= callStartedAt` 防历史串扰）→ `phase: 'result'` 终审落盘三态单调收敛；`deals-session-desk` 消费 `viewRequest.focus` 后保持锁定防回跳（沿用 BUG-202 守卫）；后台保存原子写盘 + `.history/` 备份 + 刷新快照后返回前台立即可见且零丢草稿 |
| 边界 | 计划：`buildWorkflowAuditMeta` 严格 ≤ `16384B` 五级确定性裁剪；`dealsAudit` 投影最多 5 条；`roleSummaryByStepId` 每步 ≤ `512B`；`.history/` 有界保留最近 10 份；`workflow-audit-core.ts` 零 `node:*`、零 `zod`、零新增显式 `any`；390px/1440px 容器查询零横向溢出 |
| 多出口 | 计划：同一份 `archetypeProjection` + `WorkflowAuditMetaV2` + `archetype-override-store.ts` 驱动对话会签单、`deals-session-desk`、后台 6+1 规程工作室、一键保存/撤销、折叠顾问导出与 `probe:page` 实机页面，零第二份影子算账或手抄规则 |
| 信任边界 | 计划：零改 `presets/deals.patch.yml`、静态官方 slot 严守 `33`；业务数据与 AI 工具永远只读；`POST /deals-butler/archetype-override` 严验 `principal.kind === 'owner'` + 同源 Origin/Sec-Fetch-Site 防 CSRF + `confineToDirectory` + 逐级 `lstat` 禁符号链接 + 禁 `.md`/脚本 + 单调锁禁放宽 `invariant`；老板默认视图双过 21+17 词零黑话与 EN 零中文；外部目录按 `evidenceRouteCompatible` 诚实降级 |
| 漂移 | 计划：Wave 5 新增 `WORKFLOW_BOSS_BANNED_JARGON` 门禁、保存通道负向安全测试、v1/v2 兼容性回归、`probe:page` 前后台隔离与保存回退实机断言、以及独立只读对抗审查；离线 V7.2 HTML 底站与 10 张截图随研究目录归档作为视觉基线 |

## 验收标准

1. **Wave 1 全 6 类生意 v2 多角色流水线齐平**：`01`/`02`/`03`/`04`/`05`/`06a` 全部具备局部性优先 v2 `workflow.json` + `WORKFLOW.md` + `roles/*.md`，宿主 `evaluate-deal-with-audit` 实装全部 6 类真实翻锁归约，`06b` 保持澄清分诊，`pnpm wf:check --companion` 与引擎契约测试全绿。
2. **Wave 2 数据底座与老板安全保存通道完备**：`workflow-audit-core.ts` 零 `node:*`/零 `zod`；`WorkflowAuditMetaV2` ≤ 16 KiB 兼容 v1 且仅在真实翻锁时产出纯 BigInt `auditDelta`；Host 注册 `dealsAudit` 投影；`buildArchetypeProjection` 补齐 4 字段与历史快照摘要；owner-only 同源防 CSRF 保存/撤销/恢复路由严守白名单、禁符号链接、禁放宽 `invariant`、原子写盘与有界备份，且 AI/LLM 工具零写权限，并落 Agent Note。
3. **Wave 3 前台纯净跑单达标**：`DealsWorkflowAuditToolView` 实现 `phase: 'start'` 骨架 + `subagentCatalog` 正则/时间戳实时点亮、v2 波次会签单、单关手风琴核验回执与 `inspect()` 直达；`deals-session-desk` 合一呈现 `dealsAudit` × `dealsCanvas` 反自欺对比带与实时 BigInt 谈判画布；前台画面零配置控件泄露。
4. **Wave 4 后台独立规程工作室达标**：复用 `deals-config-hub`（静态 slot 严格 = `33`），深色顶栏 + `← 返回日常审单` 物理隔离；Tab 3 覆盖全部 6+1 类生意（3 子页 + 全 6 类可点开岗位检视抽屉 + 全 7 类阈值/策略试调 + 0ms 真引擎标杆对照 + **一键保存生效 & 撤销/恢复出厂默认** + 折叠导出）；支持从前台单据角落直达对应单型，并修复 `shared` 模式降级可读性。
5. **双语零黑话、响应式与实机门禁全绿**：老板默认视图 100% 通过 21+17 词黑话门禁；EN 零中文；1440px/分屏/390px 零横向溢出；`pnpm check:full`（含升级后的 `probe:page` 前后台隔离与保存回退实机断言）、`pnpm notes:verify`、`pnpm backlog:verify`、`node checks/code-invariants.ts` 全绿，零改 `presets/deals.patch.yml`，并完成独立只读对抗审查与全部 P0/P1 修复。

## 落地记录

- **开工（2026-12-24）**：用户明确拍板按 Repo Owner 长期极致标准一次性全量交付（全 6 类生意 v2 多角色流水线 + 后台老板专属安全保存/一键回退 + V7.2 双模式极致体验），进入 Wave 1 → Wave 5 逐波先红后绿实施。预期触及面：`archetypes/`、`src/engine/`、`src/tools/`、`src/host/`、`src/client/`、`tests/`、`probes/page-smoke.ts`、`checks/`、`docs/`、`notes/`；绝不修改 `presets/deals.patch.yml` 或 `~/.dsh`。

## 反例走查

（待 Wave 5 收口前由独立只读非实现者按 `interrogate` 破壁验收填写：执行者、命令、结果、发现、未覆盖。）

## 关闭条件

- 完成 Wave 1–5 全部交付并满足 `## 验收标准`；
- 补齐红/绿证据、`json issue-evidence`（无 `fail`/`blocked`）、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 交付持久 Agent Note（`2026-12-24-owner-charter-override-persistence.md` 与 `2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md`），同步 `AGENTS.md` 硬约束 2、`docs/` 与 `docs/product/ROADMAP.md`（`待落地` 回 `0`）；
- 归档本卡至 `_backlog/_archived/settled_issues/` 并将 `_backlog/research/v7-workflow-rigor-and-audit-ux/` 置 `已定性` 迁入 `_backlog/_archived/research/`；
- 刷新 `docs/verification/current-verification.json` 并确认 `pnpm check:full && pnpm notes:verify && pnpm backlog:verify` 全绿。
