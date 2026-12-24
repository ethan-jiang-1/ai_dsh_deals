---
topic: explicit-multi-role-workflows-and-gates
intent: 筹划如何把 6+1 类生意内的多角色协作 workflow、角色入口/出口信息质量契约与确定性 Gate 显性化为 Fresh/Flash Agent 2 跳可读的一等声明对象，并最大化复用 DSH 0.3.0-rc.4 原生工作流与子代理机制
---

# 显性多角色协作 Workflow、出入口信息质量与 Gate 架构研究

> 本文归属 [explicit-multi-role-workflows-and-gates 题名页](README.md)。承接已归档的 [6+1 类生意蓝图 Phase 1 研究](../explicit-archetype-customization-and-workflows/README.md) 与 [单一内核蓝图叠加收口卡](../../settled_issues/2026-12-24-single-owner-blueprint-overlay-across-exits.md)，用于完整保留 2026-12-24 的架构筹划上下文，便于下一轮收敛后另立独立 issue。

---

## 一、问题本质：为什么 Phase 1 的 `workflow.json` 还不够用

Phase 1 与今日的单一内核收口已经把 **6+1 类生意的算账规则、警戒线、条款与行业心法**显性化到了 [archetypes/MAP.md](../../../../packages/dsh-deals-butler/archetypes/MAP.md) 及 7 个同构目录里，但每类生意内部的 **Workflow 仍然非常单薄**。实核当前仓内文件：

| 文件 | 现状 | 缺口 |
|---|---|---|
| [workflow.schema.json](../../../../packages/dsh-deals-butler/archetypes/_shared/schemas/workflow.schema.json) | 仅校验 `id`/`title`/`stage`/`executor`/`readonlyGuarantee`/`inputContract`/`outputContract` 7 个键 | `inputContract` 与 `outputContract` 只是自由文本字符串；**无 `roles[]`、无 `entryGate`、无 `exitGate`、无拓扑、无失败动作** |
| [stages.json](../../../../packages/dsh-deals-butler/archetypes/stages.json) | 仅列出 S1–S5 阶段名与 4 档执行器字符串 | 只表达了“挂在哪个阶段”，没有表达“谁协作、交接什么质量的材料、不达标拦还是问还是降级” |
| [sow-history-check/workflow.json](../../../../packages/dsh-deals-butler/archetypes/01-fixed-delivery/workflows/sow-history-check/workflow.json) 与 `_shared/workflows/*` | 3 步自然语言 `steps[]` + 一份 `SKILL.md` | 只有单代理口头 SOP，Fresh/Flash Agent 无法一眼看出机器可执行的出入口质量门与多角色分工 |
| [moq-stress-sweep/workflow.json](../../../../packages/dsh-deals-butler/archetypes/05-milestone-mfg/workflows/moq-stress-sweep/workflow.json) | 1 个零 LLM `host-pipeline` 描述 | 尚无与多角色并行采证结合的统一声明结构 |

**核心诉求：** 人最终是操纵 Agent（包括较轻量的 Fresh/Flash Agent）来查看、调整和定制不同生意的流程的。因此不仅要把“有哪些生意”显性化，还要把每个生意里的 **Workflow、参与的多角色、每个角色的入口信息质量、出口信息质量以及 Gate 规则** 显性化成 2 跳可读、机器可验、可直接编译到 DSH 原生运行时的声明对象。

---

## 二、DSH `0.3.0-rc.4` 原生多代理/工作流实码盘点与分工边界

核对本机 `@deepseek-ai/dsh@0.3.0-rc.4` 真实包文档与实现，坚持**「绝不搞两套系统：DSH 管运行态调度与隔离，我们只管业务显性声明与确定性信息质量 Gate」**：

### 2.1 分工对照表

