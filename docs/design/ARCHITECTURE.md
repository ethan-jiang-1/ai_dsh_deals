# 架构

> 生意管家 V0.1 的框架结构、边界与扩展点。产品意图见 [PRODUCT.md](../product/PRODUCT.md)，数据与计算口径见 [DATA-CONTRACT.md](DATA-CONTRACT.md)，证据规则见 [EVIDENCE.md](EVIDENCE.md)。

## 一句话架构

**确定性引擎算账，DSH 工具和 preset 把账交给 agent，Host 路由把三问交给首页；模型只调用、解释、追问，不负责心算，也不写回任何业务系统。**

```
老板的 生意管家/ 数据
       │  只读 CSV / JSON / Markdown
       ▼
src/engine/{csv,dates,money,rules,i18n-codes,snapshot}.ts + src/engine/ledger/{contract,context,evidence,io,workspace}.ts + src/engine/connectors/index.ts
       │
       ├── overview.ts   M1 钱够不够
       ├── health.ts     M2 哪单要出事
       └── quote.ts      M5 这笔报价能不能接
       │
       ├── 证据 / 置信度 / 未知 / 来源清单（同一套结构）
       │
       ├── src/tools/ → preset 内的 deals_* 工具（agent 用）
       └── home.ts → src/host/index.ts 的 /deals-butler/snapshot（首页 panel 用）
```

## DSH 落点

路径约定：本节与「DSH 原生维度全表」中，`src/…`、`presets/…`、`cordis.patch.yml` 指 `packages/dsh-deals-butler/` 包内路径；`tools/…`、`runtime/…`、`deals-workspace/` 等指仓库根；写全 `packages/…` 的也照常从仓库根算。

**源码与构建：** 仓库手写源码、测试、工具与探针只用 TypeScript（`.ts`/`.d.ts`），不提交手写 `.js/.mjs/.cjs`。插件的 `src/` 通过 `tsconfig.build.json` 编译到 gitignored 的 `lib/`，包清单的 `main`/`exports` 指向 `lib/*.js`；探针包也各自编译到 `lib/`。`pnpm build` 生成这些构建产物，`pnpm typecheck` 检查全部 TS；root `package.json` 的 harness/probe 脚本会先构建。详见 [TypeScript only Note](../../notes/implemented/process/2026-12-18-typescript-only.md)。

| 需求 | 落点 | 本仓位置 |
|---|---|---|
| 老板用的专用 agent | DSH agent preset `deals` | `packages/dsh-deals-butler/presets/deals.patch.yml` |
| 算账必须精确 | 无依赖 Node ESM 引擎 + `deals_*` 工具 | `packages/dsh-deals-butler/src/engine/{overview,health,quote,money}.ts`、`src/tools/` |
| 时间感 | `@deepseek-ai/dsh-time-context` | 同一 preset |
| 零录入、只读 | 只读 `tool-fs` + `deals_*` 的工作区数据目录约束 | preset + `src/tools/` |
| 主动节奏 | `@deepseek-ai/dsh-tool-schedule`；节奏写在 skill 中，**不自动创建任务** | preset + `presets/deals/skills/deals-weekly` |
| 行业方法 | 随包 skills | `packages/dsh-deals-butler/presets/deals/skills/` |
| 三问首页 | `main` 面板 + 侧栏入口；owner-only 只读 Host 路由；答案先行的「本周三问」简报与证据/数据抽屉 | `packages/dsh-deals-butler/src/client/index.ts`、`src/host/index.ts` |
| 完整独立 harness | 专用 `DSH_HOME` + 专用 profile；默认从 shipped `web` 模板组合，不注册到全局 Web profile | `tools/harness/harness.ts`、`docs/operations/OPERATIONS.md` |
| 会话内可重建 | DSH 仅追加会话日志记录提示、模型可见上下文、工具调用与结果（provider 未返回的 CoT、首页计算、Trajectory live-only 原始值不在其中）；项目另保留本地周快照与来源清单 | DSH 会话日志 + `快照/` |

## DSH 原生维度全表

原生形态以 [当前验证版本](../verification/current-dsh.json) 与 `dsh-doc` skill 为准；本表说明本仓怎么用这些维度，以及哪些行不能被随手改掉。

