---
topic: v7-workflow-rigor-and-audit-ux
intent: 为多角色显性工作流与双门禁设计 V7 业务级 UI/UX 呈现体系，让不懂 AI 但懂业务的老板在事前、事中、事后三个触点真切感受到「流程严密定义、关关认真核查、未见原件绝不自欺」，同时锚定 DSH 0.3.0-rc.4 真实接缝与无黑话/无溢出工程底线。
---

# V7 界面与体验架构研究：把「严密定义与认真核查」翻译成老板一眼看懂的商业会签感

> 关联背景：多角色显性工作流、双门禁与局部性优先目录已落地（见 [显性多角色工作流 Agent Note](../../../notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md)）；本文件承接 V4 专属指挥舱、V5 决策研判台、V6 6+1 单型画布与 V6.1 资料与配置中心，规划 **V7 联审严密感与会签体验升级**。

## 1. 现状诊断：为什么「底层已经很严密，但用户还没感受到」？

我们在上一阶段已经建成了极度扎实的底层护城河：
- 静态 DAG 拓扑编排、局部性优先（Locality-First）独立角色目录、入口/出口双门禁；
- `invariant`（不可松动硬底线）vs `policy`（企业可收紧策略）分级锁；
- 宿主逐字原文核验、禁止子角色心算、失败定向打回重查 1 次、仍无原件当场翻回保守底线、缺料入口直接拦停。

但对照当前前端两个触点（[toolview.ts](../../../packages/dsh-deals-butler/src/client/toolview.ts) 与 [archetype-hub-view.ts](../../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts)），用户体验存在 **4 个结构性落差**：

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

## 3. DSH `0.3.0-rc.4` 真实接缝审计（零臆造、零改上游）

经实读 DSH `0.3.0-rc.4` 源码（`dsh-client-ui-tool/src/client/contract/slots.ts`、`dsh-client-ui-subagent/src/client/index.ts`、`packages/dsh-deals-butler/src/host/index.ts`），V7 全部交互均**100% 落于官方真实接缝之上**，不需要任何自定义 WebSocket/SSE 或修改 `presets/*.patch.yml`：

| V7 体验能力 | DSH `0.3.0-rc.4` 真实机制 | V7 落地改动面（全部在插件仓内） |
|---|---|---|
| **1. 事中实时核查进度（告别空白加载中）** | `tool.call.toolview` 在 `phase: 'start'` 时收到 `StartedToolCall`（含 `args.workflowId`、`callId`）；同时 `dsh-client-ui-subagent` 与 `ctx.sessions.list` 实时广播父会话的 `projectionsBySession[sid].values.subagentCatalog` 与 `ctx.uiSession.sessionStatus` | ① `phase: 'start'` 先按 `args.workflowId` 从快照 `archetypeProjection` 渲染完整预设关卡骨架；② 订阅 `ctx.sessions.list` + `ctx.uiSession.sessionStatus`，按我们确定性子代理命名 `w{wave+1}-{roleId}-a{attempt}` 实时点亮「正在核查 / 打回重查中 / 已签收」！ |
| **2. 对话卡直达 V7 决策研判台** | `ToolCallCommonProps.inspect()` 原生支持从任意 `tool.call.toolview` 跳转 `conversation.view`（独立壳即 `deals-session-desk`）并携带 `viewRequest.focus = { kind: 'tool-call', callId }` | 在 `DealsWorkflowAuditToolView` 顶部增加「展开联审卷宗 →」按钮，直接调用 `props.inspect()` |
| **3. 决策研判台持久呈现联审卷宗 × V6 画布** | `ctx.sessionProjections.register()` 支持会话级有界投影（`wire: { summary: false }`，与 `dealsCanvas` 同构，且 `tool-result-pruner` 不截断 `ToolResultNode.meta`） | 升级 `buildWorkflowAuditMeta` 至 `schemaVersion: 2`（严格 ≤ 8 KiB UTF-8），并新增同构 `dealsAudit` 会话投影（最多保留最近 5 条联审卷宗），与 `dealsCanvas` 在 `deals-session-desk` 中按 `dealId / callId` 无缝合一 |
| **4. 任意核查印章一键展开原文高亮** | `sidebarRight.openContent('deals-evidence', { evidenceId, file, locator, excerpt, asOf, scope: 'session' })` 与 owner-only `/deals-butler/evidence` 已上线 | 在每一关的出口核验明细与证据印章按钮上直接绑定 `openContent`，外部目录按 `evidenceRouteCompatible` 诚实降级为只读标签 |
| **5. 事前审单规程蓝图（Tab 3）** | `/deals-butler/snapshot` 已携带 `archetypeProjection`，`deals-config-hub` Tab 3 已有完整双视角结构 | 扩充 `WorkflowSummaryProjection`（携带每关的业务名称、只读资料范围、硬底线/可调规则业务标签与条件分支说明），升级 Tab 3 展示横向会签规程图 |

