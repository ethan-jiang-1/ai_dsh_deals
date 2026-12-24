---
status: 已结
opened: 2026-12-24
---

# V7.2 双模式联审会签与规程工作室：前台纯净跑单（6 类流程细节按需展开）⇄ 后台独立规程工作室

> 立卡：2026-12-24 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [V7.2 双模式架构 Note](../../../notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md) · [老板专属规程保存 Note](../../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)

**问题与期望结果：** 多角色显性工作流、双门禁与局部性优先目录已落地（[显性多角色协作 Workflow](2026-12-24-explicit-multi-role-workflows-part-a.md)），但系统此前存在 5 个落差：① 6 类生意仅 `02`/`06a` 配齐 v2 多角色流水线；② 对话内 `deals_audit_workflow` 缺运行中骨架与可点击核验回执；③ `deals-session-desk` 未承接联审卷宗与反自欺对比带；④ 6+1 类生意深藏配置中心 Tab 3 且岗位卡不可点击，前后台混堆；⑤ 后台定制只能手工复制 JSON。本卡在**零改 `packages/dsh-deals-butler/presets/deals.patch.yml`**、零改 `~/.dsh`、零外部运行时依赖、**静态官方 slot 保持 33 个不变**、**业务数据与 AI 工具永远只读**的前提下，按 5-Wave 一次性完成全部落地与闭环。

**当前情况：**
- Wave 1–5 已全部按先红后绿落地并通过独立只读对抗审查（`0 P0 / 7 P1 / 8 P2 / 6 Nit`，全部先红后绿修复）；
- V7.2 离线可交互 HTML 底站与 10 张参考截图随 [研究题](../research/v7-workflow-rigor-and-audit-ux/README.md) 同步归档冻结。