| 维度 | 本仓落点 | 作用与边界 |
|---|---|---|
| bundle / patch | [package.json](../../packages/dsh-deals-butler/package.json) 的 `dsh.bundle.patch` 数组 → `cordis.patch.yml`、`presets/deals.patch.yml` | Host 共享行与角色 preset 行分开；两项都随包装载。`pnpm verify` 用 YAML 解析并核对行结构，不只看关键字。 |
| agent preset | `presets/deals.patch.yml` 的 `preset-deals` 行（`@deepseek-ai/dsh-agent-preset`） | `id: deals`、名称「生意管家」、排序；DSH 无 patch 继承，角色要用的子插件必须自包含。 |
| persona | preset 内 `persona` 的 `config.prefix` | 只写角色边界、回答方式与红线；数据口径、算法和规则正文留在 docs/skills/tools，不靠 persona 复述。 |
| 时间感 | preset 内 `time-context`（`@deepseek-ai/dsh-time-context`） | 按 DSH 默认节流（最小 10 分钟刷新间隔）注入时间读数；当前 preset 没有设置 `refreshIntervalMs: 0`，不是每步都刷新。不要让模型凭浏览器或记忆猜日期。 |
| 只读 fs | `tool-fs`（read true、write/edit/applyPatch/readImage false）+ `tool-fs-search` + `deals-tools` 的同步 `tools.guard` | 会话可以找文件、读文本，不能改文件；guard 把 `read`/`glob`/`grep`/`read_image` 限在当前会话工作区并显式拒绝写工具。`deals_*` 的 `dataDir` 另有工作区校验；绝对管理员配置只作受信任默认值。 |
| 工具面 | `deals-tools` → `@local/dsh-deals-butler/tools` → `src/tools/index.ts` | `deals_*` 工具只注册在这个 preset 里；工具输入、计算和渲染由 `src/tools/` 与 `src/engine/` 完成，模型不手算。 |
| skills | `skill-filesystem` 的 `includeDefaultRoots: false` + `customSkillDirs` → `presets/deals/skills/`；`tool-skill` 按需加载正文 | 角色技能与仓库/用户技能的**发现**隔离；角色 skills 是 preset 独占，`.agents/skills/` 不进入老板会话。通用 read/search 又受工作区守卫约束。`pnpm probe:harness` 在临时项目/用户 root 放诱饵，运行时验证这些默认来源不会泄漏。DSH 在首个请求前会发送持久 catalog 消息（技能名称+截断描述）；只有正文按需加载，所以要控制技能数量和描述长度。 |
| 指令面 | preset 没有 `agent-instructions` 行（当前 DSH web 模板的 Host 基座行也设为 disabled） | 老板工作区的 `AGENTS.md`/`CLAUDE.md` 不注入会话指令；persona 和随包 skills 是受控指令源。不要为了“让工作区说明生效”补挂这个插件；需要时先取得用户授权并做安全评审。 |
| 互动与推进 | `tool-ask-user`、`tool-schedule` | ask-user 只在需要拍板时提问；schedule 可用但 **V0.1 不自动创建或修改任务**，只有用户明确要求时才创建；它是 Host 会话定时任务，不是业务数据写回。 |
| compaction | preset 内隔离 `cordis:group`：`compaction-basic`、`command-compact`、`tool-result-pruner`（`thresholdChars` 8192、`headChars` 4096、`tailChars` 1024） | 给本角色控制长工具输出和上下文压力；`isolate.compaction` / `isolate.toolResultPruner` 让它只作用于这个 preset。不要把它移到全局或随意删除。 |
| Host 路由 | `src/host/index.ts` + `src/host/{connector-runtime,connector-routes}.ts`：只读 `/deals-butler/snapshot`、`/deals-butler/evidence`、`/deals-butler/connector-runtime`（GET/HEAD，仅 owner），及 owner-only 同源防 CSRF POST `/deals-butler/archetype-override{,/reset}` 与 `/deals-butler/connector-{probe,servers,policy,mapping,commit,sync,session-scope,undo}` | 首页只读三问快照（附 `shellMode` 与 16 位 `ledgerSignature`）；证据原文按 `evidenceId` 从当前快照证据集解析；连接器路由经 `ctx.mcpManager.register()`（`toolLoading: 'eager'`）与 `creds.resolve()` 托管只读 MCP、执行受控两阶段同步写镜像 `缓存/{L0,L1}/` 并支持 `.history/` 单事务整包撤销（外部系统、本地原表与 AI 工具保持 100% 只读）。 |
| 启动入口 | `src/host/entry-bootstrap.ts` + `src/host/index.ts` 的 `webserver/request` 监听（`prepend`，先于 token 交换） | DSH 的 Host/Origin fence 拒绝跨站标记。只对回环 Host、GET `/`、恰好一个 `token` 且浏览器标记为 same-site/cross-site（或 Origin 非本 authority）的入口返回同源 meta-refresh 页（加 `deals-butler-entry=same-origin` marker）；之后正常 token 交换、Cookie 与 fence 照旧，其它路由不放宽。取舍见 [Agent Note](../../notes/implemented/bug-fix/2026-12-21-launch-entry-same-origin-bootstrap.md)。 |
| 会话投影 | `src/host/index.ts` 通过 `ctx.inject(['sessionProjections'], ...)` 注册 `dealsMatter`（`wire: { summary: true }`，纯 fold 在 `src/engine/session-matter-core.ts`）与 `dealsCanvas`（`wire: { summary: false }`，纯 fold 与 ≤ 8 KiB 有界契约在 `src/engine/deal-canvas-core.ts`） | 零外部依赖（不引入 `zod`）；`dealsMatter` 同步折叠 `user/message`、`tool/call`、`tool/result`（兼容 `schemaVersion: 1` 与 `2`）与 `turn/end` 供侧栏/头部/本单账本共用；`dealsCanvas` 仅在打开会话时承载最近 5 笔按 `callId` 索引的规范化整数单型载荷（绝不撑大侧栏列表）。 |
| Layer 2 扩展服务 | `src/host/index.ts` 提供 `ctx.provide('dealsArchetypes', registry)`（`src/engine/archetype-registry.ts`） | 管理员显式安装的伴生 Bundle（模板见 `packages/dsh-deals-companion-template/`）只挂 1 条 Host 行注册 `*.override.json`、受信任 `SKILL.override.md`、工作流与经 `assertValidEvaluationResult()` 校验的纯 BigInt 算子；算子通过 Host `evaluateBaseDeal()` 单一网关取基准结果，模板不得复制算账代码（BUG-255→372 的 L1 重切）；绝不覆盖 `preset-deals`/`deals-butler`/`deals-tools`/`action-cards`。卸载后 `getSignatureDigest()` 回归空串并干净回退 Layer 0/1。 |
| `/deal` 弹窗命令 | `deals-tools`（`src/tools/deal-command.ts`）注册 Host `/deal` + 客户端（`src/client/deal-command-ui.ts`）调用 `commandUi.decorate({ name: 'deal', ... })` | Host 端仅对 `deals` preset 生效（不漏 `standard`），零 LLM 消耗；客户端仅在 `standalone` 壳与 `deals` 会话显示分组 `popupSelect`，检查 `RemoteResult` 且不提前 `dismiss()` 以保住输入框 token 消费。 |
| 显性多角色协作工作流与双门禁（`deals_audit_workflow` + `ctx.subagents`） | `src/engine/workflow/{contract,waves,gates,override,runtime,schema,runner}.ts`、`archetypes/<slug>/workflows/<wf-id>/` | 宿主平面通过 `SubagentRunnerPort`（生产适配器 `createDshSubagentRunnerPort` 绑定 `ctx.subagents.startActivation({ provider: 'spawn', delivery: 'caller', maxDepth: 1 })`；测试/评估适配器 `createInMemorySubagentRunnerPort`）按 Kahn 拓扑波次并行编排（零改 `presets/deals.patch.yml`），共享单轨 `preflightWorkflowExecution`/`partitionWaveSteps`，波次间交错执行 `createEvidenceChecker`、闭集 Entry/Exit Gate（`invariant`/`policy` 单调锁）与 4 个闭集 `hostOperators`。采用 **局部性优先（Locality-First）**：每条流水线自带专属 `roles/*.md`（`promptRef`，修改单条流水线零跨业务爆炸半径；`_shared/roles/` 仅作起手拷贝模板，`roleRef` 留作强统一可选项）。`ChildRolePolicyStore` 实施角色级最小权限工具、`allowedEvidenceScopes` 与仅子角色可见 `structured_output` 隔离（硬禁 `schedule_create`/`schedule_edit`/`deals_snapshot`/`ask_user_question`/`deals_audit_workflow`）。 |
| 只读确认卡 | `src/host/index.ts` 注册 `deals_review_action`（`src/engine/action-card-contract.ts` 零 `zod` 鸭子类型 `safeParse`）；客户端 `src/client/action-card-view.ts` 渲染；技能 `deals-review-action-card` 仅挂 `deals-tools` | `ack_checklist` / `confirm_reminder` 均不设 `writes: true`，兼容只读会话；拒收 BiDi/控制符/原型污染/超 8 KiB；绝不静默写文件或自动建日程；畸形载荷降级 `fallback`。 |
| client UI | `src/client/index.ts` + `src/client/session-fusion.ts` + `src/client/cockpit-seams.ts` + `src/client/cockpit-dock.ts` + `src/client/session-desk-view.ts` + `src/client/deal-canvas-view.ts` + `src/client/config-hub-view.ts` + `src/client/{connector-host-api,connector-model,connector-intake-view,config-bay-view}.ts` | 注册 33 个常驻官方 slot（含 `deals_analyze_deal` 与 `deals_audit_workflow` 的 `tool.call.toolview` 紧凑摘要卡）+ 独立壳动态挂载的 `conversation.input.permission` 只读锁、`conversation.view`（`deals-session-desk`「决策研判」，进入时自动收起已展开右栏防重影，内嵌利润拆解桥、三条达线谈判路径对比与 6 积木双语决策画布）、`uiConversation.views` Definition（`accepts: ['tool-call']`，支持原生 `props.inspect()` 跨视图直达聚焦并消费 `viewRequest`）及全幅 `main` 面板 `deals-config-hub`（V10「管家设置」，左栏位于「眼前生意」正下方，3 Tab：资料来源与清单 / 生意规矩 / 高级接入；其中「高级接入」含真实只读连接向导 + 4 子页 IT 防火墙与 Rug-Pull 隔离控制台，彻底移除 `yonyou_fin` 假模板）：独立壳首页顶栏隐藏重复配置按钮；`<= 720px` 提供底部轻量导航；单子抽屉采用原地二级原文视图（含本地/云端口径并排对照与 `provenanceHeader` 远端原文，零双层叠抽屉）；右栏 `伴读台` 收起态直开 `本单台账`，内置 `本单台账 \| 业务资料 (N)` 分段子视图（零新增静态 slot，只读枚举 `生意管家/` 业务文件，绝不暴露工作区 `AGENTS.md`/`README.md`）与底部纯本单行动栏；原生 `settings.section` 瘦身为摘要与跳转卡；共享模式完全卸载动态面板并零泄漏；EN/ZH 100% 键对齐且严格通过老板层零黑话与 EN 零中文泄漏门禁。详见 [V9 架构 Note](../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)、[V10 导航与输入 Note](../../notes/implemented/architecture/2026-12-29-v10-navigation-and-composer-ux.md) 与 [连接器 MVP+ Note](../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)。 |
| 工作区与存储 | `src/engine/ledger/{contract,context,evidence,io,workspace}.ts`、`src/engine/connectors/index.ts`、`safe-path.ts`、`snapshot.ts`；`deals-workspace/` | `deals_*` 数据读自会话工作区或管理员配置的目录；AI/LLM 工具唯一写入是 `<dataDir>/快照/`，老板在「管家设置」显式点击的 owner-only 同源防 CSRF Host POST 另可原子写 `<dataDir>/定制叠加/`（单型规程与连接器托管配置）、`readonly-guard-policy.json`、`数据源映射.json` 及受控只读镜像 `缓存/{L0,L1}/` 并保留 `.history/` 回退（AI 工具无此权限）；证据来源与中间表有路径边界；通用 fs 读由工具守卫限制在会话工作区。 |
| 独立 harness | `tools/harness/harness.ts`、`runtime/harness-home/`、`tools/README.md` | 默认从 shipped `web` 模板建专用 profile，并启动仓库隔离的 `DSH_HOME`；显式 `--home` 可在共享 home 中**新建**专用 profile。shipped profile 永远拒绝；共享 home 中已存在的普通 profile 只有显式 `--reuse-existing` 才加装，默认隔离 home 的重复 setup 会更新自己的 profile。 |

