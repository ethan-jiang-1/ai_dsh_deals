# Agent Note: V7.2 双模式联审会签与规程工作室（6 类 v2 流程齐平与前后台物理隔离）

Status: implemented

## Problem

在显性多角色协作工作流（Part A + Part B）落地后，系统仍存在四个结构性体验与覆盖缺口：

1. **覆盖不齐**：6 类核心生意中仅 `02-trade-epc` 与 `06a-composite` 拥有完整的 v2 多角色流水线与真实翻锁核验，其余 4 类（`01`/`03`/`04`/`05`）只有轻流程或空白，无法形成同等深度的反自欺核验。
2. **前台噪音与不可见过程**：对话内 `deals_audit_workflow` 运行中只显示空白加载态，完成后只有扁平徽标；`deals-session-desk` 尚未承接联审卷宗与「申报 vs 实锁」对比带；老板无法按需展开单关职责、必核清单、禁令与打回复盘。
3. **前后台混堆**：6+1 类生意入口深藏在「资料与配置」Tab 3 且岗位卡片不可点击，老板在跑单时容易碰到规则噪音，而在想看/改流程细节时又找不到清晰入口。
4. **定制闭环缺失**：修改规矩仍依赖手工复制 `*.override.json` 到文件夹（保存与撤销通道另见 [后台工作室老板专属规程保存与一键回退通道](2026-12-24-owner-charter-override-persistence.md)）。

## Decision

按长期极致标准一次性落地 V7.2 双模式架构（**零改 `presets/deals.patch.yml`**、**静态官方 slot 保持 33 个不变**）：

1. **全 6 类生意 v2 多角色流水线齐平**：在 `packages/dsh-deals-butler/archetypes/` 按局部性优先（Locality-First）补齐 `01`（`wf-fixed-delivery-sow-audit`）、`03`（`wf-saas-retention-sla-audit`）、`04`（`wf-tm-utilization-rate-audit`）、`05`（`wf-mfg-moq-tooling-audit`），`06b` 保持轻量澄清分诊；扩展 `src/engine/workflow-gate-core.ts` 的 `evaluate-deal-with-audit`，通过 `isVerifiedStepFlag()` 为全部 6 类核心单型实装真实翻锁与 `flippedLocks[]` 归约。
2. **浏览器安全联审内核与 `dealsAudit` 会话投影**：新增零 `node:*`、零 `zod`、零新增 `any` 的 `src/engine/workflow-audit-core.ts`，承载 `WorkflowAuditMetaV2`（兼容 v1、确定性五级裁剪 `<= 16384B`）、`foldDealsAuditEvent`（有界保留最近 5 笔）与 `matchLiveWorkflowSubagents`（正则 + 严格 fail-closed：`callStartedAtMs` 或 `createdAt` 缺失/非法即保持 `waiting`，并支持可选 `expectedNonce`）。注：DSH `0.3.0-rc.4` 的 `subagentCatalog` 为创建时登记（无 `state`/`status`/`updatedAt`）；本地 `spawn` provider 的 `delivery: 'caller'` 仍会写入 catalog（`startLocal` 无条件 `establishCatalogChild`），只有 external provider 的 caller 交付不写（`startExternal`）。因此运行中默认诚实呈现预设关卡骨架，仅当投影条目带显式状态与合法时间戳时才点亮。`buildWorkflowAuditMeta` 仅在 `flippedLocks.length > 0`（清洗后非空且数值串校验合法）时由 Host 双跑纯 BigInt 内核产出真实 `auditDelta`（并与最终 `verdict` 对齐；`preventedOverstatementCents === '0'` 时前台展示「已强制加严必谈条款」而非绿色 `¥0.00`）。Host 在 `src/host/index.ts` 注册与 `dealsCanvas` 同构的 `dealsAudit` 投影（`wire: { summary: false }`）。
3. **前台纯净跑单（对话会签单 × `deals-session-desk`）**：`DealsWorkflowAuditToolView` 在 `phase: 'start'` 解析 `argsRaw` 与 `subagentCatalog` 实时渲染关卡骨架；`phase: 'result'` 展示波次会签轨、并行分审框、单关点击展开核验回执与 `auditDelta` 对比带，并经 `props.inspect()` 直达 `deals-session-desk`（与 `dealsCanvas` 按 `callId/dealId` 合一）。前台严禁渲染任何配置滑块或条款开关，仅保留角落轻链接「调整本类规矩 ↗」跳转后台工作室对应单型。
4. **后台独立规程工作室**：复用独立壳动态 `main` 面板 `deals-config-hub`（不增加静态 official slot），增加深色权威顶栏（`.dbt-studio-topbar`）与 `← 返回日常审单` 形成清晰心理隔离；Tab 3 升级为 6+1 规程工作室（3 子页：`flow` / `formula` / `customize`），全部 6 类流水线单关卡片可点击展开老板白话 `roleSummaryByStepId`（`<= 512B`/步，剔除技术标识），`05` 内联真实 4 档 MOQ 压力扫盘表，支持实时 BigInt 对照预览、老板专属一键保存/撤销/恢复默认与默认折叠的实施顾问导出抽屉。`shared` 模式下保持只读规程浏览（`canPersistOverrides: false`），不隐藏 `ArchetypeHubView`。
5. **双语零黑话守卫**：固化 37 词 `WORKFLOW_BOSS_BANNED_JARGON`（既有 21 词 + V7 17 词）与 EN 零中文映射（`formatScopeLabel` / `formatScopeEn`），严格覆盖前台会签单、联审卷宗与后台默认老板视图。

## Alternatives considered

**只补齐 `02`/`06a` 两类示例，其余 4 类延后。** 会导致老板在 6 类生意之间体验割裂，前台无法统一呈现「每单皆有明确规程」，长期看形成两套界面口径；拒绝。

**新增独立的第 34 个官方 slot 或平行壳路由承接规程工作室。** 增加与 DSH 官方壳冲突的面并破坏 `deals-config-hub` 单一入口，且 `client-module.test.ts` 已锁定 33 个静态 slot；复用动态 `main` 面板加物理隔离顶栏更干净；拒绝。

**把规则滑块直接嵌进对话 ToolView 或 `deals-session-desk`。** 混淆「日常审单」与「制度设计」两个心智模式，极易造成误改规则与前台视觉拥挤；拒绝。

## Consequences

- 6 类核心生意均拥有可校验、可局部演进、带真实 BigInt 翻锁对账的 v2 多角色流水线（`06b` 保持诚实澄清分诊）。
- 前台日常跑单纯净零配置噪音，后台独立工作室可检视每关职责与门禁并完成试算→保存→撤销/恢复闭环。（注：顶栏外观、bps 百分比 `%` 输入与统一名称「资料与规程」已由 [V9 跨页体验收口与单锚点导航](2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) 部分取代更新。）
- 静态官方 slot 严格保持 33，`presets/deals.patch.yml` 与 `~/.dsh` 零改动，业务账本与 AI 工具保持 100% 只读。
- 在线远端 LLM 多轮多角色会话遵循度与真人浏览器最终视觉签收仍属固有未验证边界，需待真实凭据与人工走查补齐。
