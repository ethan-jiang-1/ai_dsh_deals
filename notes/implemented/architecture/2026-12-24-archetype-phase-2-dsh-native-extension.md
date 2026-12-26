# Agent Note: 6+1 类生意显性化 Phase 2（DSH 原生扩展服务、`/deal` 命令弹窗与零 `zod` 确认卡）

Status: implemented

## Problem

Phase 1 与单一内核蓝图叠加收口已证明 6+1 类生意的声明式蓝图、Layer 1 纯数据 `*.override.json` 与全出口同口径算账可以确定性运转，但仍存在三处结构缺口：

1. **受信任代码扩展缺合法落点**：硬约束 9 禁止 Layer 1 出现 `.md`/`.js`/`.ts`，而 DSH `dsh-agent-preset-registry` 覆盖 `preset-deals` 会替换整行插件数组，管理员没有零侵入挂载公司 `SKILL.override.md`、自定义工作流或纯 BigInt 自定义算子的原生扩展口。
2. **零模型快速交互与确认闭环未吃满 DSH 原生能力**：老板与顾问只能依赖自由对话或进入配置中心查阅口径，回答下方也缺少受只读边界约束的点选确认卡（补依据清单 / 确认提醒模板）。
3. **显性化收益缺少可复现对比载体**：尚无离线/可重放的隐性基线 vs 显性 6+1 蓝图对照测量脚本与 5 分钟真人走查清单。

## Decision

在**零改 `packages/dsh-deals-butler/presets/deals.patch.yml`**、**零外部运行时 npm 依赖（零 `zod`）** 与 **硬约束 9 不可放松** 的前提下，采用四项 DSH `0.3.0-rc.4` 原生机制收口 Phase 2：

1. **Host 根服务 `ctx.provide('dealsArchetypes', registry)` + Layer 2 伴生 Bundle 模板**：
   - 在 `src/host/index.ts` 提供 `dealsArchetypes`（实现于 `src/engine/archetype-registry.ts`），支持管理员显式安装的 Layer 2 伴生 Bundle 注册镜像 `archetypes/`（`*.override.json` + 受信任 `SKILL.override.md`）、自定义工作流与可选纯 BigInt 算子。
   - **合并顺序**：`Layer 0 → 规则.json → Layer 1（仅纯数据 *.override.json）→ Layer 2`。Layer 1 仍硬拒 `.md`/`.js`/`.ts`/软链，且无法挂接未在可信 Layer 0 注册的工作流。
   - **统一守恒闸门**：注册期与运行期共用 `assertValidEvaluationResult()`（`src/engine/declarative-eval.ts`），强制校验枚举、非负 `peakCashOutCents`、有限 `primaryMetric`、合法 `clauses`/`breakdown` 与 `finalizeDealEvaluation()` 4/4 会计守恒 + `能接 ⇒ 无必谈条款`；注册失败拒载并记告警，运行期故障回退默认核并在 `deals_analyze_deal` 的 `rulesWarnings` 与渲染文本显式告警。
   - **内容摘要指纹**：`computeLedgerSignature()` 消费 `registry.getSignatureDigest()`（无活跃伴生包时为空串，与纯 Layer 0/1 字节一致），杜绝用单调递增 `version` 导致卸载后永久假漂移；Host 与 `presentation-meta.ts` 四处调用共享同一摘要。
   - 仓内提供独立零依赖模板 `packages/dsh-deals-companion-template/`（仅插 1 条 Host 行，严禁覆盖 `preset-deals`/`deals-butler`/`deals-tools`/`action-cards`）。
   - **2026-12-25 L1 重切：** 模板的 trade-epc kernel 只调用 Host `dealsArchetypes.evaluateBaseDeal()` 网关，不再复制一份算账代码；同一网关由 7 类唯一 `evaluateDealEconomics()` 内核提供。原因：BUG-255 的修法在 companion 副本里重演为 BUG-372，证明复制算式会持续漂移。
