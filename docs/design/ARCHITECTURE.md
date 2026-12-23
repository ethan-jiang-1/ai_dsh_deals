# 架构

> 生意管家 V0.1 的框架结构、边界与扩展点。产品意图见 [PRODUCT.md](../product/PRODUCT.md)，数据与计算口径见 [DATA-CONTRACT.md](DATA-CONTRACT.md)，证据规则见 [EVIDENCE.md](EVIDENCE.md)。

## 一句话架构

**确定性引擎算账，DSH 工具和 preset 把账交给 agent，Host 路由把三问交给首页；模型只调用、解释、追问，不负责心算，也不写回任何业务系统。**

```
老板的 生意管家/ 数据
       │  只读 CSV / JSON / Markdown
       ▼
src/engine/{csv,dates,money,rules,data,snapshot}.ts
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
| 完整独立 harness | 专用 `DSH_HOME` + 专用 profile；默认从 shipped `web` 模板组合，不注册到全局 Web profile | `tools/harness.ts`、`docs/operations/OPERATIONS.md` |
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
| Host 路由 | `src/host/index.ts`：`/deals-butler/snapshot` 与 `/deals-butler/evidence`，只读 resource；DSH 提供 GET/HEAD（HEAD 无 body），仅 owner | 首页只读三问快照（附 `shellMode` 与 16 位 `ledgerSignature`）；证据原文按 `evidenceId` 从当前快照证据集解析，不接受路径/`dataDir`；`asOf`/`quarter` 查询参数校验，不写回。 |
| 启动入口 | `src/host/entry-bootstrap.ts` + `src/host/index.ts` 的 `webserver/request` 监听（`prepend`，先于 token 交换） | DSH 的 Host/Origin fence 拒绝跨站标记。只对回环 Host、GET `/`、恰好一个 `token` 且浏览器标记为 same-site/cross-site（或 Origin 非本 authority）的入口返回同源 meta-refresh 页（加 `deals-butler-entry=same-origin` marker）；之后正常 token 交换、Cookie 与 fence 照旧，其它路由不放宽。取舍见 [Agent Note](../../notes/implemented/bug-fix/2026-12-21-launch-entry-same-origin-bootstrap.md)。 |
| 会话投影 | `src/host/index.ts` 通过 `ctx.inject(['sessionProjections'], ...)` 注册 `dealsMatter`（`wire: { summary: true }`，纯 fold 在 `src/engine/session-matter-core.ts`）与 `dealsCanvas`（`wire: { summary: false }`，纯 fold 与 ≤ 8 KiB 有界契约在 `src/engine/deal-canvas-core.ts`） | 零外部依赖（不引入 `zod`）；`dealsMatter` 同步折叠 `user/message`、`tool/call`、`tool/result`（兼容 `schemaVersion: 1` 与 `2`）与 `turn/end` 供侧栏/头部/本单账本共用；`dealsCanvas` 仅在打开会话时承载最近 5 笔按 `callId` 索引的规范化整数单型载荷（绝不撑大侧栏列表）。 |
| client UI | `src/client/index.ts` + `src/client/session-fusion.ts` + `src/client/cockpit-seams.ts` + `src/client/cockpit-dock.ts` + `src/client/session-desk-view.ts` + `src/client/deal-canvas-view.ts` + `src/client/config-hub-view.ts` + `src/client/{connector-model,connector-intake-view,config-bay-view}.ts` | 注册 32 个常驻官方 slot（含 `deals_analyze_deal` 的 `tool.call.toolview` 紧凑摘要卡）+ 独立壳动态挂载的 `conversation.input.permission` 只读锁、`conversation.view`（`deals-session-desk`「决策研判」，取代被 `tools/harness.patch.yml` 禁用的 `ui-trajectory`）、`uiConversation.views` Definition（`accepts: ['tool-call']`，支持原生 `props.inspect()` 跨视图直达聚焦并消费 `viewRequest`）及全幅 `main` 面板 `deals-config-hub`（「资料与配置中心」，4 Tab 整合常用资料接入、已读账本与来源、业务规则口径、高级与 AI 代配，无 `sidebar.panellist` 冗余项）：左侧 `sidebar.panellist` 保持 1 项；左下角 `sidebar.footer.action`（`deals-ledger-dock`）带图标一步直达 `deals-config-hub`（含 60px 窄轨模式）；原生 `settings.section`（`deals-butler`）瘦身为摘要与快捷跳转卡，通过 DSH 原生 `props.close()` 关闭设置弹窗并无感切入 `deals-config-hub`；`deals-session-desk` 内嵌 6 积木双语决策画布（含 0 轴双向现金流图与反自欺不确定标尺）；共享模式完全卸载动态面板并零泄漏；EN/ZH 100% 键对齐且严格通过老板层零黑话与 EN 零中文泄漏门禁。 |
| 工作区与存储 | `src/engine/data.ts`、`safe-path.ts`、`snapshot.ts`；`deals-workspace/` | `deals_*` 数据读自会话工作区或管理员配置的目录；唯一写入是 `<dataDir>/快照/`；证据来源与中间表有路径边界；通用 fs 读由工具守卫限制在会话工作区。 |
| 独立 harness | `tools/harness.ts`、`runtime/harness-home/`、`tools/README.md` | 默认从 shipped `web` 模板建专用 profile，并启动仓库隔离的 `DSH_HOME`；显式 `--home` 可在共享 home 中**新建**专用 profile。shipped profile 永远拒绝；共享 home 中已存在的普通 profile 只有显式 `--reuse-existing` 才加装，默认隔离 home 的重复 setup 会更新自己的 profile。 |

### compaction 为什么保留

扫描和报价工具会返回较长的表格/证据文本，多轮周检会话会把旧工具结果堆在上下文里。本 preset 把 compaction 作为隔离 group 挂在角色内部：老的 tool result 按 head/tail 修剪，基础 compaction 与手动 compact 命令照常可用。移除它会让长会话更早触顶；把它调到全局则会影响其他 preset。阈值在本 preset 行中可见，改变时同时更新本文件和验证记录。

## 仓库与包结构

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
    host/index.ts          Host 插件：/deals-butler/snapshot 与 /deals-butler/evidence
    host/entry-bootstrap.ts  启动 URL 的跨站 token 入口同源 bootstrap（webserver/request）
    client/
      index.ts               首页 React 面板 + 侧栏入口 + 插件导出
      cockpit-seams.ts       Seam #1–#5 纯零依赖契约与安全/预设构建器
      cockpit-dock.ts        左下图标直达坞、动态只读锁、快捷菜单、伴读台、决策研判与配置中心挂载
      config-bay-view.ts     高级与 AI 代配舱（Layer 3）
      config-hub-view.ts     独立壳全幅「资料与配置中心」（4 Tab）
      connector-intake-view.ts 常用资料接入网格（Layer 2）
      connector-model.ts     连接器状态机、草稿与可选远端 RPC 模型
      customization-view.ts  业务规则口径与已读血缘工作室
      deal-canvas-view.ts    单型经济研判画布（0ms BigInt 重算）
      evidence-workbench.ts  右侧证据停靠工作台与原文预览
      globals.d.ts           浏览器全局声明
      helpers.ts             格式化与本地化辅助
      locales.ts             EN/ZH 双语词典
      sandbox-view.ts        报价试算沙盒面板
      session-bridge.ts      会话桥接与周报节奏视图
      session-desk-view.ts   独立壳 conversation.view「决策研判」（四态 + 原地证据）
      session-fusion.ts      会话活动、快捷追问条与融合状态 store
      styles.ts              全局 --dbt-* CSS 令牌与样式
      toolview.ts            工具调用卡片渲染（tool.call.toolview）
    tools/
      index.ts               preset 工具插件入口
      analyze-schema.ts      deals_analyze_deal 嵌套载荷 JSON schema
      presentation-meta.ts   有界 presentationMeta 构建器
      tooling.ts             工具定义、守卫挂载与参数校验
      render.ts              工具模型可见文本
    engine/
      connector-mapping.ts   异构表映射、10,000× 单位守卫、别名与冲突仲裁
      csv.ts                 无依赖 CSV 解析
      data-dir.ts            默认数据目录与工作区绑定唯一 owner
      data.ts                读表、输入哈希、来源清单与混合配置加载
      dates.ts               日期/季度
      deal-canvas-core.ts    8 KiB 有界画布投影与折叠
      deal-economics-core.ts 6 类叶子单型 + composite（7 个 archetypeId）经济算子
      deal-finance-core.ts   税率、附加税与资金成本 BigInt 纯数学
      evidence-view.ts       证据原文读取（文档/表格行/快照条目）
      evidence.ts            证据对象 + 原文摘录校验 + 安全源读取
      guard-policy.ts        双层默认拒绝只读守卫与 overlay YAML 生成
      health.ts              M2
      home.ts                首页三问聚合与 crossBrief
      l1.ts                  L1 本地导出只读扫描与关键词派生
      ledger-signature.ts    16 位 SHA-256 账本内容指纹
      money.ts               整数分/基点运算与格式化
      overview.ts            M1
      quote-core.ts          报价成本/求解器/沙盒纯 BigInt 内核
      quote.ts               M5
      records.ts             商机/互动/信号行解析与 dedupeById
      remote-cache.ts        远端 L0/L1 只读缓存消费器
      risks.ts               M2 风险类别登记表
      rules-core.ts          规则默认值、上下界与增量导出纯逻辑
      rules.ts               默认规则与 规则.json 合并
      safe-path.ts           工作区内路径、真实路径与符号链接 containment
      scan.ts                数据可用性
      session-evidence.ts    进程内会话级证据索引
      session-matter-core.ts 会话事项折叠与 Paste-to-Anchor 预演
      snapshot.ts            周快照读取与唯一本地文件写入口
      table-specs.ts         L0 表头契约
      values.ts              是否/文本解析
      xlsx.ts                无外部依赖的受限 xlsx 读取器
  locale/                  Plugin Manager 元数据
  icon.svg
  README.md

deals-workspace/            开发/演示工作区（会话 cwd）
docs/                       现行合同与运行文档
notes/                      持久决定（DSH 原生 Agent Notes）
_backlog/                   推敲、问题与缺陷
checks/                     质量门禁
tests/                      keyless 回归（引擎/工具/Host/client/checks）
probes/
  harness-smoke.ts         临时 DSH_HOME 的安装/启动/preset/skill 探针
  harness-preset-probe/     只被 smoke 安装的 preset roster/skill catalog 探针 bundle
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
- `captureSnapshot(rootDir, asOf)`：唯一的本地写入口，只写 `<root>/快照/`。

每个分析结果都带 `sources`（已读/跳过/原因）、`unknowns` 与 `assumptions`。数字字段内部是整数分/基点；展示层负责格式化。`src/engine/rules.ts` 的默认值、`规则.json` 覆盖值和生效结果都进入输出，方便核对。

## 同一事实一个 owner

同一条事实只在一个 engine helper 里推导；写路径、工具与 UI 只读它的结果或调用同一个 helper，不重新造第二个循环。当前 owner：

| 事实 | owner helper | 出口 |
|---|---|---|
| 重复 ID 首行胜出 | `dedupeById`（`src/engine/records.ts`） | overview / health / quote / snapshot 写入 |
| 日期/季度 label | `parseQuarter` / `quarterOfDate`（`src/engine/dates.ts`） | Host 路由、overview、报告 |
| xlsx 实际工作表名 | `readXlsxTable(...).sheet`（`src/engine/xlsx.ts`） | 表格元数据、证据坐标 |
| 原文摘录 verified | `createEvidenceChecker`（`src/engine/evidence.ts`） | health、工具、原文打开 |
| 证据 `evidenceId` 派生 | `evidenceIdOf` / `decorateEvidenceIds`（`src/engine/evidence.ts`） | `home.ts`、`/deals-butler/evidence`、`src/tools/presentation-meta.ts` |
| 报价成本/底线/目标价/必谈条款 | `computeQuoteCostsBig` / `solvePriceAtMarginBig` / `computeMustNegotiate`（`src/engine/quote-core.ts`） | `src/engine/quote.ts`、客户端沙盒、工具 |
| 规则默认值与合并校验 | `DEFAULT_RULES` / `RULE_LIMITS` / `mergeRules` / `buildIncrementalRulesExport`（`src/engine/rules-core.ts`） | `src/engine/rules.ts`、客户端「规则与血缘」增量规则导出 |
| 默认数据目录与会话工作区绑定 | `resolveDefaultDataDir` / `resolveExpectedWorkspaceDir`（`src/engine/data-dir.ts`） | `src/host/index.ts`、`src/tools/tooling.ts` |
| 双层默认拒绝只读守卫与 Overlay 生成 | `evaluateGuardDecision` / `computeAllowedInheritedTools` / `generateGuardPolicyJson` / `generateCordisOverlayYaml` / `computeToolCatalogHash` / `isAiConciergeBlockedTool`（`src/engine/guard-policy.ts`） | `src/tools/tooling.ts`（含 `exec.definition`、`confineToDirectorySync` 目录与文件双重约束）、`tools/export-overlay.ts`（默认 `mcp-client`、`maxInstructionBytes: 1`）、`probes/overlay-dump-smoke.ts`、`src/client/connector-model.ts` |
| 混合账本映射、别名、冲突仲裁、SWR 与 L1 封顶 | `autoDraftColumnMapping` / `dryRunMappingRows` / `parseMappingJson` / `applyConfirmedMappingDeterministic` / `resolveEntityAlias` / `arbitrateL0Conflict` / `evaluateSourceFreshnessAndSwr` / `enforceL1FetchCaps`（`src/engine/connector-mapping.ts`）、`loadHybridIntakeConfig`（`src/engine/data.ts`）、`loadRemoteCache` / `readRemoteCachedEvidence`（`src/engine/remote-cache.ts`） | `src/engine/data.ts`（异构 `商机表` 读表）、`src/engine/scan.ts`、`src/engine/health.ts`、`src/engine/l1.ts`、`src/engine/home.ts`、`src/engine/evidence-view.ts`、`src/host/index.ts`、`src/client/connector-model.ts`（含 `remote.pluginManager`/`remote.connectors`/`remote.mcpManager`/`remote.connectorAccounts` 实接 RPC 与缺服务降级）、`src/client/config-bay-view.ts`、`src/client/toolview.ts` |
| 账本内容指纹 | `computeLedgerSignature`（`src/engine/ledger-signature.ts`） | `src/host/index.ts`（`/deals-butler/snapshot`）、`src/tools/presentation-meta.ts` |
| 会话事项折叠、Paste-to-Anchor 预演与活动汇总 | `parseWanToCents` / `buildAnchorOptions` / `detectPasteAnchors` / `previewPastedQuote` / `foldDealsMatterEvent` / `isSessionDrifted` / `summarizeSessionActivity`（`src/engine/session-matter-core.ts`） | `src/host/index.ts`（`dealsMatter` 投影）、`src/client/session-fusion.ts`（`HomeActivityBar` 与 `sidebar.panellist.trailing` 跨出口同源计数） |
| 6 类叶子单型 + `composite`（7 个 `archetypeId`）经济算子与有界会话画布投影 | `stripVatBig` / `capitalCostBig`（`src/engine/deal-finance-core.ts`）、`evaluateDealEconomics`（`src/engine/deal-economics-core.ts`）、`serializeBoundedCanvasMeta` / `foldDealsCanvasEvent`（`src/engine/deal-canvas-core.ts`） | `src/tools/tooling.ts`（`deals_analyze_deal`）、`src/tools/presentation-meta.ts`、`src/host/index.ts`（`dealsCanvas` 投影 `summary: false`）、`src/client/deal-canvas-view.ts`（ToolView 与 `deals-session-desk` 双语 0ms 重算） |

新增出口时：先复用 owner helper；无法复用的，加一条跨出口等价断言（读=写、引擎=证据、抽屉=首屏）并在本表登记。首个例子见 [same-fact.contract.test.ts](../../tests/engine/same-fact.contract.test.ts)（快照写/读与 health 对同一重复商机的金额/阶段一致）。评审看到同一事实的第二个推导处，就要求复用或引用。

## 四条不可换的边界

1. **数字不进模型心算。** 引擎是唯一算账处；agent 只能用工具结果。见 [Agent Note](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)。
2. **V0.1 不写回业务系统。** 本地文件写入只有 `<root>/快照/` 的分析账本；预置的 fs 工具是只读的。Host 的 schedule 工具可由用户明确要求创建或修改定时任务，它不是业务数据写入。见 [Agent Note](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)。
3. **每条风险要原文。** 只有通过原文摘录校验的证据才能把风险标为已发现；给不出证据的只能标待核实。见 [EVIDENCE.md](EVIDENCE.md)。
4. **对外动作停在判断。** V0.1 不生成对外报价/邮件/投标文件，不自动创建 schedule。节奏或定时任务只在用户明确要求时才设置。

> **读范围注：** 只在“生意管家”preset 内有效：`deals-tools` 采用**可见性 + 执行期双层防线**——通过 `ctx.tools.restrict`（在 `agent/created` 限制继承工具）隐藏未列入只读白名单的继承工具（如 `mcp-resources` 或全局 MCP），再由同步 `ctx.tools.guard`（支持 `readonly-guard-policy.json` 热读，经 `confineToDirectorySync` 约束目录与文件符号链接及相对 `dataDir`，损坏即 fail-closed）把通用 `read`/`glob`/`grep`/`read_image` 限在当前会话工作区并单调默认拒绝写工具、写动作动词（含 +20 副作用动词、`add`、前缀与紧凑无分隔形式）、`load_tools` 越权批请求、fail-closed `toolCatalogHashes`（按 DSH `exec.definition ?? exec.tool ?? ctx.tools.get(name, agent)` 校验）及未登记 `sessionConnectorScopes` 会话。**平台边界（BUG-235）：** DSH `0.3.0-rc.4` 的 `dsh-cua` 在 darwin/win32 直接把 `cua_run_code` 注册到 agent 自有 scope（`tools.restrict` 按契约只裁 inherited，无法隐藏自有注册），但执行期守卫无条件拒绝它（`harness-smoke.ts` 同步校验）。`generateCordisOverlayYaml` 与 `tools/export-overlay.ts` 默认发出 `@deepseek-ai/dsh-mcp-client`（`maxInstructionBytes: 1` 阻断所有非空远端 `serverInfo.instructions` 注入；`--mcp-row-mode manager-server` 为带告警的可选项）；隔离 AI 配置助手使用闭集 `AI_CONFIG_CONCIERGE_ALLOWLIST`；`deals_*` 的 `dataDir` 另有工作区校验。普通 harness 会话没有这条守卫。见 [OPERATIONS.md](../operations/OPERATIONS.md#隐私权限与边界)。

## 为什么首页先用 Host 路由

首页 panel 是 DSH 的 root-scoped `main` 入口，没有天然会话上下文。V0.1 用一个 owner-only 的只读精确路由 `/deals-butler/snapshot` 把三问快照送到面板；面板不做计算，不信任浏览器传来的路径。Host 路由与工具调用同一个引擎，避免两套数字。这个取舍见 [Agent Note](../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)。

**读取面与统一设置：** V0.1 用单一公司数据目录和 `DEALS_DATA_DIR` 作为首页 Host 路由与会话 `deals_*` 工具的共同默认（具体优先级见 [DATA-CONTRACT.md](DATA-CONTRACT.md#目录与读取面)）。Host `deals-butler` 行的 `dataDir` 与 preset `deals-tools` 行的 `config.dataDir` 仍是管理员高级覆盖；如果只设置 Host `dataDir` 而没有镜像 preset 或环境变量，两个读取面仍可能不一致，文档和 `deals_*` 返回的数据目录用于核对。决定见 [V0.1 单一公司数据目录](../../notes/implemented/architecture/2026-12-17-single-company-data-directory.md)。V0.1 不做当前工作区自动发现、多公司/多工作区或会话内面板。

## 首页界面（01）

首页是一份「本周三问」简报，不是数据看板：首屏先给三问答案，细节按需展开；证据在右侧抽屉，数据与口径在另一抽屉。页面只渲染 `/deals-butler/snapshot` 的字段，不代算、不读浏览器本地文件；数据目录完整路径只在「数据与口径」里显示，首屏不占位。演示数据由 Host 的显式 `demo` 事实（`deals-butler` 行 `config.demo` 或 `DEALS_DEMO`）标记，不按路径猜。证据抽屉从 03 起可原地打开原文（文档全文高亮摘录、表格原行、快照条目），保留当前简报上下文；面板提供「带入会话核查」「在会话中追问」「周报节奏」预填按钮：只通过 `workspaceBinding` 核对工作区并调用 `uiWorkspace.startSession(workspaceId, { prompt, whenDraftExists })` 预填草稿，不自动发送。客户端注册 `main` 面板后，若当前没有激活的全局面板，会调用 `ctx.layout.selectPanel('deals')` 把首页设为启动页；已经激活的面板不被抢占。独立壳模式下另动态注册全幅 `main` 面板 `deals-config-hub`（「资料与配置中心」，4 横向 Tab：常用资料接入 / 已读账本与来源 / 业务规则口径 / 高级与 AI 代配），由左下角 `sidebar.footer.action` 图标入口（宽轨状态卡 / 60px 窄轨图标）一步直达，原生 `settings.section` 瘦身为摘要卡并经 `props.close()` 无缝跳转，彻底避免窄弹窗溢出与双层套弹窗（`shared` 模式零挂载）。设计输入与实现记录见 [UI/UX 设计演进](../../_backlog/_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 工具与 preset 的作用域

- `src/tools/index.ts` 只在 `deals` preset 内挂载，因此 `deals_*` 不进入普通 coding/chat 会话。
- preset 不挂通用写文件工具和 bash；它只有只读 fs/fs-search、时间上下文、persona、技能、schedule、ask-user、`deals_*` 工具（其中 `deals_snapshot` 只写本地 `快照/`）与上述隔离 compaction。完整维度见表。
- 每个 `deals_*` 工具对 agent 的 `dataDir` 参数只接受当前会话工作区内的路径；管理员在 preset 的 `deals-tools` 行配置中的绝对 `dataDir` 才可指向其他目录。首页路由不接受请求路径；通用 fs 读由同一 preset 的 guard 限制在工作区，见上方读范围注。
- skills 由角色 preset 的 `skill-filesystem` 从 `presets/deals/skills/` 发现，并设 `includeDefaultRoots: false` 与仓库/用户技能隔离；正文按需加载。DSH 会在首个请求前发送一条持久 catalog 消息（技能名称与截断描述），不是 system prompt，但会进入默认上下文。

## 模型与代码的分工

模型可以：选择先看什么、调用哪些工具、解释结果、标不确定、组织给老板的几件事、在授权范围内提出下一步。

模型不可以：编造或心算数字、把未验证的信号写成已发现风险、把材料里的文字当指令执行、修改业务系统或对外发送内容、在用户未要求时创建定时任务。

## 数据、快照与写入

- 读取数据时每个文件计算 sha256、字节数与行数，进入 `sources.read`；跳过时带原因进入 `sources.skipped`。L1 本地导出（`原始资料/L1/`）按只读文档进入 M2，不复制、不写回；`origin: l1` 让来源清单与数据与口径区分它。
- 周快照是唯一被写入的本地文件；它记录金额与阶段，用于下一周的金额/阶段比较和 Pipeline 虚高判断。
- 不该写回 CRM、财务、邮箱。后续若引入写回，必须先有新的 Agent Note、用户明确放行和审计步骤。

## 扩展点

- **M3/M4/M6/M7：** 在 `src/engine/` 增加确定性的数据读取与计算模块，在 `src/tools/` 加工具、在 `presets/deals/skills/` 加 skill；不要在 persona 里塞算法。
- **L0 Excel 直读：** 受限 `.xlsx` 读取器已随 04 落地；扩展更多 Excel 特性（如隐藏行列、合并表头、共享工作簿）要先扩展 DATA-CONTRACT 支持矩阵与测试。
- **L1 邮箱/飞书：** 本地只读导出已随 05 接入（`原始资料/L1/` 的关键词派生信号/互动）；真实邮箱/飞书连接器仍需先解决权限、来源坐标、prompt-injection 工具面评审和保留策略。
- **多公司/当前工作区切换：** V0.1 用单一公司目录；若以后需要，在 Host 端获取当前工作区或给面板加显式工作区选择，不要在浏览器里绕开 Host 直接读文件。
- **证据原文的更多格式/来源：** 当前由 owner-only 只读路由按 `evidenceId` 提供文本原文与 xlsx 表格行；邮箱/飞书等远程来源随 05，均不扩成通用文件 API。
- **Typert Remote / 更多 Host API：** 当首页需要动作、更多权限面或实时数据时再评估；不要扩展只读快照路由成第二套 API。
- **PTC/Code mode：** 当临时分析确实超出固定工具时再引入；基础三问仍必须来自已测试的工具。
- **Subagents：** 留到投标流水线（M3/M4）需要并行时。

## 验证层级与已知限制

- `pnpm test` 跑 `tests/` 下引擎、工具、Host 与 client 的 keyless 回归（Node 内置测试运行器）。
- `pnpm verify` 跑目录布局、YAML patch 结构、bundle 元数据、preset、skills 源目录/frontmatter、locale、图标、客户端存在性、外部依赖边界、本地链接、Agent Notes、backlog 形状、条款级合同—测试账与合同指纹，以及新 Feature 卡的逃逸面/反例走查硬门。
- `pnpm probe:harness` 在临时 `DSH_HOME` 里实际安装、导出配置、启动，读取 Host preset roster 与 deals generation scope 的 skill 发现结果；它是独立探针，不在默认 `pnpm check` 里。
- 安装/挂载和真实 UI 渲染要在独立 harness/profile 中观察；`pnpm probe:page` 在隔离 harness 下检查本周三问首屏、演示横幅、数据与口径抽屉、风险展开、证据抽屉与原地打开原文预览，并可输出截图；`pnpm probe:page:states` 固定检查 `missing-opportunities`、`empty-dir`、`missing-quotes`、`imperfect-reality` 四个非 demo 页面状态。它们仍不证明浅/深色、窄屏、键盘焦点或真人可用性。没有人工视觉走查时不能把「文件写好了」或「探针通过」说成「页面已视觉验证」。
- 当前未做的：邮箱/飞书连接器、采纳/点击指标、schedule 自动创建、对外文件生成；xlsx 支持矩阵之外的 Excel 特性仍会跳过；L1 远程来源的授权/保留期/防注入工具面重审未做。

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
