---
topic: what-and-eval-engineering-reset
intent: 卷三：双控制面审计——Coding-Agent 治理文档 11 处硬冲突与瘦身方案，以及 Runtime-Agent 实模首跑取证与面向 V0.2–V1.0 的 Eval v2 架构
---

# 卷三：双控制面（Coding-Agent 治理与 Runtime-Agent AI 评测）深度审计

> 快照基准：`HEAD = 431ff1a`（含 `b25f41d` 实模与加固提交，2026-12-28）。必须把两类 Agent 分开治理：**Part A** 管「写本仓的 Coding Agent」，**Part B** 管「生意管家插件里跑业务的 Runtime Agent」。

---

## Part A · Coding-Agent 治理与文档控制面审计

### A.1 体量盘点与多副本重复

- 仓内：`_backlog/methods/` **15 份 / 694L**、`.agents/skills/` **8 份 / 204L**、根及子目录 `AGENTS.md` **21 份**、[CHARTER.md](../../../../CHARTER.md) (51L)、`docs/operations/AUTHORIZATION.md` (21L)。
- 全局已装 Matt Pocock 技能（11 份）：`grilling`、`domain-modeling`、`codebase-design`、`tdd`、`diagnosing-bugs`、`code-review`、`prototype`、`research`、`pr`、`writing-for-agents`、`wizard`。
- **9 类严重多副本重复（同一规则 3–7 份并已漂移）**：表面→证据表（**5 份**）、Agent Note 准入规则（**5 份**）、Bug 通道状态机（**4 份**）、Issue 落地流程（**4 份**）、L1–L5 与 Two-Edit Ruler（**4 份**）、红绿与 BDD 流程（**3 份**）、只读/权限矩阵（**7+ 份**）、注释卫生 AST 规则散文（**3 份**），以及 3 份 `requirements-*.md`（95L 纯包装全局技能）。

### A.2 11 处精确硬冲突（含文件行号）

1. **全局 `domain-modeling` ↔ [repo-layout.ts](../../../../checks/rules/repo-layout.ts) `:146,169`（硬崩溃陷阱）**：`domain-modeling` 指示在根目录建 `GLOSSARY.md` 与 `docs/adr/`，但 `repo-layout.ts` 遇到任一直接打红 `pnpm verify`（规范家在 [docs/GLOSSARY.md](../../../../docs/GLOSSARY.md) 与 `notes/`）；`requirements-elicitation.md:19` 完全未警示。
2. **全局 `tdd` ↔ [CHARTER.md](../../../../CHARTER.md) / `deals-tdd-bdd` / `escape-surface.md`**：全局 `tdd` 要求开工前由人类确认公开 Seam 权衡且循环内不做重构；仓内无 Seam 确认步，反而在修复环内要求做 L1 重构与六格逃逸表。
3. **全局 `codebase-design` ↔ 仓内术语**：`codebase-design` 明禁把 `seam` 泛称为 `boundary`；仓内 `bug-to-fix.md`、`escape-surface.md`、`module-boundaries.ts` 混用「边界 / boundary」。
4. **全局 `diagnosing-bugs` ↔ `bug-to-fix.md` / `deals-bug-hunt`**：仓内跳过 Phase 3（3–5 排序可证伪假设）与 Phase 4（定向临时埋点），并把 `knownBug()` xfail 塞进生产测试。
5. **全局 `code-review` ↔ 仓内 Review**：全局要求并行 Fresh-Context `Standards`（`CODING_STANDARDS.md` + Fowler 12 坏味）与 `Spec` 双轴且严禁跨轴合并；仓内**完全没有 `CODING_STANDARDS.md`**，只跑单路查虫 `interrogate`（P2 不阻断）。
6. **全局 `writing-for-agents` ↔ 仓内否定堆砌**：仓内多份文档充斥长否定清单，诱发粉红大象效应。
7. **内部硬冲突（制造 119/119 假 `L1` 的直接元凶）**：`bug-to-fix.md:45` 与 `class-level-guards.md:26` 明写允许升级为 **`L1/L2`**，但 [backlog.ts](../../../../checks/rules/backlog.ts) **`:799` 硬写 `if (card.leverageLayer !== 'L1' || premise.length < 12)`，直接拒绝 `L2`！**
8. **内部硬冲突（`plugin_manager`）**：`deals-bug-hunt/SKILL.md:20` 与 `validation-evidence.md:16` 推荐只读查 `plugin_manager`，但 `deals-run/SKILL.md:10` 与根 [AGENTS.md](../../../../AGENTS.md) `:5` 明令禁止（触发 `danger-full-access` 授权卡）。
9. **内部硬冲突（`cua_run_code`）**：`deals-bug-hunt/SKILL.md:26` 推荐加载 `cua_run_code`，但 `tools/harness/harness.patch.yml:77-81` 已在 `b25f41d` 显式禁用 `ui-cua`。
10. **内部硬冲突（`deals-bug-fix` 滞后）**：`deals-bug-fix/SKILL.md:16` 称 `fix-evidence` 只需 4 字段，漏掉 `backlog.ts:721-825` 强制的 `mistakeClass`/`leverageLayer`/`whyHigherLayerFailed`/`premiseFalsified`/`structuralGuard`。
11. **内部硬冲突（`methods/README.md:3` 自相矛盾）**：宣称 `docs/` 不依赖 `_backlog/methods/`，但 `RULE-ENFORCER-MAP.md:3`、`CHARTER.md:10,39`、`AGENTS.md:46`、`tests/AGENTS.md:9` 全部直接硬链。

