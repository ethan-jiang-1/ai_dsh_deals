---
topic: v7-workflow-rigor-and-audit-ux
intent: 为多角色显性工作流与双门禁设计 V7 业务级 UI/UX 呈现体系，让不懂 AI 但懂业务的老板在事前、事中、事后三个触点真切感受到「流程严密定义、关关认真核查、未见原件绝不自欺」，同时锚定 DSH 0.3.0-rc.4 真实接缝与无黑话/无溢出工程底线。
---

# V7 界面与体验架构研究：把「严密定义与认真核查」翻译成老板一眼看懂的商业会签感

> 关联背景：多角色显性工作流、双门禁与局部性优先目录已落地（见 [显性多角色工作流 Agent Note](../../../../notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md)）；本文件承接 V4 专属指挥舱、V5 决策研判台、V6 6+1 单型画布与 V6.1 资料与配置中心，规划 **V7 联审严密感与会签体验升级**。

## 1. 现状诊断：为什么「底层已经很严密，但用户还没感受到」？

我们在上一阶段已经建成了极度扎实的底层护城河：
- 静态 DAG 拓扑编排、局部性优先（Locality-First）独立角色目录、入口/出口双门禁；
- `invariant`（不可松动硬底线）vs `policy`（企业可收紧策略）分级锁；
- 宿主逐字原文核验、禁止子角色心算、失败定向打回重查 1 次、仍无原件当场翻回保守底线、缺料入口直接拦停。

但对照当前前端两个触点（[toolview.ts](../../../../packages/dsh-deals-butler/src/client/toolview.ts) 与 [archetype-hub-view.ts](../../../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts)），用户体验存在 **4 个结构性落差**：

| 现状触点 | 当前表现 | 老板视角下的真实痛点 |
|---|---|---|
| **对话内 `deals_audit_workflow` 卡片** | 只有标题 + 扁平角色状态行 + 5 个数字徽标（通过/打回/降级/上报/拦截）；运行中只显示一行 `加载中…` | 像一张普通系统日志：看不到先后顺序与并行分审，看不到「哪一关打回了什么、凭什么翻回保守底线」，运行中像黑盒在空转 |
| **`deals-session-desk` 决策研判台** | 只承接 `dealsCanvas` 财务画布与概览/报价/健康视图，尚未纳入多角色联审卷宗 | 老板看完 V6 毛利和底线，无法在一屏内对照「销售申报的口头账面」与「核验原件后的实锁底线」究竟差了多少钱、靠哪一关拦下来的 |
| **配置中心 Tab 3「生意模型与口径」** | 老板层仅显示「多角色 · 3 轮 · 4 角色 · 15 项核验」一行小字；详细步骤与锁级别全藏在折叠顾问技术表里 | 老板事前看不到「这套单型究竟立了哪几道规矩、哪些是公司铁律绝不松动、哪些可按自家行业收紧」 |
| **`buildWorkflowAuditMeta`（v1）载荷** | 仅下发扁平 `roles[]` 与计数 `gateSummary`，没有每关核验明细、未核前/核验后金额对比、缺料澄清问题或跳过原因 | 即使前端想把核查纪律画出来，当前 `schemaVersion: 1` 元数据里没有足够的业务语义字段 |

**核心问题一句话总结**：用户不懂 AI（不在乎 DAG、Subagent、JSON Schema 或 BigInt），但他极其懂业务——**在商业世界里，信任感来自「先立规矩、关关会签、发现造假当场打回、每分钱翻回底线都给你亮原件」**。

---

## 2. 设计第一性原理：商业会签美学（Editorial Executive Audit）

V7 坚决拒绝「赛博科技感节点连线 / 发光大屏 / 开发者流水线日志」，全面延续 V4–V6.1 已验证的 **克制高级编辑风（Editorial Executive Desk）**，把工作流引擎的严谨性映射为老板在现实企业管理中秒懂的 **4 种物理业务隐喻**：