2. **`dsh-commands` + `dsh-client-ui-commands` 零 LLM `/deal` 分组弹窗**：
   - `deals-tools` 通过可选 `ctx.inject(['commands'], ...)` 注册仅对 `deals` 角色可见的 Host `/deal` 命令（不污染 `standard` 预设）。
   - 客户端经 `ctx.commandUi.decorate({ name: 'deal', ... })`（绝不用 `register()`，避免与 Host 命令名撞车）挂载 `popupSelect` 分组搜索弹窗，且仅在 `standalone` 壳与 `deals` 会话启用（`shared` profile 完全隐藏）。
   - `onSelect` 直接检查 DSH `TypertRemoteClient` 返回的 `RemoteResult`（失败抛错不静默吞掉），且**不主动调用 `commandUi.dismiss('deal')`**，保证 `PopupSelectController.settle()` 正确消费输入框里的 `/deal` token。
3. **`dsh-action-cards` + `dsh-client-ui-action-cards` 零 `zod` 点选确认卡**：
   - 复用 DSH 仅调用 `kind.details.safeParse()` 的鸭子类型契约，在零外部依赖模块 `src/engine/action-card-contract.ts` 实现严格校验（拒绝非普通对象、`__proto__`/`constructor`/`prototype`、未知字段、超 16 键、超 8 KiB、控制符与 Unicode BiDi 字符、非法 `rrule`）。
   - 两个动作 `ack_checklist` / `confirm_reminder` **均不设置 `writes: true`**，在只读老板会话中安全可用；绝不静默写业务文件或自动调用 `schedule_create`，且 `statusGuidance` 明确 `confirmed` 不构成无当轮请求时建日程的授权。卡片技能 `deals-review-action-card` 仅挂在 `deals-tools` 私有作用域（`provider: 'deals-action-cards'`，`resourceBase: opaque`），零漏 `standard`。
4. **模型行为评测（`behavior-eval`，原称 L4）显性化对照脚本与真人走查清单**：
   - 新增 opt-in `probes/behavior-eval-archetype-comparison.ts`（`pnpm probe:behavior-eval:compare`），必需条款 oracle 直接取自 `loadLayer0ExampleDeals` + `evaluateDealEconomics`，首轮命中仅认工具调用（不认正文关键词误判）；无真实凭据时诚实输出 `liveModelStatus: "unverified"`。
   - 新增 5 分钟真人走查清单 `docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md`（当前保持 `human-pending`）。

## Alternatives considered

- **通过伴生 Bundle 直接覆盖 `preset-deals`**：否决。`dsh-agent-preset-registry` 会整行替换 `config.plugins`，主插件升级时必然丢插件、破坏只读防线或造成权限漂移。
- **放宽 Layer 1 `定制叠加/` 允许 `.md`/`.js`/`.ts`**：否决。违反硬约束 9，将工作区数据面升格为不可信指令或代码执行面。
- **客户端用 `commandUi.register({ name: 'deal', ... })` 仅做纯前端命令**：否决。会与 Host 侧命令名冲突报错，且丢失 Host `/deal <arg>` 直接调用、命令目录与 `command/run`/`command/done` 日志。
- **引入 `zod` 校验 `ActionCardKind.details`**：否决。违反硬约束 4（零外部运行时 npm 依赖），且实读 DSH `0.3.0-rc.4` `dsh-action-cards/src/index.ts:222` 确认仅需鸭子类型 `safeParse()`。
- **用单调递增 `registry.version` 参与 `ledgerSignature`**：否决。独立对抗审计证实卸载伴生包后 `version` 不回零，导致 Host 与工具签名字节永久失配并误报假漂移。

## Consequences

- 伴生扩展、`/deal` 弹窗与只读确认卡全部建立在 DSH `0.3.0-rc.4` 原生边界上，`presets/deals.patch.yml` 保持零改动；`pnpm verify` 与 `pnpm gate:negative` 永久守卫零 `zod`、浏览器安全模块零 `node:`、伴生模板零覆盖核心行与零符号链接。
- `deals-tools` 保持 `inject = ['tools', 'workingDirectory']`，所有新增依赖均采用防御性可选 `ctx.inject`，不影响最小单元测试 mock 与 `shared` profile。
- 仍保留为诚实未验证边界：真实远端 LLM 多轮对比实跑（无凭据时标 `unverified`）、5 分钟真人老板/顾问视觉与可用性走查（`human-pending`）、以及涉及改动 `presets/deals.patch.yml` 的 Phase 3（`dsh-workflow-ptc`）。