| 关注点 | 直接复用的 DSH `0.3.0-rc.4` 原生能力 | 本仓只补的薄声明 / 薄 Gate（贴着 DSH 走） | 为什么不重造轮子 / 不越界 |
|---|---|---|---|
| **Workflow 目录与渐进式加载** | `@deepseek-ai/dsh-skill`（`ctx.skills.registerProvider`、`resourceBase: opaque`、`modelInvocable: false` 零首轮 token 的 `/wf-*`）与 `@deepseek-ai/dsh-commands` | 升级 `archetypes/<slug>/workflows/<wf-id>/`：增加显性 `workflow.json`、`WORKFLOW.md` 与 `roles/<role-id>.md` | 沿用 Phase 1 已验证的双通道防撞沙箱模式，运行期零越界 `read` |
| **多角色协作与运行态调度** | **主力选 `@deepseek-ai/dsh-workflow` + `@deepseek-ai/dsh-workflow-ptc`**：固定脚本调 `agent(prompt, { label, phase, schema, model })`、`parallel()`、`pipeline()`、`phase()`、`log()`；由宿主受控工具调 `ctx.workflowEngine.start()` | 显性声明 `roles[]`（`roleId`、职责、只读范围、`rolePromptRef`、`outputSchema`）与 `topology`；由宿主编译器把声明式定义编译成受控 `dsh-workflow-ptc` 脚本与 JSON `args` | `PtcWorkflowRun.startChild()` 不传 `agentPreset`，**子角色自动继承父 `deals` 只读沙箱与 `deals-tools` 守卫**；运行、并发上限、取消清理与 `workflow/*` 事件 100% 走 DSH |
| **开放式协同（仅未来 V0.3）** | `@deepseek-ai/dsh-agent-team`（持久化共享任务板、CAS 更新、DAG 依赖） | V0.1 只读研判**不启用** `agent-team`；保留在 V0.3 写标书/多角色起草方案时按需引入 | V0.1 只读判断需要确定性 DAG 与快速收口，自由群聊与共享任务板反而增加漂移与成本 |
| **入口信息质量（Entry Gate）** | 缺信息时直接调用已挂载的 `@deepseek-ai/dsh-tool-ask-user`（`ask_user_question` 结构化澄清卡） | DSH 不懂业务信息质量；本仓在角色/阶段开工前跑确定性 `entryGate` 校验（必需字段、来源完整度、原文 `verified` 状态、关键 `unknowns`） | 失败走闭集动作：`block`（锁 `待核实`）/ `clarify`（发 `ask_user_question`）/ `degrade`（标注已知上限继续） |
| **出口信息质量（Exit Gate）** | **结构门直接用 DSH 原生 `agent(..., { schema })`**（校验失败或普通子代理失败时 DSH 原生返回 `null`） | **业务与证据门在 Host 进程确定性执行**：检查无心算、原文摘录 `verified`、过 `finalizeDealEvaluation()` 4/4 会计守恒、过 `能接 ⇒ 无必谈条款` | 失败走声明式 `onFail`：`retry`（最多 1 次）/ `downgrade-unverified`（降级 `待核实`）/ `escalate-boss`（升级老板拍板） |

### 2.2 必须提前绕开的 5 条 DSH `0.3.0-rc.4` 实码约束

1. **PTC VM 内不能直接调宿主工具**：脚本绑定只有 `agent()` / `parallel()` / `pipeline()` / `phase()` / `log()` / `args`。子代理采证/核查后返回结构化 JSON，**所有算账、守恒与业务 Gate 校验必须在 Host 进程完成**（调 `evaluateDealEconomics()`），绝不在 VM 或模型里算钱。
2. **`DEFERRED_AGENT_OPTIONS` 暂不支持按角色切 preset**：`@deepseek-ai/dsh-workflow-ptc` 目前只接受 `label`、`phase`、`schema`、`provider`、`model`；`agentType`、`agentPreset`、`effort`、`isolation` 传了直接报错。因此多角色在 V0.1 是“**同一只读 `deals` 沙箱下的不同职责 Prompt + 不同输出 Schema + 不同 Host Entry/Exit Gate**”。
3. **无持久化检查点、无重启恢复、无嵌套 `workflow()`**：因此多角色工作流必须保持只读幂等（断了可整条重跑），且拓扑保持扁平单层（必要时由宿主分阶段串联）。
4. **`dsh-client-ui-workflow-run` 仅识别 `dsh-tool-workflow` 的私有事件**：本仓受控工具 `deals_audit_workflow` 需自带轻量 `tool.call.toolview` 角色/Gate 状态卡（直接消费 DSH `workflow/*` 观察事件或工具返回的结构化 Gate 摘要）。
5. **写入 `presets/deals.patch.yml` 属于右侧授权门**：只要把 `dsh-workflow-ptc` 与 `deals_audit_workflow` 挂进 [deals.patch.yml](../../../../packages/dsh-deals-butler/presets/deals.patch.yml)，就必须先获得用户明确授权并完成只读隔离实机验证（避开 `WRITE_VERB_LIST` 中的 `run`）。