### 隐喻一：「审单规程宪章」（事前透明）
> 老板心里想的是：*“这规矩是不是早就定死的？改我贸易线的规矩会不会把软件线弄乱？”*
- 每一类生意独立展示自己的**横向会签关卡图**：`第 1 轮 · 合同拆包核验` → `第 2 轮 · 并行专项复核（贸易 ∥ 实施运维）` → `第 3 轮 · 财务底线终审（纯公式）`。
- 每道关卡明确标注 **只读资料边界**（如「仅阅：原始资料、报价单」）与两类清晰锁徽标：
  - **🔒 公司硬底线（不可松动）**：逐字核对原件、禁止口算拍脑袋、收支严格守恒、能接必无必谈条款；
  - **⚖️ 企业可调规则（可按司收紧）**：无原厂授权书转老板拍板、账期差超 180 天预警、定制策略开关。
- 明确亮出 **「本生意专属规程 · 局部调整不牵连其他业务线」** 标识，把架构级的局部性优先（Locality-First）直接变成老板听得懂的管理安全感。

### 隐喻二：「大单联审会签单」（事中实时 + 事后留痕）
> 老板心里想的是：*“现在查到哪一关了？有没有偷懒糊弄？如果销售口头说有返点但拿不出原件，系统敢不敢当场打回？”*
- **6 种清晰业务印章态**（取代冷冰冰的 `completed/degraded/escalated` 技术词）：

| 引擎状态 | 老板层业务印章（ZH） | 老板层业务印章（EN） | 视觉语义 |
|---|---|---|---|
| `completed`（0 打回） | `✓ 一次签收` | `Verified & Signed` | 沉稳青绿实底描边 |
| `completed`（含重查） | `↻ 打回重查 1 次 · 已纠偏` | `Rechecked Once · Fixed` | 琥珀→青绿双色纪律章，主动亮明“系统真查出过疏漏并纠偏” |
| `degraded` | `⚠ 未见原件 · 翻回保守底线` | `Unverified · Conservative Floor` | 暖琥珀警示章，明确写出翻回哪一项口头承诺 |
| `escalated` / `approval-required` | `⚑ 触发红线 · 待老板拍板` | `Red-Line · Executive Sign-Off` | 朱红权威横幅（严守只读：仅辅助老板定夺或生成跟进话术，绝不代写外部系统） |
| `clarified` / `blocked` | `⏸ 缺关键材料 · 入口已拦停` | `Paused · Missing Key Inputs` | 琥珀灰停牌卡，列出缺料清单与“不瞎猜”原因 |
| `skipped` | `⊘ 按本单结构自动跳过` | `Skipped by Deal Structure` | 柔和虚线灰卡 + 一句话说明（如「本单不含实施/运维子包，免占该岗复核」） |

- **可展开单关核验回执（Checkpoint Proof Accordion）**：点击任意一道关卡，即刻展开该关的「进门检录（入口核验）」与「出门签收（出口核验）」逐条清单；若发生过 **打回重查** 或 **未见原件降级**，采用三段式复盘条清晰还原：
  1. **初审拦截原因**（如「初稿填报返点已锁定，但摘录未在报价与邮件原件中逐字匹配」）；
  2. **系统复核动作**（如「已退回该岗定向重查 1 次，要求提供逐字原文定位」）；
  3. **终裁处理结果**（如「复核仍无书面锁约原件 → 强制按未锁定口径归零返点并重算毛利」）。

### 隐喻三：「核验前账面 vs 核验后实锁」反自欺冲击对比带（事后价值闭环）
> 老板心里想的是：*“跑这么严的一圈联审，到底帮我避开了多大一个坑？”*
- 在 V7 决策研判台顶部、V6 财务画布正上方，设置一条克制但极具冲击力的 **「核验纠偏对照带（Audit Delta Strip）」**：
  - **左栏（申报 / 未核原件前）**：灰调删除线呈现销售申报或假设口头承诺全成立时的账面净利与毛利率（如 `DEAL-EPC-204` 按口头 3.5% 返点已锁定测算净利 `97.5 万 / 9.18% · 有条件接`）；
  - **中桥（核验纠偏印章）**：醒目列出具体核验拦截项（如「原件核验发现 1 项返点无书面锁定 → 强制翻回未锁底线，立避虚高净利 **37.88 万**」）；
  - **右栏（联审实锁底线 · 纯公式核算）**：加粗呈现真实 `deal-economics-core.ts` BigInt 终审数字与结论（如 `DEAL-EPC-204` 实锁净利 `59.63 万 / 5.61% · 不能接`）。