### 诚实边界（不伪造能力）
- **实时子进度粒度**：在 `phase: 'start'` 运行期间，DSH 原生 `subagentCatalog` 提供的是每个子角色节点的启动/运行/完成态（以及由命名 `a0`/`a1` 区分的「首轮核查」vs「第 2 次打回重查」）；逐条出口门禁细项与翻锁前后金额对比在 `phase: 'result'` 结算后由 Host 签章落盘展示。
- **只读边界不变**：即使亮出「触发红线 · 待老板拍板」确认条，按钮动作只允许「确认按实锁底线出评审纪要 / 退回补正话术写入对话草稿框」（复用 `session-desk-view.ts` 既有的 `sendDraftAndReturnToChat`），**绝不**写入 CRM/ERP、**绝不**自动建定时任务。

---

## 4. `workflow-audit` `schemaVersion: 2` 有界元数据结构草案（≤ 8 KiB）

为在不突破 8 KiB 预算前提下支撑全部 V7 体验，建议后续落地时将 `buildWorkflowAuditMeta` 升级为 `schemaVersion: 2`（向后兼容 v1 降级渲染）：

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
  readonly mode: 'run' | 'dry-run'
  readonly status: WorkflowRunStatus
  readonly verdict: DealVerdict
  readonly asOf: string
  readonly ledgerSignature: string
  readonly evidenceRouteCompatible: boolean
  readonly headline: string
  readonly humanApprovalNeeded: boolean
  /** 反自欺核验前后对照（仅当核验触发翻锁/降级且有实算差异时存在） */
  readonly auditDelta?: {
    readonly preAuditLabelZh: string
    readonly preAuditNetProfitCents: number | null
    readonly preAuditPrimaryBps: number | null
    readonly preAuditVerdict: DealVerdict
    readonly postAuditNetProfitCents: number | null
    readonly postAuditPrimaryBps: number | null
    readonly postAuditVerdict: DealVerdict
    readonly preventedOverstatementCents: number | null
    readonly flippedCount: number
    readonly summaryZh: string
  }
  /** 入口拦停时的业务补料问题（clarified 态） */
  readonly clarifyQuestions?: readonly {
    readonly field: string
    readonly questionZh: string
    readonly impactZh: string
  }[]
  /** 按波次组织的关口回执（每条含精简核验项，超 8 KiB 时按明细→证据→角色顺序有界裁剪） */
  readonly steps: readonly {
    readonly stepId: string
    readonly roleId: string
    readonly titleZh: string
    readonly titleEn: string
    readonly kind: 'llm-subagent' | 'host-deterministic'
    readonly wave: number
    readonly status: 'completed' | 'retried-passed' | 'degraded' | 'escalated' | 'clarified' | 'blocked' | 'skipped' | 'error'
    readonly attempts: number
    readonly evidenceScopes?: readonly string[]
    readonly skipReasonZh?: string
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
      readonly action: 'pass' | 'retry' | 'downgrade-unverified' | 'escalate-boss' | 'clarify' | 'block'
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

### 5.3 视图 C：6+1 类生意与审单规程工作台（V7.1 升级为一级直达入口，不再深埋 3 层）
> 2026-12-24 用户实测反馈修订：原真插件将 6 类生意藏在「左下角带只读锁的资料与配置 → 第 3 个 Tab」，且卡片点不开细节、满屏「只读」让人误以为无法定制规则。V7.1 将其升格为左栏一级导航 **「6 类生意与规程」**，并在视觉与交互上把「🔒 业务账本：严格只读」与「✏️ 审单规矩：按类可定制」彻底拆分。

- **左栏一级导航 + 6+1 快捷目录 + 双边界护栏**：
  - 顶层 3 大工作区并列：`📐 6 类生意与规程` / `📋 对话内联审会签` / `⚖️ 决策研判台`；
  - 底部固定双边界卡片：明示“业务账本永远只读、审单规矩可按生意线独立定制”。
- **选中任一生意后的 3 子页结构（全部 7 类均无空泛占位）**：
  1. **🔄 流程与关卡细节**：`02`/`06a` 展示分轮多岗联审图，`01`/`03`/`04`/`05`/`06b` 展示真实 5 阶段全生命周期流程轨；**每一张岗位/流程卡片都可点击**，右侧「🔍 关卡与规则详情抽屉」立即展开完整职责、必核清单、铁律禁令、只读边界与进/出门核验项（`05 定制生产` 还直接呈现真实 4 档 MOQ 压力扫盘表）；
  2. **🧮 算账公式与红线**：直连真实 `economics.json` 与 `experience.json`，呈现整数算账公式、必谈红线条款与谈判要点、接单前澄清项、必查原件、行业踩坑，以及本类标杆单的实时纯公式试算卡；
  3. **✏️ 定制本类规矩**：动态生成本类全部财务阈值滑块 + 必谈条款开关 + 轻流程挂接开关 +（针对 `02`/`06a`）可调策略开关与永久锁死的 🔒 公司硬底线清单；调整任意控件 0ms 驱动真引擎重算本类标杆单结果，并同时提供「模拟保存到本地定制目录（V7 建议方案预览）」与「导出配置包给管理员（真实 `*.override.json`）」。
- **顾问 / 管理员折叠抽屉（默认收起）**：完整目录路径、`workflowId`、波次/角色/宿主算子/`lockLevel`/角色卡路径明细表，以及实时生成的 `economics.override.json` / `experience.override.json` / `workflows.override.json` 一键复制。

---

## 6. HTML 底站与实证门禁

按照 `_backlog/research/README.md` 的「界面版本底站」规范，本题已配套构建单文件离线可交互 HTML 底站与 Headless Chrome CDP 实测：
- 底站文件：[prototype/workflow-audit-desk-v7.html](prototype/workflow-audit-desk-v7.html)（零外链、严格 CSP `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:`）；
- 真实引擎接线：直接编译打包本仓 7 个零依赖生产引擎（`risks.ts`、`rules-core.ts`、`quote-core.ts`、`deal-finance-core.ts`、`deal-economics-core.ts`、`declarative-eval.ts`、`workflow-gate-core.ts`）与真实 `workflow.json` / 基准单据 / `deals-workspace/生意管家/` 原文；
- 自动化验证：[prototype/check/e2e.ts](prototype/check/e2e.ts) 校验 0 JS 报错、0 外部网络请求、老板视角 0 黑话（既有 21 词 + V7 扩展词）、EN 模式 0 中文、真实 BigInt 分级一致、窄屏（390px）/分屏/宽屏（1440px）0 横向溢出，并产出一组参考截图留档。

---

## 7. 建议后续分期落地路线（待用户审阅拍板后再开 Issue 卡）

| 期次 | 范围 | 预计改动面 | 风险等级 |
|---|---|---|---|
| **V7-Phase 1（联审元数据与会话会签单）** | 升级 `buildWorkflowAuditMeta` 至 `schemaVersion: 2`（≤ 8 KiB，含关口回执、打回复盘、反自欺 `auditDelta` 与缺料 `clarifyQuestions`）；升级 `DealsWorkflowAuditToolView` 实现 V7 波次会签单、`phase: 'start'` 骨架 + `subagentCatalog` 实时点亮、单关核验展开与 `inspect()` 跳转 | `workflow-runner.ts`、`toolview.ts`、`styles.ts`、`locales.ts`、`tests/` | 低（零 preset 改动、向后兼容 v1） |
| **V7-Phase 2（V7 决策研判台联审卷宗 × V6 画布合一）** | 注册 `dealsAudit` 会话投影（`wire: { summary: false }`）；在 `deals-session-desk` 融合「反自欺对比带 + 全量会签流水线 + V6 实时试算画布 + 右栏原文联动」 | `host/index.ts`、`workflow-audit-core.ts`、`session-desk-view.ts`、`tests/` | 低—中（完全复用 `dealsCanvas` 同构模式） |
| **V7-Phase 3（Tab 3 审单规程蓝图升级）** | 扩展 `WorkflowSummaryProjection` 输出每关业务标签/锁级别/资料边界；升级 `archetype-hub-view.ts` 老板白话审单规程图与策略预览 | `blueprint-loader.ts`、`archetype-hub-view.ts`、`tests/` | 低（纯只读投影与配置导出） |