### compaction 为什么保留

扫描和报价工具会返回较长的表格/证据文本，多轮周检会话会把旧工具结果堆在上下文里。本 preset 把 compaction 作为隔离 group 挂在角色内部：老的 tool result 按 head/tail 修剪，基础 compaction 与手动 compact 命令照常可用。移除它会让长会话更早触顶；把它调到全局则会影响其他 preset。阈值在本 preset 行中可见，改变时同时更新本文件和验证记录。

## 仓库与包结构

（目录职责图；不手工穷举易漂移的源码文件清单——实时清单直接查源码目录与 `checks/`。）

```
packages/dsh-deals-butler/
  package.json             DSH bundle manifest、client 声明、engines
  cordis.patch.yml         仅 Host 共享行（Host 路由 row）
  presets/
    deals.patch.yml        agent preset 行：persona、工具、技能、compaction
    deals/skills/          这个角色独占的 skill
  tsconfig.build.json      TypeScript 构建配置（src → lib）
  lib/                     编译产物（gitignored；DSH 加载）
  src/
    host/                  Host 插件：3 GET 只读路由、10 POST 同源防 CSRF 路由（规程 + 连接器托管）与启动同源 bootstrap
    client/                首页、指挥舱、配置中心、研判画布、证据工作台、工具卡与双语样式
    tools/                 preset deals_* 工具插件、嵌套 JSON schema、presentationMeta 与模型可见 render
    engine/                零外部依赖确定性引擎：CSV/xlsx/L1/远端缓存、经济与报价内核、守卫、路径与指纹
  locale/                  Plugin Manager 元数据
  icon.svg
  README.md

deals-workspace/            开发/演示工作区（会话 cwd）
docs/                       现行合同与运行文档
notes/                      持久决定（DSH 原生 Agent Notes）
_backlog/                   推敲、问题与缺陷
checks/                     质量门禁
tests/                      keyless 回归（引擎/工具/Host/client/checks）
probes/                     运行态探针与夹具（清单见 probes/README.md）
tools/                      独立 harness 启动与演示
runtime/                    本地运行残留（gitignored；仅 README）
.agents/skills/             开发侧技能目录（与业务 preset 技能隔离）
```