- 金额、毛利率、底线差额全部由真实零依赖 BigInt 引擎实时算出，**零硬编码、零浮点误差**。

### 隐喻四：「双视角绝对隔离」（老板 0 黑话，顾问/AI 全透明）
- **老板视角（默认）**：必须同时通过既有 21 词 `BOSS_BANNED_JARGON` 门禁 + 新增 **V7 联审黑话扩展禁词表**（`DAG`、`Kahn`、`subagent`、`JSON`、`Schema`、`invariant`、`policy`、`lockLevel`、`hostOperator`、`promptRef`、`structured_output`、`onFail`、`wave`、`dry-run`、`LLM`、`Token`、`Workflow`、`BigInt`）。英文模式下同样通过 **100% EN 零中文门禁**。
- **顾问 / 管理员折叠抽屉（默认收起）**：保留完整的 `workflowId`、目录路径（`locality=self-contained`）、波次/角色/算子/锁级别明细表与增量 `workflows.override.json` 一键复制与导出，确保维护者和 AI 助手两跳可读、零摩擦修改。

---

## 3. DSH `0.3.0-rc.4` 真实接缝与数据真源审计（零臆造、零改上游）

经实读本机 `@deepseek-ai/dsh@0.3.0-rc.4` 源码（`dsh-client-ui-tool/src/client/contract/slots.ts`、`dsh-client-ui-conversation/src/client/contract/records.ts`、`dsh-subagent/lib/types/catalog.d.ts`）与本仓 Host/Client 源码（`workflow-runner.ts`、`blueprint-loader.ts`、`workflow-gate-core.ts`、`cockpit-dock.ts`、`host/index.ts`），V7.2 全部交互均**100% 落于官方真实接缝之上**，零改 `presets/deals.patch.yml`、零改 `~/.dsh`、**静态官方 slot 维持 33 个不变**：

