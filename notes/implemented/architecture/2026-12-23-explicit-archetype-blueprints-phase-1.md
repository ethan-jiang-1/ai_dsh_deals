# Agent Note: 6 类生意显性化 Phase 1（文件系统知识地图、闭集纯数据叠加与双通道防撞 Dynamic Skill）

Status: implemented

## Problem

V6.1 已落地 6 类正交商业基底（7 个 `archetypeId`）的纯 BigInt 经济核（[V6.1 自适应单型经济引擎与画布](2026-12-21-v6-adaptive-deal-economics-and-canvas.md)），但默认阈值、条款规则、澄清提示、算账步骤与工作流挂点仍分散硬编码在 `tooling.ts`、`rules-core.ts`、`analyze-schema.ts`、`render.ts`、`locales.ts` 与单篇 Skill 中。若要针对不同公司定制这 6 类生意的流程、口径与附加费用，必须改动源码；而直接把用户可写的 Markdown/JS 挂进系统 prompt 或让运行期 skill 返回包目录路径，又会撞破本仓的硬约束 9（工作区说明不是角色指令）与 `deals-tools` 工作区读沙箱。此外，Phase 1 授权明确要求零改 `packages/dsh-deals-butler/presets/deals.patch.yml`。

## Decision

把 6+1 类商业形态从隐性代码分支升格为**随包声明式目录树 `packages/dsh-deals-butler/archetypes/`**，并让 `src/engine/` 退化为薄执行核，全程零改 `presets/deals.patch.yml`：

1. **三层中的前两层（Layer 0 + Layer 1，零外部依赖）：**
   - **Layer 0（随包可信默认）：** `packages/dsh-deals-butler/archetypes/` 包含 `MAP.md`、`registry.json`、`stages.json`、`_shared/schemas/{blueprint,override,workflow}.schema.json`、`_shared/workflows/` 与 `01-fixed-delivery/` .. `06b-general-fallback/` 共 7 个同构自完备单型目录（各自包含 `blueprint.json`、`economics.json`、`experience.json`、`workflows.json`、`SKILL.md` ≤ 6 KiB 与零漂移回归样例 `examples/<DEAL-ID>.json`）。`package.json` `files` 使用纯目录 `"archetypes"`（除既有 `locale/*.json` 外禁止 `*` 通配符与符号链接，对齐 `tools/build/build-dist.ts` 与 `checks/verify.ts`）。
   - **Layer 1（工作区纯数据叠加，fail-closed）：** `<dataDir>/定制叠加/archetypes/<slug>/{economics,experience,workflows}.override.json`（严格沿用 `Layer 0 → 规则.json → Layer 1 → 调用方显式参数` 优先级）。按硬约束 9 硬拒 `.md`/`.js`/`.mjs`/`.cjs`/`.ts`、非普通文件、超过 5 MiB 与任何中间/叶节点符号链接（与 `computeLedgerSignature()` 共用 `hasSymlinkSegmentSync`/`resolveSafeOverlayDirSync`、`MAX_OVERRIDE_BYTES` 与 `ALLOWED_OVERRIDE_FILES`）；短文本经 O(n) 线性扫描器去除 `<...>`、孤立 `<`/`>` 与控制字符，防闭合 `<skill_content>` 且防 ReDoS。
