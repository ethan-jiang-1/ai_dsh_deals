---
status: 待落地
opened: 2026-12-24
---

# 6+1 类生意显性化 Phase 2：DSH 原生扩展服务、`/deal` 命令弹窗、点选确认卡与 L4 实证

> 立卡：2026-12-24 ｜ 状态：待落地 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：implemented — `notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md`（交付并与归档同变更落盘）

**问题与期望结果：** [Phase 1](../_archived/settled_issues/2026-12-23-explicit-archetype-blueprints-phase-1.md) 与 [单一内核蓝图叠加收口](../_archived/settled_issues/2026-12-24-single-owner-blueprint-overlay-across-exits.md) 已证明 6+1 类生意的声明式目录、纯数据叠加层、全出口同口径算账与老板零黑话 Tab 3 可以确定性运转；但还有 3 个 DSH `0.3.0-rc.4` 已挂载的原生能力尚未吃满，且还缺“显性化是否真的减少真实模型追问/改善老板理解”的实证。期望在**零改 `presets/deals.patch.yml`** 的前提下，把公司定制扩展、零 LLM 交互入口、点选确认闭环与 L4 显性化对比一次做扎实。

**当前情况：**
- 票已齐、方案与验收标准明确，处于 `待落地`（**注意：`待落地` 不是开工授权，等用户明确点头后再开始编码实现**）。
- 本机 `@deepseek-ai/dsh@0.3.0-rc.4` 源码已核实：
  - `dsh-commands`（`ctx.commands.register`）与 `dsh-client-ui-commands`（`ctx.commandUi.register`/`decorate`，支持 `popupSelect` 分组搜索弹窗）已挂载；
  - `dsh-action-cards` 与 `dsh-client-ui-action-cards` 已在 `dsh-web-app` 默认挂载，且 `ActionCardKind.details.safeParse()` 仅做鸭子类型调用，零外部 `zod` 依赖即可注册只读/确认卡（严格受 `read-only` 会话约束）；
  - `dsh-plugin-manager` 支持伴生 Bundle 挂载；按 `dsh-agent-preset-registry/README.zh.md`，绝不能覆盖 `preset-deals` 整行，必须向主插件 Host 根服务 `ctx.provide('dealsArchetypes', ...)` 注册扩展。

**未决问题：**
- 是否授权开工推进本卡（Phase 2，全程零改 `presets/deals.patch.yml`）？
- 实证部分（`probe:l4:live`）是否提供远端模型凭据执行隐性 vs 显性对比？若暂不提供，以离线/本地验证 + 可执行清单保留为明示未验证边界。