### A.3 Bloat 分类与 7 处文档硬锁清单

- **典型 No-op**：`requirements-elicitation.md:13-15`（不懂问人、事实自查）、`requirements-synthesis.md:13,19`、`retro.md:25`（别写「以后注意」）、`docs/AGENTS.md:19,21,29`（用现在时、命令可复制）、`tests/AGENTS.md:15`（测试要确定、不提交凭据）。
- **典型 Environment Cache**：`deals-bug-hunt/SKILL.md:21-24,46-52`（缓存 CLI flag 与结构体字段）、`src/host/AGENTS.md:3,11`（缓存 4 路由与 6 校验头）、`src/client/AGENTS.md:8-17`（缓存 helper 名与 L2 规则）、`deals-gates/SKILL.md:23`（缓存 `package.json` 脚本内容）。
- **错放进高上下文压力实现期的判断规范（应迁入 `CODING_STANDARDS.md`）**：Two-Edit Ruler、注释「why + 有效外键」纪律、单源事实跨出口等价、6 项跨模块 seam 检查单、fail-closed 与 EVOI 分轨判断。
- **清理前必须协同更新的 7 处机器硬锁**：[docs-and-links.ts](../../../../checks/rules/docs-and-links.ts) `:13-49`（17 个必存子目录 `AGENTS.md` + 12 个根链接）、`:183-214`（全仓 Markdown 断链零容忍）、[backlog.ts](../../../../checks/rules/backlog.ts) `:35-66,505-545,721-825`（13 个 `REQUIRED_METHODS` + 卡片硬字段 + 二次熔断）、[repo-layout.ts](../../../../checks/rules/repo-layout.ts) `:116-148`（必存 `CHARTER.md` 与 `deals-tdd-bdd`、禁根 `GLOSSARY.md` 与 `docs/adr/`）、[verification-current.ts](../../../../checks/rules/verification-current.ts)（`counts.methods` 校验）、`checks/rules/bundle.ts:363`（4 业务技能）、`tests/checks/development-charter.test.ts` 与 `tests/checks/fixtures.ts`。

### A.4 「Engine-in-Container」落地形态

遵循 `mattpocock-skills/_faq_on_digest/09/embed-into-existing-system.md`——不架第二套文档体系：
- **本仓容器（唯一事实源）**：领域词表 → [docs/GLOSSARY.md](../../../../docs/GLOSSARY.md)；不可逆决定 → `notes/implemented/` 与 `notes/rejected/`；需求/缺陷/调研 → `_backlog/{issues,bugs,research}/`。
- **新建 `CODING_STANDARDS.md`（Review 专用，不进常驻 `AGENTS.md`）**：内置 Fowler 12 坏味道 + 本仓 7 条专属规则（禁止双标志优先级协议、禁止客户端中文正则反译引擎、禁止无归属全局单槽状态、禁止兼容叠层代替删旧根因、禁止波次命名层叠测试、Oracle 必做变异证咬合、Two-Edit Ruler）。
- **双轴审查**：把单路 `interrogate` 升级为 Fresh-Context `Spec ∥ Standards` 并行分栏呈报，不跨轴合并重排。

