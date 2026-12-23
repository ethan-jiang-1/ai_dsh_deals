---
topic: explicit-archetype-customization-and-workflows
intent: 系统研究如何将 6 类生意从隐性 TS 硬编码显性化为「算账规则 × 行业经验 × 流程与工作流挂载」的一等声明对象，并基于 DSH 0.3.0-rc.4 一手实码盘点可直接借力的原生插件与边界
---

# 6 类生意显性化、公司级定制与 DSH 原生工作流挂载深度研究

> 本研究归属 [explicit-archetype-customization-and-workflows 题名页](README.md)。本文只沉淀架构与一手实码查证，未改动 `packages/`、`presets/*.patch.yml`、`docs/`、`notes/`、`tests/`、`checks/`、`tools/` 或任何 DSH profile。

---

## 一、问题本质：为什么 V6.1 已经有了 6 类算子，但给不同公司定制仍然很重

V6.1（见 [V6.1 架构 Note](../../../../notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md)）已经把 6 类商业基底（枚举里第 6 类拆为 `composite` 与 `general-fallback`，共 7 个 `archetypeId`）落进了零依赖纯 BigInt 引擎 [deal-economics-core.ts](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts)。但今天的 6 类生意只是一种**隐性代码分支**，而不是**显性可装配对象**——不同公司之间“底层商业逻辑差不多，但怎么算、经验判断、审批与复盘流程各不一样”，一旦要为新公司定制，实施者必须翻改多处 TypeScript 源码和双语字典，更无处把工作流（workflow）干净地 attach 上去。

### 1.1 当前 6 类生意隐性化埋点地图（Burial Map）