**下一步：** 等用户确认授权开工后按 TDD（红 → 绿）分步落地 4 块交付，完成独立非实现者反例走查与 `pnpm check:full` 后归档。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [Phase 1 Note](../../notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md) 与 [单一内核蓝图叠加 Note](../../notes/implemented/architecture/2026-12-24-single-owner-blueprint-overlay-across-exits.md)：延续 `archetypes/` 同构目录与 `finalizeDealEvaluation()` 4/4 会计守恒，绝不退回外层复制状态机。
  - [V0.1 只读边界 Note](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：`dsh-action-cards` 动作严格拒收写业务/发邮件/改系统操作；涉及 `schedule_create` 的提醒模板仍须老板显式点击确认。
  - [硬约束 9](../../AGENTS.md#技术硬约束)：`SKILL.override.md` 与可选自定义纯 BigInt 算子只允许来自管理员显式安装的 Layer 2 伴生 Bundle，严禁放宽 Layer 1 `定制叠加/` 纯数据白名单。
  - 授权正本：[AGENTS.md 操作权限矩阵](../../AGENTS.md#操作权限矩阵)——本卡**不修改 `presets/deals.patch.yml`**、不写入 `~/.dsh` 或任何共享 profile。

## 方案与取舍

### 纳入 Phase 2（4 块，零改 `presets/deals.patch.yml`）

1. **Host 扩展服务 `ctx.provide('dealsArchetypes', ...)` + Layer 2 同构伴生 Bundle 模板**：
   - 在 `src/host/index.ts` 提供 `dealsArchetypes` Cordis 服务，支持伴生 Bundle 无侵入注册镜像 `archetypes/` 覆写（`*.override.json` + 受信任 `SKILL.override.md`）、公司工作流与可选纯 BigInt 算子（强过 `finalizeDealEvaluation()`，失败拒载并告警）。
   - 提供仓库内只读示例/模板骨架（非发布包，无软链、零外部运行时依赖），验证安装 → 生效 → 卸载干净回退默认。
2. **DSH 原生零 LLM `/deal` 命令与 `popupSelect` 分组弹窗**：
   - 通过 `dsh-commands`（`ctx.commands.register`）与 `dsh-client-ui-commands`（`ctx.commandUi.register`/`decorate`，仅 `standaloneShell` 启用，零污染 `shared` profile）注册 `/deal` 分组搜索弹窗：按 6+1 类单型与已挂流程快速切换/填入结构化试算模板，零 LLM token 开销。
3. **DSH 原生 `dsh-action-cards` 点选确认卡（零外部 `zod` 依赖）**：
   - 注册受控卡片类型（鸭子类型 `details.safeParse`），把“按此单型补充缺失证据”“预览/确认周期复盘提醒模板”做成回答下方的原生点选卡片，严格遵守 `read-only` 会话边界（禁止静默写入业务文件或跳过老板确认）。
4. **生意显性化真实会话实证与老板认知走查**：
   - 设计并执行 opt-in `probe:l4` 对比脚手架（隐性基线 vs 显性 6+1 蓝图/动态 Skill 在相同单据下的首轮单型命中率、无谓追问次数、必谈条款召回率），附一份 5 分钟真人老板/实施顾问走查清单（未获真实凭据/真人走查前诚实标为 `human-pending`）。

### 明确排除

- **Phase 3（`dsh-workflow-ptc` + `deals_audit_workflow`）**：因需改动 `packages/dsh-deals-butler/presets/deals.patch.yml`，保持独立授权门，不纳入本卡。
- **对外发布 npm 包 / 触碰全局 `~/.dsh` / 写回 CRM 或财务系统**。
- **启用 `dsh-agent-instructions` 或 `includeDefaultRoots: true`**。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 待验：伴生 Bundle 注册契约、`/deal` 命令描述符与 `action-card` `details` 结构须复用真实 DSH `0.3.0-rc.4` 接口并同步 `DATA-CONTRACT.md` / `ARCHITECTURE.md` / `CONTRACT-TEST-MAP.md` |
| 状态 | 待验：伴生 Bundle 注册/卸载与 `control.invalidate()` 刷新幂等；`action-card` 并发点选与 `dismiss` 遵循 `ActionCards` 生命周期，绝不出现重复创建或悬空态 |
| 边界 | 待验：鸭子类型 `details.safeParse` 拒绝畸形/超大/原型污染载荷；自定义纯 BigInt 算子强过 `finalizeDealEvaluation()` 4/4 会计守恒；`/deal` 无命令名冲突且在 `shared` 模式完全隐藏 |
| 多出口 | 待验：Layer 2 注册后的阈值/加减项/条款与 `/deal` 弹窗、`deals_archetypes`、`deals_analyze_deal`、`DealCanvasPanel`、`deals_quote`、首页晨报共享同一蓝图事实源 |
| 信任边界 | 待验：零改 `presets/deals.patch.yml`；Layer 1 仍禁 `.md`/`.js`/`.ts`；`action-card` 在 `read-only` 会话拒收写操作且提醒模板须老板明示确认；老板视角零黑话、EN 零中文 |
| 漂移 | 待验：卸包后干净回退 Layer 0；`checks/verify.ts` + `gate-negative.ts` 新增对 `dealsArchetypes` 注册守卫与零外部运行时依赖校验 |

## 验收标准

1. **Host 服务与 Layer 2 同构扩展闭环**：`ctx.provide('dealsArchetypes', ...)` 可注册并合并示例伴生 Bundle（覆写 `SKILL.override.md`、工作流与自定义纯 BigInt 算子且通过 `finalizeDealEvaluation()`），卸载后干净回退 Layer 0 默认且全程零改 `presets/deals.patch.yml`。
2. **原生 `/deal` 零 LLM 弹窗命令**：在隔离 harness 中敲 `/deal` 可弹出分组搜索 `popupSelect`（7 单型 + 已挂轻流程），选中后零 LLM token 响应；`shared` profile 零挂载零污染；通过 `BOSS_BANNED_JARGON` 与 EN 零中文检查。
3. **原生 `dsh-action-cards` 确认卡（零外部 `zod`）**：自定义卡通过 `ctx.actionCards.register` 合法注册并在回答下方渲染；畸形 `details` 降级仅留 `dismiss`；`read-only` 会话下严禁静默写文件/自动建日程。
4. **生意显性化实证载体就绪**：提供可复现的隐性 vs 显性对比测量脚本（有凭据时实跑出数据，无凭据时明确标记 `unverified`）及 5 分钟真人老板走查清单。
5. **全量门禁与独立反例走查通过**：`pnpm check:full`、`pnpm notes:verify`、`pnpm backlog:verify`、`node checks/code-invariants.ts` 全绿，零改 `presets/deals.patch.yml`，并由独立非实现者完成反例走查。

## 落地记录

2026-12-24 票齐立卡（状态 `待落地`），**等待用户明确授权开工**。预期触及面：`src/host/index.ts`、`src/engine/{blueprint-loader,declarative-eval}.ts`、`src/client/{index,cockpit-dock,locales,styles}.ts`、伴生 Bundle 示例目录、对应测试/探针及 `docs/` + `notes/`；绝不改动 `presets/deals.patch.yml` 或 `~/.dsh`。

## 反例走查

（待开工实现后由独立非实现者执行。）

## 关闭条件

- 获用户明确授权完成全部交付并满足 `## 验收标准`；
- 补齐红/绿证据、`json issue-evidence`（无 `fail`/`blocked`）、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 交付并链接持久载体 `notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md`；
- 同步更新 `docs/product/ROADMAP.md`（`待落地` 计数回 `0`）并 `git mv` 归档至 `_backlog/_archived/settled_issues/`。