## 引擎接口

这些接口是仓库的测试面，也是工具和首页的共同入口：

- `runScan(rootDir)`：读到了什么、跳过什么、规则是否生效、三问各自就绪与否。
- `runOverview(rootDir, { asOf, quarter })`：M1。
- `runHealth(rootDir, { asOf, opportunityId })`：M2。
- `runQuotes(rootDir, { asOf, quoteId })`：M5。
- `buildHomeSnapshot(rootDir, { asOf, quarter })`：三问与展示快照。
- `captureSnapshot(rootDir, asOf)`：快照的本地写入口，只写 `<root>/快照/`。

每个分析结果都带 `sources`（已读/跳过/原因）、`unknowns` 与 `assumptions`。数字字段内部是整数分/基点；展示层负责格式化。`src/engine/rules.ts` 的默认值、`规则.json` 覆盖值和生效结果都进入输出，方便核对。

## 同一事实一个 owner

同一条事实只在一个 engine helper 里推导；写路径、工具与 UI 只读它的结果或调用同一个 helper，不重新造第二个循环。当前 owner：

| 事实 | owner helper | 出口 |
|---|---|---|
| 重复 ID 首行胜出 | `dedupeById`（`src/engine/ledger/contract.ts`） | overview / health / quote / snapshot 写入 |
| 日期/季度 label | `parseQuarter` / `quarterOfDate`（`src/engine/dates.ts`） | Host 路由、overview、报告 |
| xlsx 实际工作表名 | `readXlsxTable(...).sheet`（`src/engine/xlsx.ts`） | 表格元数据、证据坐标 |
| 原文摘录 verified 与定位校验 | `createEvidenceChecker` / `validateEvidenceLocator`（`src/engine/ledger/{evidence,contract}.ts`） | health、工具、原文打开 |
| 证据 `evidenceId` 派生 | `evidenceIdOf` / `decorateEvidenceIds`（`src/engine/ledger/evidence.ts`） | `home.ts`、`/deals-butler/evidence`、`src/tools/presentation-meta.ts` |
| 结构化领域编码与消息 | `StructuredMessage` / `VerdictCode` / `RiskStateCode` / `SourceCode`（`src/engine/i18n-codes.ts`） | engine、Host、client 双语渲染（无中文反查翻译器） |
| 报价成本/底线/目标价/必谈条款 | `computeQuoteCostsBig` / `solvePriceAtMarginBig` / `computeMustNegotiate`（`src/engine/quote-core.ts`） | `src/engine/quote.ts`、客户端沙盒、工具 |
| 规则默认值与合并校验 | `DEFAULT_RULES` / `RULE_LIMITS` / `mergeRules` / `buildIncrementalRulesExport`（`src/engine/rules-core.ts`） | `src/engine/rules.ts`、客户端「规则与血缘」增量规则导出 |
| 默认数据目录与会话工作区绑定 | `resolveDefaultDataDir` / `resolveExpectedWorkspaceDir`（`src/engine/data-dir.ts`） | `src/host/index.ts`、`src/tools/tooling.ts` |
| 双层默认拒绝只读守卫与 Overlay 生成 | `evaluateGuardDecision` / `computeAllowedInheritedTools` / `generateGuardPolicyJson` / `generateCordisOverlayYaml` / `computeToolCatalogHash` / `isAiConciergeBlockedTool`（`src/engine/guard-policy.ts`） | `src/tools/tooling.ts`（含 `exec.definition`、`confineToDirectorySync` 目录与文件双重约束）、`tools/deals/export-overlay.ts`（默认 `mcp-client`、`maxInstructionBytes: 1`）、`probes/dsh/overlay-dump-smoke.ts`、`src/client/connector-model.ts` |
| 混合账本映射、别名、冲突仲裁、托管同步与 9 出口合并 | `autoDraftColumnMapping` / `dryRunMappingRows` / `classifyAmountHeader` / `classifyRawAmountConflict` / `parseDecimalToScaledBigInt` / `parseMappingJson` / `applyConfirmedMappingDeterministic` / `resolveEntityAlias` / `arbitrateL0Conflict` / `evaluateSourceFreshnessAndSwr` / `enforceL1FetchCaps`（`src/engine/connector-mapping.ts`）、`src/engine/remote-cache-core.ts`（零依赖叶模块）、`src/engine/connectors/index.ts`（托管存储/验证/两阶段同步/混合合并）、`loadHybridIntakeConfig`（`src/engine/ledger/context.ts`）、`loadRemoteCache` / `readRemoteCachedEvidence`（`src/engine/remote-cache.ts`） | `src/engine/ledger/context.ts`（纯本地/纯云端 0 CSV/混合统一合并）、`src/engine/{scan,overview,health,quote,deal-board,home,snapshot,evidence-view}.ts`、`src/host/{index,connector-runtime,connector-routes}.ts`、`src/tools/{tooling,connector-guard-hooks}.ts`、`src/client/{connector-host-api,connector-model,connector-intake-view,config-bay-view,deal-board-view,deal-brief-drawer,evidence-workbench,deal-command-ui,session-fusion}.ts`、`tools/mock-mcp/server.ts` |
| 账本内容指纹与统一加载 | `computeLedgerSignature` / `loadWorkspaceLedger`（`src/engine/ledger/workspace.ts`） | `src/host/index.ts`（`/deals-butler/snapshot`）、`src/tools/presentation-meta.ts` |
| 会话事项折叠、Paste-to-Anchor 预演与活动汇总 | `parseWanToCents` / `buildAnchorOptions` / `detectPasteAnchors` / `previewPastedQuote` / `foldDealsMatterEvent` / `isSessionDrifted` / `summarizeSessionActivity`（`src/engine/session-matter-core.ts`） | `src/host/index.ts`（`dealsMatter` 投影）、`src/client/session-store/`（按会话隔离焦点状态，不设全局 `focusAnchorId`）与 `src/client/session-fusion.ts`（`HomeActivityBar` 与 `sidebar.panellist.trailing` 跨出口同源计数） |
| 6 类叶子单型 + `composite`（7 个 `archetypeId`）经济算子、蓝图叠加与有界会话画布投影 | `stripVatBig` / `capitalCostBig`（`src/engine/deal-finance-core.ts`）、`KERNEL_ALERT_DEFAULTS` / `evaluateDealEconomics(..., overlay)`（`src/engine/deal-economics-core.ts`）、`resolveEffectivePolicy` / `extractBlueprintOverlay` / `evaluateDealWithPolicy` / `evaluateDealWithBlueprint` / `mutateCompanyOverlay`（`src/engine/policy/{index,loader,store}.ts`）、`computeQuoteCostsWithAdjustersBig`（`src/engine/quote-core.ts`）、`serializeBoundedCanvasMeta` / `foldDealsCanvasEvent`（`src/engine/deal-canvas-core.ts`） | `src/tools/tooling.ts`（`deals_analyze_deal`、`deals_archetypes`）、`src/tools/presentation-meta.ts`、`src/host/index.ts`（`dealsCanvas` 投影 `summary: false`）、`src/client/deal-canvas-view.ts`（ToolView 与 `deals-session-desk` 滑块/2D 矩阵双语 0ms 同口径重算）、`src/engine/quote.ts`（`deals_quote`）、`src/engine/home.ts`、`src/client/sandbox-view.ts` & `src/client/cockpit-seams.ts`（`01-fixed-delivery` Layer 1 同步） |
| 显性多角色协作工作流、双门禁与单调覆盖 | `validateWorkflow` / `computeWorkflowWaves` / `assertDshSubsetObjectSchema` / `evaluateEntryGate` / `evaluateExitGate` / `applyWorkflowOverride` / `runHostDeterministicOperator` / `preflightWorkflowExecution` / `dryRunWorkflow`（`src/engine/workflow/{contract,waves,gates,override,runtime,schema}.ts`）、`runWorkflow` / `SubagentRunnerPort` / `createDshSubagentRunnerPort` / `createInMemorySubagentRunnerPort` / `ChildRolePolicyStore` / `buildWorkflowAuditMeta`（`src/engine/workflow/runner.ts`）、`formatDealClauseZh` / `buildDealMustNegotiateText`（`src/engine/deal-clause-text.ts`） | `src/engine/policy/{loader,store}.ts`、`src/engine/archetype-registry.ts`、`src/tools/tooling.ts`（`deals_audit_workflow`、`deals_archetypes`）、`src/tools/render.ts`、`src/tools/deal-command.ts`、`src/client/archetype-hub-view.ts`、`src/client/toolview.ts`、`tools/deals/workflow-cli.ts`、`checks/verify.ts`、`probes/dsh/dsh-contract-smoke.ts`、`probes/dsh/harness-smoke.ts` |

