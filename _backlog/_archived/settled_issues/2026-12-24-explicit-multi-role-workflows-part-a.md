---
status: 已结
opened: 2026-12-24
---

# 显性多角色协作 Workflow 与确定性 Gate（统一 Part A + Part B）：v2 契约、DSH 原生 `ctx.subagents` 运行器、分角色守卫与双视角投影

> 立卡：2026-12-24 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [显性多角色协作工作流、双门禁与局部性优先角色设计](../../../notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md)

**问题与期望结果：** [6+1 类生意显性化 Phase 1](./2026-12-23-explicit-archetype-blueprints-phase-1.md)、[单一内核蓝图叠加收口](./2026-12-24-single-owner-blueprint-overlay-across-exits.md) 与 [Phase 2 DSH 原生扩展](./2026-12-24-archetype-phase-2-dsh-native-extension.md) 已落地，但现有 `workflow.json` 仍只有自由文本 `inputContract`/`outputContract` 与口头 `steps[]`。期望在**零改 `presets/deals.patch.yml`**、零改 `~/.dsh`、零外部运行时依赖的前提下，统一落地 Part A + Part B：把多角色协作 Workflow 升级为 Fresh/Flash Agent 2 跳可读的一等 v2 声明目录，提供确定性 Gate 校验核、1 秒自检 CLI、双视角 UI，并直连 DSH `0.3.0-rc.4` Host 平面原生 `ctx.subagents.startActivation({ provider: 'spawn', delivery: 'caller' })` 驱动实时波次执行与分角色最小权限隔离。

