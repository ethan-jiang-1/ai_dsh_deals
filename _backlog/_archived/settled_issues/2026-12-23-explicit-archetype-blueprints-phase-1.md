---
status: 已结
opened: 2026-12-23
---

# 6 类生意显性化 Phase 1：文件系统知识地图、闭集定制内核、动态 Skill 与配置工作台

> 立卡：2026-12-23 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [Agent Note](../../../notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md)（交付并与归档同变更落盘）

**问题与期望结果：** V6.1 已落地 6 类正交商业基底（7 个 `archetypeId`）的纯 BigInt 引擎，但算账默认值、公司红线、条款触发条件、行业心法与工作流挂点仍散落硬编码在 `tooling.ts`、`rules-core.ts`、`analyze-schema.ts`、`deal-economics-core.ts`、`render.ts`、`locales.ts` 与单篇 38 行 Skill 中，无法按公司零改源码定制，也无处挂载 workflow。期望把 6+1 类生意升格为**文件系统里一等显性的声明式目录 `archetypes/`**（`MAP.md` + 7 个自完备单型目录 + `_shared/`，JSON + Markdown 零外部依赖），建立严格隔离的纯数据叠加层 `定制叠加/archetypes/<slug>/*.override.json`（兼容 `规则.json`）、防撞沙箱的动态 Skill 与轻工作流挂点，并升级全幅配置中心显性呈现与双视角导出，全程**零改 `presets/deals.patch.yml`**。

**当前情况：** Phase 1 五波实施、永久门禁与独立只读对抗审计（0 P0 / 6 P1 / 3 组 P2 全部先红后绿修复）已完成并归档；Phase 2（`ctx.dealsArchetypes` + Layer 2 伴生 Bundle）与 Phase 3（`dsh-workflow-ptc` + `deals_audit_workflow`）待后续独立立卡。详见 [研究题名页](../../research/explicit-archetype-customization-and-workflows/README.md) 与 [离线原型](../../research/explicit-archetype-customization-and-workflows/prototype/explicit-archetypes-ax.html)。

**未决问题（开工前已由用户拍板授权）：**
1. **新增只读工具 `deals_archetypes`**：避开 `WRITE_VERB_LIST` 中的 `run`，加入 `PRESET_BUILTIN_ALLOWLIST`（零改 `presets/deals.patch.yml`）。
2. **`deals_analyze_deal` 后 5 类与 `composite` 载荷阈值改可选覆盖**：省略时从合并后的蓝图自动注入并在 `rulesSource` 回显来源，消除模型临场猜底线。
3. **随包目录与工作区纯数据叠加约定**：新增随包 `packages/dsh-deals-butler/archetypes/`（`package.json` `files` 加纯目录 `"archetypes"`）与可选工作区 `<dataDir>/定制叠加/archetypes/<slug>/*.override.json`（严守硬约束 9，硬拒 `.md`/`.js`/`.ts`/符号链接逃逸，兼容旧版 `规则.json`）。
4. **全幅配置中心 `deals-config-hub` Tab 3 升级**：升级为「生意模型与口径」（老板层 100% 业务语言零黑话，目录与 `*.override.json` 导出放默认折叠的实施顾问抽屉）。