**下一步：** 无（已归档）；如后续需真人视觉签收与真实远端 LLM 多轮实跑，按未验证边界另行跟进。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [显性多角色协作工作流 Note](../../../notes/implemented/architecture/2026-12-24-explicit-multi-role-workflows-and-gates.md)：延续局部性优先（Locality-First）目录、双层锁（`invariant` 仅可收紧不可放宽）、`MAX_WORKFLOW_AUDIT_META_BYTES = 16384` 与 `mintSubagentName()` 随机 nonce 命名合同。
  - [V6.1 全幅资料与配置中心 Note](../../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md) 与 [V6.1 自适应单型画布 Note](../../../notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md)：复用独立壳动态 `main` 面板 `deals-config-hub`、`sidebar.footer.action` 入口与 `dealsCanvas` 同构 `wire: { summary: false }` 会话投影。
  - [V0.1 只读边界](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md) 与 [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：绝不写回外部业务系统、绝不由模型或前端近似算钱，前台 `auditDelta` 必须由 Host 真实双跑纯 BigInt 内核算出。
  - **未修改 `packages/dsh-deals-butler/presets/deals.patch.yml`** 或 `~/.dsh`。
- **研究依据：** [v7-workflow-rigor-and-audit-ux 题名页](../research/v7-workflow-rigor-and-audit-ux/README.md) · [V7.2 架构研究](../research/v7-workflow-rigor-and-audit-ux/2026-12-24-v7-workflow-rigor-and-audit-ux.md) · [离线 HTML 底站](../research/v7-workflow-rigor-and-audit-ux/prototype/workflow-audit-desk-v7.html)。

## 方案与取舍

按 5-Wave 一次性完成全量范围（全 6 类生意 v2 多角色流水线齐平 + 老板专属安全保存/一键回退 + V7.2 前后台物理隔离双模式体验）：
1. **Wave 1**：`01`/`03`/`04`/`05` 补齐局部性优先 v2 多角色流水线与 `roles/*.md`（与 `02`/`06a` 齐平，`06b` 保持轻量澄清分诊），`evaluate-deal-with-audit` 实装全部 5 类单型及 `composite` 失证翻锁与 `flippedLocks[]`。
2. **Wave 2**：零 `node:*`/零 `zod`/零 `any` `workflow-audit-core.ts`、`WorkflowAuditMetaV2`（`<= 16384B` 兼容 v1）、`dealsAudit` 会话投影（`summary: false`）、扩展 `buildArchetypeProjection()`（`pitfalls`/`workflowSlots`/`<= 512B` 老板白话 `roleSummaryByStepId`/`exampleDeals`/`overrideHistory`）、以及 owner-only 同源防 CSRF `POST /deals-butler/archetype-override` & `/reset`（`archetype-override-store.ts`，手术式合并、`.history/` max 10 备份、原子写盘、AI 零写权限）。
3. **Wave 3**：前台 `DealsWorkflowAuditToolView`（`phase: 'start'` 骨架 + `subagentCatalog` 严格 fail-closed 匹配、`phase: 'result'` v2 波次会签轨 + 单关手风琴回执 + `auditDelta` + `inspect()` 直达 + 零配置泄露）与 `deals-session-desk`（`dealsAudit` × `dealsCanvas` 合一卷宗）。
4. **Wave 4**：复用 `deals-config-hub`（静态 slot 严格保持 `33`）打造深色顶栏物理隔离的后台规程工作室，Tab 3 提供 3 子页（`flow`/`formula`/`customize`）、全部 6+1 类单关可点击详情检视、`05` 4 档 MOQ 压力扫盘表、0ms 真 BigInt 对照预览、一键保存/撤销/恢复默认与默认折叠实施顾问导出抽屉；`shared` 模式保留只读浏览。
5. **Wave 5**：`checks/verify.ts` 补齐 `workflow-audit-core.ts` 零 `node:*` 守卫、升级 `probes/page-smoke.ts` 实机验证前后台隔离与保存/恢复闭环、完成独立只读对抗审查并先红后绿修复全部 `0 P0 / 7 P1 / 8 P2 / 6 Nit`、同步双 Note / 文档 / 合同指纹并归档。

### 明确排除

- 修改 `packages/dsh-deals-butler/presets/deals.patch.yml` 或触碰 `~/.dsh`；
- 任何写回外部系统或修改工作区业务事实表的能力，及向 AI/LLM 开放写 `定制叠加/` 的工具；
- 无真实远端 LLM 凭据下的在线多轮多角色实跑与真人浏览器视觉签收。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 全 6 类生意 v2 `workflow.json` 通过 `pnpm wf:check --companion packages/dsh-deals-companion-template/archetypes`（7/7 `self-contained`）；`WorkflowAuditMetaV2` 兼容 v1；`dealsAudit` 同构 `dealsCanvas` `wire: { summary: false }`；`subagentCatalog` 严格按 DSH `0.3.0-rc.4` 源码口径标明创建登记语义并 fail-closed；`ARCHITECTURE.md`/`DATA-CONTRACT.md`/`CONTRACT-TEST-MAP.md` 指纹已重算并通过 `node checks/contract-map.ts`（22 条，0 问题） |
| 状态 | `DealsWorkflowAuditToolView` 无条件调用 `useSessions` 满足 Rules of Hooks（`archetype-studio.client.test.ts` 验证 `start → result` 一致）；`ArchetypeHubView` 全部 Hook 置于条件 return 之前；`deals-session-desk` 切锚点同步重置 `selectedAuditStepId` 并保留 BUG-202 focus lock；后台 Save/Undo/Reset 带 `requestSeqRef` + `targetArchId` 防跨单型异步竞态 |
| 边界 | `buildWorkflowAuditMeta` 严格 `<= 16384B` 五级裁剪；`dealsAudit` 最多 5 笔；`roleSummaryByStepId` 每步 `429–511B <= 512B`；`.history/` 上限 10 份；`workflow-audit-core.ts` 零 `node:*`/零 `zod`/零 `any`（已入 `checks/verify.ts:1140` 守卫）；`code-invariants` `no-new-explicit-any=1122`（较基线 `1123` 净减 1）；`probe:page` 验证 1440px/390px 零横向溢出 |
| 多出口 | 同一份 `archetypeProjection` + `WorkflowAuditMetaV2` + `archetype-override-store.ts` + 共享 `formatEvidenceScopeLabel` 驱动对话会签单、`deals-session-desk`、后台 6+1 工作室、保存/撤销/恢复、折叠顾问导出与 `probe:page`；`auditDelta.postVerdict` 与工具最终 `verdict` 严格一致 |
| 信任边界 | `presets/deals.patch.yml` 与 `~/.dsh` 零改动；静态官方 slot 保持 `33`；AI 工具零写 `定制叠加/` 权限；`POST /deals-butler/archetype-override` & `/reset` 强验 `owner` + `x-deals-butler-intent` + `sec-fetch-site` + `origin === host`（缺 `Origin` 且非 `same-origin` 拒 403）+ `application/json` + `64 KiB`（`413` 附加 `connection: close`）；逐级 `lstat` 拒软链（`403 SYMLINK_REJECTED`）、拒深度 > 10 原型键、拒跨生意修改/解绑核心 v2/停用 v2、强验 `floor <= target`、`undo` 全量重校历史快照；老板视图通过 37 词 `WORKFLOW_BOSS_BANNED_JARGON` 与 EN 零中文 |
| 漂移 | 永久回归已落盘：`workflow-gate-core.contract.test.ts`、`workflow-audit-core.contract.test.ts`、`archetype-override-store.contract.test.ts`、`host-route.test.ts`、`multi-role-workflow-runner.tooling.test.ts`、`archetype-studio.client.test.ts`、`probes/page-smoke.ts` 与 `checks/verify.ts`；独立只读对抗审查已发现并清零全部 P0/P1/P2 |

## 验收标准

1. **Wave 1 全 6 类生意 v2 多角色流水线齐平**：`01`/`02`/`03`/`04`/`05`/`06a` 全部具备局部性优先 v2 `workflow.json` + `WORKFLOW.md` + `roles/*.md`，`evaluate-deal-with-audit` 实装全部 6 类真实翻锁归约，`06b` 保持澄清分诊，`pnpm wf:check --companion` 与引擎契约测试全绿。
2. **Wave 2 数据底座与老板安全保存通道完备**：`workflow-audit-core.ts` 零 `node:*`/零 `zod`；`WorkflowAuditMetaV2` ≤ 16 KiB 兼容 v1 且仅在真实翻锁时产出纯 BigInt `auditDelta`；Host 注册 `dealsAudit` 投影；`buildArchetypeProjection` 补齐 4 字段与历史快照摘要；owner-only 同源防 CSRF 保存/撤销/恢复路由严守白名单、禁符号链接、禁放宽 `invariant`、原子写盘与有界备份，AI 工具零写权限，并落 Agent Note。
3. **Wave 3 前台纯净跑单达标**：`DealsWorkflowAuditToolView` 实现 `phase: 'start'` 骨架 + `subagentCatalog` fail-closed 匹配、v2 波次会签单、单关手风琴核验回执与 `inspect()` 直达；`deals-session-desk` 合一呈现 `dealsAudit` × `dealsCanvas` 反自欺对比带与实时 BigInt 谈判画布；前台画面零配置控件泄露。
4. **Wave 4 后台独立规程工作室达标**：复用 `deals-config-hub`（静态 slot 严格 = `33`），深色顶栏 + `← 返回日常审单` 物理隔离；Tab 3 覆盖全部 6+1 类生意（3 子页 + 全 6 类可点开岗位检视抽屉 + 全 7 类阈值/策略试调 + 0ms 真引擎标杆对照 + 一键保存生效 & 撤销/恢复出厂默认 + 折叠导出）；支持从前台单据角落直达对应单型，并保留 `shared` 模式只读降级浏览。
5. **双语零黑话、响应式与实机门禁全绿**：老板默认视图 100% 通过 37 词黑话门禁；EN 零中文；1440px/390px 零横向溢出；`pnpm check:full`、`pnpm notes:verify`、`pnpm backlog:verify`、`node checks/code-invariants.ts` 全绿，零改 `presets/deals.patch.yml`，并完成独立只读对抗审查与全部 P0/P1/P2 修复。

## 落地记录

- **开工（2026-12-24）**：按用户授权一次性推进 Wave 1–5（基于提交 `6761918`）。
- **Wave 1–4 实施**：完成 `01`/`03`/`04`/`05` 4 套 v2 流水线 + `workflow-gate-core.ts` 翻锁归约；新增 `workflow-audit-core.ts`、`archetype-override-store.ts` 与 Host `dealsAudit` 投影/两条 `WebRoute` POST；升级 `workflow-runner.ts`、`blueprint-loader.ts`、`declarative-eval.ts`、`toolview.ts`、`session-desk-view.ts`、`config-hub-view.ts`、`cockpit-dock.ts`、`customization-view.ts`、`archetype-hub-view.ts`、`connector-model.ts`、`locales.ts`、`styles.ts`、`probes/page-smoke.ts` 与 2 篇持久 Agent Note。
- **Wave 5 对抗审查修复（红 → 绿）**：
  - **红命令**：`node --test tests/engine/workflow-gate-core.contract.test.ts tests/engine/workflow-audit-core.contract.test.ts tests/engine/archetype-override-store.contract.test.ts tests/host/host-route.test.ts tests/tools/multi-role-workflow-runner.tooling.test.ts tests/client/archetype-studio.client.test.ts` → **exit 1**（检出 6 组精准红测失败：P1-1 条件 Hook、P1-2 早退在 `useMemo` 前、P1-3 覆盖擦除 `costAdjusters`/`customClauses`/未改工作流、P1-4 非 `pass` 回执误放行锁、P1-5 `skipped` 贸易子包漏降级 `rebateLocked`、P1-6 `matchLiveWorkflowSubagents` 缺时间戳未 fail-closed、P1-7 `session-desk` 异常态误标「已签收」、P2-8/9/10/11/12/13/14/15 及 Nit-16–21）。
  - **绿命令**：最小修复后 `pnpm build && node checks/code-invariants.ts && pnpm typecheck`（`no-new-explicit-any=1122`，其余 5 规则为 `0`，`tsc` 0 错误）、9 组定向单测（51/51 pass，含 `archetype-override-store.contract.test.ts` 3/3 pass）与 `pnpm probe:page` → **全部 exit 0**。
- **最终全量门禁与验证证据**：见 [current-verification.json](../../../docs/verification/current-verification.json) 与 [VERIFICATION.md](../../../docs/verification/VERIFICATION.md)。

审查：通过 — 独立只读对抗审查（Adversarial Code Reviewer，`1ef95152-015d-4bbf-bfa0-3fa1b4647176`）检出 0 P0 / 7 P1 / 8 P2 / 6 Nit，已全部先红后绿修复并复跑定向测试与 `probe:page` / 全量门禁通过。

````json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/archetypes/01-fixed-delivery/workflows/fixed-delivery-sow-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/03-recurring-saas/workflows/saas-retention-sla-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/04-time-material/workflows/tm-utilization-rate-audit/workflow.json",
    "packages/dsh-deals-butler/archetypes/05-milestone-mfg/workflows/mfg-moq-tooling-audit/workflow.json",
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/engine/workflow-audit-core.ts",
    "packages/dsh-deals-butler/src/engine/archetype-override-store.ts",
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "checks/verify.ts",
    "probes/page-smoke.ts",
    "tests/engine/workflow-gate-core.contract.test.ts",
    "tests/engine/workflow-audit-core.contract.test.ts",
    "tests/engine/archetype-override-store.contract.test.ts",
    "tests/host/host-route.test.ts",
    "tests/tools/multi-role-workflow-runner.tooling.test.ts",
    "tests/client/archetype-studio.client.test.ts",
    "notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md",
    "notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md"
  ],
  "criteria": [
    { "criterion": "Wave 1 全 6 类生意 v2 多角色流水线齐平与真实翻锁", "result": "pass", "evidence": "pnpm wf:check --companion packages/dsh-deals-companion-template/archetypes (7/7 self-contained) + tests/engine/workflow-gate-core.contract.test.ts" },
    { "criterion": "Wave 2 联审数据底座与老板安全保存/回退通道", "result": "pass", "evidence": "workflow-audit-core.contract.test.ts + archetype-override-store.contract.test.ts + host-route.test.ts + checks/verify.ts:1140" },
    { "criterion": "Wave 3 前台纯净跑单（会签单与 session-desk 合一）", "result": "pass", "evidence": "tests/client/archetype-studio.client.test.ts + tests/client/multi-role-workflow-ui.client.test.ts + probes/page-smoke.ts" },
    { "criterion": "Wave 4 后台独立规程工作室（static slot=33 + 保存/撤销/恢复）", "result": "pass", "evidence": "tests/client/client-module.test.ts + tests/client/archetype-studio.client.test.ts + pnpm probe:page (floorMarginBps=1900 save & reset 200)" },
    { "criterion": "Wave 5 双语零黑话、响应式、独立对抗审查与全量门禁", "result": "pass", "evidence": "独立审查 0 P0 / 7 P1 / 8 P2 / 6 Nit 全修红→绿 + pnpm check:full + pnpm notes:verify + pnpm backlog:verify + code-invariants (any=1122)" },
    { "criterion": "在线远端 LLM 多轮多角色会话遵循度与真人浏览器视觉签收", "result": "human-pending", "evidence": "无远端模型凭据与真人走查，诚实列为未验证边界" }
  ],
  "gates": [
    { "command": "pnpm build", "exit": 0 },
    { "command": "node checks/code-invariants.ts", "exit": 0 },
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm wf:check --companion packages/dsh-deals-companion-template/archetypes", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "接入真实远端 LLM 凭据后的在线多轮多角色会话遵循度（含真实 ctx.subagents delivery:'caller' 实跑）",
    "真人浏览器浅/深色双主题视觉走查与 5 分钟实操手感签收",
    "真实企业经营数据与外部系统接入"
  ]
}
````

