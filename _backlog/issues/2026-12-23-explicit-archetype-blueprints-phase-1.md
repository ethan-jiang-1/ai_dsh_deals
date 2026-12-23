---
status: 待落地
opened: 2026-12-23
---

# 6 类生意显性化 Phase 1：文件系统知识地图、闭集定制内核、动态 Skill 与配置工作台

> 立卡：2026-12-23 ｜ 状态：待落地 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：implemented — `notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md`（交付并与归档同变更落盘）

**问题与期望结果：** V6.1 已落地 6 类正交商业基底（7 个 `archetypeId`）的纯 BigInt 引擎，但算账默认值、公司红线、条款触发条件、行业心法与工作流挂点仍散落硬编码在 `tooling.ts`、`rules-core.ts`、`analyze-schema.ts`、`deal-economics-core.ts`、`render.ts`、`locales.ts` 与单篇 38 行 Skill 中，无法按公司零改源码定制，也无处挂载 workflow。期望把 6+1 类生意升格为**文件系统里一等显性的声明式目录 `archetypes/`**（`MAP.md` + 7 个自完备单型目录 + `_shared/`，JSON + Markdown 零外部依赖），建立严格隔离的纯数据叠加层 `定制叠加/archetypes/<slug>/*.override.json`（兼容 `规则.json`）、防撞沙箱的动态 Skill 与轻工作流挂点，并升级全幅配置中心显性呈现与双视角导出，全程**零改 `presets/deals.patch.yml`**。

**当前情况：** 已完成一手源码埋点审计、DSH `0.3.0-rc.4` 原生底座盘点、三棵同构目录树设计、**7 大实码落地暗坑闭环拆弹**（其中 6 条覆盖 Phase 1）及离线可交互 HTML 原型验证（CDP E2E 全绿，含 3×7 公司-单型矩阵、4 物理根目录树浏览器与 7 张参考截图），见 [研究题名页](../research/explicit-archetype-customization-and-workflows/README.md) 与 [离线原型](../research/explicit-archetype-customization-and-workflows/prototype/explicit-archetypes-ax.html)。

**未决问题（开工前须用户明确拍板的 4 项公共行为范围）：**
1. **新增只读工具 `deals_archetypes`**：避开 `WRITE_VERB_LIST` 中的 `run`，加入 `PRESET_BUILTIN_ALLOWLIST`（不改 `presets/deals.patch.yml`）。
2. **`deals_analyze_deal` 后 5 类载荷阈值改可选覆盖**：省略时从合并后的蓝图自动注入并在 `rulesSource` 回显来源，消除模型临场猜底线。
3. **随包目录与工作区纯数据叠加约定**：新增随包 `packages/dsh-deals-butler/archetypes/`（`package.json` `files` 加纯目录 `"archetypes"`）与可选工作区 `<dataDir>/定制叠加/archetypes/<slug>/*.override.json`（严守硬约束 9，硬拒 `.md`/`.js`/`.ts`/符号链接逃逸，兼容旧版 `规则.json`）。
4. **全幅配置中心 `deals-config-hub` Tab 3 升级**：升级为「生意模型与口径」（老板层 100% 业务语言零黑话，目录与 `*.override.json` 导出放实施顾问抽屉）。