---

## 三、一等声明式 Multi-Role Workflow 契约草案（Fresh/Flash Agent 2 跳友好）

### 3.1 文件系统目录形态（严守硬约束 9 信任分级）

```text
Layer 0（随包只读，100% 受信任）或 Layer 2（管理员安装伴生 Bundle，100% 受信任）
packages/dsh-deals-butler/archetypes/<slug>/workflows/<wf-id>/
├── workflow.json              ← 唯一机器事实源：拓扑、roles[]、entryGate、exitGate、humanApprovalGate
├── WORKFLOW.md                ← 1 屏人类与 Fresh/Flash Agent 总览（角色关系图 + 每步过门规则）
├── roles/                     ← 每个协作角色 1 份极短独立手册（≤ 4 KiB，2 跳直达）
│   ├── scope-auditor.md
│   ├── trade-subpkg-auditor.md
│   └── delivery-ops-auditor.md
└── workflow.ptc.ts            ← 可选：仅复杂固定编排使用（由宿主持有，模型不可改拓扑）

Layer 1（工作区 <dataDir>/定制叠加/archetypes/<slug>/workflows.override.json，严格纯数据白名单）
- 只允许按 ID 启停已有可信 workflow、收紧或调整 Gate 数值阈值（如 minVerifiedRatioBps、maxRetries）、覆写开关。
- 严禁放入 *.md / *.js / *.ts / *.ptc.ts（硬拒符号链接与自由脚本，严守硬约束 9）。
```

**为什么这样对 Fresh/Flash Agent 最友好？**
一个 0 上下文的 Flash Agent 只需：① 读 `archetypes/MAP.md` → ② 进 `<slug>/workflows/<wf-id>/` 读 `workflow.json` + `WORKFLOW.md`，不需要读任何宿主调度代码，就能准确回答四个问题：**有哪些角色？每个角色吃什么质量的输入？要吐什么质量的输出？过不了 Gate 怎么办？**

### 3.2 `workflow.json` 核心契约草图（零外部依赖 JSON）