| V7.2 体验能力 | DSH `0.3.0-rc.4` 与本仓真实机制（实码核验） | V7.2 落地改动面（全部在插件仓内） |
|---|---|---|
| **1. 事中实时核查进度（告别空白加载中）** | ① `tool.call.toolview` 在 `phase: 'start'` 收到 `StartedToolCall`，其载荷为 **`argsRaw: string`**（非预解析对象）；<br>② `workflow-runner.ts` 的 `mintSubagentName()` 实际生成 **`w<seq>-<4hex>-<roleSlug>-a<attempt>`**（≤ 32 字符，带随机 nonce 防重名）；<br>③ 父会话实时广播 `subagentCatalog`（v3 含 `childId`、`childCreatedAt`、`name`）与 `uiSession.sessionStatus` | ① `phase: 'start'` 用 `try { JSON.parse(block.argsRaw) }` 安全提取 `workflowId`，从 `archetypeProjection` 铺开完整关卡骨架；<br>② 订阅 `subagentCatalog`，用精确正则 `/^w(\d+)-[0-9a-f]{4}-([a-z0-9-]+)-a(\d+)$/` 匹配 `roleSlug` 前缀，并按 `childCreatedAt >= callStartedAt` 过滤历史旧调用，实时点亮「核查中 / 打回重查中（`a1`） / 已签收」 |
| **2. 前台对话卡直达 V7 决策研判台** | `ToolCallCommonProps.inspect()` 原生支持从 `tool.call.toolview` 跳 `conversation.view`（独立壳即 `deals-session-desk`）并带 `viewRequest.focus = { kind: 'tool-call', callId }` | `DealsWorkflowAuditToolView` 顶部加「展开联审卷宗 →」（调 `props.inspect()`），同时保留角落轻链接直达后台工作室 |
| **3. 决策研判台合一呈现联审卷宗 × V6 画布** | `ctx.sessionProjections.register()` 已有 `dealsCanvas` 同构范式（`wire: { summary: false }`，`tool-result-pruner` 不截断 `ToolResultNode.meta`） | 升级 `buildWorkflowAuditMeta` 至 `schemaVersion: 2`（沿用 `MAX_WORKFLOW_AUDIT_META_BYTES = 16384` / 16 KiB，确定性有序裁剪，向后兼容 v1）；新增同构 `dealsAudit` 会话投影（最多保留最近 5 条联审卷宗），在 `deals-session-desk` 中按 `callId / dealId` 与 `dealsCanvas` 无缝合一 |
| **4. 任意核查印章一键展开原文高亮** | `sidebarRight.openContent('deals-evidence', { evidenceId, file, locator, excerpt, asOf, scope: 'session' })` 与 owner-only `/deals-butler/evidence` 已上线 | 在每关出门核验与证据印章按钮上直接绑定 `openContent`；外部目录按 `evidenceRouteCompatible` 诚实降级为只读标签 |
| **5. 前后台物理隔离：独立后台规程工作室** | 独立壳已通过 `cockpit-dock.ts` 动态注册全幅 `main` 面板 `deals-config-hub`（不占静态 33 slot 计数）；左下角 `sidebar.footer.action`（`deals-ledger-dock`）已有门牌直达，顶部已有 `returnFromConfigHub()` 返回前序面板/会话 | **直接升级现有 `deals-config-hub` 为 V7.2 独立后台模式**：深色权威工作室顶栏 + 左上角显眼 `← 返回日常审单`，把 Tab 3 升级为完整 6+1 规程工作室（3 子页 + 可点开岗位检视抽屉）；扩展 `connectorStore.openConfigHub('rules', { archetypeId })` 支持从前台任意单据角落一键直达对应生意类；同步补齐 `shared` 模式降级可读性 |
| **6. 后台工作室数据真源补全（`buildArchetypeProjection`）** | `workflow-gate-core.ts` 的 `buildWorkflowSummaryProjection()` **已输出** `entryChecks[]`/`exitChecks[]`（含 `lockLevel`/`onFail`）与 `allowedEvidenceScopes[]`，但 `blueprint-loader.ts` 的 `ArchetypeProjectionItem` 尚缺 4 项 | 在 `ArchetypeProjectionItem` 与 `WorkflowSummaryProjection` 中补齐：① `pitfalls[]`；② `workflowSlots`（5 阶段映射）；③ `roleSummaryByStepId`（每步 ≤ 512 B 的纯结构化老板白话职责/必核/禁令摘要，过零黑话门禁，不透传原始 `roles/*.md` 技术标识）；④ 标杆试算基线（优先使用用户真实账本匹配单型，冷启动/无同型单时使用随包只读 `exampleSummary` 轻载荷） |