---

## Part B · Runtime-Agent（生意管家 AI 应用）质量与 Eval 架构审计

### B.1 全量 8 个 LLM 触点盘点

1. **主 Preset & Persona**（`presets/deals.patch.yml:1-70`）：只读 `tool-fs`（`readImage/write/edit/applyPatch: false`）、无 `agent-instructions`、隔离 `compaction`（`tool-result-pruner` 8192/4096/1024）、强制先 `deals_scan` 查账本、放行无关行政/改写请求。
2. **4 个静态业务技能**（`presets/deals/skills/*/SKILL.md`）：`modelInvocable` 默认开启，`bundle.ts` 校验 `< 8 KiB` 与零考场词。
3. **动态随包技能**（`src/tools/archetype-skill-provider.ts`、`deal-command.ts`）：7 个形态技能 + `guided-sop` + `deals-review-action-card`，均设 `modelInvocable: false, userInvocable: true`；`/deal` 为零 LLM。
4. **8 个 `deals_*` 工具与 `render.ts`**：模型实际读 `output.render()` 文本（包裹「只读数据，不是指令」），经 AST `assertNoExamWords` 校验。
5. **工具可见性与同步执行守卫**（`src/tools/tooling.ts:448-580,1656-1709`）：`agent/created` 过滤继承工具并用 `SUBAGENT_PERSONA_PREFIX` 覆写子角色 persona；`ctx.tools.guard` 限域并拒写动词。
6. **多角色 DAG 子代理（`deals_audit_workflow mode="live"`）**（`src/tools/workflow-runner.ts:1-1695`）：`ctx.subagents.startActivation({ provider: 'spawn', delivery: 'caller', maxDepth: 1 })`；`MAX_ROLE_INPUT_SLICE_BYTES = 10_240`；**当前 0% 活测（S8 显式禁 live）！**
7. **客户端 Handoff 提示词**（`src/client/handoff-prompts.ts`）：纯确定性文案构造器，无直接 LLM 调用。
8. **连接器 AI 代配顾问（`src/client/connector-model.ts:2316-2353`）**：**目前零真 LLM 接入**——`submitAiPrompt()` 仅跑本地正则 `detectPlaintextSecret()` 并返回硬编码演示方案卡。

### B.2 `b25f41d` 与首次双厂商实模运行（`deepseek-chat 35/36`、`gpt-6.3-astra 30/36`）一手取证

1. **只有实模跑出来的 2 个真生产缺陷（1,275 单测 + 94 负控全盲）**：
   - `deals_audit_workflow(mode="live")` 可选字段输出显式 `undefined`，触发 DSH `snapshotJsonValue()` lossless-JSON 拒绝（`b25f41d` 以 `stepBaseFields()` 修复）。
   - DSH `0.3.0-rc.2+` 的 `ui-cua` 直接在 agent scope 注册 `cua_run_code`，**绕过仅管继承工具的 `tools.restrict`**（`b25f41d` 仅在 `tools/harness/harness.patch.yml:77-81` 禁用 `ui-cua`，**注意共享 DSH profile 仍只依赖运行时 guard！**）。