```ts
export type WorkflowTopology = 'sequential' | 'parallel' | 'pipeline' | 'fanout-aggregate'
export type EntryGateFailAction = 'block' | 'clarify' | 'degrade'
export type ExitGateFailAction = 'retry' | 'downgrade-unverified' | 'escalate-boss'

export interface WorkflowQualityCheck {
  readonly id: string
  readonly kind:
    | 'required-fields'        // 入口/出口必填字段齐全且非空
    | 'required-sources'       // 必需账表/合同原件存在且已读
    | 'evidence-verified'      // 原文摘录通过 verified 校验（禁把缺失标成已发现）
    | 'no-mental-math'         // 金额/比率只能由代码输出，禁自由估算覆盖
    | 'accounting-conserved'   // Host 强过 finalizeDealEvaluation() 4/4 会计守恒
    | 'verdict-matches-clauses'// 强过「能接 ⇒ 无必谈条款」
    | 'custom-threshold'       // 复用闭集谓词检查（如未核原厂授权必拦截）
  readonly labelZh: string
  readonly labelEn: string
  readonly severity: 'blocker' | 'warn'
  readonly params?: Readonly<Record<string, number | boolean | string | readonly string[]>>
}

export interface WorkflowGateSpec<FailAction extends string> {
  readonly description: string
  readonly checks: readonly WorkflowQualityCheck[]
  readonly onFail: FailAction
  readonly maxRetries?: number // 仅 ExitGate onFail === 'retry' 时生效，硬上限建议为 1
}

export interface WorkflowRoleSpec {
  readonly roleId: string
  readonly titleZh: string
  readonly titleEn: string
  readonly kind: 'llm-subagent' | 'host-deterministic' // 明确区分 AI 角色与纯代码裁判
  readonly mission: string
  readonly promptRef?: string            // Layer 0/2 相对路径，如 roles/scope-auditor.md
  readonly allowedEvidenceScopes: readonly string[] // 仅声明职责边界，底层仍受父只读沙箱强制限制
  readonly inputContract: {
    readonly requiredKeys: readonly string[]
    readonly qualityNotes: string
  }
  readonly outputContract: {
    readonly schema: Readonly<Record<string, unknown>> // 直接透传给 DSH agent(..., { schema })
    readonly qualityNotes: string
  }
  readonly entryGate: WorkflowGateSpec<EntryGateFailAction>
  readonly exitGate: WorkflowGateSpec<ExitGateFailAction>
}

export interface MultiRoleWorkflowSpec {
  readonly schemaVersion: '2.0.0'
  readonly id: string
  readonly title: string
  readonly stage: 'intake-clarify' | 'pre-analyze' | 'analyze-review' | 'post-verdict' | 'cadence-followup'
  readonly executor: 'guided-sop' | 'host-pipeline' | 'dsh-workflow' | 'schedule-template'
  readonly topology: WorkflowTopology
  readonly readonlyGuarantee: string
  readonly roles: readonly WorkflowRoleSpec[]
  readonly edges: readonly { readonly from: string; readonly to: string; readonly handoffArtifact: string }[]
  readonly humanApprovalGate?: {
    readonly requiredBeforeStart?: boolean
    readonly requiredBeforeEscalation?: boolean
    readonly promptZh: string
  }
  readonly maxTotalAgents: number // 硬上限（如 <= 4），传给 ctx.workflowEngine.start()
}
```

---

## 四、两个端到端多角色标杆样板（供拍板）

### 4.1 样板 A：`06a-composite` 混合大单 4 角色并行复核流（`dsh-workflow-ptc`）

场景：硬件设备采购 + 定制实施 + 3 年维保混合大单（防交叉补贴与未锁子包洗白）。

| 阶段 / 拓扑 | 角色 (`roleId`) | 类型 | 入口信息质量 (`entryGate`) | 出口信息质量 (`exitGate`) | 失败 Gate 动作 |
|---|---|---|---|---|---|
| Step 1（串行） | `scope-auditor`（拆包与锁约审校） | `llm-subagent` | 必填子包清单、`lockedByContract`、主从合同摘录 → 不全则 `clarify`（调 `ask_user_question`） | DSH `schema` 校验 + 原文 `evidence-verified`（未见签章严禁标 `locked=true`） | `retry(1)` → `downgrade-unverified` |
| Step 2（并行 `parallel()`） | `trade-subpkg-auditor`（硬件/贸易子包审查） | `llm-subagent` | 硬件报价单、返点协议摘录、账期事实 → 缺返点函 `degrade`（标未锁） | DSH `schema` + 禁心算（只回结构化事实与风险摘录） | `retry(1)` → `downgrade-unverified` |
| Step 2（并行 `parallel()`） | `delivery-ops-auditor`（实施/维保子包审查） | `llm-subagent` | 人天清单、历史同类偏差、SLA 边界 → 缺人天表 `block`（锁 `待核实`） | DSH `schema` + 必须列出范围排除项或标缺失 | `retry(1)` → `downgrade-unverified` |
| Step 3（汇合收口） | `host-economics-gate`（宿主算账与守恒裁判） | `host-deterministic` | 收到上一步全部结构化子包 JSON（无缺失致命字段） | 调用 `evaluateDealEconomics()` + `finalizeDealEvaluation()` 4/4 会计守恒 + `能接 ⇒ 无必谈条款` + 实锁口径防交叉补贴 | 任何不守恒直接 fail-closed 报错；任何关键未知锁死 `待核实` |

编译到 DSH 原生 `dsh-workflow-ptc` 后的执行骨架（宿主管控，模型不可改拓扑）：