### 诚实边界与两项显式授权门（不伪造能力、不暗渡陈仓）
- **实时子进度粒度**：`phase: 'start'` 期间通过 `subagentCatalog` 实时展示各子角色启动/运行/重查（`a1`）/完成状态；逐条出口门禁与翻锁前后金额对比在 `phase: 'result'` 结算后由 Host 确定性落盘展示。
- **`auditDelta` 真实触发原则（零假对比）**：Host 只在**上游门禁真实翻落至少 1 个锁约/返点位**（`downgradedPaths.length > 0` 或白名单强制解锁导致锁位变化）时，用**未翻锁前的原始申报 `dealInput`** 与 **翻锁后的终审结果**双跑纯 BigInt 内核产出 `auditDelta`；若申报本身未宣称锁约或无翻锁，不伪造对比带。
- **决策 A（只读边界 vs 后台一键保存）**：按硬约束 2（「本地写入只有 `deals_snapshot` → `快照/`」），V7 Wave 1–4 **默认严守只读边界**——后台工作室提供完整交互试调、0ms 实算影响预览与真实增量 `economics/experience/workflows.override.json` 一键复制/下载（明确告知落盘目录 `<dataDir>/定制叠加/archetypes/<slug>/` 与点「重新读取」生效）；是否增开**「仅限写 `<dataDir>/定制叠加/` 白名单目录的 owner-only 页面一键保存」**保留为独立可选授权项（需用户明确批准微调硬约束 2 后单列实施）。
- **决策 B（其余 4 类生意的多角色流水线）**：V7 Wave 1–4 优先完成全部 6+1 类生意的前后台双模式 UX 闭环（`02`/`06a` 展完整多岗联审，`01`/`03`/`04`/`05`/`06b` 统一展示真实 5 阶段轻流程与专属纯公式核价，前台 `deals_analyze_deal` 与 `deals_audit_workflow` 共享统一角落入口与研判台）；为 `01`/`03`/`04`/`05` 新建 4 条专属 v2 多角色 `workflow.json` + `roles/*.md` 可按需单列后续扩展卡，不阻塞 V7 界面交付。

---

## 4. `workflow-audit` `schemaVersion: 2` 有界元数据结构与裁剪合同（≤ 16 KiB）

沿用真实 `workflow-runner.ts` 中的 `MAX_WORKFLOW_AUDIT_META_BYTES = 16384`（16 KiB，与现有 `deals_audit_workflow` 合同一致），升级 `buildWorkflowAuditMeta` 至 `schemaVersion: 2`（`toolview.ts` 同时向后兼容 `schemaVersion: 1` 旧会话历史记录）。超预算时按确定性顺序裁剪：**① `steps[].checks[].detailZh/En` → ② `steps[].retryStory` → ③ `evidenceChips` 尾部 → ④ `steps` 尾部 → ⑤ 最小摘要兜底**，确保绝不越界且不丢核心 `verdict` / `gateSummary` / `auditDelta`：

```ts
interface WorkflowAuditMetaV2 {
  readonly schemaVersion: 2
  readonly kind: 'workflow-audit'
  readonly callId: string
  readonly workflowId: string
  readonly title: string
  readonly dealId: string
  readonly dealTitle: string
  readonly archetypeId: DealArchetypeId
  readonly mode: 'live' | 'dry-run'
  readonly status: WorkflowRunStatus
  readonly verdict: DealVerdict
  readonly asOf: string
  readonly quarter: string
  readonly ledgerSignature: string
  readonly evidenceRouteCompatible: boolean
  readonly headline: string
  readonly humanApprovalNeeded: boolean
  /** 仅当上游核验真实翻落锁约/返点位时由 Host 双跑纯 BigInt 内核产出（零臆造） */
  readonly auditDelta?: {
    readonly preAuditLabelZh: string
    readonly preAuditLabelEn: string
    readonly preAuditNetProfitCents: number | null
    readonly preAuditPrimaryBps: number | null
    readonly preAuditVerdict: DealVerdict
    readonly postAuditNetProfitCents: number | null
    readonly postAuditPrimaryBps: number | null
    readonly postAuditVerdict: DealVerdict
    readonly preventedOverstatementCents: number | null
    readonly flippedCount: number
    readonly summaryZh: string
    readonly summaryEn: string
  }
  /** 入口拦停时的业务补料问题（clarified 态） */
  readonly clarifyQuestions?: readonly {
    readonly field: string
    readonly questionZh: string
    readonly questionEn: string
    readonly impactZh: string
    readonly impactEn: string
  }[]
  /** 按波次组织的关口回执（EN/ZH 双语标题与校验标签，解决旧 v1 EN 模式透传中文局限） */
  readonly steps: readonly {
    readonly stepId: string
    readonly roleId: string
    readonly titleZh: string
    readonly titleEn: string
    readonly kind: 'llm-subagent' | 'host-deterministic'
    readonly wave: number
    readonly status: 'completed' | 'retried-passed' | 'degraded' | 'escalated' | 'clarified' | 'blocked' | 'skipped' | 'aborted' | 'error'
    readonly attempts: number
    readonly evidenceScopes?: readonly string[]
    readonly skipReasonZh?: string
    readonly skipReasonEn?: string
    readonly retryStory?: {
      readonly firstFailReasonZh: string
      readonly retryActionZh: string
      readonly finalOutcomeZh: string
    }
    readonly checks: readonly {
      readonly id: string
      readonly phase: 'entry' | 'exit'
      readonly labelZh: string
      readonly labelEn: string
      readonly lockLevel: 'invariant' | 'policy'
      readonly action: 'pass' | 'retry' | 'downgrade-unverified' | 'escalate-boss' | 'clarify' | 'block' | 'degrade'
      readonly detailZh?: string
    }[]
  }[]
  readonly gateSummary: {
    readonly total: number
    readonly passed: number
    readonly retried: number
    readonly downgraded: number
    readonly escalated: number
    readonly blocked: number
    readonly invariantTotal: number
    readonly policyTotal: number
  }
  readonly evidenceChips: readonly VerifiedChip[]
}
```