## 反例走查

- **日期 / 执行者**：2026-12-24 / 独立只读子代理 `Adversarial Code Reviewer`（`research`，`conversationId: 1ef95152-015d-4bbf-bfa0-3fa1b4647176`）。
- **检查范围与命令**：`git status --short`、`git diff --stat 6761918`、`git diff 6761918 -- packages/dsh-deals-butler/presets/deals.patch.yml`（空）、`git grep` 验证 `定制叠加` 写点仅限 `archetype-override-store.ts`、对照本机 DSH `0.3.0-rc.4` 源码（`typert.remote-client.js`、`dsh-subagent/README.md`、`dsh-host-webserver/lib/types/index.d.ts`、`dsh-client-ui-tool/lib/types/client/contract/slots.d.ts`）、临时目录 Node 复现脚本（边界覆盖、`roleSummaryByStepId` 字节数与禁词、`workflow-gate-core` 翻锁、`auditDelta`）。
- **结果**：通过（修复后复验）。
- **发现**：检出 **0 P0 / 7 P1 / 8 P2 / 6 Nit**（均已在上述 Wave 5 红→绿修复中逐项清零并落永久回归守卫）：
  - **7 P1**：① `toolview.ts` 条件 `useSessions` Hook；② `archetype-hub-view.ts` 早退位于 `useMemo` 前；③ 工作室保存误擦 `customClauses`/未改工作流并复制 Layer 2 `costAdjusters`；④ `isVerifiedStepFlag` 放行非 `pass` 回执；⑤ 混合大单 `skipped` `trade-subpkg-audit` 漏降级 `rebateLocked`；⑥ DSH `subagentCatalog` 创建登记契约口径对齐与缺失时间戳/`expectedNonce` fail-closed；⑦ `session-desk-view.ts` 异常态步骤误标「已签收」。
  - **8 P2**：深层 `__proto__` 深度 >10 fail-open；`override-store` 跨生意修改/解绑核心/停用 v2/`floor > target`/魔法路径改 `skipLayer1: true`；软链 500→403、reset 拒软链、非法 `mode`、并发锁、分阶段原子写、`.history` `lstat`、`undo` 全量重校；工作室异步竞态/非法输入拦停/按钮禁用；`auditDelta` `¥0.00` 改条款保护提示+清洗时机+整数串校验+`postVerdict` 对齐；EN 骨架与 `retryStory.firstAttemptIssueEn` 零中文；Host POST 同源信号校验与 `413` `connection: close`；深色顶栏 `Badge` 对比度覆盖。
  - **6 Nit**：切换锚点重置 `selectedAuditStepId`、补齐 `核查项` 名词、抽离共享 `formatEvidenceScopeLabel`、稳固 `useMemo` 依赖、拆分双输入 `<label>` 与补充 `aria-label`、`skipReasonEn` 回退。
- **未覆盖**：只读评审未亲自执行构建/浏览器渲染；真实远端 LLM 多轮多角色运行态、真实 DSH 暗色 token 实测与真人浏览器视觉走查。

## 关闭条件

- [x] 完成 Wave 1–5 全部交付并满足 `## 验收标准`（离线/实机探针均 pass，模型/真人签收列为 `human-pending`）；
- [x] 补齐红/绿证据、`json issue-evidence`（无 `fail`/`blocked`）、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- [x] 交付持久 Agent Note（`2026-12-24-owner-charter-override-persistence.md` 与 `2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md`），同步 `AGENTS.md` 硬约束 2、`docs/` 与 `docs/product/ROADMAP.md`（`待落地` 回 `0`）；
- [x] 归档本卡至 `_backlog/_archived/settled_issues/` 并将 `_backlog/research/v7-workflow-rigor-and-audit-ux/` 置 `已定性` 迁入 `_backlog/_archived/research/`；
- [x] 刷新 `docs/verification/current-verification.json` 并确认 `pnpm check:full && pnpm notes:verify && pnpm backlog:verify` 全绿。
