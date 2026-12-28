# Agent Note: 显性多角色协作工作流、双门禁与局部性优先角色设计

Status: implemented

## Problem

在 6+1 类显性商业形态蓝图与 Layer 2 伴生扩展（见 [Phase 2 Note](2026-12-24-archetype-phase-2-dsh-native-extension.md)）落地后，复杂大单（如混合拆包 `composite`、带资质与返点合规核查的 `trade-epc`）仍需多角色协作完成采证、拆包与风险排查。最初调研拟采用 `@deepseek-ai/dsh-workflow-ptc` 作为主执行轨并共享一套通用角色库；但深读运行版本 DSH `0.3.0-rc.4` 源码后发现三个结构性矛盾：

1. `dsh-workflow-ptc` 仅经 PTC 子进程 + IPC 转调 `ctx.subagents.startActivation`，无法在波次之间交错执行宿主确定性门禁（`createEvidenceChecker`、`evaluateDealEconomics`），且在未显式配置 `runtime.sandboxMode` 时拒绝 `read-only`、缺失 `name`/`maxDepth`/`childId` 精细控制。
2. DSH 子角色自带 `structured_output` 注册在子作用域，若沿用原只读守卫会直接死锁；同时子角色若误触 `schedule_create`/`deals_snapshot`/`ask_user_question`/`deals_audit_workflow` 或越界读取工作区其他目录，会破坏只读与防递归边界。
3. 强制跨生意流水线共享一套角色卡（`roleRef`）会导致调局部牵动全局，既不利于不同业务线配置各自专属角色，也增加 AI Agent 在修改单条流水线时的上下文与回归负担。

## Decision

1. **宿主平面直连 `ctx.subagents`（零改 `presets/deals.patch.yml`）**：在 `packages/dsh-deals-butler/src/engine/workflow/runner.ts`（原 `src/tools/workflow-runner.ts`，Wave 3 收口）中通过 `ctx.subagents.startActivation({ provider: 'spawn', delivery: 'caller', childId, name, maxDepth: 1, ... })` 按 Kahn 拓扑波次编排（`steps[].dependsOn[]` 为唯一拓扑源）。在波次间交错执行 `createEvidenceChecker`、闭集 Entry/Exit Gate 与 4 个闭集 `hostOperators`（`reconcile-composite-locks-and-evaluate`、`evaluate-deal-with-audit`、`moq-stress-sweep`、`aggregate-audit-verdict`）。
2. **角色级最小权限与 `structured_output` 隔离**：通过 `ChildRolePolicyStore` 预绑定 `childId -> { roleId, allowedTools, allowedEvidenceScopes, dataDir }`，`agent/created` 与 `createReadBoundaryGuard` 单调收敛子角色可见继承工具与可读证据前缀；`structured_output` 仅对委派子角色放行、对根 agent 拒绝；硬禁 `schedule_create`、`schedule_edit`、`deals_snapshot`、`ask_user_question` 与 `deals_audit_workflow`。所有启动名称经 `mintSubagentName()` 单调唯一化（符合 `^[a-z][a-z0-9-]{0,31}$` 且非 `lead`），退出一律 `try/finally` `dispose()` 并清理策略表。
3. **局部性优先（Locality-First）的角色组织**：默认每条流水线在自身文件夹 `workflows/<wf-id>/{workflow.json,WORKFLOW.md,roles/*.md}` 下拥有专属 5 段式角色卡（通过 `promptRef` 局部引用），实现拷贝即改、零跨业务爆炸半径。`_shared/roles/` 降级定位为起手拷贝模板库；`roleRef` 仅作为跨流水线强统一时的显式可选项保留。
4. **双层锁门禁与单调 Layer 1 覆盖**：`workflow/index.ts`（原 `workflow-gate-core.ts`，零依赖、浏览器安全）区分 `invariant`（不可禁用/降级/弱化）与 `policy`（可由 `<dataDir>/定制叠加/archetypes/<slug>/workflows.override.json` 收紧或追加闭集 `predicate`），并强制校验 DSH `0.3.0-rc.4` JSON Schema 子集。出口 Gate 对可重试失败带精确失败 diff 重试 1 次，耗尽后自动 `downgrade-unverified` 并在宿主算子中翻回未锁状态、注入阻塞缺口。
5. **AI 友好的零模型闭环 CLI**：提供 `pnpm wf:check`（打印 `locality=self-contained | shared-ref(...)` 与门禁计数）、`pnpm wf:explain <wf-id>`（一屏吐出可改本地文件与约束）、`pnpm wf:dry-run <wf-id>`（波次与入口预演）与 `pnpm wf:scaffold <slug> <wf-id>`（stdout 生成合法 3 文件骨架）。

## Alternatives considered

- **以 `@deepseek-ai/dsh-workflow-ptc` 作为主执行轨**：放弃。实查源码证明其本质仍是经 PTC 子进程转调 `ctx.subagents`，增加了跨进程序列化、sandbox 与能力缺口，且无法在波次间跑宿主确定性证据校验与算账门禁。保留给未来模型临时手写脚本场景。
- **在 V0.1 引入 `@deepseek-ai/dsh-agent-team` 自由协作**：放弃。开放式团队协作缺乏固定波次、硬性 Entry/Exit Gate 与可审计的成本上限，不适合严肃报价与合同锁约核查。留待 V0.3 开放式起草场景单评。
- **强制跨业务共享通用角色库（`roleRef` 默认化）**：放弃。虽然表面上减少了文件数，但不同业务线的采证重点、禁令与缺失清单差异明显，共享会导致「改贸易影响混合单」的全局回归；AI Agent 改一个业务流时也不得不跨目录追查引用。采用默认局部 `promptRef`、拷贝起手模板、`roleRef` 仅作可选。
- **在 `workflow.json` 中同时保留 `topology` / `edges[]` 与 `dependsOn[]`**：放弃。双拓扑字段会制造漂移与静默不一致；改为只认 `steps[].dependsOn[]` 单一事实源并由 Kahn 算法推导波次。

## Consequences

- **收益**：在不触碰 `presets/deals.patch.yml` 的前提下获得可审计、可并发、可重试、可热收紧策略的显性多角色流水线；单条流水线自完备，定制与 AI 辅助维护成本显著降低；`deals_audit_workflow` 与 `deals_archetypes` 全部走真实 DSH 契约与隔离探针验证。
- **代价与约束**：跨流水线拷贝角色卡后，若未来需全局同步某条通用禁令，需要由维护者或 AI 批量核对（可用 `pnpm wf:check` 校验硬门禁）；硬不变式（禁心算、逐字原文核验、会计守恒、无阻塞项才可「能接」）仍由宿主代码与 `invariant` 门禁统一强制，不会因角色卡分散而松动。
- **未验证边界**：在无真实远端 LLM 凭据环境下，真实多轮多角色子代理会话的语义遵循度与人工视觉浏览器签收仍单列为未验证面。
- **关联落点**：[ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md)、[DATA-CONTRACT.md](../../../docs/design/DATA-CONTRACT.md)、[OPERATIONS.md](../../../docs/operations/OPERATIONS.md)、[CONTRACT-TEST-MAP.md](../../../docs/verification/CONTRACT-TEST-MAP.md)。