---

## 5. V7 三大核心界面布局与响应式规范

### 5.1 视图 A：对话内联审会签单（`tool.call.toolview`）
- **顶栏**：单型小徽标 + 联审流程名称 + 审核印章 + 接单结论印章 + 「展开联审卷宗 →」（`inspect()`）。
- **核心摘要带**：若存在核验翻锁，一行紧凑展示「核验纠偏：账面 88.78 万 → 实锁 59.63 万（立避虚高 29.15 万）」；若触发 `escalated` / `approval-required`，展示朱红拍板提示带；若为 `clarified`，直接呈现结构化缺料清单与「补充这些信息即可继续核查」。
- **横向/纵向自适应波次会签轨**：宽态（≥ 680px）横向排列波次，第 2 轮并行角色上下并列于同一「并行分审框」内；窄态（< 680px，包括 390px 移动宽）自动折为纵向时间轴，零横向溢出。
- **点击展开单关核验清单**：手风琴展开入口/出口逐条核验记录、🔒/⚖️ 锁级别徽标、打回重查三段式复盘卡、原文证据印章按钮（直通右栏原文抽屉）。
- **事中实时运行态**：支持在原位展示预设关卡骨架与当前正在核查的激活光环，杜绝“干等转圈”。

### 5.2 视图 B：V7 决策研判台（`deals-session-desk` · 联审卷宗 × V6 财务画布合一）
- **左/顶导航**：会话内已审单据切换列表（直连 5 类真实联审场景）+ 视角切换（单页卷宗 × 财务画布一体）。
- **第 1 屏：权威结论与反自欺对比带**：
  - 接单结论巨型印章 + 核验记账条（`15 项严格核验 · 硬底线 13/13 全守 · 纠偏翻锁 2 项`）；
  - **「未核原件前账面 vs 原件核验实锁」双栏冲击对照卡**；
  - 红线待老板拍板确认条（如有，提供只读动作：生成退回销售补料话术 / 确认按实锁底线留档）。
- **第 2 屏：全量会签流水线与关口核查账本**：按波次呈现每道关卡签收状态、可逐关展开核查明细与打回记录、一键定位右栏原文。
- **第 3 屏：无缝衔接 V6 实时 BigInt 财务试算台**：直接以**核验实锁后的保守基线**驱动真实 `deal-economics-core.ts` 试算杠杆（例如老板现场拖动「压账期 / 调报价 / 补签书面锁约」滑块与开关，0ms 实时重算净利与接单结论，立刻知道“销售要把哪些原件补齐、报价谈到多少，这单才能从不能接变成有条件接”）。

### 5.3 视图 C 与整体信息架构：前台日常审单 ⇄ 后台规程工作室（V7.2 双模式物理隔离）
> 2026-12-24 第二轮用户实测反馈修订：设计/开发/定制生意流程（低频后台心智）与真正拿流程跑单拍板（高频前台心智）绝不应混堆在同一排顶栏 Tab 里。V7.2 将整个产品拆为**物理隔离的两套空间**，用两扇安静清晰的“门”顺滑衔接：