```js
// args 由 Host 注入（含经 entryGate 核验后的只读事实与子包列表）
phase('S1: 拆包与锁约审校')
const scope = await agent(args.prompts.scopeAuditor, { label: 'scope-auditor', phase: 'S1', schema: args.schemas.scopeAuditor })
if (!scope) return { status: 'gate-failed', stage: 'scope-auditor' }

phase('S2: 并行子包核查')
const [trade, ops] = await parallel([
  () => agent(args.prompts.tradeAuditor, { label: 'trade-subpkg-auditor', phase: 'S2', schema: args.schemas.tradeAuditor }),
  () => agent(args.prompts.opsAuditor, { label: 'delivery-ops-auditor', phase: 'S2', schema: args.schemas.opsAuditor }),
])
return { scope, trade, ops }
// Host 拿到结果后立即执行 exitGate（原文 verified 核验）+ host-economics-gate（纯 BigInt 算账合并）
```

### 4.2 样板 B：`02-trade-epc` 大宗/医疗背靠背贸易 3 角色审查流

| 角色 (`roleId`) | 类型 | 入口信息质量 (`entryGate`) | 出口信息质量 (`exitGate`) | Layer 1 公司定制示例（零改代码/零改 Prompt） |
|---|---|---|---|---|
| `evidence-collector`（资质与返点采证） | `llm-subagent` | 报价单 + 供应商条款 + 合同附件存在 | 返回结构化返点锁约/质保金/授权资质证据引用 | 医疗公司通过 Layer 1 `workflows.override.json` 把 `requireDealerAuthEvidence` 设为 `true`（缺授权书即触发 `escalate-boss`） |
| `cashflow-risk-reviewer`（账期与垫资复核） | `llm-subagent` | 上下游付款天数与预付比例齐备 | 返回账期错配风险与背靠背缺失点，禁心算净利 | Layer 1 把 `cashTrapAlertDays` 收紧/放宽（如 200 天），直接透传 Gate |
| `host-economics-gate`（宿主确定性算账裁判） | `host-deterministic` | 采证结果通过 `evidence-verified` | `evaluateDealEconomics()` + `applyOverlayClauses()` + 4/4 会计守恒 | 自动叠加公司 `costAdjusters` 与 `customClauses`，与 `DealCanvasPanel` 0 分差 |

---

## 五、与现有 Phase 2 卡的边界及两段式落地建议

- **与 [Phase 2 待落地卡](../../settled_issues/2026-12-24-archetype-phase-2-dsh-native-extension.md) 保持彻底解耦**：
  - Phase 2 专注「扩展底座与零 LLM 入口」（`ctx.provide('dealsArchetypes')`、伴生 Bundle、`/deal` 弹窗、`dsh-action-cards`、L4 显性化对比），**零改 `presets/deals.patch.yml`**；
  - 本研究后续产出的独立 issue 专注「显性 Multi-Role Workflow + Entry/Exit Gate + DSH `workflow-ptc` 对齐」。
- **建议未来独立立卡时按两段推进**：
  1. **Part A（零改 `presets/deals.patch.yml`，最快让 Fresh/Flash Agent 受益）：**
     - 升级 `workflow.schema.json` 到 v2（兼容现有 v1 字段，支持显性 `roles[]`、`edges[]`、`entryGate`、`exitGate`、`humanApprovalGate`）；
     - 落地 2 个标杆目录（样板 A `06a-composite` + 样板 B `02-trade-epc`）的 `workflow.json`、`WORKFLOW.md`、`roles/*.md`；
     - 在 `src/engine/` 实现零外部依赖的确定性 Gate 校验器（复用既有证据校验与 `finalizeDealEvaluation()`）；
     - 投影到 `deals_archetypes` 与 `deals-config-hub` Tab 3「流程与角色 Gate」视图（老板视角零黑话）；
     - 在 `checks/verify.ts` + `checks/gate-negative.ts` 加永久门禁（角色引用存在、`WORKFLOW.md` 同步、禁 Layer 1 放 `.md`/`.ptc.ts`、`maxTotalAgents` 硬上限）。
  2. **Part B（独立 preset 授权门）：**
     - 在 [deals.patch.yml](../../../../packages/dsh-deals-butler/presets/deals.patch.yml) 以隔离 `cordis:group`（`isolate: { workflowEngine: true }`）挂载 `dsh-workflow-ptc` + 只读受控工具 `deals_audit_workflow`（避开 `WRITE_VERB_LIST` 中的 `run`）；
     - 编写宿主编译器把 `workflow.json` 编译为固定 PTC 脚本与 `args`；
     - 为 `deals_audit_workflow` 配轻量 `tool.call.toolview` 角色/Gate 进度卡；
     - `probe:harness` 实测子代理继承只读 `deals-tools` 守卫（越权写调用与 `cua_run_code` 被拒）、取消/中止无孤儿子代理泄漏、Host 合并与 `evaluateDealEconomics()` 零分差。