**下一步：** 本卡已票齐（`待落地` 不是实施授权）；获用户明确确认上述 4 项公共行为范围并批准开工后，按 `archetypes/ → engine → tools/skills → host → client → docs/gates/probes` 顺序先红后绿落地，零改 `presets/deals.patch.yml`。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [数字由代码计算](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：全部金额/比例严格整数分/基点 BigInt，闭集 `costAdjusters` 禁 `eval`/浮点/自由公式。
  - [V0.1 只读边界](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：不写回 CRM/财务/邮箱；`schedule-template` 仅展示模板，未经老板明确要求绝不调用 `schedule_create`。
  - [V6.1 自适应单型经济引擎与画布](../../notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md)：默认目录合并结果与现行 `deal-economics-core.ts` 必须 0 分差回归，所有定制计算强过 `finalizeDealEvaluation()` 4/4 会计守恒。
  - [V6.1 全幅配置中心](../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md)：复用 `deals-config-hub` 全幅主面板，不新增左侧主导航、不撑大 530px 设置弹窗。
  - [连接器接入、混合账本与双视角配置舱](../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md)：老板视角严格过 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文门禁。
  - [防逃逸 4.0](../../notes/implemented/process/2026-12-23-stop-recurring-bugs-v4.md)：门禁基于真实 Schema/AST 校验，严禁影子契约。
  - 授权正本：[AGENTS.md 操作权限矩阵](../../AGENTS.md#操作权限矩阵)——本卡 Phase 1 不触碰 `presets/deals.patch.yml`、不写入已有/共享/全局 DSH profile、不自动 `git commit`/`push`。
- **研究依据与原型载体：**
  - [explicit-archetype-customization-and-workflows 题名页](../research/explicit-archetype-customization-and-workflows/README.md)
  - [主研究文档（含 §3.2 三棵同构目录树与 §6.1 七大暗坑闭环拆弹表）](../research/explicit-archetype-customization-and-workflows/2026-12-23-explicit-archetype-customization-and-workflows.md)
  - [离线可交互 HTML 原型](../research/explicit-archetype-customization-and-workflows/prototype/explicit-archetypes-ax.html) · [原型说明与 7 张截图索引](../research/explicit-archetype-customization-and-workflows/prototype/README.md)

## 方案与取舍

### 纳入 Phase 1（6 块，零改 `presets/deals.patch.yml`）

1. **随包声明式目录 `packages/dsh-deals-butler/archetypes/`（Layer 0）：**
   - 顶层：`MAP.md`（Fresh Agent 2 跳知识地图入口）、`registry.json`（有序清单/路由优先级/Schema 版本）、`stages.json`（S1–S5 标准挂点）；
   - `_shared/`：`schemas/{blueprint,override,workflow}.schema.json` + 跨单型共享工作流 `workflows/{post-boss-negotiation-brief,general-clarify-gate}/{workflow.json,SKILL.md}`；
   - 7 个同构自完备单型目录：`01-fixed-delivery/`、`02-trade-epc/`、`03-recurring-saas/`、`04-time-material/`、`05-milestone-mfg/`、`06a-composite/`、`06b-general-fallback/`，每目录含 `blueprint.json`、`economics.json`、`experience.json`、`workflows.json`、`SKILL.md`（≤ 6 KiB）、`examples/<DEAL-ID>.json`（文档兼回归门禁）及单型专属 `workflows/<wf-id>/`；
   - `package.json` `files` 直接加入纯目录名 `"archetypes"`（零 `*` 通配符、零符号链接；若设 `archetypes/AGENTS.md` 则按精确路径 `"!archetypes/AGENTS.md"` 排除，对齐 `tools/build-dist.ts` 与 `checks/verify.ts`）。
2. **薄执行核 `src/engine/blueprint-loader.ts` + `src/engine/declarative-eval.ts`：**
   - 仅用 Node 内置与 `JSON.parse()`（零外部 npm 依赖），按 `Layer 0 → Layer 1` 加载合并；
   - Layer 1 `<dataDir>/定制叠加/archetypes/<slug>/*.override.json` 执行严格 fail-closed 纯数据白名单：硬拒绝 `.md`/`.js`/`.mjs`/`.cjs`/`.ts`、非普通文件与符号链接逃逸，去尖括号净化短文本，向后兼容读取旧版 `<dataDir>/规则.json` 4 节结构；
   - `computeLedgerSignature()` 纳入 `<dataDir>/定制叠加/archetypes/*/*.override.json`；
   - 闭集 `costAdjusters` 与 `clauseRules[]` 谓词求值零 `eval`、零浮点，所有定制结果强过 `finalizeDealEvaluation()` 4/4 会计守恒。
3. **Tools 与动态 Skill（双通道防撞沙箱 + 零污染隔离）：**
   - `analyze-schema.ts` 后 5 类阈值改为可选覆盖并透出 `rulesSource`；
   - 新增只读工具 `deals_archetypes`（避开写动词 `run`，同步写入 `PRESET_BUILTIN_ALLOWLIST`）；
   - `deals-tools` 保持 `inject = ['tools', 'workingDirectory']`，以防御性可选接入 `ctx.inject?.(['skills'], ...)` 注册 `ArchetypeSkillProvider`（实码确认 `dsh-skill` `ScopedLayers` 天然隔离在 `deals` 私有层，且兼容零 Cordis 单测）；
   - **双通道防撞**：运行期老板会话强制 `resourceBase: { kind: 'opaque', description: '...' }` 内联精简 `<skill_content>`（≤ 6 KiB），完整样例/参数走 `deals_archetypes`，绝不返回工作区外 `kind: 'directory'`；工程/定制会话直接面对磁盘 `archetypes/` 目录树 2 跳操作；
   - **`/` 补全缓存分工**：`/` 命令名注册权仅归 Layer 0，Layer 1 只改数据/启停已有 ID，配 mtime/ino 热重载 + `control.invalidate()` 让模型侧下一轮即刻刷新。
4. **Host 投影与双视角显性 UI：**
   - Host 合并 `archetypes/` 后经 `/deals-butler/snapshot`（或 `/deals-butler/archetypes`）下发只读 JSON 投影（前端零拷贝、零磁盘直读）；
   - 升级 `deals-config-hub` Tab 3 为「生意模型与口径」：老板层 100% 业务语言（过 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文）；目录结构与 `*.override.json` 增量导出放在实施顾问抽屉。
5. **轻工作流挂点：**
   - 落地 `guided-sop`（动态 Skill `/wf-*`）、`host-pipeline`（零 LLM 确定性宿主管线）与 `schedule-template`（仅展示模板，老板明确要求前绝不调用 `schedule_create`）。
6. **永久门禁护栏：**
   - `checks/verify.ts` 扩展校验 `archetypes/` JSON Schema、`MAP.md` 索引完整性、`SKILL.md <= 8192` 字节与 `examples/*.json` 零漂移回归；
   - `gate:negative` / 单测断言 `isWriteVerbToolName('deals_archetypes') === false` 且 `ArchetypeSkillProvider.get()` 绝不返回工作区外 `resourceBase.kind === 'directory'`。

### 明确排除（后续独立立卡，避免范围膨胀）

- **Phase 2（暂不纳入本卡）**：Host 根 `ctx.provide('dealsArchetypes', ...)` 跨包扩展服务、Layer 2 同构伴生 Bundle 生态（`@company/dsh-deals-*`）与 `/deal` 命令弹窗。
- **Phase 3（暂不纳入本卡）**：`dsh-workflow-ptc` 多代理并行固定脚本与只读幂等 `deals_audit_workflow`（需单独授权修改 `presets/deals.patch.yml`）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 待落地验证：随包 `archetypes/` JSON Schema、`_shared/schemas/`、`examples/*.json` 零漂移回归与 `DATA-CONTRACT.md` / `ARCHITECTURE.md` / `CONTRACT-TEST-MAP.md` 同步 |
| 状态 | 待落地验证：Layer 1 缺失/坏 JSON/越权 `.md`/`.js` 时的 fail-closed 回退与 `rulesWarnings`；mtime/ino 热重载 + `control.invalidate()` 刷新；老板/实施顾问双视角切换 |
| 边界 | 待落地验证：超 5 MiB、符号链接逃逸、非普通文件、负数/除零/超 `MAX_SAFE_INTEGER` `costAdjusters`、`SKILL.md <= 8192` 字节与 `package.json` `files` 零通配符/零软链（`build-dist.ts`） |
| 多出口 | 待落地验证：工具 `deals_analyze_deal` / `deals_archetypes`、Host `/deals-butler/snapshot` 投影、配置中心 Tab 3 与动态 Skill 共用同一合并蓝图及 `computeLedgerSignature()` |
| 信任边界 | 待落地验证：硬约束 9（`定制叠加/` 严拒 `.md`/`.js`/`.ts`、短文本去尖括号净化）；运行期禁工作区外 `directory` `resourceBase`；`deals_archetypes` 不含写动词并入白名单；零 `presets/deals.patch.yml` 改动；老板层 21 词零黑话与 EN 零中文 |
| 漂移 | 待落地验证：默认目录结果与现行 `deal-economics-core.ts` 0 分差；`examples/*.json` 由 `verify.ts`/单测锁定；`/` 命令名仅在 Layer 0 注册，杜绝浏览器菜单幽灵项 |

## 验收标准

1. **文件系统知识地图与零分差引擎回归**：`packages/dsh-deals-butler/archetypes/` 完整落地（`MAP.md`、`registry.json`、`stages.json`、`_shared/`、7 个自完备单型目录及 `examples/*.json`）；`package.json` `files` 含纯目录 `"archetypes"`（零 `*`、零软链）；`blueprint-loader.ts` + `declarative-eval.ts` 零外部依赖，默认加载结果与现行 `deal-economics-core.ts` 对全部 7 类基准单 **0 分差**；两家合成公司仅改 `*.override.json` 即产出不同净利与条款，且全部结果通过 `finalizeDealEvaluation()` 4/4 会计守恒。
2. **Layer 1 纯数据安全与指纹联动**：`<dataDir>/定制叠加/archetypes/<slug>/*.override.json` 严格 fail-closed，放入 `.md`/`.js`/`.ts`/符号链接逃逸/坏字段时硬拒绝并记 `rulesWarnings`；向后兼容旧版 `<dataDir>/规则.json`；`computeLedgerSignature()` 随任一 `*.override.json` 变更而确定性改变。
3. **Tools、动态 Skill 与双通道防撞沙箱**：`deals_analyze_deal` 后 5 类阈值支持可选覆盖并回显 `rulesSource`；新增只读 `deals_archetypes` 登记入 `PRESET_BUILTIN_ALLOWLIST` 且 `isWriteVerbToolName('deals_archetypes') === false`；`deals-tools` 保持原 `inject` 并兼容无 Cordis 最小 mock 单测；`ArchetypeSkillProvider.get()` 绝不返回工作区外 `resourceBase.kind === 'directory'`（统一 `opaque` 内联 ≤ 6 KiB）；`pnpm probe:harness` 实测动态 Skill 仅落 `deals` 私有层（不漏 `standard`/`chat`）且 Layer 1 热改后模型侧即刻刷新。
4. **Host 只读投影、双视角 UI 与轻工作流挂点**：Host 经 `/deals-butler/snapshot`（或 `/deals-butler/archetypes`）下发合并只读投影；`deals-config-hub` Tab 3 升级呈现 6+1 生意卡、算式/阈值/加减项、条款/澄清卡、S1–S5 轻工作流挂点（`guided-sop` / `host-pipeline` / `schedule-template`）及顾问抽屉增量 `*.override.json` 导出；老板视角通过 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文门禁，`schedule-template` 绝不自动调用 `schedule_create`。
5. **全仓门禁与探针闭环**：`pnpm check`、`pnpm build:dist`、`pnpm probe:harness`、`pnpm probe:page` 全绿；同步 `docs/design/DATA-CONTRACT.md`、`docs/design/ARCHITECTURE.md`、`docs/verification/CONTRACT-TEST-MAP.md` 与对应 Agent Note；经独立非实现者完成反例走查与审查。

## 落地记录

尚未开工（等待用户确认顶部 4 项 Phase 1 公共行为范围并批准启动）。

- **计划范围**：Phase 1（上述 6 块），零改 `presets/deals.patch.yml`，不碰 `~/.dsh` 或任何已有/共享 DSH profile，不自动 `git commit`/`push`。
- **预期触及面**：`packages/dsh-deals-butler/{package.json,archetypes/**,src/engine/{blueprint-loader,declarative-eval,deal-economics-core,rules-core,ledger-signature,guard-policy}.ts,src/tools/{analyze-schema,tooling,index,render,archetype-skill-provider}.ts,src/host/index.ts,src/client/{config-hub-view,customization-view,locales,styles,index}.ts}`、`checks/{verify,gate-negative}.ts`、`tests/**`、`probes/**`、`docs/**` 与归档同变更落盘的 `notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md`。
- **执行纪律**：严格按先红后绿（TDD/BDD）落地，收口前补齐 `json issue-evidence`、红/绿证据与 `审查：` 行。

## 反例走查

（待开工实现完成后由独立非实现者填写：日期/执行者、试过的输入/状态/命令、结果、发现、未覆盖。）

## 关闭条件

- 获用户确认开工并满足 `## 验收标准` 全部 5 条；
- 补齐红/绿证据、`json issue-evidence`（无 `fail`/`blocked`）、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`（或按规写明跳过理由）；
- 交付并链接持久载体 `notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md`（与归档同变更）；
- 同步更新 `docs/product/ROADMAP.md` 的 `待落地` 计数并 `git mv` 归档至 `_backlog/_archived/settled_issues/`。