- **空间 A · 前台日常审单台（`mode = 'run'`，默认打开，0 配置噪音）**：
  - 顶栏仅保留 **`对话会签单`** 与 **`决策研判台`** 两个纯粹审单视角；页面上**严禁出现**阈值滑块、条款开关或 6 类配置墙；
  - 左栏按业务类型展示 **6 类生意各自的在审单据**（混合拆包、贸易设备、定制生产、定制交付、订阅运维、按人月驻场，另可折叠展开 3 个边界核验样例），每类单子运行贴合本门生意的专属审单流程；
  - 需要细节时，点击任意一道关卡即可把**本单该关的全部核验清单、打回重查复盘、MOQ 4 档扫盘与右侧原件高亮**全部掏出；
  - 仅在左栏底部固定一枚安静清晰的门 **`⚙ 业务规矩与流程工作室`**，以及在每张会签卡角落留一句轻链接 **`调整本类规矩 ↗`**。
- **空间 B · 后台审单规程工作室（`mode = 'studio'`，独立全屏设计态）**：
  - 点门进入后，顶栏物理切换为深色权威工作室条 + 左上角显眼的 **`← 返回日常审单`**，左栏仅显示 **6+1 类生意规程目录**（不混入日常在审单据），底部明确区分「🔒 业务账本严格只读」与「✏️ 审单规矩按类可定制」；
  - 选中任一生意后分 3 个清晰子页：① **`🔄 流程与关卡细节`**（每张岗位/轻流程卡均可点开，右侧展开职责、禁令、只读边界与 🔒/⚖️ 门禁明细）；② **`🧮 算账公式与红线`**；③ **`✏️ 定制本类规矩`**（阈值滑块 + 必谈条款 + 轻流程开关 + 可调流程策略 + 0ms 标杆单实算对照 + 模拟保存 / 顾问折叠导出 `*.override.json`）；
  - 改完点 **`← 返回日常审单`**（或 **`回前台看此类跑单 →`**），所有配置控件瞬间退场，前台对应单据立刻按新公司规矩重算并标出 `✓ 已按公司定制规矩重算`。

---

## 6. HTML 底站与实证门禁

按照 `_backlog/research/README.md` 的「界面版本底站」规范，本题已配套构建单文件离线可交互 HTML 底站与 Headless Chrome CDP 实测：
- 底站文件：[prototype/workflow-audit-desk-v7.html](prototype/workflow-audit-desk-v7.html)（零外链、严格 CSP `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:`）；
- 真实引擎接线：直接编译打包本仓 7 个零依赖生产引擎（`risks.ts`、`rules-core.ts`、`quote-core.ts`、`deal-finance-core.ts`、`deal-economics-core.ts`、`declarative-eval.ts`、`workflow-gate-core.ts`）与真实 `workflow.json` / 基准单据 / `deals-workspace/生意管家/` 原文；
- 自动化验证：[prototype/check/e2e.ts](prototype/check/e2e.ts) 校验 0 JS 报错、0 外部网络请求、老板视角 0 黑话（既有 21 词 + V7 扩展词）、EN 模式 0 中文、真实 BigInt 分级一致、窄屏（390px）/分屏/宽屏（1440px）0 横向溢出，并产出一组参考截图留档。

---

## 7. 步步为营 5-Wave 全量落地计划（已转为 `待落地` Issue 卡）

本研究已按 2026-12-24 Repo Owner 统一拍板（不再人为拆分可选 A/B，一次性做到极致）升级为可执行 5-Wave Issue 卡：[V7.2 双模式联审会签与规程工作室](../../settled_issues/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md)（已结归档，每波先红后绿、独立门禁验收，零改 `presets/deals.patch.yml`、静态 slot 维持 33 不变、业务数据与 AI 工具永远只读）：