---

## 六、待下次讨论收敛的 6 个核心问题

1. **角色复用粒度**：跨 6+1 类生意抽一份全局共享 `_shared/roles/` 库（按单型组合引用），还是每个 workflow 目录自带私有 `roles/*.md`？（折中：通用裁判如 `host-economics-gate` 与 `evidence-collector` 放 `_shared/roles/`，行业专有审校放单型目录下。）
2. **Entry Gate 失败策略默认值**：缺字段/缺原件时，默认 `clarify`（一次发 `ask_user_question` 问清）还是 `degrade`（标 `待核实` 直接给当前可见下界/上限）？
3. **Exit Gate 重试上限与成本**：`llm-subagent` 角色未过 `schema` 或未过原文 `verified` 门时，默认 `maxRetries = 1` 是否足够，还是直接降级 `待核实` 以省 token 和时间？
4. **差异化角色权限取舍**：V0.1 接受 DSH `workflow-ptc` 目前“所有子角色共享同一只读 `deals` 沙箱、靠 Prompt + `outputSchema` 分工”（零改 DSH 核心），还是确实存在需要独立只读工具子集的强隔离角色？
5. **老板端展示密度**：在 `deals-config-hub` Tab 3 与 `deals_audit_workflow` toolview 里，老板只需要看「哪 3 个角色审完了 / 哪个 Gate 拦住了 / 缺哪份材料」，而把完整 `entryGate`/`exitGate`/`roles/*.md` 收进默认折叠的顾问抽屉，是否符合预期？
6. **落地先后顺序**：先落地零改 preset 的 [Phase 2 待落地卡](../../settled_issues/2026-12-24-archetype-phase-2-dsh-native-extension.md)，还是先把本课题的 **Part A（声明契约 + 确定性 Gate + 标杆样板）** 立成新 issue 优先推进？

---

---
## 七、2026-12-24 二次深挖修正（实读 DSH `0.3.0-rc.4` 源码后的 6 项决定性发现）

> 基于本仓现状（含 Phase 2 提交 `85cad46`）与实装 `@deepseek-ai/dsh@0.3.0-rc.4` 源码复核，原草案大方向正确，但 **运行态选型与 5 处细节必须修正**，已由 repo owner 拍板按「统一 Part A + Part B、零改 `presets/deals.patch.yml`」直接落地：

1. **运行态反转：放弃 `dsh-workflow-ptc` 主轨，直连 Host 平面原生 `ctx.subagents.startActivation({ provider: 'spawn', delivery: 'caller' })`**。
   - `dsh-workflow-ptc/src/host.ts` 底层只是经 PTC 子进程 + IPC 回调宿主 `ctx.subagents.startActivation`；在 VM 内无法在阶段间回调宿主 `createEvidenceChecker()` 与 `evaluateDealEconomics()`，无 OS 沙箱环境在 `read-only` 策略下直接拒启，且不传 `name`/`maxDepth`/`childId`。
   - `dsh-base` 与 `dsh-web-app` 已在 Host 平面默认挂载 `subagent`、`spawn` provider 与 `ui-subagent`；`deals-tools` 可直接经 `ctx.get('subagents')` 在波次之间插入真实 Host Gate、支持 `retry(1)` 带失败 diff、降级自动翻锁约并注阻塞 `unknown`，**全程零改 `presets/deals.patch.yml`**。
   - `dsh-workflow-ptc` 仅留给未来“模型自写临时 JS 脚本”场景，`dsh-agent-team` 仅留给 V0.3 写标书开放协同。
