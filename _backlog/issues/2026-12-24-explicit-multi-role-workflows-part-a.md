---
status: 待落地
opened: 2026-12-24
---

# 显性多角色协作 Workflow（Part A）：v2 角色与 Gate 契约、确定性校验核、标杆样板与双视角投影

> 立卡：2026-12-24 ｜ 状态：待落地 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：implemented — `notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-part-a.md`（交付并与归档同变更落盘）

**问题与期望结果：** [6+1 类生意显性化 Phase 1](../_archived/settled_issues/2026-12-23-explicit-archetype-blueprints-phase-1.md) 与 [单一内核蓝图叠加收口](../_archived/settled_issues/2026-12-24-single-owner-blueprint-overlay-across-exits.md) 已把算账规则、警戒线、条款与心法显性化到 `archetypes/`，但 [workflow.schema.json](../../packages/dsh-deals-butler/archetypes/_shared/schemas/workflow.schema.json) 与现有 `workflow.json` 仍只有自由文本 `inputContract`/`outputContract` 与口头 `steps[]`，缺乏显性的多角色定义、每个角色的入口/出口信息质量契约与确定性 Gate。期望按 **路线 A（Part A 优先于 [Phase 2 待落地卡](../_archived/settled_issues/2026-12-24-archetype-phase-2-dsh-native-extension.md)）**，在**零改 `presets/deals.patch.yml`** 的前提下，把 Workflow 升级为 Fresh/Flash Agent 2 跳可读的一等声明契约 + 确定性 Host Entry/Exit Gate + 可编译到 DSH `0.3.0-rc.4` `dsh-workflow-ptc` 的静态编排计划，避免后续 Phase 2 的 `ctx.dealsArchetypes` 扩展接口返工。

**当前情况：**
- 调研与架构对齐已完成并留档：[explicit-multi-role-workflows-and-gates 题名页](../research/explicit-multi-role-workflows-and-gates/README.md) · [主筹划文档](../research/explicit-multi-role-workflows-and-gates/2026-12-24-explicit-multi-role-workflows-and-gates.md)。
- 用户已选定 **路线 A**（先定稳 Multi-Role Workflow v2 契约，再推进 Phase 2）。本卡已票齐，处于 `待落地`（**`待落地` 不是开工授权，等用户确认开工后按红 → 绿 TDD 执行**）。
- 本卡**已锁定的 3 项默认设计**（可在开工前随时微调）：
  1. **角色目录分层**：通用角色（`host-economics-gate`、`evidence-collector`）放 `archetypes/_shared/roles/` 跨单型复用；行业专有角色放各单型 `workflows/<wf-id>/roles/`（均 `<= 4 KiB`，只允许存在于受信任 Layer 0 / Layer 2，严守硬约束 9）。
  2. **Gate 默认动作**：`entryGate` 缺致命信息默认 `clarify`（直喂 `ask_user_question` 一次问清），缺非阻塞增强项默认 `degrade`（标注已知上限/下界并锁 `待核实`）；`exitGate` 未过 `outputSchema` 或原文 `verified` 默认 `retry`（硬上限 `maxRetries: 1`），仍不过强制 `downgrade-unverified`。
  3. **V0.1 角色隔离边界**：贴合 DSH `0.3.0-rc.4` `dsh-workflow-ptc` 原生机制——所有子角色共享同一只读 `deals` 沙箱，靠独立 `ROLE.md` + 独立 `outputSchema` + Host 确定性 Gate 分工（零改 DSH 核心，不造第二套子代理调度系统）。

**未决问题：**
- 是否授权按本卡范围开工落地 Part A（零改 `presets/deals.patch.yml`）？
- 上述 3 项默认设计（共享角色分层、Gate 默认动作、共享只读沙箱）是否保持不变？

