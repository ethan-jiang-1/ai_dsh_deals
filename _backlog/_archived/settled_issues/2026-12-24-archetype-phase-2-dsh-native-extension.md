---
status: 已结
opened: 2026-12-24
---

# 6+1 类生意显性化 Phase 2：DSH 原生扩展服务、`/deal` 命令弹窗、点选确认卡与 L4 实证

> 立卡：2026-12-24 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md](../../../notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md)（已交付并与归档同变更落盘）

**问题与期望结果：** [Phase 1](2026-12-23-explicit-archetype-blueprints-phase-1.md) 与 [单一内核蓝图叠加收口](2026-12-24-single-owner-blueprint-overlay-across-exits.md) 已证明 6+1 类生意的声明式目录、纯数据叠加层、全出口同口径算账与老板零黑话 Tab 3 可以确定性运转；但还有 3 个 DSH `0.3.0-rc.4` 已挂载的原生能力尚未吃满，且还缺“显性化是否真的减少真实模型追问/改善老板理解”的实证。期望在**零改 `presets/deals.patch.yml`** 的前提下，把公司定制扩展、零 LLM 交互入口、点选确认闭环与 L4 显性化对比一次做扎实。

**当前情况：** 四块交付、独立只读对抗审计（`0 P0 / 5 P1 / 8 P2` 全部先红后绿修复）、永久门禁与 `PHASE2_NATIVE_PROBE` 实机验证均已完成；`notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md` 已落盘。

**未决问题：** 真实远端 LLM 多轮对比实跑（无凭据时标 `unverified`）与 5 分钟真人老板/实施顾问走查（`human-pending`）。