2. **修复 `structured_output` 守卫死锁（P0）**：DSH `attachStructuredRuntime` 在子代理作用域注册 `structured_output` 工具；`guard-policy.ts` 必须新增 `isDelegatedSubagent` 上下文，**仅当 `origin === 'subagent'` 时放行 `structured_output`**，根代理仍默认拒绝。
3. **分角色最小权限工具集与证据范围隔离**：通过预分配 `childId` + `maxDepth: 1`，在 `agent/created` 与 `createReadBoundaryGuard` 中对子代理物理隐藏并拒绝 `schedule_create`/`schedule_edit`/`deals_snapshot`/`ask_user_question`/`deals_audit_workflow`，并将 `read`/`glob`/`grep` 收敛至角色声明的 `allowedEvidenceScopes`。
4. **单调唯一子代理命名（P1）**：按 DSH `subagentCatalog` 永久占名契约（`^[a-z][a-z0-9-]{0,31}$` 且非 `lead`），由 Runner 生成 `wf<seq>-<roleShort>-a<attempt>` 防止重试/二次运行撞 `DUPLICATE_AGENT_NAME`。
5. **DSH `assertObjectJsonSchema` 白名单子集同构校验（P1）**：在 `workflow-gate-core.ts` 内置零依赖 `assertDshSubsetObjectSchema()`，并在 `checks/verify.ts` + `probe:dsh-contract`（调用真 `@deepseek-ai/dsh-tools`）双锁死，禁止 `minLength`/`minimum`/`pattern`/`anyOf`/`$ref`。
6. **直接长在 Phase 2 之上**：扩展 `archetype-registry.ts` 同构支持 `_shared/roles/`、`<slug>/workflows/` 与 v2 `workflow.json`，`/deal <wf-id>` 直接展示波次与 Gate，伴生模板附 `aggregate-audit-verdict` 通用审查样板。

### 契约去重与 7 条 AI Agent 定制友好度原则

- **单一拓扑事实源**：取消冗余 `topology` 与 `edges[]`，改用 `steps[].dependsOn[]` 唯一驱动 Kahn 拓扑分层与环检测；
- **锁级别分离**：每条 Gate Check 标注 `lockLevel: 'invariant' | 'policy'`（Layer 1 只能收紧 `invariant`、禁禁用/禁降级，可自由开关与增配 `policy` 与闭集 `predicate`）；
- **单型无关算子 `aggregate-audit-verdict`**：与 `reconcile-composite-locks-and-evaluate`、`evaluate-deal-with-audit`、`moq-stress-sweep` 共同构成 4 个闭集 `hostOperator`；
- **7 条 AI Agent 友好度**：2 跳自完备目录（`MAP.md` → `workflow.json`/`WORKFLOW.md`/`roles/*.md`）、3 层定制决策树、`invariant`/`policy` 双锁、1 秒自检 CLI（`pnpm wf:check` / `pnpm wf:dry-run`）、5 段式角色微模板、重试自动带精确失败 diff、双视角零黑话投影。

## 八、调研边界

- 以上 DSH `0.3.0-rc.4` 运行时机制与限制均核对自本机安装包源码；实际挂载后的 `ctx.subagents` 可见性、子代理守卫拦截与 dry-run 将由 `pnpm probe:harness` 与 `pnpm probe:dsh-contract` 实证。
- **局部性优先（Locality-First，已拍板）**：每条生意流水线默认自带专属 `roles/*.md`（`promptRef`），修改单条流水线零跨业务爆炸半径；`_shared/roles/` 降级为拷贝起手模板库，`roleRef` 仅保留作跨流水线强统一的可选项；配合 `pnpm wf:check` / `wf:explain` / `wf:dry-run` / `wf:scaffold` 形成 AI 友好 1 秒闭环。
- 在无真实远端 LLM 凭据下，真实多轮多角色子代理会话与人工视觉签收仍诚实列为未验证边界。