**下一步：** 待用户明确授权开工后，按 TDD（先红后绿）顺序完成 4 块交付、独立非实现者反例走查与 `pnpm check:full`，再转入 [Phase 2 待落地卡](../_archived/settled_issues/2026-12-24-archetype-phase-2-dsh-native-extension.md)。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [6+1 类生意显性化 Phase 1 Note](../../notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md) 与 [单一内核蓝图叠加 Note](../../notes/implemented/architecture/2026-12-24-single-owner-blueprint-overlay-across-exits.md)：延续 `archetypes/` 单一声明式事实源、`opaque` 双通道防撞沙箱、零外部运行时依赖与 `finalizeDealEvaluation()` 4/4 会计守恒。
  - [数字由代码计算](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：严禁任何子角色或 PTC VM 心算金额/比率，算账与守恒裁判统一归 `host-deterministic` 角色 `host-economics-gate`。
  - [V0.1 只读边界](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md) 与 [硬约束 9](../../AGENTS.md#技术硬约束)：`WORKFLOW.md`、`roles/*.md` 与编排脚本只允许存在于 Layer 0（随包）与 Layer 2（管理员安装伴生 Bundle）；Layer 1 `定制叠加/archetypes/<slug>/workflows.override.json` 严格保持纯数据白名单（硬拒 `.md`/`.js`/`.ts`/`.ptc.ts`/符号链接）。
  - 授权正本：[AGENTS.md 操作权限矩阵](../../AGENTS.md#操作权限矩阵)——本卡**不修改 `presets/deals.patch.yml`**、不写入 `~/.dsh` 或任何共享 profile。
- **研究依据：** [explicit-multi-role-workflows-and-gates 题名页](../research/explicit-multi-role-workflows-and-gates/README.md) · [主筹划文档](../research/explicit-multi-role-workflows-and-gates/2026-12-24-explicit-multi-role-workflows-and-gates.md)。

## 方案与取舍

### 纳入 Part A（4 块，零改 `presets/deals.patch.yml`）

1. **v2 声明式 Schema、共享角色库与两个标杆样板目录**：
   - 升级 `packages/dsh-deals-butler/archetypes/_shared/schemas/workflow.schema.json` 至 v2（向后兼容既有 v1 工作流，新增结构化 `roles[]`、`topology`、`edges[]`、`entryGate`、`exitGate`、`humanApprovalGate`、`maxTotalAgents`）。
   - 新建 `packages/dsh-deals-butler/archetypes/_shared/roles/`（通用 `host-economics-gate.md` 与 `evidence-collector.md`）并落地两个端到端标杆目录（含 `workflow.json`、`WORKFLOW.md` 与私有 `roles/*.md`）：
     - `06a-composite/workflows/parallel-subpackage-audit/`（4 角色：`scope-auditor` → 并行 `trade-subpkg-auditor` + `delivery-ops-auditor` → `host-economics-gate`）；
     - `02-trade-epc/workflows/trade-compliance-cashflow-audit/`（3 角色：`evidence-collector` → `cashflow-risk-reviewer` → `host-economics-gate`）。
2. **零依赖浏览器安全校验核 `src/engine/workflow-gate-core.ts` 与 Loader 扩展**：
   - 纯 TS、零 `node:*`、零外部包实现确定性 Entry/Exit Gate 校验器（支持 `required-fields`、`required-sources`、`evidence-verified`、`no-mental-math`、`accounting-conserved`、`verdict-matches-clauses`、`custom-threshold`）与可编译到 DSH `dsh-workflow-ptc` 的静态执行计划生成器（`buildWorkflowCompilePlan`）。
   - 扩展 `src/engine/declarative-eval.ts` 与 `src/engine/blueprint-loader.ts` 加载 v2 `workflow.json` 与共享/私有角色（保持 v1 无痛兼容），Layer 1 `workflows.override.json` 支持按 ID 启停与闭集 Gate 阈值收紧（纳入 `computeLedgerSignature()` 并硬拒 `.md`/`.js`/`.ts`/`.ptc.ts`/软链）。
3. **只读工具、动态 Skill 与双视角配置台显性投影**：
   - 扩展只读工具 `deals_archetypes`（新增查看角色表、拓扑、Entry/Exit Gate 与 Dry-Run 校验计划，零写动词）与 `ArchetypeSkillProvider`（`opaque` 内联 `<= 6 KiB`，零越界 `read`、零漏 `standard`）。
   - 升级 `deals-config-hub` Tab 3「流程与角色 Gate」：老板层只呈「角色数 / 门禁数 / 人工确认标」（过 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文），默认折叠的实施顾问抽屉展完整拓扑、出入口信息质量契约、`roles/*.md` 索引与 `workflows.override.json` 导出。
4. **永久门禁与分发打包守卫**：
   - 升级 `checks/verify.ts`（校验 v2 schema、`roles[]` 引用存在、`edges[]` 无环 DAG、`maxTotalAgents <= 6`、`WORKFLOW.md`/`roles/*.md` `<= 4 KiB`、Layer 1 禁 `.md`/脚本）与 `checks/gate-negative.ts`（至少新增 2 条负控变异：悬空角色引用与环状拓扑/超限 `maxTotalAgents`）。
   - 同步 `probes/dist-diagnostics.ts` / `tools/build-dist.ts` 守住新增 `_shared/roles/` 与标杆工作流目录完整打入 TGZ（无通配符、无软链）。

### 明确排除

- **Part B（独立 preset 授权门）**：在 `packages/dsh-deals-butler/presets/deals.patch.yml` 挂载隔离 `workflowEngine` group（`dsh-workflow-ptc`）+ 只读 `deals_audit_workflow`（避开 `run` 写动词）+ 专用 `tool.call.toolview` 角色/Gate 进度卡 + 实机取消清理测试，另立后续卡推进。
- **Phase 2 扩展底座与老板入口**（`ctx.provide('dealsArchetypes')`、伴生 Bundle、`/deal` 弹窗、`dsh-action-cards`、L4 显性化对比）：保留在 [Phase 2 待落地卡](../_archived/settled_issues/2026-12-24-archetype-phase-2-dsh-native-extension.md)，待本卡落地后再推进。
- **启用 `dsh-agent-team` / `dsh-agent-instructions` / 差异化子 preset / 触碰 `~/.dsh`**。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 待验：v2 `workflow.schema.json`、`roles[]`/`entryGate`/`exitGate` 类型与 DSH `0.3.0-rc.4` `dsh-workflow-ptc` `agent(..., { label, phase, schema })` 约束一致，并同步 `DATA-CONTRACT.md` / `ARCHITECTURE.md` / `CONTRACT-TEST-MAP.md` 与合同指纹 |
| 状态 | 待验：v1/v2 工作流并存加载幂等；`entryGate`（`clarify`/`degrade`/`block`）与 `exitGate`（`retry(1)`/`downgrade-unverified`/`escalate-boss`）状态转移闭集确定、无死循环 |
| 边界 | 待验：DAG 环检测、`maxTotalAgents` 硬上限（`1..6`）、`maxRetries <= 1`、角色文档 `<= 4 KiB`、`opaque` Skill `<= 6 KiB`、零 `node:*` 混入浏览器安全引擎 `workflow-gate-core.ts` |
| 多出口 | 待验：同一份 v2 蓝图驱动 `deals_archetypes`、`ArchetypeSkillProvider`、Host `/deals-butler/snapshot` 投影、`deals-config-hub` Tab 3 与静态编译计划，零双源拷贝 |
| 信任边界 | 待验：零改 `presets/deals.patch.yml`；Layer 1 严拒 `.md`/`.js`/`.ts`/`.ptc.ts`/符号链接；`deals_archetypes` 零写动词；老板视角过 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文；`host-economics-gate` 强过 `finalizeDealEvaluation()` |
| 漂移 | 待验：`checks/verify.ts` + `checks/gate-negative.ts` 永久拦截悬空角色引用、环状 `edges[]`、超限 `maxTotalAgents` 与 Layer 0 体积越界；`dist-diagnostics.ts` 守住 TGZ 文件完整性 |

## 验收标准

1. **v2 契约、共享角色库与 2 个标杆目录就绪**：`workflow.schema.json` v2 兼容现有全部 v1 工作流；`archetypes/_shared/roles/` 与 `06a-composite`（4 角色）、`02-trade-epc`（3 角色）目录完整，Fresh/Flash Agent 2 跳即可读清角色、拓扑、出入口信息质量与 Gate 规则。
2. **确定性 Gate 校验核与 PTC 编译计划单源正确**：`src/engine/workflow-gate-core.ts` 零 `node:*`、零外部依赖，正确执行全部闭集 Entry/Exit Gate 规则（含 `clarify`/`degrade`/`block`、`retry(1)`/`downgrade-unverified`/`escalate-boss` 与 `finalizeDealEvaluation()` 4/4 守恒），生成的编译计划只使用 DSH `0.3.0-rc.4` `dsh-workflow-ptc` 已支持选项（零出现 `DEFERRED_AGENT_OPTIONS`）。
3. **Layer 1 纯数据安全叠加与指纹联动**：`workflows.override.json` 可在不改代码/不改 Prompt 的前提下收紧 Gate 阈值或启停工作流并触发 `computeLedgerSignature()` 变化；放入 `.md`/`.js`/`.ts`/`.ptc.ts`/符号链接一律 fail-closed 拒载并记告警。
4. **工具、动态 Skill、双视角 UI 与 TGZ 完整一致**：`deals_archetypes` 可查询角色/Gate 并输出 Dry-Run 校验结果；动态 Skill 维持 `opaque` `<= 6 KiB` 且零漏 `standard`；`deals-config-hub` Tab 3 通过 21 词零黑话与 EN 零中文；TGZ 完整打包新增角色与工作流目录。
5. **永久门禁、全量验证与独立反例走查通过**：`checks/verify.ts` + `checks/gate-negative.ts` 新增永久守卫（含负控拦截），`pnpm check:full`、`pnpm notes:verify`、`pnpm backlog:verify`、`node checks/code-invariants.ts` 全绿，零改 `presets/deals.patch.yml`，并由独立非实现者完成反例走查。

## 落地记录

2026-12-24 按用户选定 **路线 A** 立卡（状态 `待落地`，执行顺序排在 [Phase 2 待落地卡](../_archived/settled_issues/2026-12-24-archetype-phase-2-dsh-native-extension.md) 之前），**等待用户明确授权开工**。预期触及面：`packages/dsh-deals-butler/archetypes/`、`src/engine/{workflow-gate-core,declarative-eval,blueprint-loader,ledger-signature}.ts`、`src/tools/{tooling,render,archetype-skill-provider}.ts`、`src/client/{archetype-hub-view,locales,styles}.ts`、`checks/{verify,gate-negative}.ts`、`probes/dist-diagnostics.ts`、对应测试与 `docs/` + `notes/`；绝不改动 `presets/deals.patch.yml` 或 `~/.dsh`。

## 反例走查

（待开工实现后由独立非实现者执行。）

## 关闭条件

- 获用户明确授权完成全部交付并满足 `## 验收标准`；
- 补齐红/绿证据、`json issue-evidence`（无 `fail`/`blocked`）、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 交付并链接持久载体 `notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-part-a.md`；
- 同步更新 `docs/product/ROADMAP.md` 与 `_backlog/research/explicit-multi-role-workflows-and-gates/README.md`，并 `git mv` 归档至 `_backlog/_archived/settled_issues/`。