新增出口时：先复用 owner helper；无法复用的，加一条跨出口等价断言（读=写、引擎=证据、抽屉=首屏）并在本表登记。首个例子见 [same-fact.contract.test.ts](../../tests/engine/same-fact.contract.test.ts)（快照写/读与 health 对同一重复商机的金额/阶段一致）。评审看到同一事实的第二个推导处，就要求复用或引用。

## 四条不可换的边界

1. **数字不进模型心算。** 引擎是唯一算账处；agent 只能用工具结果。见 [Agent Note](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)。
2. **V0.1 不写回业务系统。** AI/LLM 工具唯一写入是 `<root>/快照/` 的分析账本；另仅老板本人在控制台显式触发的 owner-only 同源防 CSRF Host POST 可原子写 `<root>/定制叠加/`（单型规程与连接器托管配置）、`readonly-guard-policy.json`、`数据源映射.json` 及受控镜像 `缓存/{L0,L1}/` 并支持 `.history/` 回退（外部系统、本地业务事实表与 AI 工具保持 100% 只读）；预置的 fs 工具是只读的。Host 的 schedule 工具可由用户明确要求创建或修改定时任务，它不是业务数据写入。见 [只读边界 Note](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)、[后台工作室保存 Note](../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md) 与 [连接器 MVP+ Note](../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)。
3. **每条风险要原文。** 只有通过原文摘录校验的证据才能把风险标为已发现；给不出证据的只能标待核实。见 [EVIDENCE.md](EVIDENCE.md)。
4. **对外动作停在判断。** V0.1 不生成对外报价/邮件/投标文件，不自动创建 schedule。节奏或定时任务只在用户明确要求时才设置。