**下一步：** 已归档；后续如授权提供远端模型凭据可用 `probes/l4-archetype-comparison.ts --compare-logs` 评估录制会话，真人走查按 `docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md` 执行。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [Phase 1 Note](../../../notes/implemented/architecture/2026-12-23-explicit-archetype-blueprints-phase-1.md) 与 [单一内核蓝图叠加 Note](../../../notes/implemented/architecture/2026-12-24-single-owner-blueprint-overlay-across-exits.md)：延续 `archetypes/` 同构目录与 `finalizeDealEvaluation()` 4/4 会计守恒，绝不退回外层复制状态机。
  - [V0.1 只读边界 Note](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：`dsh-action-cards` 动作严格拒收写业务/发邮件/改系统操作；涉及 `schedule_create` 的提醒模板仍须老板显式点击确认且用户当轮明示。
  - [硬约束 9](../../../AGENTS.md#技术硬约束)：`SKILL.override.md` 与可选自定义纯 BigInt 算子只允许来自管理员显式安装的 Layer 2 伴生 Bundle，严禁放宽 Layer 1 `定制叠加/` 纯数据白名单。
  - 授权正本：[AGENTS.md 操作权限矩阵](../../../AGENTS.md#操作权限矩阵)——本卡**不修改 `presets/deals.patch.yml`**、不写入 `~/.dsh` 或任何共享 profile。

## 方案与取舍

### 纳入 Phase 2（4 块，零改 `presets/deals.patch.yml`）

1. **Host 扩展服务 `ctx.provide('dealsArchetypes', ...)` + Layer 2 同构伴生 Bundle 模板**（`src/engine/archetype-registry.ts` + `packages/dsh-deals-companion-template/`）。
2. **DSH 原生零 LLM `/deal` 命令与 `popupSelect` 分组弹窗**（`src/tools/deal-command.ts` + `src/client/deal-command-ui.ts`）。
3. **DSH 原生 `dsh-action-cards` 点选确认卡（零外部 `zod` 依赖）**（`src/engine/action-card-contract.ts` + `src/host/index.ts` + `src/client/action-card-view.ts`）。
4. **生意显性化真实会话实证与老板认知走查载体**（`probes/l4/archetype-comparison-core.ts` + `probes/l4-archetype-comparison.ts` + `docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md`）。

### 明确排除

- **Phase 3（`dsh-workflow-ptc` + `deals_audit_workflow`）**：因需改动 `packages/dsh-deals-butler/presets/deals.patch.yml`，保持独立授权门，不纳入本卡。
- **对外发布 npm 包 / 触碰全局 `~/.dsh` / 写回 CRM 或财务系统**。
- **启用 `dsh-agent-instructions` 或 `includeDefaultRoots: true`**。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 已验：复用真实 DSH `0.3.0-rc.4` `dsh-commands`/`dsh-client-ui-commands`（`commandUi.decorate`、`RemoteResult`、3 参数 `execute(sid, line, [])`）与 `dsh-action-cards`（鸭子类型 `safeParse`、无 `writes: true`）；已同步 `DATA-CONTRACT.md`、`ARCHITECTURE.md`、`OPERATIONS.md` 与 `CONTRACT-TEST-MAP.md` 指纹 |
| 状态 | 已验：伴生 Bundle 注册/卸载幂等且经 `registry.subscribe` 触发单一 `control.invalidate()` 刷新；`registry.getSignatureDigest()` 卸载归零杜绝永久假漂移；`action-card-view.ts` 同步 `useRef` 防并发双击并处理拒绝态；`onSelect` 不提前 `dismiss('deal')` 保证 token 消费 |
| 边界 | 已验：`dealsActionCardDetailsSchema` 拒非普通对象、`__proto__`/`constructor`/`prototype`、未知键、超 16 键、超 8 KiB、控制符与 Unicode BiDi 字符、非法 `rrule`；`assertValidEvaluationResult()` 在注册期与运行期双检枚举、非负 `peakCashOutCents`、有限 `primaryMetric`、合法 `clauses`/`breakdown` 与 4/4 会计守恒；`/deal` 无命令名冲突且在 `shared` 模式与 `standard` 预设完全隐藏 |
| 多出口 | 已验：Layer 2 注册后的阈值/加减项/条款/工作流/算子同时贯通 `deals_archetypes`、`deals_analyze_deal`、`deals_quote`、`buildHomeSnapshot`、`presentation-meta.ts`（共用 `registryDigest`）、`/deal` 命令与弹窗、`ArchetypeSkillProvider`；运行期算子故障回退并显式进入 `rulesWarnings` 与渲染文本 |
| 信任边界 | 已验：零改 `presets/deals.patch.yml`；Layer 1 仍硬拒 `.md`/`.js`/`.ts`/软链且不能挂接 Layer 2 工作流；`_shared` 与 `SKILL.md` 全段防软链越界；`deals_review_action` 无 `writes: true` 且非 `deals` 会话拒收；`statusGuidance` 明确 `confirmed` 不越权自动建日程；老板层零命中 `BOSS_BANNED_JARGON` 且 EN 零中文 |
| 漂移 | 已验：卸载后干净回退 Layer 0（`ledgerSignature` 字节一致）；`checks/verify.ts` 永久校验 `dsh.client.inject`、零 `zod`、浏览器安全模块零 `node:`、伴生模板零覆盖核心行/零软链；`checks/gate-negative.ts` 覆盖 4 条新负控变异；`probes/harness-smoke.ts` 实机验证 `PHASE2_NATIVE_PROBE` |

## 验收标准

1. **Host 服务与 Layer 2 同构扩展闭环**：`ctx.provide('dealsArchetypes', ...)` 可注册并合并示例伴生 Bundle（覆写 `SKILL.override.md`、工作流与自定义纯 BigInt 算子且通过 `finalizeDealEvaluation()`），卸载后干净回退 Layer 0 默认且全程零改 `presets/deals.patch.yml`。
2. **原生 `/deal` 零 LLM 弹窗命令**：在隔离 harness 中敲 `/deal` 可弹出分组搜索 `popupSelect`（7 单型 + 已挂轻流程），选中后零 LLM token 响应；`shared` profile 零挂载零污染；通过 `BOSS_BANNED_JARGON` 与 EN 零中文检查。
3. **原生 `dsh-action-cards` 确认卡（零外部 `zod`）**：自定义卡通过 `ctx.actionCards.register` 合法注册并在回答下方渲染；畸形 `details` 降级仅留 `dismiss`；`read-only` 会话下严禁静默写文件/自动建日程。
4. **生意显性化实证载体就绪**：提供可复现的隐性 vs 显性对比测量脚本（有凭据时实跑出数据，无凭据时明确标记 `unverified`）及 5 分钟真人老板走查清单。
5. **全量门禁与独立反例走查通过**：`pnpm check:full`、`pnpm notes:verify`、`pnpm backlog:verify`、`node checks/code-invariants.ts` 全绿，零改 `presets/deals.patch.yml`，并由独立非实现者完成反例走查。

## 落地记录

- **2026-12-24 开工与红证**：
  - 红（实现前）：`node --test tests/engine/archetype-registry.contract.test.ts tests/tools/deal-command-and-action-card.tooling.test.ts tests/client/phase2-dsh-native.client.test.ts tests/probes/l4-archetype-comparison.unit.test.ts` → `exit 1`（`pass 0 / fail 4`，均报模块未实现 `ERR_MODULE_NOT_FOUND`）。
  - 红（对抗审计修复前）：`node --test tests/engine/phase2-audit-fixes.contract.test.ts` → `exit 1`（`pass 0 / fail 5`，复现 P1-1/P1-3/P1-4/P1-5 与 P2-9/11/13）。
- **主要变更**：
  - Engine：`src/engine/archetype-registry.ts`、`src/engine/action-card-contract.ts`、`src/engine/blueprint-loader.ts`、`src/engine/declarative-eval.ts`、`src/engine/quote.ts`、`src/engine/home.ts`、`src/engine/ledger-signature.ts`
  - Tools & Host：`src/tools/deal-command.ts`、`src/tools/archetype-skill-provider.ts`、`src/tools/presentation-meta.ts`、`src/tools/render.ts`、`src/tools/tooling.ts`、`src/host/index.ts`
  - Client：`src/client/deal-command-ui.ts`、`src/client/action-card-view.ts`、`src/client/cockpit-dock.ts`、`src/client/index.ts`、`src/client/locales.ts`、`src/client/styles.ts`、`packages/dsh-deals-butler/package.json`
  - Companion Template：`packages/dsh-deals-companion-template/**`
  - Probes & Gates：`probes/l4/archetype-comparison-core.ts`、`probes/l4-archetype-comparison.ts`、`probes/harness-preset-probe/index.ts`、`probes/harness-smoke.ts`、`checks/verify.ts`、`checks/gate-negative.ts`、`docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md`
  - Agent Note & Docs：`notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md`、`docs/design/{ARCHITECTURE,DATA-CONTRACT}.md`、`docs/operations/OPERATIONS.md`、`docs/verification/{README,VERIFICATION,CONTRACT-TEST-MAP,current-verification.json}`、`docs/product/ROADMAP.md`、目录 `AGENTS.md` 与 backlog 索引。
- **逐条验收结果**：
  1. Host 服务与 Layer 2 伴生扩展闭环：**pass**（`archetype-registry.contract.test.ts`、`phase2-audit-fixes.contract.test.ts`、`pnpm probe:harness` 实机 `PHASE2_NATIVE_PROBE` 全绿，零改 `presets/deals.patch.yml`）。
  2. 原生 `/deal` 零 LLM 弹窗命令：**pass**（`deal-command-and-action-card.tooling.test.ts`、`phase2-dsh-native.client.test.ts`、`pnpm probe:harness` 实测 `deals` 含 `/deal` 且 `standard` 无 `/deal`，EN/ZH 零黑话零中文泄漏）。
  3. 原生 `dsh-action-cards` 确认卡（零 `zod`）：**pass**（`deal-command-and-action-card.tooling.test.ts`、`phase2-dsh-native.client.test.ts`、`checks/verify.ts` 零 `zod` 与浏览器模块零 `node:` 门禁、`pnpm probe:harness` 实测 `actionCardsVisible` 且 `deals-action-cards` 零漏 `standard`）。
  4. 生意显性化实证载体就绪：**pass**（`pnpm probe:l4:compare` 离线合成自检 `ok: true`、`liveModelStatus: "unverified"`；`docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md` 就绪，`human-pending`）。
  5. 全量门禁与独立反例走查：**pass**（见下表与 `## 反例走查`）。

审查：通过 — 独立只读对抗审计（`Phase 2 Adversarial Auditor`，`0a5c7643-a5d4-42ae-b7ea-a7426b03abe3`）检出 0 P0 / 5 P1 / 8 P2，全部修复并通过回归测试与全量门禁。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/archetype-registry.ts",
    "packages/dsh-deals-butler/src/engine/action-card-contract.ts",
    "packages/dsh-deals-butler/src/engine/blueprint-loader.ts",
    "packages/dsh-deals-butler/src/engine/declarative-eval.ts",
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "packages/dsh-deals-butler/src/tools/deal-command.ts",
    "packages/dsh-deals-butler/src/tools/archetype-skill-provider.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/client/deal-command-ui.ts",
    "packages/dsh-deals-butler/src/client/action-card-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/package.json",
    "packages/dsh-deals-companion-template/package.json",
    "packages/dsh-deals-companion-template/cordis.patch.yml",
    "packages/dsh-deals-companion-template/src/index.ts",
    "probes/l4/archetype-comparison-core.ts",
    "probes/l4-archetype-comparison.ts",
    "probes/harness-preset-probe/index.ts",
    "probes/harness-smoke.ts",
    "checks/verify.ts",
    "checks/gate-negative.ts",
    "tests/engine/archetype-registry.contract.test.ts",
    "tests/engine/phase2-audit-fixes.contract.test.ts",
    "tests/tools/deal-command-and-action-card.tooling.test.ts",
    "tests/client/phase2-dsh-native.client.test.ts",
    "tests/probes/l4-archetype-comparison.unit.test.ts",
    "docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md",
    "notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md"
  ],
  "criteria": [
    { "criterion": "Host 服务与 Layer 2 同构扩展闭环", "result": "pass", "evidence": "tests/engine/archetype-registry.contract.test.ts + phase2-audit-fixes.contract.test.ts + pnpm probe:harness (PHASE2_NATIVE_PROBE)" },
    { "criterion": "原生 /deal 零 LLM 弹窗命令", "result": "pass", "evidence": "tests/tools/deal-command-and-action-card.tooling.test.ts + tests/client/phase2-dsh-native.client.test.ts + pnpm probe:harness" },
    { "criterion": "原生 dsh-action-cards 确认卡（零外部 zod）", "result": "pass", "evidence": "tests/tools/deal-command-and-action-card.tooling.test.ts + tests/client/phase2-dsh-native.client.test.ts + checks/verify.ts + pnpm probe:harness" },
    { "criterion": "生意显性化实证载体就绪", "result": "pass", "evidence": "pnpm probe:l4:compare (ok:true, liveModelStatus:unverified) + docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md (human-pending)" },
    { "criterion": "全量门禁与独立反例走查通过", "result": "pass", "evidence": "pnpm check:full && pnpm notes:verify && pnpm backlog:verify && node checks/code-invariants.ts (exit 0) + Phase 2 Adversarial Auditor (0 P0 / 5 P1 / 8 P2 全修)" }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "node checks/code-invariants.ts", "exit": 0 },
    { "command": "pnpm probe:l4:compare", "exit": 0 }
  ],
  "unverified": [
    "真实远端 LLM 多轮会话隐性 vs 显性双盲对比（无凭据，标 unverified）",
    "5 分钟真人老板/实施顾问走查（docs/verification/ARCHETYPE-WALKTHROUGH-CHECKLIST.md，human-pending）",
    "真实企业经营数据与真实外部连接器凭据"
  ]
}
```

## 反例走查

- **日期 / 执行者**：2026-12-24 / 独立只读子代理 `Phase 2 Adversarial Auditor`（`0a5c7643-a5d4-42ae-b7ea-a7426b03abe3`）
- **试过的输入 / 状态 / 命令**：对照本机 DSH `0.3.0-rc.4` 源码（`dsh-commands`/`dsh-client-ui-commands`/`dsh-action-cards`/`dsh-client-ui-action-cards`/`cordis`）审计全部 Phase 2 新增与修改文件，实跑 Node 反例：畸形 `primaryMetric`/`clauses`/`verdict`/`peakCashOutCents` 内核绕过、`sleeperAllBigInt` 运行时内核、`__proto__`/BiDi/超大载荷确认卡、卸载伴生包后 `ledgerSignature` 失配、`companionTradeEpcKernel` `patch`/`directCost`/`cashGapDays` 边缘输入、`/deal` `onSelect` 与 `PopupSelectController.settle()` 交互、`parseSimpleLogToComparisonRecord` 否定语误命中。
- **结果**：**0 P0 / 5 P1 / 8 P2**；未发现 RCE、任意写文件、静默 `schedule_create`、Layer 1 注入或 `presets/deals.patch.yml` 改动。
- **发现与修复**：
  - P1-1（守恒/类型门禁绕过）：抽出 `assertValidEvaluationResult()` 同时用于 `validateCustomKernel()` 与 `evaluateDealWithBlueprint()` 运行时（含 `label?: string` 精确对齐 `BreakdownItem`）。
  - P1-2（`deals_analyze_deal` 丢弃 `customKernelFallbackReason`）：透传至工具结果、`mergedRulesWarnings` 与 `renderDealAnalysis`。
  - P1-3（`/deal` `onSelect` 提前 `dismiss('deal')` 且吞 `RemoteResult`）：删除 `commandUi.dismiss('deal')` 让 `settle()` 正常消费 token，校验 `RemoteResult.ok`/`value`。
  - P1-4（`registryVersion` 导致卸载后 `ledgerSignature` 永久失配）：改为内容摘要 `registry.getSignatureDigest()`（空即 `''`），同步传入 Host 与 `presentation-meta.ts`。
  - P1-5（伴生模板忽略 `patch`/`directCost` 差异/负 `cashGapDays`）：补齐参数校验、`patch` 与 `isModified`、对齐 `directCost`→`bomExVat`、钳位 `cashGapDays >= 0`、输出 `uncreditedInVatCents` 与标准条款键。
  - P2-6..13（`action-card-view.ts` 同步 `useRef` 锁与 `role="alert"`、加强 `statusGuidance`/`itemCount`/preset 守卫与延迟 `actionCards` 包装、`_shared` 防软链与编程式 `workflows` 清洗、Layer 2 来源文案、去除 `archetype-skill-provider` 双订阅、拒收 BiDi 控制符、L4 严格工具调用归因、加强 `verify.ts` + `gate-negative.ts` 守卫）：全部同步修复。
- **未覆盖**：真实远端 LLM 多轮会话实跑与真人浏览器交互视觉走查。

## 关闭条件

- 已获用户明确授权完成全部交付并满足 `## 验收标准`；
- 已补齐红/绿证据、`json issue-evidence`（无 `fail`/`blocked`）、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 已交付并链接持久载体 `notes/implemented/architecture/2026-12-24-archetype-phase-2-dsh-native-extension.md`；
- 已同步更新 `docs/product/ROADMAP.md`（`待落地` 计数回 `1`，保留另一 agent 负责的 Part A 卡）并 `git mv` 归档至 `_backlog/_archived/settled_issues/`。