**当前情况：**
- 2026-12-24 二次深挖 DSH `0.3.0-rc.4` 实码后，确认放弃原草案 `dsh-workflow-ptc` 主轨，改用 Host 平面原生 `ctx.subagents` + 波次间宿主确定性 Gate（详见[研究文档 §七](../research/explicit-multi-role-workflows-and-gates/2026-12-24-explicit-multi-role-workflows-and-gates.md#七2026-12-24-二次深挖修正实读-dsh-030-rc4-源码后的-6-项决定性发现)）。
- 2026-12-24 repo owner 明确授权以长期柔韧性、灵活性与可定制性为准，直接开工统一落地 Part A + Part B（Phase 2 已提交于 `85cad46`）。
- 已锁定设计：
  1. **单一拓扑源**：`steps[].dependsOn[]` 唯一驱动 Kahn 拓扑分层与环检测，消除冗余 `topology`/`edges[]`。
  2. **锁级别分离**：每条 Gate Check 声明 `lockLevel: 'invariant' | 'policy'`；Layer 1 `workflows.override.json` 只能收紧 `invariant`（禁禁用/禁降级），可自由开关和增配 `policy` 与闭集 `predicate`；严格拒绝 `.md`/`.js`/`.ts`/`.ptc.ts`/符号链接（硬约束 9）。
  3. **三个 L1 安全底座**：`isDelegatedSubagent` 精确放行 `structured_output`；预分配 `childId` + `maxDepth: 1` 分角色剥离 `schedule_*`/`deals_snapshot`/`ask_user_question`/`deals_audit_workflow` 并收敛 `allowedEvidenceScopes`；单调唯一子代理命名 `wf<seq>-<roleShort>-a<attempt>`（防 `DUPLICATE_AGENT_NAME`）。
  4. **4 个闭集 `hostOperator`**：`reconcile-composite-locks-and-evaluate`、`evaluate-deal-with-audit`、`moq-stress-sweep`、以及单型无关的 `aggregate-audit-verdict`。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [Phase 1 Note](../../../notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md)、[单一内核蓝图叠加 Note](../../../notes/implemented/architecture/2026-12-24-single-owner-blueprint-overlay-across-exits.md)、[Phase 2 Note](../../../notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md)：延续 `archetypes/` 单一事实源、`opaque` 双通道防撞沙箱、Layer 2 `ctx.dealsArchetypes` 伴生扩展与 `finalizeDealEvaluation()` 4/4 会计守恒。
  - [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：严禁子角色心算金额/比率或下最终结论，统一归 `host-deterministic` 裁判。
  - [V0.1 只读边界](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md) 与 [硬约束 9](../../../AGENTS.md#技术硬约束)：`WORKFLOW.md`、`roles/*.md` 仅允许存在于 Layer 0 与受信任 Layer 2 伴生 Bundle；Layer 1 保持纯数据白名单。
  - **绝不修改 `packages/dsh-deals-butler/presets/deals.patch.yml`** 或 `~/.dsh`。
- **研究依据：** [explicit-multi-role-workflows-and-gates 题名页](../research/explicit-multi-role-workflows-and-gates/README.md) · [主筹划文档](../research/explicit-multi-role-workflows-and-gates/2026-12-24-explicit-multi-role-workflows-and-gates.md)。

## 方案与取舍

1. **Wave 1 — v2 Schema、共享角色库、2 个标杆目录与伴生模板示例**：升级 `workflow.schema.json` 至 v2（兼容 v1），新建 `workflow-override.schema.json`、`archetypes/_shared/roles/{INDEX,host-economics-gate,evidence-collector,unknowns-triager}.md`、样板 A `06a-composite/workflows/parallel-subpackage-audit/`（菱形并行 DAG + `runWhen`）、样板 B `02-trade-epc/workflows/trade-compliance-cashflow-audit/`（串行流水线 + 共享角色 + Layer 1 策略定制），升级 `MAP.md` 与伴生模板 `dsh-deals-companion-template`（含通用 `aggregate-audit-verdict` 样板且保留既有 `wf-companion-epc-margin-guard` 兼容）。
2. **Wave 2 — 浏览器安全校验核 `workflow-gate-core.ts`、Loader、Layer 2 与 `guard-policy.ts`**：零 `node:*` / 零外部依赖实现 DSH JSON Schema 子集同构校验、Kahn 分层与环检测、Entry/Exit Gate 状态机与 `GateReceipt`、4 个 `hostOperator`、Layer 1 单调收紧叠加与 Dry-Run；扩展 `blueprint-loader.ts`、`archetype-registry.ts`、`ledger-signature.ts` 与 `guard-policy.ts`（`deals_audit_workflow` + `isDelegatedSubagent` 放行 `structured_output` + 子代理禁危险工具）。
3. **Wave 3 — Host 运行器 `workflow-runner.ts`、分角色权限守卫、`deals_audit_workflow`、`/deal` 与 CLI**：预分配 `childId` 登记 `ChildRolePolicyStore`，`agent/created` + `createReadBoundaryGuard` 双层最小权限隔离，波次间实跑 `createEvidenceChecker` 与带失败 diff 的 `retry(1)`，严格 `try/finally activation.dispose()`；新增只读 `deals_audit_workflow`（`dry-run` / `live`）、扩展 `deals_archetypes`（`workflow` / `workflow-dry-run`）与 `/deal <wf-id>`、新增 `pnpm wf:check` / `pnpm wf:dry-run`。
4. **Wave 4 — 双视角 UI**：升级 `deals-config-hub` Tab 3（老板默认白话摘要 + 折叠顾问抽屉展示波次/门禁/锁级别/增量导出）与新增 `deals_audit_workflow` `tool.call.toolview` 进度卡（静态 slot `32 -> 33`），严过 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文。
5. **Wave 5 — 永久门禁、真 DSH 契约与隔离探针、打包守卫、独立破壁审查与归档**：升级 `checks/verify.ts`、`checks/gate-negative.ts`（≥4 条新负控）、`probes/dsh-contract-smoke.ts`（真 `assertObjectJsonSchema` 交叉核验全部 v2 `outputSchema`）、`probes/harness-smoke.ts`（`MULTI_ROLE_WORKFLOW_PROBE`）、`tools/build-dist.ts` 与合同/Note/文档，经独立只读对抗审查修复后全绿收口。

### 明确排除

- 修改 `packages/dsh-deals-butler/presets/deals.patch.yml` 或触碰 `~/.dsh`；
- 在 V0.1 启用 `dsh-workflow-ptc` 主轨、`dsh-agent-team` 或 `dsh-agent-instructions`；
- 无真实远端 LLM 凭据下的在线多轮多角色模型实测与人工视觉签收（诚实列为未验证边界）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 通过：`workflow.schema.json` / `workflow-override.schema.json` / `override.schema.json` 兼容 v1；`probes/dsh-contract-smoke.ts` 用真 DSH `@deepseek-ai/dsh-tools` `assertObjectJsonSchema()` 交叉校验全部 6 个 v2 `outputSchema`；同步 `DATA-CONTRACT.md`、`ARCHITECTURE.md`、`OPERATIONS.md`、`CONTRACT-TEST-MAP.md`（`WF-01` 与合同 SHA-256 指纹） |
| 状态 | 通过：Kahn 分层无环；Entry（`block > clarify > degrade > pass`）与 Exit（`retry(1)` → `block > escalate-boss > downgrade-unverified > pass`）闭集无死循环；`stepStatuses` 失败闭环（P1-3）且 `finalStatus !== 'completed'` 时将 `'能接'` 钳制为 `'待核实'`；`reconcile-composite-locks-and-evaluate` 按白名单处理 `lockedByContract`（P1-4）；`mintSubagentName()` 含 4-hex 随机 nonce 防持久会话重启碰撞（P1-2） |
| 边界 | 通过：`maxTotalAgents <= 6`、`maxConcurrentAgents <= 3`、`maxRetriesPerStep <= 1`、`WORKFLOW.md`/`roles/*.md <= 4096B`、`opaque` Skill `<= 6144B`、`buildWorkflowAuditMeta` 严格 `<= 16384B`（P2-1）；`buildRoleTaskPrompt` 支持 BigInt 安全序列化；`workflow-gate-core.ts` 零 `node:*`、零外部包/零 `zod`；`node checks/code-invariants.ts` 零新增显式 `any` |
| 多出口 | 通过：同一份 v2 蓝图与局部 `roles/*.md` 驱动 `deals_archetypes`、`deals_audit_workflow`、`/deal <wf-id>`、`ArchetypeSkillProvider`、`deals-config-hub` Tab 3、`deals_audit_workflow` ToolView 与 4 个零 LLM 命令（`pnpm wf:check`、`wf:explain`、`wf:dry-run`、`wf:scaffold`） |
| 信任边界 | 通过：`git diff packages/dsh-deals-butler/presets/deals.patch.yml` 为空；`structured_output` 仅对持有 `ChildRolePolicyStore` 验证记录（`hasVerifiedRolePolicy: true`）的子代理放行，未映射子代理默认限缩至 `read`/`glob`/`grep`（P1-1）；`glob` 无 `path`/模式越界、`read.path`、`deals_scan`/`deals_health` 与 `.`/`./` 作用域全部 fail-closed（P0-1）；Layer 1 冻结 `invariant` `params`、禁停用必跑/宿主步骤、单调收紧审批门并校验 `extraEntryChecks`/`extraExitChecks` 且联动 `overlayWarningCount`（P0-2）；老板视角零黑话、EN 零中文 |
| 漂移 | 通过：`checks/verify.ts`（含 `realpathSync`+`sep` containment 与 `_shared/roles/` 符号链接守卫，P2-6）+ `checks/gate-negative.ts`（+5 负控：环、`promptRef` 悬空、`minLength`、`maxTotalAgents: 9`、`promptRef` 软链逃逸）+ `tools/build-dist.ts` 与 `probe:dist` 守住 TGZ 完整性 |

## 验收标准

1. **v2 契约、共享角色库、2 个标杆目录与伴生示例就绪**：兼容全部既有 v1 `workflow.json`；`archetypes/_shared/roles/`、样板 A（4 角色菱形并行 DAG + `runWhen`）、样板 B（3 角色串行 + 共享角色）及伴生模板 v2 示例（`aggregate-audit-verdict`）完整且 `WORKFLOW.md`/`roles/*.md <= 4096B`、2 跳可读。
2. **浏览器安全核 `workflow-gate-core.ts` 与 Layer 1/2 叠加正确**：零 `node:*`、零外部依赖，实现 Kahn 分层/环检测、DSH Schema 子集校验、Entry/Exit Gate 与 4 个 `hostOperator`（与内核 0 分差、降级防洗白）；Layer 1 单调收紧 `invariant` 并联动 `computeLedgerSignature()`，硬拒非法文件/软链；Layer 2 注册与卸载回退干净。
3. **DSH 原生 `ctx.subagents` 运行器、分角色最小权限与 CLI 闭环**：`structured_output` 仅对子代理放行；子代理双层屏蔽 `schedule_*`/`deals_snapshot`/`ask_user_question`/`deals_audit_workflow` 并限 `allowedEvidenceScopes`；子代理命名唯一；波次间实跑 `createEvidenceChecker` 与带失败 diff 的 `retry(1)`；中止 0 泄漏；`deals_audit_workflow`、`deals_archetypes`、`/deal <wf-id>` 与 `pnpm wf:check`/`wf:dry-run` 全部可用。
4. **双视角 UI 与 TGZ 完整一致**：Tab 3 老板层与 `deals_audit_workflow` ToolView 通过 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文；折叠顾问抽屉展波次/门禁/锁级别/导出；静态 slot = 33；TGZ 包含全部新增角色与工作流目录。
5. **永久门禁、真 DSH 探针、独立破壁审查与全量验证通过**：`checks/verify.ts` + `checks/gate-negative.ts` 新增永久守卫与负控、`pnpm wf:check`、`pnpm check:full`、`pnpm notes:verify`、`pnpm backlog:verify`、`node checks/code-invariants.ts` 全绿，零改 `presets/deals.patch.yml`，并完成独立只读对抗审查与修复。

## 落地记录

- **2026-12-24 实施与局部性优先重构（Locality-First）**：获 repo owner 授权统一落地 Part A + Part B，并按 owner 后续拍板将角色组织收敛为**局部性优先**：每条流水线在自身目录 `workflows/<wf-id>/{workflow.json,WORKFLOW.md,roles/*.md}` 内通过 `promptRef` 拥有专属角色卡，`_shared/roles/` 降级为起手拷贝模板库，`roleRef` 仅作显式可选。全程零改 `packages/dsh-deals-butler/presets/deals.patch.yml`、零改 `~/.dsh`、零外部运行时依赖、零新增显式 `any`。
- **主要交付面**：
  1. **Wave 1 + Locality-First**：`archetypes/_shared/schemas/{workflow,workflow-override,override}.schema.json`、`_shared/roles/{INDEX,host-economics-gate,evidence-collector,unknowns-triager}.md`、样板 A `06a-composite/workflows/parallel-subpackage-audit/`（`wf-composite-parallel-audit`，`roles/{scope-auditor,trade-subpkg-auditor,delivery-ops-auditor}.md`）、样板 B `02-trade-epc/workflows/trade-compliance-cashflow-audit/`（`wf-trade-compliance-cashflow-audit`，`roles/{trade-evidence-collector,cashflow-risk-reviewer}.md`）、`archetypes/MAP.md` 与伴生模板 `dsh-deals-companion-template` v2 示例 `wf-companion-med-compliance-audit`（保留既有 `wf-companion-epc-margin-guard` 兼容）。
  2. **Wave 2**：`src/engine/workflow-gate-core.ts`（零 `node:*`、Kahn 分层、Entry/Exit Gate、4 个闭集 `hostOperator`、`applyWorkflowOverride`、`dryRunMultiRoleWorkflow`）、`declarative-eval.ts`、`guard-policy.ts`（`deals_audit_workflow`、`DELEGATED_SUBAGENT_FORBIDDEN_TOOLS`、`hasVerifiedRolePolicy`）、`archetype-registry.ts` 与 `blueprint-loader.ts`（递归 null-prototype 键过滤、ENOENT 警告、`stepId` 主键映射、`overlayWarningCount` 联动、投影剥离正文）。
  3. **Wave 3**：`src/tools/workflow-runner.ts`（`ChildRolePolicyStore`、`mintSubagentName`、`buildRoleTaskPrompt`、`runMultiRoleWorkflow`、`isEvidencePathAllowedByScopes`、`buildWorkflowAuditMeta`）、`tooling.ts`（第 8 工具 `deals_audit_workflow` + 扩展 `deals_archetypes`）、`render.ts`、`deal-command.ts`（`/deal <wf-id>`）与 `tools/workflow-cli.ts`（`pnpm wf:check` / `wf:explain` / `wf:dry-run` / `wf:scaffold`）。
  4. **Wave 4**：`src/client/{locales,archetype-hub-view,toolview,styles}.ts`（静态 slot `32 -> 33`，+27 EN/ZH 键、Tab 3 老板摘要与折叠顾问抽屉、`deals_audit_workflow` ToolView）。
  5. **Wave 5**：`checks/verify.ts`、`checks/gate-negative.ts`（+5 负控）、`probes/{dsh-contract-smoke,harness-preset-probe/index,harness-smoke}.ts`、`tools/build-dist.ts`、`docs/` 合同文档与 `CONTRACT-TEST-MAP.md`（`WF-01` + SHA-256 指纹）、目录级 `AGENTS.md` 及 Agent Note `notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md`。
- **红 → 绿修复摘要**：初轮独立对抗审查与测试捕获的问题（含 `glob` 无 `path`/模式与 `deals_scan`/`deals_health` 越权、`.`/`./` 通配、Layer 1 `co.params`/停用必跑步骤/降级审批门、`header.origin` 伪造解锁 `structured_output`、`mintSubagentName` 跨重启重名、上游失败/跳过仍保持 `'能接'`、`reconcile-composite-locks-and-evaluate` 未按白名单清锁、`buildWorkflowAuditMeta` 超 16 KiB、`no-mental-math` 大小写绕过、`verify.ts` 符号链接 containment 缺失、以及 `client/toolview.ts` EN 汉化与 `NaN` 守卫）均已先补红例再最小修复至全绿。
审查：通过 — 独立只读对抗评审（`Adversarial Workflow Reviewer`，2026-12-24）检出 2 P0 / 4 P1 / 6 P2，全部按最小范围修复并通过门禁、单测与真实 DSH 边界探针验证。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/archetypes/_shared/schemas/workflow.schema.json",
    "packages/dsh-deals-butler/archetypes/_shared/schemas/workflow-override.schema.json",
    "packages/dsh-deals-butler/archetypes/_shared/schemas/override.schema.json",
    "packages/dsh-deals-butler/archetypes/_shared/roles/INDEX.md",
    "packages/dsh-deals-butler/archetypes/06a-composite/workflows/parallel-subpackage-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/02-trade-epc/workflows/trade-compliance-cashflow-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/MAP.md",
    "packages/dsh-deals-companion-template/archetypes/02-trade-epc/workflows.override.json",
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "packages/dsh-deals-butler/src/engine/archetype-registry.ts",
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/tools/deal-command.ts",
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "tools/workflow-cli.ts",
    "tools/build-dist.ts",
    "checks/verify.ts",
    "checks/gate-negative.ts",
    "probes/dsh-contract-smoke.ts",
    "probes/harness-preset-probe/index.ts",
    "probes/harness-smoke.ts",
    "tests/engine/workflow-gate-core.contract.test.ts",
    "tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "tests/client/multi-role-workflow-ui.client.test.ts",
    "notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md"
  ],
  "criteria": [
    { "criterion": "v2 契约、共享起手模板、2 个局部性优先标杆目录与伴生模板示例就绪", "result": "pass", "evidence": "pnpm wf:check（两者均为 locality=self-contained）+ checks/verify.ts + tests/engine/workflow-gate-core.contract.test.ts" },
    { "criterion": "浏览器安全核 workflow-gate-core.ts 与 Layer 1/2 单调收紧叠加正确", "result": "pass", "evidence": "checks/verify.ts（零 node:*）+ tests/engine/workflow-gate-core.contract.test.ts（含 P0-2/P1-4/P2-2/P2-3 回归）" },
    { "criterion": "DSH 原生 ctx.subagents 运行器、分角色最小权限与 4 命令 CLI 闭环", "result": "pass", "evidence": "tests/tools/multi-role-workflow-runner.tooling.test.ts（含 P0-1/P1-1/P1-2/P1-3/P2-1 回归）+ pnpm probe:harness + pnpm wf:check/explain/dry-run/scaffold" },
    { "criterion": "双视角 UI（静态 slot 33、老板零黑话、EN 零中文）与 TGZ 完整一致", "result": "pass", "evidence": "tests/client/multi-role-workflow-ui.client.test.ts + client-module.test.ts（33 slots）+ pnpm probe:dist" },
    { "criterion": "永久门禁、真 DSH 契约探针、独立对抗审查与全量验证通过", "result": "pass", "evidence": "pnpm check:full && pnpm notes:verify && pnpm backlog:verify && node checks/code-invariants.ts" }
  ],
  "gates": [
    { "command": "pnpm wf:check", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "node checks/code-invariants.ts", "exit": 0 }
  ],
  "unverified": [
    "无真实远端 LLM API 凭据下的在线多轮多角色 ctx.subagents.startActivation 会话实跑与语义遵循度",
    "人类在真实浏览器中的视觉与交互走查签收",
    "probes/dsh-contract-smoke.ts 仅验证 deals_audit_workflow dry-run 路径，live 形状由单测 fake ctx.subagents 覆盖",
    "harness-preset-probe 验证真实 ctx.agents.create({ meta: { origin: 'subagent' } }) 未映射子代理拒绝，未在探针中起真实 LLM 子回合",
    "折叠顾问抽屉与 toolview 的 Host 原始中文标题/角色名在 EN 模式下仍透传中文（已知次要局限）"
  ]
}
```

## 反例走查

- **执行者 / 日期**：`Adversarial Workflow Reviewer`（只读独立子代理） / 2026-12-24
- **命令与审计范围**：对照本仓 `git diff` 与本机 `@deepseek-ai/dsh@0.3.0-rc.4` 运行源码（`dsh-subagent/lib/types/child-agent.js`、`catalog.js`、`names.js`、`dsh-tools` `checkGuards`）逐条做权限逃逸、不变量破坏、伪造溯源、并发重名、序列化越界与门禁盲区反例走查；修复后以 `pnpm wf:check`、`pnpm check:full`、`pnpm notes:verify`、`pnpm backlog:verify` 与 `node checks/code-invariants.ts` 复核。
- **结果**：发现 2 P0 / 4 P1 / 6 P2，全部按最小范围先红后绿修复并复核通过。
- **发现与处置**：
  - **P0-1**：`glob` 无 `path`/花括号模式、`read.path`、`deals_scan`/`deals_health` 与 `.`/`./` 作用域绕过 `allowedEvidenceScopes` → 已收紧 `tooling.ts`、`workflow-runner.ts` 与 `workflow-gate-core.ts` 为 fail-closed，并从受限子步骤移除 `deals_scan`/`deals_health`。
  - **P0-2**：Layer 1 `workflows.override.json` 可通过 `co.params` 掏空 `invariant`、停用必跑/宿主步骤、下调审批门、绕过 `extraEntryChecks`/`extraExitChecks` 校验且隐藏 `overlayWarningCount` → 已冻结 `invariant` `params`、禁停用含 `invariant` 或 `host-deterministic` 步骤、审批门改为单调 `||`、复用 `validateGateChecks()` 并在有警告时累加 `overlayWarningCount`。
  - **P1-1**：仅凭可伪造 `session.header.origin === 'subagent'` 放行 `structured_output` 且未映射子代理保留宽工具 → 已改为仅凭 `ChildRolePolicyStore` 记录（`hasVerifiedRolePolicy: true`）放行 `structured_output`，未映射子代理默认限缩至 `read`/`glob`/`grep`。
  - **P1-2**：`mintSubagentName()` 仅用进程内递增序列，持久父会话重启后触发 `DUPLICATE_AGENT_NAME` → 已加入 4-hex `randomBytes(2)` 随机 nonce。
  - **P1-3**：上游 LLM 步骤异常/中止/跳过或降级时仍可能产出 `'能接'` 且保留未验证锁 → 已追踪 `stepStatuses`，下游算子与 `aggregate-audit-verdict` fail-closed，且 `finalStatus !== 'completed'` 时强制钳制 `'能接'` 为 `'待核实'`。
  - **P1-4**：`reconcile-composite-locks-and-evaluate` 仅清 `downgradedPaths`，`claimedLocked: false` 或漏包保留旧锁 → 已改为白名单清锁并校验 `trade-subpkg-audit` 的 `rebateLockEvidenceFound`。
  - **P2-1**：`buildWorkflowAuditMeta` 极端长字段可超 16 KiB、`buildRoleTaskPrompt` 遇 `BigInt` 抛异常 → 已全字段截断并迭代缩减，提示词序列化加入 BigInt-safe replacer。
  - **P2-2**：`no-mental-math` 大小写绕过、`evidence-verified` 缺数组放行、`accounting-conserved` 缺对象放行、`verdict-matches-clauses` 漏检 `unknowns` → 已全部加固。
  - **P2-3**：原型键污染过滤不彻底、`promptRef`/`roleRef` 缺 `.md`/前缀约束与 ENOENT 警告、`roleMarkdownById` 按 `roleId` 冲突 → 已改为递归 null-prototype 过滤、强约束后缀/前缀、发出 ENOENT 警告并改按 `stepId` 为主键。
  - **P2-4**：两个标杆 `host-economics-judge` 残留 `roleRef` 且 CLI 仅扫描 `llm-subagent` → 已移除残留 `roleRef` 并让 `describeLocality()` 扫描全部步骤。
  - **P2-5**：Tab 3 选中零 v2 workflow 单型时仍展示空覆盖预览、`toolview.ts` 计数缺 `Number.isFinite` 守卫 → 已抑制空预览并补 `Number.isFinite` 守卫。
  - **P2-6**：`checks/verify.ts` 缺 `_shared/roles/` 与目录级 `realpathSync` containment，`gate-negative.ts` 缺软链逃逸负控，`harness-preset-probe` 曾克隆假 agent 绕过 WeakMap → 已补 `realpathSync`+`sep`、新增 `promptRef` 软链负控、改为真实 `ctx.agents.create({ meta: { origin: 'subagent' } })` 探针。
- **未覆盖（诚实声明）**：无真实远端 LLM 凭据的多轮子代理会话实跑、人类浏览器视觉签收、`dsh-contract-smoke.ts` live 路径与折叠顾问抽屉/ToolView 在 EN 模式下透传的原始中文 Host 标题。

## 关闭条件

- 完成全部交付并满足 `## 验收标准`；
- 补齐红/绿证据、`json issue-evidence`（无 `fail`/`blocked`）、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 交付并链接持久载体 `notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md`；
- 同步更新 `docs/product/ROADMAP.md`（`待落地` 计数回 `0`），归档研究目录与本卡至 `_backlog/_archived/`；
- 更新 `docs/verification/current-verification.json` 并确认 `pnpm check && pnpm notes:verify && pnpm backlog:verify` 全绿。