| 波次 | 范围 | 预计改动面 | 核心验收门 |
|---|---|---|---|
| **Wave 1（全 6 类生意 v2 多角色齐平）** | 为 `01` / `03` / `04` / `05` 补齐局部性优先 v2 `workflow.json` + `WORKFLOW.md` + `roles/*.md`（连同 `02` / `06a` 共 6 类齐平，`06b` 保持澄清分诊）；扩展 `evaluate-deal-with-audit` 实装全部 6 类真实翻锁与 `flippedLocks[]` | `archetypes/`、`workflow-gate-core.ts`、`tests/` | `pnpm wf:check --companion`（7/7 `self-contained`）+ 发动机契约测试全绿 |
| **Wave 2（联审数据底座 + 老板安全保存/回退通道）** | 新增浏览器安全 `workflow-audit-core.ts`（零 `node:*`/零 `zod`）；升级 `buildWorkflowAuditMeta` 至 `schemaVersion: 2`（≤ 16 KiB 五级裁剪 + 真实翻锁 `auditDelta`）；注册 Host `dealsAudit` 投影；扩展 `buildArchetypeProjection`；新增 `archetype-override-store.ts` 与 owner-only 同源防 CSRF `POST /deals-butler/archetype-override` & `/reset`（原子写盘 + `.history/` 有界 10 份回退 + 禁放宽 `invariant`）；落 Agent Note | `workflow-audit-core.ts`、`archetype-override-store.ts`、`workflow-runner.ts`、`blueprint-loader.ts`、`declarative-eval.ts`、`host/index.ts`、`notes/`、`AGENTS.md`、`tests/` | 单测先红后绿、16 KiB 裁剪压测、安全负向矩阵、`pnpm notes:verify`、0 新增 `any` |
| **Wave 3（前台纯净跑单：会签单 × 研判台）** | 升级 `DealsWorkflowAuditToolView`（v2 渲染 + v1 兼容、`phase: 'start'` `argsRaw` 骨架 + `subagentCatalog` 正则与时间戳过滤实时点亮、单关手风琴、`inspect()` 直达、角落 `调整本类规矩 ↗`）；升级 `deals-session-desk` 合一呈现 `dealsAudit` × `dealsCanvas` 反自欺对比带与实时 BigInt 谈判画布（零配置噪音） | `toolview.ts`、`session-desk-view.ts`、`locales.ts`、`styles.ts`、`tests/client/` | 前台零配置控件泄露断言、v1/v2 兼容单测、EN 零中文、老板零黑话、390px/1440px 零溢出 |
| **Wave 4（后台独立规程工作室：一键保存 & 回退）** | 复用独立壳动态 `main` 面板 `deals-config-hub`（静态 slot 保持 33），升级为深色模式顶栏 + `← 返回日常审单` 物理隔离态；Tab 3 升级为 6+1 规程工作室（3 子页 + 全 6 类可点开岗位检视抽屉 + 全 7 类阈值/策略试调 + 标杆单 0ms 影响对照 + **一键保存生效 & 撤销/恢复出厂默认** + 折叠顾问导出）；支持 `openConfigHub('rules', undefined, archetypeId)` 直达并修补 `shared` 模式降级可读性 | `config-hub-view.ts`、`archetype-hub-view.ts`、`connector-model.ts`、`customization-view.ts`、`cockpit-dock.ts`、`locales.ts`、`styles.ts`、`tests/client/` | 静态 slot=33 守恒、前后台物理隔离断言、保存/撤销/恢复交互与导出 JSON 真过校验 |
| **Wave 5（永久门禁、实机探针、破壁审查与归档）** | 固化 `WORKFLOW_BOSS_BANNED_JARGON`（21+17 词）；升级 `probe:page`（拷入临时目录实测前后台隔离、点击详情、保存→重载→撤销恢复、0 溢出）；跑通 `pnpm check:full` 与全部探针；独立只读对抗审查修净全部 P0/P1；落 Agent Note、刷新 `current-verification.json` 并归档 | `checks/`、`probes/`、`docs/`、`notes/`、`tests/` | 独立对抗审查 `0 P0 / 0 P1` + 全套门禁绿灯 |