2. **闭集 BigInt 定制内核与不变式守门：** `src/engine/declarative-eval.ts` 仅允许闭集 `costAdjusters` 与 `clauseRules[]` 谓词（零 `eval`、零浮点）；无定制叠加时与 `evaluateDealEconomics()` 保持 0 分差；启用加减项或停用条款时强制重验各单型硬不变式（`composite`/`general-fallback` 不得洗白 `待核实`，`trade-epc` 不得绕过 `peakCashCapCents`/未锁返点，`recurring-saas` 必须遵守调用方显式 `floorMarginBps`）并同步更新嵌套子汇总后强过 `finalizeDealEvaluation()` 4/4 会计守恒。
3. **只读工具 `deals_archetypes` 与可选阈值注入：** 新增只读工具 `deals_archetypes`（`list`/`get`/`stress`），刻意避开 `WRITE_VERB_LIST` 中的 `run`，登记入 `PRESET_BUILTIN_ALLOWLIST` 且 `isWriteVerbToolName('deals_archetypes') === false`；`stress` 返回精确 BigInt 字符串并在渲染层走 `formatCentsBig`/`formatBpsBig` 防止超 `MAX_SAFE_INTEGER` 崩溃。`deals_analyze_deal` 后 5 类与 `composite`（含 `subPackages[]`）阈值改可选覆盖并回显 `rulesSource`。
4. **双通道防撞 Dynamic Skill 与零污染隔离：** `deals-tools` 保持 `inject = ['tools', 'workingDirectory']`，经防御性 `ctx.inject?.(['skills'], ...)` 在 `deals` 私有 `ScopedLayers` 层注册 `ArchetypeSkillProvider`（`provider: 'deals-archetypes'`、`source: 'bundled'`、`invocation: { modelInvocable: false, userInvocable: true }`，不污染 `custom` 4 个静态 skill 亦不漏入 `standard`）。运行期强制 `resourceBase: { kind: 'opaque', description: '...' }` 内联 ≤ 6 KiB，绝不暴露工作区外 `kind: 'directory'`；`/` 命令名仅取自 Layer 0，Layer 1 只改数据并经 mtime/ino 戳与安全 `fs.watch` + `control.invalidate()` 刷新。
5. **Host 只读投影与双视角配置台：** Host 经 `/deals-butler/snapshot` 下发剔除 `skillMarkdown` 的 `archetypes` 只读投影；独立壳 `deals-config-hub` Tab 3 升级为「生意模型与口径」，默认老板视图过 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文门禁（`schedule-template` 仅模板须老板确认），目录映射与增量 `*.override.json` 导出收进默认折叠的实施顾问抽屉，既有 `规则.json` 三字段预览与按钮原样保留。

## Alternatives considered

**继续把蓝图规则保留在 TypeScript 模块里，只增加配置表单。** 这样实施顾问和 fresh agent 仍必须翻阅 6 个以上 `.ts` 文件才能理解某类生意的算账逻辑、必谈条款和工作流挂点，且无法直接挂载或评审公司级纯数据叠加文件；拒绝，改为文件系统一等显性目录。

**允许公司在工作区 `定制叠加/` 里放 `.override.md` 或 `.js` 插件脚本。** 违反本仓硬约束 9（工作区说明不是角色指令）与零不可信代码执行边界，且直接引入 `<skill_content>` 注入与任意代码风险；拒绝。自定义指令/插件生态留给后续需独立签名的 Phase 2 同构伴生 Bundle（`ctx.dealsArchetypes`）与 Phase 3（需授权改 `presets/deals.patch.yml` 的 `dsh-workflow-ptc` + `deals_audit_workflow`）。

**运行期动态 Skill 返回 `resourceBase: { kind: 'directory', path: '<bundle>/archetypes/<slug>' }`。** DSH `dsh-skill` 会渲染 `Base directory for this skill: ...`，诱导模型调通用 `read` 越出当前会话工作区而被 `deals-tools` 读沙箱拒绝；拒绝，改用 `opaque` 内联 + `deals_archetypes` 只读工具的双通道方案。

## Consequences

- 公司级阈值、闭集成本加减项、条款守门与轻流程挂点可在零改源码、零改 `presets/deals.patch.yml` 的前提下以纯数据文件定制，并同步反映在 `deals_analyze_deal`、`deals_archetypes`、动态 Skill、`/deals-butler/snapshot`、`deals-config-hub` Tab 3 与 `computeLedgerSignature()` 中。
- `checks/verify.ts`（`checkArchetypes()` + manifest 通配符硬拦 + 6 KiB `SKILL.md` 上限 + `evaluateDealWithBlueprint` 零漂移样例回归）与 `checks/gate-negative.ts` 永久守住蓝图目录完整性。
- 实机 `pnpm probe:harness` 确认 `deals-archetypes` 仅落 `deals` 私有层、零漏入 `standard`、且 `economics.override.json` 热改实时生效。
- 跨包扩展服务 `ctx.dealsArchetypes`（Phase 2）、`dsh-workflow-ptc` 多代理固定脚本 `deals_audit_workflow`（Phase 3）、真实模型多轮调用观察、真人浏览器视觉签收与真实企业数据仍列为后续/未验证边界。
- 后续独立复查发现的多出口叠加裂口、假警戒线与外层状态机洗白缺陷，已由 [单一内核蓝图叠加与全出口同口径收口](2026-12-24-single-owner-blueprint-overlay-across-exits.md) 收口。