**下一步：** 已归档至 `_backlog/_archived/settled_issues/`；后续如需推进 Phase 2 或 Phase 3，另立独立 issue 并走相应授权门。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：全部金额/比例严格整数分/基点 BigInt，闭集 `costAdjusters` 禁 `eval`/浮点/自由公式。
  - [V0.1 只读边界](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：不写回 CRM/财务/邮箱；`schedule-template` 仅展示模板，未经老板明确要求绝不调用 `schedule_create`。
  - [V6.1 自适应单型经济引擎与画布](../../../notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md)：默认目录合并结果与现行 `deal-economics-core.ts` 保持 0 分差回归，所有定制计算强过 `finalizeDealEvaluation()` 4/4 会计守恒。
  - [V6.1 全幅配置中心](../../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md)：复用 `deals-config-hub` 全幅主面板，不新增左侧主导航、不撑大 530px 设置弹窗。
  - [连接器接入、混合账本与双视角配置舱](../../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md)：老板视角严格过 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文门禁。
  - [防逃逸 4.0](../../../notes/implemented/process/2026-12-23-stop-recurring-bugs-v4.md)：门禁基于真实 Schema/AST 校验，严禁影子契约。
  - 授权正本：[AGENTS.md 操作权限矩阵](../../../AGENTS.md#操作权限矩阵)——全程未触碰 `presets/deals.patch.yml`、未写入已有/共享/全局 DSH profile、未执行 `git commit`/`push`。
- **研究依据与原型载体：**
  - [explicit-archetype-customization-and-workflows 题名页](../../research/explicit-archetype-customization-and-workflows/README.md)
  - [主研究文档](../../research/explicit-archetype-customization-and-workflows/2026-12-23-explicit-archetype-customization-and-workflows.md)
  - [离线可交互 HTML 原型](../../research/explicit-archetype-customization-and-workflows/prototype/explicit-archetypes-ax.html) · [原型说明](../../research/explicit-archetype-customization-and-workflows/prototype/README.md)

## 方案与取舍

### 纳入 Phase 1（6 块，零改 `presets/deals.patch.yml`）

1. **随包声明式目录 `packages/dsh-deals-butler/archetypes/`（Layer 0）**：`MAP.md`、`registry.json`、`stages.json`、`_shared/schemas/{blueprint,override,workflow}.schema.json`、`_shared/workflows/` 与 7 个同构自完备单型目录（`01-fixed-delivery/` .. `06b-general-fallback/`）；`package.json` `files` 加入纯目录 `"archetypes"`（零 `*`、零软链）。
2. **薄执行核 `src/engine/blueprint-loader.ts` + `src/engine/declarative-eval.ts`**：零外部依赖、Layer 0 → `规则.json` → Layer 1 → 调用方显式参数、硬拒 `.md`/`.js`/`.mjs`/`.cjs`/`.ts`/软链/超 5 MiB、O(n) `sanitizeShortLabel`、`computeLedgerSignature()` 共用 `MAX_OVERRIDE_BYTES` 与 `ALLOWED_OVERRIDE_FILES`、闭集 `costAdjusters` 与 `clauseRules[]` 强过 `finalizeDealEvaluation()` 4/4 守恒并保持硬不变式。
3. **Tools 与动态 Skill**：`analyze-schema.ts` 后 5 类与 `composite` 阈值可选覆盖并回显 `rulesSource`；新增只读 `deals_archetypes`（入 `PRESET_BUILTIN_ALLOWLIST`）；`ArchetypeSkillProvider`（`source: 'bundled'`、`resourceBase: { kind: 'opaque' }` ≤ 6 KiB、`modelInvocable: false, userInvocable: true`）防御性接入 `ctx.inject?.(['skills'], ...)`，仅落 `deals` 私有层。
4. **Host 投影与双视角显性 UI**：`/deals-butler/snapshot` 下发剔除 `skillMarkdown` 的只读 `archetypes` 投影；`deals-config-hub` Tab 3 升级为「生意模型与口径」，默认折叠实施顾问抽屉并保留旧版 `规则.json` 3 字段控件。
5. **轻工作流挂点**：`guided-sop`（动态 Skill `/wf-*`）、`host-pipeline`（零 LLM `wf-oem-moq-stress` 40%/70%/100%/130%）与 `schedule-template`（仅模板，须老板确认）。
6. **永久门禁护栏**：`checks/verify.ts` `checkArchetypes()` + manifest 通配符硬拦 + `checks/gate-negative.ts` 3 条负控变异 + `probes/harness-smoke.ts` 隔离/热改实测。

### 明确排除

- Phase 2：`ctx.provide('dealsArchetypes', ...)`、Layer 2 伴生 Bundle 与 `/deal` 弹窗。
- Phase 3：`dsh-workflow-ptc` 与只读 `deals_audit_workflow`（需单独授权修改 `presets/deals.patch.yml`）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 通过：`checks/verify.ts` `checkArchetypes()` 校验 `MAP.md`/`registry.json`/`stages.json`/`_shared/schemas/`、7 目录、`SKILL.md <= 6144`、`workflows` 引用完整性与 `examples/*.json` `evaluateDealWithBlueprint()` 零漂移回归；同步 `DATA-CONTRACT.md`、`ARCHITECTURE.md`、`OPERATIONS.md`、`CONTRACT-TEST-MAP.md` 与 SHA-256 指纹 |
| 状态 | 通过：Layer 1 坏 JSON/越权文件/非布尔 `enabled`/越界阈值 fail-closed 记 `rulesWarnings`；`deals-archetypes` 仅注册 Layer 0 名称并经 mtime/ino + 安全 `fs.watch` + `control.invalidate()` 热刷新；`composite`/`general-fallback` `待核实` 与 `trade-epc`/`recurring-saas` 硬不变式防 verdict 洗白；`ArchetypeHubView` 保留字符串草稿态防负号/清空失灵 |
| 边界 | 通过：5 MiB 上限与 `ALLOWED_OVERRIDE_FILES`/`SLUG_TO_ARCHETYPE_ID` 在 loader 与 `ledger-signature.ts` 共享；中间及根内符号链接一致拒收；O(n) `sanitizeShortLabel` 50k `<` 耗时 `< 50ms`；`renderArchetypes` 使用 `formatCentsBig`/`formatBpsBig` 扛住 `> MAX_SAFE_INTEGER`；`runMoqStressSweep` 守卫 `1..100_000_000`；`package.json` `files` 禁非 `locale/*.json` 通配符与软链 |
| 多出口 | 通过：`deals_analyze_deal`（含 `composite.subPackages[]` 注入）、`deals_archetypes`（含 `isBlueprintCustomized`）、Host `/deals-butler/snapshot` 投影、`deals-config-hub` Tab 3 与动态 Skill 共用同一合并蓝图与 `computeLedgerSignature()`；`costAdjusters` 同步回填嵌套子汇总与顶层 `netProfitCents` |
| 信任边界 | 通过：硬约束 9（`定制叠加/` 严拒 `.md`/`.js`/`.ts`/软链、去尖括号净化）；`ArchetypeSkillProvider` 强制 `resourceBase: opaque` 且 `probe:harness` 实测零漏入 `standard`；`deals_archetypes` 无写动词并入 `PRESET_BUILTIN_ALLOWLIST`；`presets/deals.patch.yml` 零改动；老板层 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文全绿；`schedule-template` 零自动调度 |
| 漂移 | 通过：7 份基准单 `evaluateDealWithBlueprint()` 与 `evaluateDealEconomics()` 0 分差；`verify.ts` + `gate-negative.ts` 拦截 `registry.json` 缺失、`archetypes/*` 通配符与样例净利漂移；`/` 命令名仅归 Layer 0；`probe:dsh-contract` 验证全部 7 工具通过真 DSH schema 与 `snapshotJsonValue()` |

## 验收标准

1. **文件系统知识地图与零分差引擎回归** — pass
2. **Layer 1 纯数据安全与指纹联动** — pass
3. **Tools、动态 Skill 与双通道防撞沙箱** — pass
4. **Host 只读投影、双视角 UI 与轻工作流挂点** — pass
5. **全仓门禁与探针闭环** — pass

## 落地记录

**开工与完成：** 2026-12-23（用户明确授权完整高质量推进 Phase 1 落地；全程零改 `presets/deals.patch.yml`，未碰 `~/.dsh` 或任何已有/共享 DSH profile，未执行 `git commit`/`push`）。

- **变更范围**：`packages/dsh-deals-butler/package.json`、`packages/dsh-deals-butler/archetypes/**`、`src/engine/{declarative-eval,blueprint-loader,ledger-signature,guard-policy,home}.ts`、`src/tools/{analyze-schema,archetype-skill-provider,tooling,render}.ts`、`src/client/{archetype-hub-view,customization-view,locales,styles,index}.ts`、`presets/deals/skills/deals-quote-negotiation/SKILL.md`、`checks/{verify,gate-negative}.ts`、`probes/{harness-preset-probe/index,harness-smoke,dsh-contract-smoke}.ts`、`tests/{engine/archetype-blueprints.contract,tools/archetype-tools-and-skills.tooling,tools/tooling,tools/tool-contract.contract,probes/cleanup-evidence-survival.unit,host/archetype-snapshot.host,client/archetype-config-hub.client}.test.ts`、`docs/{design/DATA-CONTRACT,design/ARCHITECTURE,operations/OPERATIONS,verification/CONTRACT-TEST-MAP,verification/VERIFICATION,verification/current-verification,product/ROADMAP}.md`、`packages/dsh-deals-butler/{README,src/tools/AGENTS}.md` 与 `notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md`。
- **红 → 绿 TDD 证据**：
  - Wave 1 红：`node --test tests/engine/archetype-blueprints.contract.test.ts` → exit 1（`ERR_MODULE_NOT_FOUND` for `declarative-eval.ts`）；绿：同命令 + `deal-economics.contract.test.ts` → 24/24 pass，修复 4 处 `no-nullable-money-coercion` 后 `node checks/code-invariants.ts` exit 0。
  - Wave 2 红：`node --test tests/tools/archetype-tools-and-skills.tooling.test.ts` → exit 1（`ERR_MODULE_NOT_FOUND` for `archetype-skill-provider.ts`）；Step 0 补测 `composite.subPackages` 与自定义条款中文渲染 → exit 1（`med.dealerAuth` 未转中文）；绿：34/34 + 15/15 pass。
  - Wave 3 红：`node --test tests/host/archetype-snapshot.host.test.ts tests/client/archetype-config-hub.client.test.ts` → exit 1（4/4 fail）；绿：19/19 pass，修复 2 处 `no-nullable-money-coercion` 与 1 处 `no-new-explicit-any` 后 `code-invariants: ok (any=1123)`。
  - Audit 修复红：追加 P1-1..P1-6 + P2-7 回归测试 → exit 1（3 fail：`sanitizeShortLabel` 2256ms ReDoS、中间符号链接泄漏文件名、`formatCents` 抛 `金额必须是安全整数分`）；绿：修复全量 P1/P2 后 targeted 19/19 pass、`code-invariants: ok (any=1123)`。
审查：通过 — 独立只读子代理 `Adversarial Phase 1 Auditor` 检出 0 P0 / 6 P1 / 3 组 P2，全部先红后绿修复并复跑门禁与实机探针通过。
- **未验证边界**：真实远端 LLM 多轮会话调用 `deals_archetypes` 与动态 Skill 行为；真人浏览器最终视觉手感/暗黑跨屏人工签收；真实企业经营数据；Phase 2（`ctx.dealsArchetypes` / Layer 2 伴生 Bundle）与 Phase 3（`dsh-workflow-ptc` / `deals_audit_workflow`）。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/archetypes/",
    "packages/dsh-deals-butler/package.json",
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/tools/analyze-schema.ts",
    "packages/dsh-deals-butler/src/tools/archetype-skill-provider.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md",
    "checks/verify.ts",
    "checks/gate-negative.ts",
    "probes/harness-preset-probe/index.ts",
    "probes/harness-smoke.ts",
    "probes/dsh-contract-smoke.ts",
    "tests/engine/archetype-blueprints.contract.test.ts",
    "tests/tools/archetype-tools-and-skills.tooling.test.ts",
    "tests/host/archetype-snapshot.host.test.ts",
    "tests/client/archetype-config-hub.client.test.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/design/ARCHITECTURE.md",
    "docs/operations/OPERATIONS.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md"
  ],
  "criteria": [
    { "criterion": "文件系统知识地图与零分差引擎回归", "result": "pass", "evidence": "tests/engine/archetype-blueprints.contract.test.ts + checks/verify.ts checkArchetypes() + pnpm probe:dist" },
    { "criterion": "Layer 1 纯数据安全与指纹联动", "result": "pass", "evidence": "tests/engine/archetype-blueprints.contract.test.ts (含 P1-2/P1-5/P1-6 回归) + checks/code-invariants.ts" },
    { "criterion": "Tools、动态 Skill 与双通道防撞沙箱", "result": "pass", "evidence": "tests/tools/archetype-tools-and-skills.tooling.test.ts + pnpm probe:dsh-contract + pnpm probe:harness" },
    { "criterion": "Host 只读投影、双视角 UI 与轻工作流挂点", "result": "pass", "evidence": "tests/host/archetype-snapshot.host.test.ts + tests/client/archetype-config-hub.client.test.ts + pnpm probe:page + pnpm probe:v2" },
    { "criterion": "全仓门禁与探针闭环", "result": "pass", "evidence": "pnpm check:full exit 0 + 独立只读对抗审计 0 P0 / 6 P1 / 3 组 P2 全修" }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 }
  ],
  "unverified": [
    "真实远端 LLM 多轮会话调用 deals_archetypes 与动态 Skill 的端到端模型行为",
    "真人浏览器视觉设计与暗黑/跨屏可用性人工签收",
    "真实企业经营数据与 Layer 1 定制文件样本",
    "Phase 2 (ctx.dealsArchetypes / Layer 2 伴生 Bundle) 与 Phase 3 (dsh-workflow-ptc / deals_audit_workflow)"
  ]
}
```

## 反例走查

- **日期 / 执行者**：2026-12-23 / 独立只读子代理 `Adversarial Phase 1 Auditor`（conversation `3334a7e7-4c86-45c0-9408-c5875a3d549e`）。
- **试过的输入 / 状态 / 命令**：只读核查 `git status`、`git diff` 与全部新增文件，并复现运行：`composite` 含关键未知 + `costAdjuster`、`trade-epc` 越 `peakCashCapCents` + 停用全部 4 条款、`recurring-saas` 显式 `floorMarginBps: 9000`、`sanitizeShortLabel('<'.repeat(50000))`、`orderQty: 1_000_000 / unitPriceCents: 10_000_000_000_000` 压测渲染、`规则.json` + Layer 1 `01-fixed-delivery` 并存、中间与根内 `定制叠加` 符号链接、2.1 MiB 合法覆盖与 64 个诱饵 `aaa*.override.json`、`fixed-delivery` 自定义 `warrantyYears > 2`、`enabled: "false"`、`orderQty: 0 / 100_000_000`。
- **结果**：检出 **0 P0 / 6 P1 / 3 组 P2**；`presets/deals.patch.yml` 零改动、`resourceBase: opaque` 与 `deals_archetypes` 允许表基线均通过。
- **发现与处置**：P1-1（防 verdict 洗白）、P1-2（O(n) `sanitizeShortLabel` 消 ReDoS）、P1-3（`renderArchetypes` 切 `formatCentsBig`/`formatBpsBig`）、P1-4（`规则.json` 不再遮蔽 Layer 1 `01-fixed-delivery`）、P1-5（统一 `hasSymlinkSegmentSync`/`resolveSafeOverlayDirSync`）、P1-6（`ledger-signature.ts` 共用 `MAX_OVERRIDE_BYTES`/白名单/`SLUG_TO_ARCHETYPE_ID`）、P2-7（嵌套子汇总同步/`fixed-delivery` 指标/`enabled` 严格布尔/MOQ 边界）、P2-8（`--dsw-alias-bg-layer-1`、语义 token、`Badge` `warn`/`brand`、字符串草稿态、精确金额与停用标签）、P2-9（`verify.ts` 6 KiB 上限 + 工作流引用 + `evaluateDealWithBlueprint`、`floorNetMarginBps=875` 探针断言）——全部先红后绿修复。
- **未覆盖**：只读子代理无法修改磁盘或运行完整写入型探针，实机重跑与 `pnpm check:full` 由主执行流程完成；真实 LLM 多轮会话与人工浏览器视觉走查未覆盖。

## 关闭条件

- 已获用户确认开工并满足 `## 验收标准` 全部 5 条；
- 已补齐红/绿证据、`json issue-evidence`（无 `fail`/`blocked`）、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 已交付并链接持久载体 [Agent Note](../../../notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md)；
- 已同步更新 `docs/product/ROADMAP.md`（`待落地` 回 `0`）并 `git mv` 归档至 `_backlog/_archived/settled_issues/`。