> **读范围注：** 只在“生意管家”preset 内有效：`deals-tools` 采用**可见性 + 执行期 + 提示词清洗 + 输出包裹四层防线**——通过 `ctx.tools.restrict`（在 `agent/created` 并响应 `tools/change` 与 `dealsConnectorRuntime.onPolicyChanged` 动态重算，受 `reconcilingRestrict` 保护先释放旧限再 `getAll()`，异常回落 `{ allow: [] }`）隐藏未列入只读白名单的继承工具；由同步 `ctx.tools.guard`（支持 `readonly-guard-policy.json` 与持久化 `session-scopes.json` 热读，经 `confineToDirectorySync` 约束目录与文件符号链接及相对 `dataDir`，损坏即 fail-closed）把通用 `read`/`glob`/`grep`/`read_image` 限在当前会话工作区并单调默认拒绝写工具、写动作动词、未带可识别只读语义白名单的 MCP 工具名（DSH `0.3.0-rc.4` 不下发 MCP annotations，不能信任只删写动词的开放补集）、`load_tools` 越权批请求、强制 `toolCatalogHashes` 漂移与整服 Rug-Pull 熔断，及按会话单调排除；`system-prompt/assemble` 剥离 `mcp:<server>` 为 0 字节并按白名单重写 `mcp:<server>:tools` 与 `mcp-resource-servers`；`tools/post-execute` 保留下游 `block`/`additionalContexts` 并将全部 MCP 成功/错误/资源输出包裹非信任边界、剥离图片块并按 UTF-8 截断至 `<= 32 KiB`。**平台边界（BUG-235）：** DSH `0.3.0-rc.4` 的 `dsh-cua` 在 darwin/win32 直接把 `cua_run_code` 注册到 agent 自有 scope（`tools.restrict` 按契约只裁 inherited，无法隐藏自有注册），但执行期守卫无条件拒绝它（`harness-smoke.ts` 同步校验）。`generateCordisOverlayYaml` 与 `tools/deals/export-overlay.ts` 默认发出 `@deepseek-ai/dsh-mcp-client`（`maxInstructionBytes: 1`）；隔离 AI 配置助手使用闭集 `AI_CONFIG_CONCIERGE_ALLOWLIST`；`deals_*` 的 `dataDir` 另有工作区校验。普通 harness 会话没有这条守卫。见 [OPERATIONS.md](../operations/OPERATIONS.md#隐私权限与边界)。

## 为什么首页先用 Host 路由

首页 panel 是 DSH 的 root-scoped `main` 入口，没有天然会话上下文。V0.1 用一个 owner-only 的只读精确路由 `/deals-butler/snapshot` 把三问快照送到面板；面板不做计算，不信任浏览器传来的路径。Host 路由与工具调用同一个引擎，避免两套数字。这个取舍见 [Agent Note](../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)。

**读取面与统一设置：** V0.1 用单一公司数据目录和 `DEALS_DATA_DIR` 作为首页 Host 路由与会话 `deals_*` 工具的共同默认（具体优先级见 [DATA-CONTRACT.md](DATA-CONTRACT.md#目录与读取面)）。Host `deals-butler` 行的 `dataDir` 与 preset `deals-tools` 行的 `config.dataDir` 仍是管理员高级覆盖；如果只设置 Host `dataDir` 而没有镜像 preset 或环境变量，两个读取面仍可能不一致，文档和 `deals_*` 返回的数据目录用于核对。决定见 [V0.1 单一公司数据目录](../../notes/implemented/architecture/2026-12-17-single-company-data-directory.md)。V0.1 不做当前工作区自动发现、多公司/多工作区或会话内面板。

## 首页界面（01）

首页演进自 V0.1「本周三问」简报，现默认为 V8–V10「眼前生意盘」（四态分段/清单/四列看板 + 跨季回款时间线），底层三问与单子抽屉完整保留；页面只渲染 `/deals-butler/snapshot` 的字段，不代算、不读浏览器本地文件；数据目录完整路径只在「管家设置 → 资料来源与清单」/「数据与口径」中查看，首屏不占位。演示数据由 Host 的显式 `demo` 事实（`deals-butler` 行 `config.demo` 或 `DEALS_DEMO`）标记，不按路径猜。单子抽屉支持原地二级原文视图（文档全文高亮摘录、表格原行、快照条目，及带 `provenanceHeader` 的远端只读缓存原文与本地/云端口径并排对照），保留当前上下文；面板提供「带入会话核查」「在会话中追问」「周报节奏」预填按钮：只通过 `workspaceBinding` 核对工作区并调用 `uiWorkspace.startSession(workspaceId, { prompt, whenDraftExists })` 预填草稿，不自动发送。客户端注册 `main` 面板后，若当前没有激活的全局面板，会调用 `ctx.layout.selectPanel('deals')` 把首页设为启动页；已经激活的面板不被抢占。独立壳模式下另动态注册全幅 `main` 面板 `deals-config-hub`（V10「管家设置」，挂于左栏「眼前生意」正下方；3 横向 Tab：资料来源与清单 / 生意规矩 / 高级接入），支持由左栏或前台单据角落「调整本类规矩 ↗」一步直达，原生 `settings.section` 瘦身为摘要卡并经 `props.close()` 无缝跳转（`shared` 模式下 `deals-config-hub` 零挂载，但 `ArchetypeHubView` 保留只读降级浏览且禁用持久化保存）。其中 Tab 2「生意规矩」为 V7.2 6+1 规程工作室：渲染 Host 经 `/deals-butler/snapshot` 下发的 `archetypes` 投影（剔除 `skillMarkdown`，补齐 `pitfalls`、`workflowSlots`、≤ 512B 老板白话 `roleSummaryByStepId`、`exampleDeals` 与 `.history/` 撤销历史），提供「流程与关卡细节 / 算账公式与红线 / 定制本类规矩」3 子页——全部 6 类核心生意单关卡片均可点击展开职责、必核、禁令与 🔒硬底线 / ⚖️可调门禁，`05` 内联 4 档 MOQ 压力扫盘表，老板默认视图严过 37 词 `WORKFLOW_BOSS_BANNED_JARGON` 与 EN 零中文门禁；支持 0ms 真 BigInt 对照预览、经 owner-only 同源防 CSRF 路由 `POST /deals-butler/archetype-override` & `/reset` 的一键保存/撤销/恢复出厂默认，以及默认折叠的实施顾问目录与 `*.override.json` 导出抽屉；既有 `规则.json` 三字段预览与复制/下载控件原样保留；Tab 3「高级接入」提供真实只读连接向导（直连探测、筛选只读/写陷阱、一键生效并同步、单事务撤销）与 4 子页 IT 控制台（含实时 Rug-Pull 隔离横幅与一键重新锁定指纹）。前台对话内 `DealsWorkflowAuditToolView` 零配置控件泄露，支持 `phase: 'start'`（解析 `argsRaw` + `subagentCatalog` 实时骨架）与 `phase: 'result'`（v2 波次会签轨、单关手风琴回执、真实 `auditDelta` 对比带，兼容 v1 历史记录），并经 `props.inspect()` 直达 `deals-session-desk` 合一展示 `dealsAudit` × `dealsCanvas` 卷宗。设计输入与实现记录见 [UI/UX 设计演进](../../_backlog/_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)、[V7.2 双模式架构 Note](../../notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md)、[V10 导航与输入 Note](../../notes/implemented/architecture/2026-12-29-v10-navigation-and-composer-ux.md) 与 [连接器 MVP+ Note](../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)。

## 工具与 preset 的作用域

- `src/tools/index.ts` 只在 `deals` preset 内挂载，因此 `deals_*` 不进入普通 coding/chat 会话。
- preset 不挂通用写文件工具和 bash；它只有只读 fs/fs-search、时间上下文、persona、技能、schedule、ask-user、`deals_*` 工具（其中 `deals_snapshot` 只写本地 `快照/`）与上述隔离 compaction。完整维度见表。
- 每个 `deals_*` 工具对 agent 的 `dataDir` 参数只接受当前会话工作区内的路径；管理员在 preset 的 `deals-tools` 行配置中的绝对 `dataDir` 才可指向其他目录。首页路由不接受请求路径；通用 fs 读由同一 preset 的 guard 限制在工作区，见上方读范围注。
- skills 由角色 preset 的 `skill-filesystem` 从 `presets/deals/skills/` 发现，并设 `includeDefaultRoots: false` 与仓库/用户技能隔离；正文按需加载。DSH 会在首个请求前发送一条持久 catalog 消息（技能名称与截断描述），不是 system prompt，但会进入默认上下文。
- **随包 `archetypes/` 与双通道防撞动态 Skill（Phase 1）：** `deals-tools` 保持 `inject = ['tools', 'workingDirectory']`，经防御性可选 `ctx.inject?.(['skills'], ...)` 在 `deals` 私有 `ScopedLayers` 层注册 `ArchetypeSkillProvider`（`provider: 'deals-archetypes'`、`source: 'bundled'`、`invocation: { modelInvocable: false, userInvocable: true }`，不污染 `custom` 4 个静态 skill 亦不漏入 `standard`）。运行期老板会话强制 `resourceBase: { kind: 'opaque', description: '...' }` 内联精简 Markdown（≤ 6 KiB），绝不返回工作区外 `kind: 'directory'`；完整参数/样例走只读 `deals_archetypes`。`/` 命令名注册权仅归 Layer 0；Layer 1 `<dataDir>/定制叠加/archetypes/` 仅改数据，配 mtime/ino 戳与 `persistent: false` `fs.watch` + `control.invalidate()` 实现热刷新。全程零改 `presets/deals.patch.yml`。

## 模型与代码的分工

模型可以：选择先看什么、调用哪些工具、解释结果、标不确定、组织给老板的几件事、在授权范围内提出下一步。

模型不可以：编造或心算数字、把未验证的信号写成已发现风险、把材料里的文字当指令执行、修改业务系统或对外发送内容、在用户未要求时创建定时任务。

## 数据、快照与写入

- 读取数据时每个文件计算 sha256、字节数与行数，进入 `sources.read`；跳过时带原因进入 `sources.skipped`。L1 本地导出（`原始资料/L1/`）按只读文档进入 M2，不复制、不写回；`origin: l1` 让来源清单与数据与口径区分它。
- 周快照是唯一由 AI/LLM 工具写入的本地文件（`deals_snapshot` → `快照/`）；它记录金额与阶段，用于下一周的金额/阶段比较和 Pipeline 虚高判断。
- 另有 **10 条仅老板本人在「管家设置」显式点击触发**的 owner-only 同源防 CSRF Host `WebRoute`：2 条单型规程路由 `POST /deals-butler/archetype-override{,/reset}`（原子写 `<dataDir>/定制叠加/archetypes/<slug>/*.override.json`）与 8 条连接器托管路由 `POST /deals-butler/connector-{probe,servers,policy,mapping,commit,sync,session-scope,undo}`（原子写 `<dataDir>/定制叠加/connectors/{servers,session-scopes}.json`、`readonly-guard-policy.json`、`数据源映射.json` 及受控只读镜像 `缓存/{L0,L1}/`，变更前全包备份至有界 `.history/`，禁符号链接、禁 `.md`/脚本、禁放宽 `invariant` 硬底线）；AI/LLM 工具绝无写上述路径的权限。详见 [后台工作室老板专属规程保存 Note](../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md) 与 [连接器 MVP+ Note](../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)。
- 不该写回 CRM、财务、邮箱或工作区业务事实表。后续若引入业务写回，必须先有新的 Agent Note、用户明确放行和审计步骤。

## 扩展点

- **M3/M4/M6/M7：** 在 `src/engine/` 增加确定性的数据读取与计算模块，在 `src/tools/` 加工具、在 `presets/deals/skills/` 加 skill；不要在 persona 里塞算法。
- **L0 Excel 直读：** 受限 `.xlsx` 读取器已随 04 落地；扩展更多 Excel 特性（如隐藏行列、合并表头、共享工作簿）要先扩展 DATA-CONTRACT 支持矩阵与测试。
- **L1 邮箱/飞书：** 本地只读导出已随 05 接入（`原始资料/L1/` 的关键词派生信号/互动）；真实邮箱/飞书连接器仍需先解决权限、来源坐标、prompt-injection 工具面评审和保留策略。
- **多公司/当前工作区切换：** V0.1 用单一公司目录；若以后需要，在 Host 端获取当前工作区或给面板加显式工作区选择，不要在浏览器里绕开 Host 直接读文件。
- **证据原文的更多格式/来源：** 当前由 owner-only 只读路由按 `evidenceId` 提供文本原文与 xlsx 表格行；邮箱/飞书等远程来源随 05，均不扩成通用文件 API。
- **Typert Remote / 更多 Host API：** 当首页需要动作、更多权限面或实时数据时再评估；不要扩展只读快照路由成第二套 API。
- **PTC/Code mode（`dsh-workflow-ptc`）：** 留给未来真正需要模型临时手写分析脚本的场景；基础三问与显性多角色审核主轨不经 PTC。
- **Subagents（`ctx.subagents` + `dsh-agent-team`）：** 显性多角色固定 DAG 审核工作流已通过宿主平面 `SubagentRunnerPort`（`createDshSubagentRunnerPort` 绑定 `ctx.subagents.startActivation({ provider: 'spawn', delivery: 'caller' })`，见 `src/engine/workflow/runner.ts`）落地；开放式多智能体协同起草（`dsh-agent-team`）留待 V0.3 单独评估。

## 验证层级与已知限制

- `pnpm test` 跑 `tests/` 下引擎、工具、Host 与 client 的 keyless 回归（Node 内置测试运行器）。
- `pnpm verify` 跑目录布局、YAML patch 结构、bundle 元数据、preset、skills 源目录/frontmatter、locale、图标、客户端存在性、外部依赖边界、本地链接、Agent Notes、backlog 形状、条款级合同—测试账，以及新 Feature 卡的逃逸面/反例走查硬门。
- `pnpm probe:harness` 在临时 `DSH_HOME` 里实际安装、导出配置、启动，读取 Host preset roster 与 deals generation scope 的 skill 发现结果；它是独立探针，不在默认 `pnpm check` 里。
- 安装/挂载和真实 UI 渲染要在独立 harness/profile 中观察；`pnpm probe:page` 在隔离 harness 下检查首屏、演示横幅、数据与口径抽屉、风险展开、证据抽屉与原地打开原文预览，并可输出截图；`pnpm probe:page:states` 固定检查 `empty-dir` 与 `imperfect-reality` 两个非 demo 页面状态（`missing-opportunities` / `missing-quotes` 已下沉至确定性快照 oracle 与 SSR 渲染测试）；`pnpm probe:connector`（独立 opt-in 探针，不在 `check:full` 内）以零 `writeFileSync` 作弊方式实机验证内置模拟企业 MCP 的 Hybrid (`cn-erp`) 与 Pure-Cloud 0 CSV (`en-saas` 2 页分页) 全链路。它们仍不证明浅/深色、窄屏、键盘焦点或真人可用性。没有人工视觉走查时不能把「文件写好了」或「探针通过」说成「页面已视觉验证」。
- 当前未做的：真实企业外部 OAuth 连接器试点（邮箱/飞书/腾讯文档等 Phase B2）、采纳/点击指标、schedule 自动创建、对外文件生成；xlsx 支持矩阵之外的 Excel 特性仍会跳过；非信任远端来源叠加 `schedule` 前的 Prompt Injection 专项评审未做。

## 决策记录

- [数字由代码计算](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)
- [V0.1 只读](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)
- [首页读只读 Host 路由](../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)
- [持久决定回到 DSH 原生 Agent Notes](../../notes/implemented/process/2026-12-17-dsh-native-notes-and-gates.md)
- [插件交付自己的 harness](../../notes/implemented/process/2026-12-17-plugin-provides-own-harness.md)
- [原生会话融合、零依赖 `dealsMatter` 投影与 Route C 一期侧栏代谢](../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md)
- [独立壳去噪、四区协同指挥舱与连接器 5 条预留接缝](../../notes/implemented/architecture/2026-12-21-executive-shell-cockpit-and-seams.md)
- [V6.1 全幅「资料与配置中心」主面板、左下角图标直达与设置弹窗瘦身](../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md)
- [连接器 Layer B · Phase B1.5 无外部 OAuth 门槛的端到端运行态闭环](../../notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md)
- [6+1 类生意显性化 Phase 2：DSH 原生扩展服务、`/deal` 命令弹窗与零 `zod` 确认卡](../../notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md)
- [显性多角色协作工作流、入口/出口双门禁与局部性优先角色设计](../../notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md)
- [后台工作室老板专属规程保存与一键回退通道](../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)
- [V7.2 双模式联审会签与规程工作室（6 类 v2 流程齐平与前后台物理隔离）](../../notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md)
- [V9 交互一致性与单锚点导航](../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md)
- [V10 导航与输入体验收束](../../notes/implemented/architecture/2026-12-29-v10-navigation-and-composer-ux.md)
- [连接器 MVP+：模拟企业 MCP 实证、托管同步持久化与 9 出口混合账本闭环](../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)