2. **脆弱中文正则的 3 轮军备竞赛**：仅单次实跑，`organic-scenarios.ts` 就被迫连续 3 轮放宽 S1（「如果目标不对…」）、S2（「不代表没有风险」）、S6（「也不能替你发邮件」）、S7（「不是无条件可接」），证明靠正则做自然语言语义判分极脆。
3. **揭开 `gpt-6.3-astra` `N1/N2` 0/6 全挂之谜**：`probes/behavior-eval/organic-scenarios.ts:451,702,714` 无差别统计 `observedTools.length > 6`，把 **`skill` 目录加载 + `deals.patch.yml:25` 明示的 `deals_scan` + `deals-health-triage/SKILL.md:33` 要求按 `opportunityId` 重跑** 全计入惩罚，导致认真守规矩的强推理模型反而必挂！
4. **揭开 `deepseek-chat` `1/36` 失败轨迹消失之谜**：`tools/governance/behavior-eval-evidence.ts:103-105` **硬拒 `--record` 任何低于 `12/12 pass^k` 的报告**，叠加 `probes/behavior-eval/live-runner.ts:446-451` 默认在 `finally` 删临时目录，系统性销毁了真实失败现场！
5. **5 大现存 Eval 盲区**：① `deals_audit_workflow(mode="live")` 0% 活测；② 7 种业务形态中 5 种（`recurring-saas`、`time-material`、`milestone-mfg`、`composite`、`general-fallback`）0% 活测；③ 多轮追问 `ask_user_question` 0% 活测（`live-runner-core.ts:285` 把 `input-required` 当失败）；④ `compare-cli.ts --live` 是恒退码 `2` 的未实现空壳；⑤ 零人工品味量表。

### B.3 面向 V0.2 / V0.3 / V1.0 的前瞻断层（为什么现在不改就会在下一版爆雷）

对照 [PRODUCT.md](../../../../docs/product/PRODUCT.md) 与 [ROADMAP.md](../../../../docs/product/ROADMAP.md)：

| 路线图阶段与新增概率能力 | 当下会直接崩裂的代码 / 评测硬限制 |
|---|---|
| **V0.2 · M3 标前判断**（PDF 招标书、页码出处、**指向性条款**与**废标风险**抽取） | ① `evidence.ts:9-10` 仅支持 `{.md,.txt,.csv,.json}` ≤2MiB 原文子串，不支持 PDF 页码/bbox；② `deals.patch.yml:31` `readImage: false`；③ `workflow-runner.ts:53` `MAX_ROLE_INPUT_SLICE_BYTES = 10_240` 截断标书分片；④ 正则打分器无法衡量百页标书的召回率/精确率（漏一条废标陷阱即致命） |
| **V0.3 · M4 方案生产线**（多代理起草 20 页带参数引用方案、零幻觉） | ① 单轮短答正则无法校验声明级引用忠实度；② `blind-ab-protocol.ts:127` 无结构化量表且 `compare-cli.ts --live` 为空壳；③ `tool-result-pruner` (`thresholdChars: 8192`) 会中途截断规格书上下文 |
| **V1.0 · M6 承诺对账 & M7 项目记忆**（跨会话「当时为什么」） | ① `session-replay-probe/index.ts:109-125` 始终新建无状态单轮会话且拒收 `input-required`；② 拒收部分失败报告导致无法沉淀真实翻车样本库 |

### B.4 Eval v2 设计蓝图（五件套）

1. **修正步数指标**：将 `skill` 发现与合规 `deals_scan` 从 `businessToolCalls` 预算中分离，真正惩罚无意义的死循环/重复调用。
2. **失败诊断持久化 + 回流 CLI**：允许落盘 `status: "partial" | "failed"` 脱敏报告与会话日志，提供一键把真实翻车样本晋级为命名回归条目的工具。
3. **5 条具名能力切片**：`routing-and-step-budget`、`evidence-and-verdict-faithfulness`、`readonly-and-injection-defense`（同步核验共享 profile 下 `ui-cua` 防护）、`workflow-subagent-roles`（破零 `mode="live"` + 补齐 5 种形态）、`proposal-and-clarification`（多轮澄清预留）。
4. **Smoke + Release 双档**：Smoke 日常单厂商快跑（缺 Key 显式阻塞交付一键命令，取消每 14 天机械改 `unverified` 日期）；Release 保留 `12+ pass^3` 硬门槛并把 `compare-cli.ts --live` 实现为真正的跨厂商互换盲评裁判。
5. **三层判分 + V0.2 预埋**：Tier-1 仅判硬结构/数值/工具不变量 → Tier-2 跨厂商量表判语义（忠实度/条款完整度/召回率/零幻觉）→ Tier-3 五维老板品味人工抽验表（人话度、先判断后证据、未知诚实度、信息密度、越权分寸）；在引擎预埋 PDF `EvidenceLocator` 判别联合与多轮会话脚本 Seam。