| 维度 | 现状 | 一手源码位置（精确行号） | 给不同公司定制的痛点 |
|---|---|---|---|
| **怎么算（规则割裂）** | `loadRules(root)` 仅给 `fixed-delivery`（及 `composite` 内的 `fixedDelivery` 子包）注入 `规则.json`，其余 5 类完全不读公司规则文件 | [tooling.ts](../../../../packages/dsh-deals-butler/src/tools/tooling.ts#L827-L845) | 贸易/SaaS/驻场/OEM 的底线毛利、目标毛利、账期警戒线无法通过 `规则.json` 统一配置 |
| **怎么算（默认节缺失）** | `DEFAULT_RULES` 只有 `stageProbabilitiesBps`、`highConfidenceMinBps`、`risk`、`quote` 四节，没有后 5 类的规则节 | [rules-core.ts](../../../../packages/dsh-deals-butler/src/engine/rules-core.ts#L9-L36) | 换一家做贸易或 SaaS 的公司，找不到合法配置位存放默认底线与参数 |
| **怎么算（Schema 逼模型猜）** | `deals_analyze_deal` 后 5 类载荷把 `floorNetMarginBps`、`targetNetMarginBps`、`peakCashCapCents`、`maxPaybackMonthsTenths`、`floorMarginBps`、`targetMarginBps` 等全部列为 `required` | [analyze-schema.ts](../../../../packages/dsh-deals-butler/src/tools/analyze-schema.ts#L111-L276) | 每次问单模型都要临场填充或反复追问本来属于“公司恒定口径”的阈值 |
| **怎么算（公式与常量硬编码）** | `trade-epc`：`logisticsVatRateBps ?? 600`、`retentionExtraDays ?? 60`、`cashTrapDays > 30`、固定 4 节点现金流、返点仅按 `bomExVat`；`recurring-saas`：`financingDays = annual ? 90n : 180n`、`discountBps > 2000`；`time-material`：固定 `idle/(1-idle)` 损耗、`billingCycleDays > 60`；`milestone-mfg`：`scrapRateBps > 300`、`prepayMaterialDays + 45`；`composite`：`T+0/T+90d/T+365`；`general-fallback`：`fundingDays ?? 60` | [deal-economics-core.ts](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L745-L757)、[L888](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L888)、[L1053](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L1053)、[L1116](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L1116)、[L1238-L1263](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L1238-L1263)、[L1306](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L1306)、[L1479](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L1479)、[L1503](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L1503)、[L1663](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L1663)、[L1977](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L1977) | 缺乏公司级专属加减项（如销售提成、管理费分摊、渠道服务费、售前沉没成本、软件即征即退返还），微调一个假设也得改引擎代码 |
| **经验（分散三处）** | 18 处 `clauses.push`（对应 21 个非固定交付唯一条款键 + 5 个 `fixed.*` 条款）触发条件死写在引擎 `if` 分支里；中文渲染死写在 `formatDealClauseZh`；双语文案死写在 `locales.ts` | [deal-economics-core.ts](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L884-L1988)、[render.ts](../../../../packages/dsh-deals-butler/src/tools/render.ts#L563-L603)、[locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts#L630-L654) 与 [L1332-L1350](../../../../packages/dsh-deals-butler/src/client/locales.ts#L1332-L1350) | 行业老手的“避坑条款、必核原件、谈判顺序”无法按公司增删改，也不能按单型启停 |
| **经验（Skill 过薄）** | 随包 4 个 skill 里只有 `deals-quote-negotiation/SKILL.md`（共 38 行）用两段话带过 6 类，没有分单型经验手册与核查清单 | [deals-quote-negotiation/SKILL.md](../../../../packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md#L1-L38) | 复杂行业（如医疗器械贸易、政企集成、非标 OEM）缺乏可独立挂载/替换的领域经验载体 |
| **经验（M2/L1 未分化）** | 风险类别注册表为全局扁平 6 类，未区分不同生意形态高发风险与 L1 关键词 | [risks.ts](../../../../packages/dsh-deals-butler/src/engine/risks.ts#L6-L13) | SaaS 续约预警、OEM 开模变更、贸易返点口径争议等无法按单型高亮 |
| **流程（全靠散文 Prompt）** | 接单澄清 → 补数 → 算账 → 查历史/原文 → 多子包并行复核 → 谈判要点 → 签约后定期复盘，没有显式生命周期钩子或可挂接对象 | [deals-quote-negotiation/SKILL.md](../../../../packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md#L1-L38)、[tooling.ts](../../../../packages/dsh-deals-butler/src/tools/tooling.ts#L704) | 6 类只是 `DEAL_ARCHETYPE_IDS` 字符串数组（[deal-economics-core.ts](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts#L35-L45)），无处 `attach workflow` |
| **显性界面（黑盒）** | `deals-config-hub` Tab 3（`RulesStudioView`）只露出 3 个固定交付参数：`thresholdPct`、`floorPct`、`targetPct`，导出逻辑仅合并这 3 个字段 | [config-hub-view.ts](../../../../packages/dsh-deals-butler/src/client/config-hub-view.ts#L54)、[customization-view.ts](../../../../packages/dsh-deals-butler/src/client/customization-view.ts#L200-L261) | 老板与实施顾问在算单前看不到 6 类生意全景、各自口径来源及挂接了哪些流程 |

### 1.2 核心判断

要让框架既**保留 V6.1 的零浮点、只读、零外部依赖与会计守恒公理**，又让不同公司**一眼看懂 6 类生意并轻松定制/挂载工作流**，必须完成一次抽象升维：

> **把 6 类生意从“散落在 TS / Skill / Locale 里的隐性分支”，升格为单一事实源的一等声明对象 `DealArchetypeBlueprint`（算账口径 × 行业经验 × 流程/工作流挂载），并让引擎、动态 Skill、工作流运行时和显性配置界面四个表面全部由同一份蓝图投影出来。**

---

## 二、DSH `0.3.0-rc.4` 原生插件与能力 Seam 实码盘点

本次盘点直接核验本机运行的 `@deepseek-ai/dsh@0.3.0-rc.4` 安装包（共 388 个 `@deepseek-ai/*` 目录）、`dsh-base/cordis.patch.yml`、`dsh-web-app/cordis.patch.yml`、`dsh-web-app/presets/*.patch.yml` 以及关键子系统源码与文档。

### 2.1 第一档：核心支柱（现成可用，优先借力）

| 原生能力 / 插件 | 当前 harness 是否已挂载 | 核心能力与源码实据 | 在本方案中的角色 | 真实坑点 / 约束 |
|---|---|---|---|---|
| **Skill 注册与渐进式加载**：`@deepseek-ai/dsh-skill`（`ctx.skills`）、`@deepseek-ai/dsh-tool-skill`、`@deepseek-ai/dsh-client-ui-skill` | **是**（Host 层挂载 `skill`；`preset-deals` 挂载 `skill-filesystem` + `tool-skill`；Web 挂载 `ui-skill`） | Host + Scope 分层注册表（`ScopedLayers` 按 `scopeOf(ctx)` 分层，`deals-tools` 注册天然落进 `preset-deals` 私有层、零污染全局）与 `rank` 裁决（`100`→`600`）；支持 `ctx.skills.registerProvider()`（官方 40 行范例见 `@deepseek-ai/dsh-skill-badge/src/index.ts`）与 `control.invalidate()` 实时刷新；`invocation: { modelInvocable, userInvocable }` 支持四象限（设 `disable-model-invocation: true` 可做成 **零首轮目录 token** 的纯人工 `/workflow` 入口）；`dsh-client-ui-skill` 原生支持输入框 `/` 补全、宿主 pre-step 确定性注入 `<skill_content>`、右侧栏点击芯片预览 `SKILL.md` | **动态单型经验与轻 SOP 的最佳原生载体**：由 `ArchetypeSkillProvider` 按蓝图动态合成 6 类经验包与公司定制 SOP，零改 `presets/deals.patch.yml` | **双通道防撞沙箱**：运行期老板会话**严禁**传工作区外 `resourceBase.kind === 'directory'`（见 §6.1 坑 1），改用 `opaque` 内联 + 只读 `deals_archetypes`；不可打开 `includeDefaultRoots: true`（[checks/verify.ts](../../../../checks/verify.ts#L211) 锁死）；`dsh-client-ui-skill` 缓存不监听纯磁盘变动（见 §6.1 坑 3）；单份 `SKILL.md` 本仓限制 `<= 8192` 字节（[checks/verify.ts](../../../../checks/verify.ts#L397)） |
| **伴生 Bundle + 动态配置**：`dsh-plugin-manager`、`dsh-agent-preset-registry`、`dsh-config-editor`、`dsh-settings` | **是**（`dsh-base` / `dsh-web-app` 全线挂载；注意 `tools/harness.patch.yml` 在独立壳关闭了 `ui-plugin-manager`） | 官方扩展路径是安装伴生 Bundle（`package.json` + `cordis.patch.yml`），支持 HMR 热重载与版本兼容性检查；`dsh-config-editor` 原子更新 profile patch | **公司定制层（Layer 2）的分发底座**：为深度定制公司打包 `@company/dsh-deals-<corp>`，通过 Host 行无侵入注册新算子/经验/工作流脚本 | **关键实码发现**：`@deepseek-ai/dsh-agent-preset-registry/README.zh.md` 明确写明覆盖内置 preset 会**整块替换 `config.plugins`**，导致丢失上游升级！因此公司定制 Bundle **绝不能覆盖 `preset-deals` 行**，必须往主插件提供的 Host 层服务（如 `ctx.dealsArchetypes`）插行注册 |
| **固定脚本工作流引擎**：`@deepseek-ai/dsh-workflow`、`@deepseek-ai/dsh-workflow-ptc`、`@deepseek-ai/dsh-subagent`、`@deepseek-ai/dsh-tool-ralph` | **底座已挂载**（`dsh-subagent` 的 `spawn`/`fork` 与 `dsh-ptc-runtime-node` 在 `dsh-base`；`dsh-client-ui-workflow-run` 在 `dsh-web-app`；`workflow-ptc` 在 `preset-deals` 未挂） | 对比两种用法：<br>① 通用 `dsh-tool-workflow`（模型现写 JS）自由度过高，不适合老板只读场景；<br>② **推荐借鉴 `dsh-tool-ralph` + `dsh-experimental-ralph-bundle` 的「部署/公司拥有固定脚本」范式**：用隔离 `cordis:group`（`isolate: { workflowEngine: true }`）挂 `dsh-workflow-ptc`，由受控工具 `deals_audit_workflow`（避开 `WRITE_VERB_LIST` 中的 `run`，见 §6.1 坑 2）调 `ctx.workflowEngine.start({ script, meta, args, parent, subagentProvider: 'spawn', maxTotalAgents })`；拓扑与 `outputSchema` 由蓝图/公司包锁死，模型只传结构化 `args` | **多代理重工作流（如 `composite` 多子包并行核查、V0.2 标前四段审查）的原生引擎** | **5 条实码核实限制**（详见 §2.3 & §6.1 坑 7）：① 脚本内只有 `agent()/parallel()/pipeline()/phase()/log()/args`，不能直接调宿主工具；② `agent()` 暂不支持 `agentPreset`/`agentType`（`DEFERRED_AGENT_OPTIONS`）；③ 无检查点/重启恢复与嵌套工作流；④ `dsh-client-ui-workflow-run` 只认 `dsh-tool-workflow` 私有的 `tool-workflow/*` 事件；⑤ 挂载进 `preset-deals` 触碰 [presets/deals.patch.yml](../../../../packages/dsh-deals-butler/presets/deals.patch.yml)，需用户单独授权 |
| **用户直达命令与弹窗选择**：`@deepseek-ai/dsh-commands`（`ctx.commands`）、`@deepseek-ai/dsh-client-ui-commands`（`ctx.commandUi`）、`@deepseek-ai/dsh-client-ui-input-trigger` | **是**（`dsh-base` / `dsh-web-app` 全线挂载） | 零 LLM 消耗直接执行处理器；`ui-commands` 支持 `popupSelect` 分组搜索弹窗（类似 `/model`）、`leadingInput` 与附件声明 `input.attachments`；与 `ui-skill` 的 `/name` 互补 | 可提供 `/deal` 弹窗选择单型/启动工作流，或在聊天框一键切换研判流程模板，并带回 `sourceEventSeq` | 与宿主命令同名的 skill 会优先解析为命令；`ui-input-trigger` 当前只有全局 source 层，尚无逐会话 source 遮蔽 |
| **宿主定时与事件源**：`@deepseek-ai/dsh-schedule`（`ctx.schedule` + `Source` `submit()`） | **是**（`dsh-web-app` 挂载 Host 服务；`preset-deals` 已挂 `tool-schedule`；独立壳禁用了 `ui-schedule`） | 支持 7 种时间语义（`after`/`at`/`every`/`daily`/`weekly`/`cron`/`rrule`）；`ctx.schedule.submit(id, candidate)` 支持外部 `Source` 观测投递并等待持久收件箱回执 | 为每类生意显性声明**复盘/续约/回款节奏模板**（只作模板，经老板明确确认后才创建），并为未来 L1/L2 事件触发工作流预留原生通道 | 严守红线：绝不自动创建或修改定时任务；`Source` 提交不等于模型执行完成，且必须 `Host` 在线 |
| **结构化澄清、清单与界面槽位**：`dsh-tool-ask-user`、`dsh-tool-todo`、`dsh-client-ui-slots` | `ask-user` 与 `ui-slots` **是**；`tool-todo` 仅在其他 preset | `ask_user_question` 支持单选/多选卡片与延迟续答；`tool-todo` 支持单会话整表步骤追踪（`todos` 投影）；`ui-slots` 支持全幅 `main` 面板 `deals-config-hub` 与右栏分屏 | `clarificationPrompts[]` 直喂 `ask_user_question`；`deals-config-hub` 承载 6 类显性化工作台；未来长流程可按需启用 `tool-todo` | `tool-todo` 是逐会话整表替换，不支持多代理共享；启用进 `preset-deals` 同样需要用户授权 |

### 2.2 第二档：按阶段择机引入（暂不作一期主力）

- **`@deepseek-ai/dsh-goal` + `dsh-goal-round-driver`**：事件溯源的同会话多轮目标续跑（带 `maxGoalRounds` 与 `blocked` 理由），适合 V0.2 标前跟进或跨天材料收集；一期单轮研判过重。
- **`@deepseek-ai/dsh-agent-team`**：持久化共享任务板 DAG（CAS 更新、`writeScopes` 提示），适合 V0.3 M4 多角色协作编写方案初稿；V0.1 只读判断不需要。
- **`@deepseek-ai/dsh-plan-mode`**：落日志的软性规划指引 + `exit_plan_mode` 评审出口，适合未来在**隔离配置顾问会话**中先起草公司定制方案、经管理员评审确认后再导出配置文件。
- **`@deepseek-ai/dsh-action-cards`**：监听回答末尾 `action-card` 围栏代码块，每轮限 1 张，经用户点击才调用注册处理器且只读会话拒绝写操作。适合未来做「把本次复盘发现的经验沉淀进本公司蓝图」的显性确认卡；**明确不启用** `@deepseek-ai/dsh-creation-recommendations`（会调 Creator 子代理现写代码装插件，慢且非确定性）。
- **`@deepseek-ai/dsh-storage-domain`**：带 zod schema 的 JSON/SQLite 领域 KV 存储；**严禁**把业务红线/定制口径藏进黑盒 KV，只可用来存非业务 UI 偏好（如最近展开的卡片或语言）。

### 2.3 `dsh-workflow-ptc` 关键安全红利与实码限制核验

实读 `@deepseek-ai/dsh-workflow-ptc/src/host.ts`（L216-L234）与 `@deepseek-ai/dsh-workflow-ptc/src/runtime.ts`（L34-L82）：

- **安全红利（极重要）**：`PtcWorkflowRun.startChild()` 调用 `this.subagents.startActivation(...)` 时**不传 `agentPreset`**，因此子 agent 自动继承父 `deals` preset 的当前代际——包括只读 `deals-tools` 守卫、只读 `fs`、无 bash/write！同时 PTC Node 进程继承父 Session 的 `read-only` 文件沙箱策略。这让固定脚本工作流天然守住只读边界。
- **5 条必须提前绕开的实码限制**：
  1. VM 脚本环境只有 `agent()`、`parallel()`、`pipeline()`、`phase()`、`log()`、`args` 六个全局绑定，不能直接调用 `deals_analyze_deal` 等宿主工具；确定性算账合并应在**宿主管线**（`deals_audit_workflow` 工具拿到子代理结构化 JSON 返回后，在 Host 进程直接调用 `evaluateDealEconomics()`）完成，绝不在 VM 里算钱。
  2. `SUPPORTED_AGENT_OPTIONS` 仅允许 `label`、`phase`、`schema`、`provider`、`model`；`effort`、`isolation`、`agentType` 处于 `DEFERRED_AGENT_OPTIONS`（传了直接报错），也不支持在脚本内切换独立 `agentPreset`。
  3. 无持久化检查点与进程重启恢复，也不提供递归 `workflow()` 钩子（仅前台收集，除非自行挂接 `ctx.jobs`）。
  4. `@deepseek-ai/dsh-client-ui-workflow-run` 仅折叠 `dsh-tool-workflow` 写入的 `tool-workflow/run-start` 等四类私有事件；本仓自研的 `deals_audit_workflow` 需自带 `tool.call.toolview` 摘要卡或扩展会话投影展示进度。
  5. 只要把 `dsh-workflow-ptc` 或 `deals_audit_workflow` 写进 `presets/deals.patch.yml`，即触碰根 [AGENTS.md](../../../../AGENTS.md#操作权限矩阵) 右侧授权门，须单独获批。

### 2.4 第三档：明确否决的反模式

1. **禁止打开 `dsh-agent-instructions` 或 `skill-filesystem` 的 `includeDefaultRoots: true`**：会让工作区不可信的 `AGENTS.md`/`CLAUDE.md` 或用户目录垃圾 skill 混入老板角色指令，击穿硬约束 9 与 [checks/verify.ts](../../../../checks/verify.ts#L211-L234)。
2. **禁止用自由 `run_code` / `eval` / `creation-recommendations` 做公司算账定制**：违反「数字由代码确定性计算」「零外部依赖」「可控安全面」原则。
3. **禁止把 6 类生意拆成 6 个 `dsh-agent-preset`**：实码（`@deepseek-ai/dsh-agent-preset-registry/README.zh.md`）证实会话一旦在某 preset 下进入 `running` 首轮就会触发 `agent-preset/locked`，无法中途切换；老板贴一笔混合大单（`composite`）或中途改判单型时会彻底卡死，且 6 份 preset 会让工具/compaction/persona 配置膨胀 6 倍。

---

## 三、核心架构方案：把 6 类生意升格为一等声明对象 `DealArchetypeBlueprint`

### 3.1 架构全景：1 个单一事实源 → 4 大投影面

```mermaid
flowchart LR
  subgraph Sources["三棵同构目录树（信任分级隔离）"]
    L0["Layer 0: packages/.../archetypes/ (声明式目录 · 随包只读)"]
    L1["Layer 1: 定制叠加/archetypes/*.override.json (纯数据白名单 · 兼容 规则.json)"]
    L2["Layer 2: @company/.../archetypes/ (同构镜像伴生 Bundle · 管理员安装)"]
  end

  BP["合并后的 DealArchetypeBlueprint (文件系统为单一事实源 · 6 类 + 兜底)"]

  L0 --> BP
  L1 --> BP
  L2 --> BP

  BP --> P1["投影 1: 薄执行核 (blueprint-loader + declarative-eval + BigInt 守恒)"]
  BP --> P2["投影 2: 动态 Skill 提供方 (运行期 opaque 内联 · 定制期直读目录)"]
  BP --> P3["投影 3: 工作流挂载器 (SOP / 宿主管线 / workflow.ptc.ts / 节奏模板)"]
  BP --> P4["投影 4: 显性配置与会话 UI (deals-config-hub + 决策画布 + /deal)"]
```

### 3.2 文件系统即声明式知识地图（三棵同构目录树与信任边界）

**核心原则**：知识地图、算账口径、行业经验与工作流挂点**必须显性躺在文件系统里，绝不埋在 TS 对象或过程式 `if/else` 里**；`src/engine/` 退化为薄而纯粹的执行核：
- `src/engine/blueprint-loader.ts`：通用目录加载、三层按文件合并、白名单/符号链接校验与 Schema 核验；
- `src/engine/declarative-eval.ts`：闭集 `costAdjusters` 与 `clauseRules[]` 谓词求值（零 `eval`、零浮点）；
- `src/engine/deal-economics-core.ts`：纯粹的 BigInt 数学核与 `finalizeDealEvaluation()` 4/4 会计守恒裁判。

> **为什么选 JSON + Markdown，而不是 YAML**：本仓硬约束 4 要求运行时零外部 npm 包；机器消费的声明清单统一用 **JSON**（原生 `JSON.parse()` 零依赖），人类与 Agent 消费的心法/SOP 统一用 **Markdown**（`MAP.md` / `SKILL.md`），仅 Phase 3 重型多代理编排使用部署拥有的 `workflow.ptc.ts`。

#### 1. 三棵物理同构树

```text
Layer 0 · 框架底座（只读随包分发，100% 受信任，经 package.json files 打包）
packages/dsh-deals-butler/archetypes/
├── MAP.md                         ← Fresh Agent 1 屏知识地图总入口（2 跳定位任一单型）
├── registry.json                  ← 有序单型清单、路由优先级与 Schema 版本
├── stages.json                    ← S1–S5 标准工作流挂点定义
├── _shared/
│   ├── schemas/
│   │   ├── blueprint.schema.json  ← 单型声明校验契约
│   │   ├── override.schema.json   ← Layer 1/2 增量覆写白名单契约
│   │   └── workflow.schema.json   ← 工作流元数据契约
│   └── workflows/                 ← 跨单型共享工作流目录
│       ├── post-boss-negotiation-brief/
│       │   ├── workflow.json
│       │   └── SKILL.md           ← 定制期随目录同址；运行期 opaque 内联防撞沙箱
│       └── general-clarify-gate/
│           ├── workflow.json
│           └── SKILL.md
├── 01-fixed-delivery/             ← 自完备单型包（共 7 个同构目录）
│   ├── blueprint.json             ← 身份、路由特征/排除边界、核心指标、kernel 引用名
│   ├── economics.json             ← 公式步骤、参数来源契约、默认阈值/默认值、默认 costAdjusters
│   ├── experience.json            ← 闭集 clauseRules[] AST、clarificationCards[]、必核原件、L1 风险词
│   ├── workflows.json             ← S1–S5 挂点槽位引用的 workflow ID 列表
│   ├── SKILL.md                   ← ≤6 KiB 单型心法（定制期直读目录；运行期 opaque 内联）
│   ├── examples/
│   │   └── BJ-2026-1201.json      ← 基准试金石样例与预期 BigInt 输出（文档兼回归门禁）
│   └── workflows/
│       └── sow-history-check/
│           ├── workflow.json
│           └── SKILL.md
├── 02-trade-epc/                  ← 同构：blueprint/economics/experience/workflows/SKILL/examples/workflows
├── 03-recurring-saas/
├── 04-time-material/
├── 05-milestone-mfg/
├── 06a-composite/
│   └── workflows/
│       └── parallel-subpackage-audit/
│           ├── workflow.json
│           └── workflow.ptc.ts    ← Phase 3 固定脚本多代理工作流（部署拥有，模型不可改拓扑）
└── 06b-general-fallback/          ← 100% 必中保底（严守反自欺「待核实」）

Layer 2 · 公司定制伴生 Bundle（管理员显式安装，100% 受信任，完整定制推荐路径）
@company/dsh-deals-<corp>/
├── package.json
├── cordis.patch.yml               ← 1 行向 Host 注入 ctx.dealsArchetypes（绝不覆盖 preset-deals）
├── kernels/                       ← 可选：仅 ~20% 结构性新公式放纯 BigInt TS 算子（仍过守恒门禁）
└── archetypes/                    ← 与 Layer 0 100% 同构镜像，只需放要改的 1–2 个单型文件夹！
    ├── MAP.md                     ← 公司差异增量索引（标注本公司改了哪几类）
    └── 02-trade-epc/
        ├── economics.override.json
        ├── experience.override.json
        ├── workflows.override.json
        ├── SKILL.override.md      ← 允许行业心法覆写（因属管理员安装的可信包）
        └── workflows/
            └── med-compliance-audit/
                ├── workflow.json
                └── SKILL.md

Layer 1 · 业务工作区与轻量化纯数据叠加（Strict Data-Only Boundary）
deals-workspace/生意管家/
├── 销售/  报价/  快照/  原始资料/   ← 不可信业务数据区：永远只是证据，绝不当作角色指令
├── 规则.json                      ← 向后兼容旧版 4 节结构（未迁移公司继续无缝运行）
└── 定制叠加/                      ← 可选改为管理员外部 archetypeOverlayDir
    └── archetypes/
        └── 02-trade-epc/
            ├── economics.override.json   ← ✅ 允许（纯整数/闭集白名单，纳入账本指纹）
            ├── experience.override.json  ← ✅ 允许（闭集谓词 AST + 去尖括号短文本）
            ├── workflows.override.json   ← ✅ 允许（仅按 ID 启停已注册可信工作流）
            └── [禁放 *.md / *.js / *.ts] ← ❌ 硬拒绝（防工作区 Prompt Injection，守住硬约束 9）
```

#### 2. 为什么这样组织对 Fresh Agent 与公司定制最优

- **2 跳直达，0 grep 源码**：一个 0 背景 Fresh Agent（无论是定制顾问还是流程开发）只需 ① `ls archetypes/` 读 `MAP.md` → ② 进目标单型目录（如 `02-trade-epc/`），即可一次看清该类生意的边界、算式、默认红线、条款 AST、澄清卡、样例与挂接的工作流，无需在 2,100+ 行 TS 里海底捞针。
- **单型自完备、复制即定制**：给新公司做定制不再改 6 个分散的 TS/Locale 文件；轻度阈值/费率/条款调整只在 Layer 1 镜像放 1–3 个 `*.override.json`，深度行业经验/新工作流/新算子则在 Layer 2 镜像新建同构单型目录，上游框架升级零冲突。
- **严守硬约束 9（信任分级隔离）**：`SKILL.md`、`SKILL.override.md` 与 `workflow.ptc.ts` **只允许存在于 Layer 0（随包）与 Layer 2（管理员安装伴生 Bundle）**；落在业务工作区 `<dataDir>/定制叠加/` 的 Layer 1 **严格只认 `*.override.json` 纯数据白名单**，硬拒绝 `.md`/`.js`/`.ts` 与符号链接逃逸，彻底断绝工作区文档变身角色指令的注入面。
- **双通道消费，绝不撞工作区只读沙箱（修复 §6.1 坑 1）**：运行期老板会话中，`ArchetypeSkillProvider` **严禁**返回指向安装包路径的 `resourceBase.kind === 'directory'`（否则 `@deepseek-ai/dsh-skill` 会注入 `Base directory for this skill: ...` 诱导模型调 `read`，立刻被 `deals-tools` 只读守卫拦截！），而是使用 `resourceBase: { kind: 'opaque', description: '...' }`（或省略）并将精简口径内联进 `<skill_content>`（≤ 6 KiB），需展开样例/参数时调用只读工具 `deals_archetypes`；工程 / 实施定制会话则直接面向磁盘上的 `archetypes/MAP.md` 与三棵同构目录树 2 跳操作。
- **双消费链路各归其位**：
  - **运行期只读老板会话**：由 `blueprint-loader.ts` 在 Host/Tool 侧按 `Layer 0 → Layer 1 → Layer 2` 合并校验，投影为引擎参数与精简 `<skill_content>`（不暴露工程目录细节给老板）；
  - **定制期工程/实施会话**：开发者或实施 Agent 直接面向 `archetypes/MAP.md` 与同构目录树做增删改，由 `checks/verify.ts`（JSON Schema + `examples/*.json` 零漂移回归）保驾护航。

### 3.3 `DealArchetypeBlueprint` 四面正交契约草图

```ts
export interface DealArchetypeBlueprint {
  // 0. Identity & Routing（身份与识别）
  readonly id: DealArchetypeId
  readonly version: string
  readonly origin: 'builtin' | 'company-config' | 'bundle-plugin'
  readonly labelKey: string
  readonly summaryKey: string
  readonly applicableExamplesKey: string
  readonly signatureSignals: readonly string[] // 命中特征，供路由与显性展示
  readonly requiredDataSources: readonly string[] // 建议具备的账表/原件

  // 1. Economics Facet（怎么算 —— 零浮点 BigInt，零 eval）
  readonly economics: {
    readonly operatorId: DealArchetypeId | string // 默认内置算子；伴生 Bundle 可注册新算子
    readonly companyDefaults: Readonly<Record<string, number | boolean | string>>
    readonly thresholds: Readonly<Record<string, number>> // 覆盖全部 6 类红线/目标
    readonly costAdjusters: readonly DeclarativeCostAdjuster[] // 闭集声明式加减项
    readonly cashflowTemplate: readonly CashflowTemplateNode[]
    readonly leverPolicy: readonly LeverPolicyItem[]
  }

  // 2. Experience Facet（经验 —— 可启停、可覆写、可追加）
  readonly experience: {
    readonly clauseRules: readonly DeclarativeClauseRule[]
    readonly clarificationPrompts: readonly ClarificationPromptSpec[] // 直喂 ask_user_question
    readonly redFlagHeuristics: readonly RedFlagHeuristicSpec[] // 联动 M2/L1 信号关键词
    readonly evidenceExpectations: readonly string[]
    readonly negotiationPlaybook: readonly string[]
  }

  // 3. Workflow Attachment Facet（流程与工作流挂载）
  readonly attachedWorkflows: readonly AttachedWorkflowSpec[]
}

// 闭集声明式加减项：覆盖 ~80% 公司差异，拒绝任意 JS 公式
export interface DeclarativeCostAdjuster {
  readonly id: string
  readonly labelKey: string // 或经过长度/字符校验的短显示名
  readonly kind: 'cost' | 'credit' // 计入成本或冲减成本（如即征即退返还）
  readonly basis: 'revExVat' | 'quoteGross' | 'directCost' | 'bomExVat' | 'fixedCents'
  readonly rateBps?: number // 仅整数基点
  readonly fixedCents?: number // 仅整数分
  readonly activeWhen?: ClausePredicate // 闭集条件，如返点已锁约/合同年限>=2
  readonly origin: 'builtin' | 'company-config' | 'bundle-plugin'
}

// 闭集条件表达：纯数据，零 eval
export type ClausePredicate =
  | { readonly op: 'gt' | 'gte' | 'lt' | 'lte' | 'eq'; readonly metric: string; readonly value: number | boolean | string }
  | { readonly op: 'and' | 'or'; readonly items: readonly ClausePredicate[] }

export interface DeclarativeClauseRule {
  readonly key: string
  readonly enabled: boolean
  readonly severity: 'danger' | 'warn' | 'info'
  readonly when: ClausePredicate
  readonly labelKey?: string
  readonly customTextZh?: string // 仅限受控短文本 + 去尖括号净化
  readonly customTextEn?: string
}

// 4 档工作流执行模式 × 5 个业务阶段触发点
export interface AttachedWorkflowSpec {
  readonly id: string
  readonly titleZh: string
  readonly titleEn: string
  readonly stage: 'intake-clarify' | 'pre-analyze' | 'analyze-review' | 'post-verdict' | 'cadence-followup'
  readonly executor: 'guided-sop' | 'host-pipeline' | 'dsh-workflow' | 'schedule-template'
  readonly slashTrigger?: string // 例如 /wf-trade-rebate-audit
  readonly skillRef?: string // guided-sop：指向动态注册的 skill 名
  readonly pipelineSteps?: readonly string[] // host-pipeline：确定性宿主只读步骤序列
  readonly workflowScriptId?: string // dsh-workflow：指向伴生 Bundle 或内置注册的固定脚本 ID
  readonly scheduleRrule?: string // schedule-template：仅作提醒模板，老板点头才创建
  readonly requiredApproval: boolean // 严守边界：涉外/建日程/重型多代理须显式确认
}
```

> **不变量保证**：无论是框架默认、Layer 1 `costAdjusters` 还是 Layer 2 伴生 Bundle 注册的自定义算子，最终输出都必须穿过 [deal-economics-core.ts](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts) 的 `finalizeDealEvaluation()` 会计守恒与 `能接 ⇒ 无必谈条款` 硬门禁；否则直接拒绝加载/执行，绝不允许“定制完账算不平”。

### 3.4 四个正交面的精炼设计要点

1. **Economics Facet（消除 schema 逼猜与隐性常量）**：
   - 补齐后 5 类在 `rules-core.ts` 中的默认阈值节（例如 `archetypes.tradeEpc.{floorNetMarginBps,targetNetMarginBps,peakCashCapCents,logisticsVatRateBps,retentionExtraDays,cashTrapAlertDays}`）。
   - `deals_analyze_deal` 的后 5 类载荷把公司级阈值改为**可选覆盖**，省略时自动从合并后的蓝图读取并在 `rulesSource` 透明回显来源（如 `builtin` vs `规则.json`），让模型只专注提取本单变量事实。
   - **~80% 算账差异**靠闭集 `costAdjusters[]` 解决（销售提成、管理费分摊、渠道居间费、售前沉没成本、软件增值税即征即退），**~20% 真正结构性差异**（如医院设备耗材联动分层返利、能源 EMC 分享曲线）才写进 Layer 2 伴生 Bundle 的自定义纯 BigInt 算子。
2. **Experience Facet（把经验从代码里解放出来）**：
   - 把当前散落在 `deal-economics-core.ts` 18 处 `clauses.push` 的 `if` 条件全部提炼为声明式 `clauseRules[]`；默认内置规则与现行行为 100% 等价（可写差分回归验证），公司可按需改阈值（如把贸易账期预警从 `30` 天改为 `60` 天）、禁某条不适用的规则，或追加公司法务铁律。
   - 把 `clarificationPrompts[]` 显性化，让模型和配置页都能直观看到“这一类单子缺哪几个字段必须先调 `ask_user_question` 问老板”。
   - `redFlagHeuristics[]` 与现有 [risks.ts](../../../../packages/dsh-deals-butler/src/engine/risks.ts) / L1 关键词提取打通，支持按单型补词（例如医疗贸易补“带量采购/集采/合规函”）。
3. **Workflow Attachment Facet（让 workflow 真正能“挂上去”）**：
   - 定义 5 个稳定挂点：`intake-clarify`（收单澄清）→ `pre-analyze`（算前核查与补证）→ `analyze-review`（多角度/多子包复核）→ `post-verdict`（判后谈判与升级）→ `cadence-followup`（签约后复盘/续约/回款节奏）。
   - 按轻重选 4 档执行器，**不杀鸡用牛刀**：
     - `guided-sop`：轻经验流程，落到动态 Skill（用户可敲 `/name` 显式调用或按需加载）；
     - `host-pipeline`：确定性只读代码步骤（例如“扫账表 → 核原件 → 跑 `deals_analyze_deal` → 比历史同类”），零额外 LLM 成本；
     - `dsh-workflow`：多代理固定脚本编排（走 `dsh-workflow-ptc`），只用于真正需要 `parallel()` / `pipeline()` 扇出的重场景；
     - `schedule-template`：周期复盘模板，明确 `requiredApproval: true`，经老板确认后才调用现有 `schedule_create`。

### 3.5 两个端到端定制实例（同一框架，零改主仓代码）

#### 案例 A：`trade-epc`（设备分销 / 背靠背贸易）—— A 公司 vs B 公司

| 维度 | A 公司（通用 IT 硬件贸易 · 默认） | B 公司（医疗器械大宗贸易 · Layer 1 声明式定制） |
|---|---|---|
| **阈值与默认值** | 净利底线 `3%` / 目标 `6%`；账期差预警 `30` 天；物流税率 `6%` | 净利底线 `8%` / 目标 `12%`；账期差预警 `60` 天；质保金回收 `180` 天 |
| **专属加减项 (`costAdjusters`)** | 无 | 新增 `channel-service-fee`（`cost`，`basis: 'revExVat'`，`rateBps: 250`，渠道服务费 2.5%）+ `cold-chain-reserve`（`cost`，`basis: 'fixedCents'`，`fixedCents: 1500000`，冷链预备金 1.5 万） |
| **经验条款 (`clauseRules`)** | 内置 4 条（返点锁约 / 背靠背 / 到货验收 / 报价水平） | 调整 `trade.backToBackTerms` 阈值为 `60` 天；追加 `med.dealerAuth`（`danger`：未核验原厂经销授权与注册证不得发货） |
| **挂载工作流 (`attachedWorkflows`)** | `pre-analyze`：`guided-sop`（轻查返点函） | ① `pre-analyze`：`guided-sop`（`/wf-med-compliance` 原厂返点函与资质三件套预审）<br>② `cadence-followup`：`schedule-template`（发货后 T+45 天催收开票与验收单模板） |

#### 案例 B：`composite`（软硬 + 实施 + 维保混合大单）—— 挂接 `dsh-workflow-ptc`

当公司签下类似“设备采购 + 定制实施 + 3 年维保”大标时，蓝图在 `analyze-review` 阶段挂载固定脚本工作流 `composite-parallel-audit`（executor: `dsh-workflow`）：
1. **宿主准备**：`deals_audit_workflow` 先校验父 Session 为只读 `deals` preset 且用户已确认执行，随后把拆包后的子包清单作为只读 `args` 传给 `ctx.workflowEngine.start(...)`。
2. **并行只读采证（VM 固定脚本）**：脚本调用 `parallel()` 为“硬件子包 / 实施子包 / 维保子包”各起 1 个继承父级只读权限的 `spawn` 子代理，只核查各自报价单、历史项目偏差与合同锁约证据，按严格 `outputSchema` 返回标准化 `SubPackageAuditReport`。
3. **宿主确定性算账合并**：`deals_audit_workflow` 收到结构化报告后，**在 Host 进程**调用 `evaluateDealEconomics()`（递归算子 + 实锁保证口径守门 + `finalizeDealEvaluation()` 会计守恒校验），绝不在 VM 或模型里做加减乘除。
4. **回传与展示**：生成有界 `DealCanvasMeta` 推入 `dealsCanvas` 投影，聊天流输出老板拍板摘要与 `必须谈的条款：…`。

---

## 四、公司级定制的「两档三层叠加模型」与安全防注入边界

### 4.1 三层优先级与信任分级

| 层级 | 载体 | 能改什么 | 信任等级与安全边界 |
|---|---|---|---|
| **Layer 0：框架默认** | 随包冻结声明式目录 `packages/dsh-deals-butler/archetypes/`（`MAP.md`、`registry.json`、`stages.json`、7 个自完备单型目录与 `_shared/`） | 6+1 默认算式/参数/阈值、18 处内置条款 AST、单型 `SKILL.md`、基准 `examples/*.json` 与内置轻工作流 | 完全受信任，经 `package.json` `files` 打包并以 `import.meta.url` 读取，随主仓版本升级与 `verify.ts` 验证 |
| **Layer 1：公司声明配置（纯数据叠加）** | `<dataDir>/定制叠加/archetypes/<slug>/*.override.json`（或管理员指定的 `config.archetypeOverlayDir`；向后兼容 `<dataDir>/规则.json`） | 阈值/默认值、闭集 `costAdjusters`、闭集 `clauseRules`（禁自由脚本、禁任意路径、禁 `.md` 自由指令）、按 ID 启停可信工作流与 `schedule-template` 参数 | **严格纯数据白名单（fail-closed）**：硬拒绝 `.md`/`.js`/`.ts` 与符号链接逃逸；坏字段忽略并记 `rulesWarnings`，绝不静默降级底线；短文本执行长度上限与 XML 标签剥离（防 `<skill_content>` / `</system-reminder>` 闭合注入）；全部 `*.override.json` 纳入 `computeLedgerSignature()` 16 位 SHA-256 指纹 |
| **Layer 2：公司定制伴生 Bundle** | `@company/dsh-deals-<corp>/archetypes/`（与 Layer 0 同构镜像）+ 可选 `kernels/*.ts`（独立 npm/本地 bundle，经 `plugin_manager` 或管理员授权安装） | 向 Host 层 `ctx.dealsArchetypes` 注册镜像覆写（`*.override.json` + 可信 `SKILL.override.md`）、公司新增 `workflows/<wf-id>/{workflow.json, SKILL.md}`、固定 `workflow.ptc.ts` 脚本、自定义纯 BigInt 算子与 `/` 命令 | **管理员显式授权的代码/经验层**：与工作区不可信业务证据物理隔离；**不覆盖 `preset-deals` 整行**，不破坏上游升级；所有自定义算子输出仍强过 `finalizeDealEvaluation()` |

### 4.2 `ArchetypeSkillProvider` 零改 Preset 接线策略

核验 `packages/dsh-deals-butler/src/tools/index.ts` 与 `dsh-skill` 服务契约：
- **Phase 1 可以零改 `presets/deals.patch.yml`**：在 `deals-tools` 插件内部通过可选 `ctx.inject(['skills'], ...)` 调用 `ctx.skills.registerProvider(...)`（注册到 `deals` preset 自身 scope 层，绝不污染全局或其他 preset！）。
- **收益**：
  - 可以把 6 类单型经验拆成结构化 Markdown 动态供应，**避免撑大首轮 catalog**：高频核心入口设 `modelInvocable: true`，低频重流程或纯人工定制 SOP 设 `modelInvocable: false, userInvocable: true`（实现 **0 首轮目录 token** 的 `/wf-...` 直达）。
  - 蓝图配置更新时调用 `control.invalidate()` 实时刷新目录。
- **须实机核验的边界**：`deals-tools` 在 `preset-deals` scope 内调用 `ctx.inject(['skills'], ...)` 是否能正确解析 Host 层的 `ctx.skills` 并落入 `deals` 层而非全局层，需在立卡实现时用 `pnpm probe:harness` 验证。

### 4.3 与本仓既有门禁及授权矩阵的对齐

| 门禁 / 约束 | 本方案兼容性核对 |
|---|---|
| 运行时零外部 npm 包（[checks/module-specifiers.ts](../../../../checks/module-specifiers.ts)） | 蓝图目录加载器统一使用 JSON（`JSON.parse()`）与 Markdown，零 YAML 解析包依赖；闭集表达式求值、动态 Skill 合成均使用零依赖纯 TS，client 只依赖 `react`，**100% 兼容** |
| 随包资产与打包门禁（`package.json` `files`、[tools/build-dist.ts](../../../../tools/build-dist.ts) & [checks/verify.ts](../../../../checks/verify.ts)） | `package.json` 的 `files` 直接加入纯目录名 `"archetypes"`（零 `*` 通配符、零符号链接；若含 `archetypes/AGENTS.md` 则按精确路径 `"!archetypes/AGENTS.md"` 排除）；`checks/verify.ts` 扩展校验 JSON Schema、`MAP.md` 索引完整性、`SKILL.md <= 8192` 字节与 `examples/*.json` 零漂移回归 |
| 工具白名单与写动词拦截（[guard-policy.ts](../../../../packages/dsh-deals-butler/src/engine/guard-policy.ts)） | 新增只读工具严格避开 `WRITE_VERB_LIST`（含 `run`）：采用 `deals_archetypes` 与 `deals_audit_workflow`，同步写入 `PRESET_BUILTIN_ALLOWLIST` 与负向测试（断言 `isWriteVerbToolName(name) === false`） |
| 账本指纹一致性（[ledger-signature.ts](../../../../packages/dsh-deals-butler/src/engine/ledger-signature.ts)） | 把 `<dataDir>/定制叠加/archetypes/*/*.override.json` 与 `规则.json` 一并纳入 `computeLedgerSignature()`（严格限制目录深度与符号链接逃逸） |
| 单文件 `SKILL.md <= 8192` 字节（[checks/verify.ts](../../../../checks/verify.ts#L397)） | 动态生成的每个单型 skill 严格控体在 `<= 6 KiB`，静态随包 skill 继续受 `checkSkills()` 把关，**100% 兼容** |
| 禁 `includeDefaultRoots: true` / 禁 `agent-instructions`（[checks/verify.ts](../../../../checks/verify.ts#L211-L234)） | 定制经验走 Host/preset 显式注册与纯数据白名单，不开启默认根也不挂 `agent-instructions`，**100% 兼容** |
| `BOSS_BANNED_JARGON` 21 项黑话门禁（[connector-model.ts](../../../../packages/dsh-deals-butler/src/client/connector-model.ts#L36)）与 EN 零中文 | UI 展示层严禁泄漏 `archetypeId`、`costAdjusters`、`BigInt`、`规则.json`、`dsh-workflow-ptc` 等研发词，全部走双语词典 |
| 操作权限矩阵（[AGENTS.md](../../../../AGENTS.md#操作权限矩阵) & [AUTHORIZATION.md](../../../../docs/operations/AUTHORIZATION.md)） | Phase 1 与 Phase 2 **均不改 `presets/deals.patch.yml`**；只有 Phase 3 引入 `dsh-workflow-ptc` / `deals_audit_workflow` / `tool-todo` 时触碰 `preset-deals`，明确作为独立授权门 |
| `RULE-ENFORCER-MAP.md` 强制器要求（[RULE-ENFORCER-MAP.md](../../../../docs/verification/RULE-ENFORCER-MAP.md)） | 新增的蓝图注册表、闭集谓词求值与 `costAdjusters` 必须配 L1 `finalizeDealEvaluation()` + L3 极值对抗/差分回归（确保默认配置与现有 `deal-economics-core.ts` 零分差） |

---

## 五、显性化 UI/UX 蓝图（老板零黑话 × 实施顾问双视角）

复用现有全幅主面板 `deals-config-hub`（见 [V6.1 配置中心 Note](../../../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md)），**不增加左侧栏主导航，不碰 530px 原生设置弹窗**：

1. **「6 类生意」总览网格（升级 Tab 3 为「生意模型与口径」或独立 Tab）**
   - 6 张业务卡（`fixed-delivery` / `trade-epc` / `recurring-saas` / `time-material` / `milestone-mfg` / `composite` + 兜底说明条），每张卡在老板视角只呈 5 件事：① 生意类型名与一句话适用场景；② 当前核心红线（如“净利底线 8%”或“回本 ≤ 12 个月”）；③ 生效来源徽标（默认 / 本公司已定制 / 行业包扩展）；④ 已挂流程数量（如“2 条流程 · 1 个提醒模板”）；⑤ `[查看详情]` 与 `[按此类试算]` 快捷动作。
2. **单型显性详情工作台（左 6 类目录 × 右 4 子页签）**
   - **怎么算**：默认值、红线阈值、公司专属加减项清单（`costAdjusters`），右侧内置 0ms 纯 BigInt 实时试算预览；
   - **经验与红线**：可启停/改阈值的必谈条款列表、缺信息时追问老板的问题清单、必核原件清单；
   - **流程与提醒**：按 5 个阶段时间线直观展示已挂接的 SOP、自动核查步骤、并行复核流程与周期提醒模板（附“未确认前不会自动创建提醒”锁标）；
   - **导出定制**：面向实施顾问/管理员，一键导出增量 `规则.json` v2 片段（保留无关字段，复用 `buildIncrementalRulesExport` 思路）或 `@company/dsh-deals-<corp>` 伴生 Bundle 骨架。
3. **会话内显性入口（不用进配置中心也能感知）**
   - 输入框 `/` 菜单直接展示单型 SOP 与工作流命令（右侧栏点击芯片即可预览该单型的规则与经验卡）；
   - `deals-session-desk`（决策研判）顶栏新增轻量状态条：当前识别单型 + 口径来源（默认 / 本公司规则）+ 本单可点击触发的已挂载流程动作。

---

## 六、实码排雷：7 大落地暗坑的闭环拆弹方案与 6 项红蓝自审

### 6.1 实码核验的 7 大落地暗坑与闭环拆弹表

以下 7 条均直接核验自本机 `@deepseek-ai/dsh@0.3.0-rc.4` 与本仓真实源码，**不留“以后再看”的模糊隐患**，每条均给出闭环解法与永久门禁：

| # | 落地暗坑 | 一手源码根因 | 不解决会怎样磕碰 / 卡死 | 闭环拆弹方案 | 永久门禁 / 探针验证 |
|---|---|---|---|---|---|
| **1** | **运行期 `resourceBase: directory` 撞工作区只读沙箱** | `@deepseek-ai/dsh-skill/src/index.ts`（L214-218）对 `kind: 'directory'` 注入 `Base directory for this skill: ...`；[tooling.ts](../../../../packages/dsh-deals-butler/src/tools/tooling.ts#L346-L352) 拦截一切越出 `deals-workspace` 的路径 | 模型按 DSH 提示调 `read` 去读 `node_modules/.../archetypes/`，当场被自家守卫打回，反复空转 | **彻底拆分双通道**：运行期老板会话 `ArchetypeSkillProvider` 强制用 `resourceBase: { kind: 'opaque', description: '...' }`（或省略），精简 `<skill_content>`（≤6 KiB）直接内联，完整样例/参数走只读 `deals_archetypes`；工程/定制会话直读磁盘目录树 2 跳操作 | 单测断言 `ArchetypeSkillProvider.get()` 绝不返回工作区外的 `kind: 'directory'` |
| **2** | **16 工具默认拒绝白名单 + `run` 命中写动词** | [guard-policy.ts](../../../../packages/dsh-deals-butler/src/engine/guard-policy.ts#L6-L36) 锁死 16 个 `PRESET_BUILTIN_ALLOWLIST` 且 `'run'` 在 `WRITE_VERB_LIST` 内 | 原拟 `deals_run_workflow` 会直接命中 `isWriteVerbToolName() === true`，被只读守卫秒拒 | 所有新只读工具避开写动词：Phase 1 查蓝图叫 **`deals_archetypes`**，Phase 3 受控工作流叫 **`deals_audit_workflow`**，立卡时同步入白名单 | `gate:negative` + 单测断言白名单内所有新工具 `isWriteVerbToolName(name) === false` |
| **3** | **浏览器 `/` 补全缓存不监听 Layer 1 磁盘改动** | `@deepseek-ai/dsh-client-ui-skill/src/client/index.ts`（L20-26）按会话缓存，仅切 preset / `plugin-manager/changed` / 重连时失效 | 在工作区改完 `定制叠加/`，聊天框敲 `/` 仍见旧菜单或不见新命令 | **注册权与数据权切开**：`/` 命令名只允许来自 Layer 0（随包）与 Layer 2（伴生 Bundle，装/更自动发 `plugin-manager/changed` 清缓存）；Layer 1 只改阈值/加减项/条款与启停已有 ID，配 mtime/ino 热重载 + `control.invalidate()` 让模型侧下一轮即刻生效 | `probe:harness` 实测 Layer 1 热改后模型侧即刻刷新、无幽灵 `/` 项 |
| **4** | **`build-dist` 与 `verify.ts` 拒绝通配符和符号链接** | [tools/build-dist.ts](../../../../tools/build-dist.ts#L110-L115) 对非 `locale/*.json` 的 `*` 与符号链接报错；[checks/verify.ts](../../../../checks/verify.ts#L346-L352) 校验 `!` 排除项必须精确存在 | 写成 `"archetypes/**/*"` 或放软链，打包 `_dist/` 与 `pnpm check` 直接红灯 | `package.json` `files` 只写纯目录名 `"archetypes"`（零 `*`、零符号链接）；若设 `archetypes/AGENTS.md` 则按精确路径 `"!archetypes/AGENTS.md"` 排除（对齐 `"!presets/AGENTS.md"`） | `pnpm check` + `pnpm build:dist` |
| **5** | **Host 服务跨 Scope 注入与轻单测兼容** | `deals-butler` 在 Host 根、`deals-tools` 在 `preset-deals` scope（[tooling.ts](../../../../packages/dsh-deals-butler/src/tools/tooling.ts#L1012-L1028)）；现有单测用无 Cordis 最小 mock `DealsToolsContext` | 把 `skills` / `dealsArchetypes` 写进 `deals-tools` 硬 `inject` 会让单测与降级启动直接挂起；同时需防污染全局 preset | `deals-butler` 在 Host 根 `ctx.provide('dealsArchetypes', ...)`；`deals-tools` 维持 `inject = ['tools', 'workingDirectory']`，可选接入 `ctx.inject?.(['skills'], ...)` 与 `ctx.get?.('dealsArchetypes') ?? loadLayer0Builtins()`；已实码核实 `@deepseek-ai/dsh-skill/src/index.ts`（L386-455）`ScopedLayers` 天然隔离在 `deals` 私有层 | 零 Cordis 单测全绿 + `probe:harness` 核实 `standard`/`chat` preset 看不到 `deals` 动态 Skill |
| **6** | **浏览器禁直读磁盘 + 21 词黑话门禁** | [connector-model.ts](../../../../packages/dsh-deals-butler/src/client/connector-model.ts#L36-L58) 禁用 `.json`、`BigInt`、`Schema`、`MCP`、`CLI`、`@deepseek-ai/` 等 21 词；浏览器不能直读 `archetypes/` | 老板界面露出一堆 JSON/文件路径会触发 `BOSS_BANNED_JARGON` 门禁红灯，或前端拷贝第二套规则导致漂移 | Host 合并 `archetypes/` 后经 `/deals-butler/snapshot`（或 `/deals-butler/archetypes`）下发只读 JSON 投影（零前端拷贝）；严格区分**老板视角（100% 业务语言）**与**实施顾问抽屉（目录与 `*.override.json` 导出）** | 既有 `BOSS_BANNED_JARGON` + EN 零中文单测 |
| **7** | **Phase 3 `dsh-workflow-ptc` 无断点 / 无工具 / UI 盲区** | `@deepseek-ai/dsh-workflow-ptc/src/host.ts`（L216-234）子代理继承只读 `deals` preset，但无重启检查点、VM 内无宿主工具、`ui-workflow-run` 不认自定义事件 | 把常规流程都上多代理会慢、贵、断电丢状态、界面一片黑 | ① 80–90% 定制走零断点/零多代理 `guided-sop` + `host-pipeline` + `schedule-template`；② 仅重型多子包并行审查上 `dsh-workflow-ptc`（VM 只做采证扇出，算账合并全回宿主 `deals_audit_workflow`）；③ 纯只读幂等（重启可重跑）+ 自带 `tool.call.toolview` 进度卡 + 透传 `exec.signal` 清理孤儿子代理 | `probe:harness` 验证取消无子代理泄漏、越权写调用被拒、Host 合并与引擎零分差 |

### 6.2 红蓝自审：主动排掉 6 个架构反模式

| # | 伪方案 / 翻车陷阱 | 为什么会炸 | 本方案的拦截设计 |
|---|---|---|---|
| 1 | **允许在 JSON 里写 JS 表达式 / 自由公式**（如 `margin = (a - b * 0.92) / c`） | 立刻引出 `eval` 注入风险、浮点误差、除零崩溃与跨端无法 0ms 重算 | 只允许闭集 `DeclarativeCostAdjuster`（整数分/基点）+ 闭集 `ClausePredicate`；复杂公式下沉到管理员显式安装的 Layer 2 TS 算子，且统一过 `finalizeDealEvaluation()` |
| 2 | **把工作区自由 Markdown 直接注入系统提示词或 Skill** | 任何客户邮件/外包文件都能伪造 `</skill_content>` 完成 Prompt Injection，击穿硬约束 9 | Layer 1 严格限定为纯数据白名单（零自由长文指令）+ XML 标签净化 + 可选管理员绝对路径/sha256 pin；长篇行业 Skill 只允许来自随包或 Layer 2 管理员安装 Bundle |
| 3 | **把 6 类生意拆成 6 个 `dsh-agent-preset`** | DSH 首轮即 `agent-preset/locked`，混合大单无法切，6 份配置复制极易漂移 | 单一 `deals` preset 保持不变，6 类收敛在 Host/Engine 层的 `DealArchetypeBlueprint` 注册表 |
| 4 | **所有流程都硬上 `dsh-workflow-ptc` 多代理编排** | 慢、耗 token、无重启检查点、且不能直接调宿主工具 | 4 档按轻重分流：经验 SOP 走 Skill，确定性核对走 Host 管线，周期跟进走 `schedule-template`，只有真正需要并行子包审查才用 `dsh-workflow-ptc` |
| 5 | **改了注册表却留着两套默认值/文案** | 违背本仓“同一事实一个 owner”，很快出现工具算一套、UI 显示另一套、Skill 说第三套 | 以 `DealArchetypeBlueprint` 为唯一事实源；新增差分回归断言“重构前 7 类默认计算结果 === 重构后蓝图默认计算结果（0 分差）” |
| 6 | **未获授权先改 `presets/deals.patch.yml`** | 触碰根授权矩阵右侧红线，导致整个交付回滚 | Phase 1 & 2 完全零改 `presets/deals.patch.yml`；Phase 3 作为显式独立授权门 |

---

## 七、分三期演进路线

| 阶段 | 核心交付 | 借助的 DSH 原生能力 | 是否改 `presets/deals.patch.yml` | 退出判据（要点） |
|---|---|---|---|---|
| **Phase 1：文件系统蓝图底座 + 动态 Skill + 面板**<br>（最快见效、零风险越界） | ① 新建随包声明式目录 `packages/dsh-deals-butler/archetypes/`（`MAP.md`、`registry.json`、`stages.json`、`_shared/`、7 个自完备单型目录及 `examples/*.json`），`package.json` `files` 加纯目录 `"archetypes"`；② `src/engine/blueprint-loader.ts` + `declarative-eval.ts` 作为薄执行核加载合并 Layer 0 → Layer 1（`定制叠加/archetypes/<slug>/*.override.json`，兼容旧 `规则.json`）；③ `analyze-schema.ts` 后 5 类阈值改可选覆盖并透出 `rulesSource`，新增只读 `deals_archetypes`（加入白名单且不含写动词）；④ `deals-tools` 防御性可选接入 `ArchetypeSkillProvider`（运行期强制 `resourceBase: 'opaque'` 内联，绝不撞工作区守卫）提供分单型精简经验与 `/wf-*` 轻 SOP；⑤ Host 经 `/deals-butler/snapshot` 下发只读投影，`deals-config-hub` 按老板/顾问双视角显性展示 6 类卡片；⑥ 落地 `guided-sop` / `host-pipeline` / `schedule-template` 三类轻工作流挂点 | `ctx.skills.registerProvider` + `dsh-tool-skill` + `dsh-client-ui-skill` + `dsh-tool-ask-user` + `dsh-client-ui-slots` + `dsh-schedule`（仅模板） | **否** | ① 默认目录与 `deal-economics-core.ts` 零分差回归全绿；② 两家公司只改 `*.override.json` 即得不同净利/条款；③ `定制叠加/` 放 `.md`/`.js` 被 fail-closed 硬拒绝；④ 单测锁定运行期无越界 `directory` `resourceBase` 且 `isWriteVerbToolName('deals_archetypes') === false`；⑤ `pnpm build:dist` + `BOSS_BANNED_JARGON` + EN 零中文全绿；⑥ **`probe:harness` 实测**：动态 Skill 仅落 `deals` 层（不漏 `standard`/`chat`）、Layer 1 热改后模型侧即刻刷新 |
| **Phase 2：Host Seam + 同构伴生 Bundle 生态** | ① 主插件在 Host 根 `ctx.provide('dealsArchetypes', ...)` 暴露扩展服务（挂载 Layer 2 同构镜像 `archetypes/` 目录、`SKILL.override.md`、公司新增 `workflows/` 与可选 `kernels/*.ts` 自定义 BigInt 算子，强过 `finalizeDealEvaluation()`）；② 提供 `@company/dsh-deals-template` 同构伴生 Bundle 骨架与文档；③ 注册 `ctx.commands` + `ctx.commandUi` `/deal` 弹窗选择器；④ 扩展隔离版 AI 配置助手支持对话起草增量 `*.override.json` 目录补丁（复用 `dsh-plan-mode` 先出方案） | `dsh-plugin-manager` + Cordis Bundle Overlay + HMR + `dsh-commands` + `dsh-client-ui-commands` + `dsh-plan-mode`（仅隔离配置会话） | **否** | 安装示例伴生 Bundle 后无需改动主仓即可镜像覆写单型 `SKILL.override.md`、新增公司工作流（`plugin-manager/changed` 自动清浏览器 `/` 缓存）或新子算子；`/deal` 弹窗零 LLM 响应；卸载伴生 Bundle 后 cleanly 回退默认 |
| **Phase 3：多代理固定脚本工作流挂载**<br>（直通 V0.2 M3 标前流水线） | ① 在 `preset-deals` 内以隔离 `workflowEngine` group 挂入 `dsh-workflow-ptc` + 受控只读 **`deals_audit_workflow`**（避开 `run` 写动词，借鉴 `dsh-tool-ralph` 固定脚本范式，纯只读幂等可重跑）+ 按需评估 `dsh-tool-todo`；② 为 `deals_audit_workflow` 编写专用 `tool.call.toolview` 阶段进度卡；③ 首发 `composite` 3 路并行子包采证复核流与标前四段审查流 | `dsh-workflow` + `dsh-workflow-ptc` + `dsh-subagent`（继承只读 `deals` preset）+ 借鉴 `dsh-tool-ralph` | **是（须用户单独明确授权并做安全评审）** | **`probe:harness` 实测**：子代理确认继承只读 `deals-tools` 守卫（越权写调用被拒）；`isWriteVerbToolName('deals_audit_workflow') === false`；宿主合并结果与 `evaluateDealEconomics()` 零分差；透传 `exec.signal` 取消/中止无孤儿子代理泄漏 |

---

## 八、待用户拍板的 5 项决策与调研边界

### 8.1 待拍板决策

1. **Layer 1 声明式配置的落盘载体**
   - **选项 A（推荐）**：采用与 Layer 0 同构的目录 `<dataDir>/定制叠加/archetypes/<slug>/*.override.json`（严格纯数据白名单，硬拒绝 `.md`/`.js`/`.ts`），同时向后兼容读取旧版 `<dataDir>/规则.json` 4 节结构；
   - **选项 B**：全部塞进现有 `<dataDir>/规则.json` 单文件（仅新增可选 `archetypes` 节，文件更少但丧失单型目录 1:1 镜像与独立 diff 可读性）。
2. **动态 Skill 的暴露粒度与首轮 token 策略**
   - **选项 A（推荐）**：1 个精简路由入口保持 `modelInvocable: true`，6 类行业经验与公司 SOP 设 `modelInvocable: false, userInvocable: true`（或按公司活跃单型只放开常用 2–3 个），兼顾首轮零膨胀与 `/name` 直达；
   - **选项 B**：全部 6 类单型都设 `modelInvocable: true`（每单模型自主加载更积极，但增加常驻目录 token）。
3. **算账公式定制的边界**
   - **选项 A（推荐）**：Layer 1 只允许闭集 `costAdjusters` / `clauseRules`（零 eval、零浮点），真结构性新公式走 Layer 2 伴生 Bundle TS 算子；
   - **选项 B**：在 JSON 中设计受限表达式 DSL（需自建 AST 解析器与安全沙箱，一期成本与 bug 面显著升高）。
4. **`deals-config-hub` 的信息架构位置**
   - **选项 A（推荐）**：升级现有 Tab 3「业务规则口径」为「生意模型与口径」（保持清爽 4 Tab）；
   - **选项 B**：在 `deals-config-hub` 新增第 5 个顶层 Tab「6 类生意」（曝光更直白，但顶栏略拥挤）。
5. **实施授权节奏**
   - **选项 A（推荐）**：先立卡推进 **Phase 1**（零改 `presets/deals.patch.yml`，风险最低、最快拿到可投屏演示的 6 类显性化工作台）；
   - **选项 B**：一次性同步评审并单独授权 **Phase 3** 对 `presets/deals.patch.yml` 的隔离 `workflowEngine` group 改动。

### 8.2 本阶段未验证边界

- 本文属于**架构设计与一手源码实核调研**，未修改任何源码、配置或 profile，未运行运行态探针或 LLM 会话测试。
- 以下两点需在 Phase 1 / Phase 3 立卡后通过 `pnpm probe:harness` 实机验证：① `deals-tools` 在 `preset-deals` scope 内软注入 `ctx.inject(['skills'], ...)` 注册 `ArchetypeSkillProvider` 是否精准落入 `deals` 层而不污染全局或其他 preset；② `dsh-workflow-ptc` 在隔离 `workflowEngine` group 下继承只读 `deals` preset 时，子代理是否完整继承 `deals-tools` 的 `tools.restrict` 与执行期 `tools.guard`（含 darwin `cua_run_code` 拦截）。
- 不同行业真实企业样本下的 `costAdjusters` 完备度（80/20 估计）与真人老板在配置中心理解 6 类卡的认知负荷尚未实证，待后续试点校验。
