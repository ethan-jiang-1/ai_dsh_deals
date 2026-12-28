---
topic: what-and-eval-engineering-reset
intent: 综合三卷源码级只读取证与 Matt Pocock 体系（01–06、docs/engineering、FAQ 09/10/11/13），给出自我定案的 5 项长期架构决策与 Wave 1–5 工程重置蓝图
---

# What & Eval 工程重置：总诊断、自我定案决策与 5 波落地蓝图

> 基准快照：`HEAD = 431ff1a`（2026-12-28，清洁工作树）。本篇是总纲，全部原始数据、AST 统计、行号引证与逐卡取证见三份分卷：
> [卷一：代码依赖图、热点与缺陷取证](2026-12-28-codebase-graph-hotspots-and-bug-forensics.md) ·
> [卷二：验证债务审计](2026-12-28-verification-debt-tests-checks-and-probes-audit.md) ·
> [卷三：双控制面与运行态 AI 评测架构](2026-12-28-control-plane-and-runtime-ai-eval-architecture.md)。
>
> 核心思想源：`mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how/` 核心方程：**可靠系统 =（领域概念与 Schema + 公开 Seam 边界 + 硬不变量与不可糊弄的验收/Eval）+ AI 自治的局部实现与算法**，并吸收 `01`–`05` 及 `_faq_on_digest/{09,10,11,13}` 的长期实践结论。

---

## 一、总诊断：核心硬数据总账

经历 [防逃逸 4.0](../../settled_issues/2026-12-23-stop-recurring-bugs-v4.md)、[三面散文卫生](../../settled_issues/2026-12-27-three-plane-prose-and-agent-control-hygiene.md) 与 [客户端契约底座](../../settled_issues/2026-12-28-client-interaction-scroll-and-e2e-fundamentals.md) 后，本仓已经拥有很强的底层确定性算账核与 AST 安全门禁，但三路取证揭示出 **5 条必须正视的系统性出血点**：

1. **巨石平铺与隐性共变（见 [卷一](2026-12-28-codebase-graph-hotspots-and-bug-forensics.md)）**：`packages/dsh-deals-butler/src/` 85 文件 / 60,400 行零循环依赖，但 **Top 15 巨石占 48.9%（29,533L）**，全部远超 AI 工具 800 行读窗；`workflow-gate-core <-> workflow-runner` 达 **12/12 提交 100% 共变（Jaccard=0.80）**；**Top 6 缺陷家族吞掉后 v4 缺陷的 59.3%（137/231）**；引擎输出中文自然语言迫使 **14 个非 locale 客户端文件埋入 117 处脆弱中文正则反译点**。
2. **防御层成本倒挂且自带假绿（见 [卷二](2026-12-28-verification-debt-tests-checks-and-probes-audit.md)）**：`tests/ + checks/ + probes/ + tools/test/` 共 **260 文件 / 82,658 行（生产代码的 1.37×）**。136 个引产品代码的测试中 **68 个（50%）直连 >3 个内部 `src/` 文件**、仅 **18 个（13.2%）只穿过顶层公开 Seam**；14 个测试直接 `readFileSync` 扫源码文本；22 个靠假 `client-hooks.ts` 漏掉 3 个真 React 错误；32 个波次/修虫层叠测试占 8,200L（10 个绕过命名正则）；`probes/` 里存在 **6 套手写重复 Chrome CDP 启动器**。
3. **验证管线自造 Goodhart 异化、拖慢反馈与清洁 HEAD 翻红（见 [卷二](2026-12-28-verification-debt-tests-checks-and-probes-audit.md)）**：[backlog.ts](../../../../checks/rules/backlog.ts) `:799` 硬拒 `L2` 把 `leverageLayer` 逼成 **12-25 全 `L3`（112/112）→ 12-26..27 全 `L1`（119/119）**；[verification-current.ts](../../../../checks/rules/verification-current.ts) 把 `_backlog/` 算进 `sourceDigest`，导致写纯研究文档就让清洁 `HEAD 431ff1a` 的 `node checks/verify.ts` 退出 1；[gate-negative.ts](../../../../checks/gate-negative.ts) 串行冷启动 **107+ 个 Node 进程（含 70× `checks/verify.ts`）** 把 `pnpm check` 拖到 **~3.5–4.5 分钟**；且埋着 `2027-01-10`、`2027-01-31`（356 个非包 `any`）、`2027-02-28`（45 个测试文件）三个日历定时炸弹。
4. **Coding-Agent 控制面 11 处硬冲突且缺 Review 标尺（见 [卷三 Part A](2026-12-28-control-plane-and-runtime-ai-eval-architecture.md)）**：15 份 `_backlog/methods/`、8 份 `.agents/skills/`、21 份 `AGENTS.md` 多达 3–5 份拷贝并已漂移——全局 `domain-modeling` 要建根 `GLOSSARY.md` / `docs/adr/` 直接撞爆 [repo-layout.ts](../../../../checks/rules/repo-layout.ts)；`deals-bug-hunt` 推荐已被禁用的 `plugin_manager` 与 `cua_run_code`；却唯独缺失只在低上下文压力审查期加载的 `CODING_STANDARDS.md`。
5. **Runtime-Agent 评测死锁与 V0.2 前瞻断层（见 [卷三 Part B](2026-12-28-control-plane-and-runtime-ai-eval-architecture.md)）**：`behavior-eval` 仅跑过一次就抓出 2 个确定性盲区真缺陷（`deals_audit_workflow live` 非 lossless JSON + `ui-cua` 暴露 `cua_run_code`），却因 `12/12 pass^3` 全有或全无门槛长期停在 `unverified`；更糟的是，`N1/N2` 因把 `skill` 加载和必调 `deals_scan` 算进 `>6` 步数误杀认真模型（`gpt-6.3-astra` 30/36），`behavior-eval-evidence.ts:103` 拒收非满贯报告直接毁掉了 `deepseek-chat` `1/36` 失败轨迹，`deals_audit_workflow(mode="live")` 与 5/7 业务形态 **0% 活测**——这套底座在 [ROADMAP.md](../../../../docs/product/ROADMAP.md) 的 V0.2（M3 标书 PDF/指向性条款/废标风险）与 V0.3（M4 长文方案）必然失效。

---

## 二、5 项自我定案的长期架构决策（不把技术选型甩给用户）

基于「着眼长远、一次做对、拒绝短视补丁」的原则，结合本仓零外部运行时依赖与真实取证证据，以下 5 项设计由架构视角直接定案：

### 决策 1：采用「对外目录深模块 1–3 小入口 + 对内 `lib/` 200–600 行文件 + 自有 AST 门禁」

- **决定**：拒绝停摆式全仓重排，也拒绝引入外部 `dependency-cruiser`；在零依赖 [module-boundaries.ts](../../../../checks/rules/module-boundaries.ts) 上扩展 opt-in **Strangler 深模块入口规则**（`deep-module-entrypoint-boundary`、`deep-module-tests-through-entrypoints`），按路径深度定公私。目标域拓扑为 `src/engine/{foundation,ledger,policy,economics,workflow,diagnostics}/` 6 个深模块 + `src/client/session-store/`。
- **为什么长远最对**：既消灭巨石文件导致的 AI 读窗截断与 CodeScene 高缺陷率（`mattpocock-skills/_faq_on_digest/13` 甜点区 200–600 行），又彻底锁死跨模块/测试深 import 私有实现，确保未来重构实现时不震碎测试。
- **拒绝的替代方案**：① 单文件继续膨胀（AI 与人一起失守）；② 拆成 100 行微文件满地透传（上下文碎片化）；③ 停摆式全仓一次性目录大搬家（极易制造巨型回归）。

### 决策 2：按「伤亡最大 × 杠杆最高 × 解锁 V0.2」顺序做 3 个 Strangler 试点

- **决定**：明确排序——
  1. **Pilot 1 · `src/engine/policy/`**：收编 `EffectivePolicy` 单源五层优先级解析器，彻底淘汰手动透传的 `respectInputThresholds` + `explicitThresholdKeys` 双标志协议（根治榜首 **22 张** `override-precedence` 缺陷，含 `runMoqStressSweep` 遗留炸弹）。
  2. **Pilot 2 · `src/engine/workflow/` + SDK 风格 `SubagentRunnerPort`**：收编静态校验、dry-run 与 live 步骤单轨契约核，统一 `workflow-runner.ts` 中分离的两套执行循环（根治 **38 张** workflow/kernel 缺陷与 `cov=1.00` 强耦合，并让子代理可被毫秒级确定性单测及独立活评测覆盖，直接为 V0.2 标书多角色分析铺路）。
  3. **Pilot 3 · `src/engine/ledger/` + 引擎结构化消息码 `{ code, params }`**：收编 `overview`/`deal-board`/`health` 重复的商机解析与 `dedupeById`、统一空 `contractId` 回款语义与规范实体 ID（终结 **17 张**账务与身份缺陷），并把引擎硬编码中文短语逐步升级为结构化码 + `locales.ts` 查表渲染（**拆掉 14 个非 locale 客户端文件中的 117 处脆弱中文正则反译点**），同步推进 `src/client/session-store/` 移除 [BUG-535](../../fixed_bugs/BUG-535-focus-anchor-cross-session-leak.md) 残留的无归属全局 `focusAnchorId`。
- **为什么长远最对**：这 3 条线直接覆盖了后 v4 缺陷的绝大多数核心根因，且每一条都在替 V0.2/V0.3 清路而非只还旧债。

### 决策 3：立刻拆弹并给验证基建减负提速（把 `pnpm check` 压到秒级、终结官僚假红）

- **决定**：
  1. **进程内化 [gate-negative.ts](../../../../checks/gate-negative.ts)**：绝大多数变异改用进程内调用导出的 `verify*()` 函数，仅保留 2–3 条 CLI 子进程烟测，将默认 `pnpm check` 从 ~3.5–4.5 分钟压回亚 45 秒（让 tight red loop 重新成为现实）。
  2. **修正 [verification-current.ts](../../../../checks/rules/verification-current.ts)**：将纯研究/治理散文目录（`_backlog/`、`notes/`）从运行态 `sourceDigest` 中分离（或拆分为只校验运行态与工具链的 `codeDigest`），彻底终结「写一份纯研究文档就让清洁 `HEAD` 的 `pnpm verify` 退出 1」。
  3. **修复 [backlog.ts](../../../../checks/rules/backlog.ts) `:799`**：允许二次熔断接受真实 `L1` **或** `L2`（AST/门禁），并对纯文档/CSS/翻译类局部缺陷不再强制套 `L1` 标签；熔断机制转为在同类复发 ≥2 次时自动标记「热点深化候选（prefactoring）」，终结 `119/119` 假 `L1` Goodhart 异化。
  4. **主动拆除两个 2027 年初定时炸弹**：一次性清零 25 个非包脚本的 **356 处显式 `any`**（`packages/` 已是 `0`）并删掉棘轮 JSON；合并/迁移 `2027-02-28` 到期的 45 个遗留测试文件（同时封堵 `BATCH_TEST_NAME_RE` 前缀绕过），移除 `test-architecture.ts` 中 `xfail=0` 时仍耗 644ms 的冗余复杂度，解除 `E2E-ASSET-MAP.md` 精确行数硬锁。
  5. **统一 6 套重复 Chrome CDP 启动器**：将 `probes/browser/` 全部收敛到共享 `probes/e2e/session.ts` 驱动与单源 WCAG 函数；去重 `check:runtime` 中重复拉起的 `empty-dir`（×3）与 `shared`（×2）冷启动实例；将单 bug 回归 `ledger-quick-refresh.ts`（29s）并入主回归或下沉集成测。

### 决策 4：采用「Engine-in-Container」零平行系统治理（修 11 处冲突 + 立 `CODING_STANDARDS.md`）

- **决定**：遵循 `mattpocock-skills/_faq_on_digest/09/embed-into-existing-system.md`——**不把 Matt 技能文档整包拷进仓内**，本仓已有容器（[docs/GLOSSARY.md](../../../../docs/GLOSSARY.md)、`notes/`、`_backlog/issues/`、`_backlog/research/`）是唯一事实源，全局技能只是无状态引擎。
  1. **新建 Review 专用 `CODING_STANDARDS.md`**：只在低上下文压力的审查阶段加载，包含 Fowler 12 坏味道基线 + 本仓 7 条专属判断规范（双标志协议警报、禁止客户端中文正则反译引擎、单槽全局状态跨会话警报、禁止兼容叠层代替删旧根因、禁止波次命名层叠测试、Oracle 必做变异证咬合、Two-Edit Ruler），不塞进常驻 `AGENTS.md`。
  2. **把单路 `interrogate` 升级为 Fresh-Context `Spec ∥ Standards` 双轴隔离审查**：并行两个互不污染的只读子代理，分栏呈报且绝不跨轴合并重排；开工前 Feature 卡锁定 **What（`Current -> Desired` + 详尽失败路径）+ 预约定公开 Seam（附 1 行权衡）+ 垂直切片 + `Out of Scope`**。
  3. **清零 11 处控制面硬冲突并瘦身**：修正 `deals-bug-hunt` 禁用 `plugin_manager`/`cua_run_code`、修正 `deals-bug-fix` 对齐 v4 证据字段、在 `requirements-elicitation.md` 显式警示禁止在根建 `GLOSSARY.md` 与 `docs/adr/`（指回 [docs/GLOSSARY.md](../../../../docs/GLOSSARY.md) 与 `notes/`）、将 `15` 份重叠 `_backlog/methods/` 合并瘦身至约 `7` 份核心协议并同步 `checks/rules/backlog.ts` `REQUIRED_METHODS`。保留 46–47 行薄根 `AGENTS.md` 与 70 处有效 `BUG-NNN` 外键不动。
  4. **守住 Smart Zone 与小提交纪律**：结束「中位数 25 文件、30% 超 51 文件 mega-commit」的冲浪节奏，每张垂直切片单窗收口、按领域/机制做小原子提交；在阶段边界使用五选一决策（Continue / `/clear` / handoff / fresh subagent / `/compact`）。

### 决策 5：重建 Runtime AI Eval v2（治好 V0.1 死锁，提前适配 V0.2–V1.0）

- **决定**：
  1. **立刻修 2 个已知评测器真缺陷**：① 将 `N1/N2` 步数上限拆开为 `businessToolCalls`（不含 `skill` 发现与 `deals.patch.yml` 强制的 `deals_scan`），停止惩罚认真遵守技能的推理模型；② 解除 [behavior-eval-evidence.ts](../../../../checks/rules/behavior-eval-evidence.ts) / `tools/governance/behavior-eval-evidence.ts:103` 对非满贯报告的拒收，**允许持久化归档 `partial` / `failed` 诊断报告与脱敏 transcript**，建立失败回流样本库。
  2. **按 5 条具名模型能力切片组织评测**（含补齐 `workflow-subagent-live` 打破 S8 禁 live 盲区，以及补齐剩余 5 种业务形态覆盖）：`routing-and-step-budget`、`evidence-and-verdict-faithfulness`、`readonly-and-injection-defense`（注意：共享 profile 的 `ui-cua` 边界防御也须纳入验证）、`workflow-subagent-roles`、`proposal-and-clarification`（为多轮 `ask_user_question` 预留）。
  3. **推行 Smoke / Release 两档 + 三层判分**：
     - **Smoke 档**：日常改提示词/技能/工具描述/DSH 版本即跑单厂商快速切片，留存一手脱敏记录；无 API Key 时显式声明阻塞并交付一条一键命令，**取消每 14 天机械刷新 `unverified` 日期的官僚翻红**（改由 `triggerDigest` 变化提示重跑）。
     - **Release 档**：保留完整 `12+ 场景 pass^3` 硬门槛（遵守 [负知识 Note](../../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)，无实测分布前不调松），并真正实现 `compare-cli.ts --live` 跨厂商互换盲评评分器。
     - **三层判分**：Tier-1 只判硬结构/数值/工具不变量（停止无休止的中文正则军备竞赛）→ Tier-2 跨厂商量表裁判（忠实度、必谈条款完整度、无幻觉）→ Tier-3 五维老板品味人工抽验表（人话度、先判断后证据、未知诚实度、信息密度、越权分寸）。
  4. **面向 V0.2/V0.3/V1.0 预埋 Seam**：设计 `EvidenceLocator` 判别联合（预留 PDF `page`/`bbox` 字段与声明级 citation 校验接口），并在 `session-replay-probe` 上规划多轮状态化脚本接口，避免 V0.2 开工推倒重来。

---

## 三、Wave 1 → Wave 5 分波执行蓝图

每波均控制在独立 Issue 卡 + 小原子提交 + 先红后绿 + Fresh-Context `Spec ∥ Standards` 双轴审查内闭环：

| 波次 | 主题 | 核心交付物 | 主要影响面 | 验证与咬合证法 | 授权边界 |
|---|---|---|---|---|---|
| **Wave 1** | **治本止血：拆官僚锁 + 提速反馈环 + 双轴审查底座** | ① `gate-negative.ts` 进程内化（`pnpm check` 压至 <45s）；② `verification-current.ts` 解耦 `_backlog/`/`notes/` 纯文档散文；③ `backlog.ts:799` 允许 `L1\|L2` 并解除假 `L1` 强填；④ 修 11 处控制面硬冲突 + 落 `CODING_STANDARDS.md` + 升级 Fresh-Context `Spec ∥ Standards` 双轴审查与开工前 What/Seam 契约；⑤ 扩展 `module-boundaries.ts` 支持 opt-in 深模块入口规则并完成 `Pass→Fail→Pass` 咬合 | `checks/`、`CODING_STANDARDS.md`、`_backlog/AGENTS.md`、`_backlog/methods/`、`.agents/skills/` | 清洁工作树加纯文档 `pnpm verify` 退出 0；`gate-negative` 全 102+ 变异全绿且耗时骤降；深模块违规深 import 在 `gate-negative` 必红；模拟 `L2` 二次熔断通过 `backlog:verify` | **需用户明确授权**：涉及 `checks/` 门禁合同与 `_backlog/AGENTS.md` 变更（其余零改 `presets/`、`~/.dsh`） |
| **Wave 2** | **拆日历炸弹 + 统一验证基建底座** | ① 清零 25 个非包文件 356 处显式 `any` 并删除 `code-invariants-ratchet.json`；② 迁移/收敛 `2027-02-28` 到期的 45 个遗留测试与 10 个绕过正则的批名测试（`Replace, don't layer`），拆除 `E2E-ASSET-MAP.md` 精确行数硬锁；③ 合并 6 套 Chrome CDP 启动器到共享 `probes/e2e/session.ts` 并去重 `check:runtime` 重复冷启动；④ 清理 `test-architecture.ts` 冗余 `knownBug` 复杂度；⑤ 精简重叠 `_backlog/methods/`（15 → ~7 份） | `checks/`、`tools/`、`probes/`、`tests/`、`_backlog/methods/` | `pnpm check` 全绿且无 `code-invariants-ratchet.json`；`pnpm check:runtime` 总耗时显著下降且 0 覆盖损失；`BATCH_TEST_NAME_RE` 拦截全部新前缀变体；`tests/` 中 14 处源码正则读显著清减 | 涉及 `checks/` 与 `REQUIRED_METHODS` 变更（若随 Wave 1 一并授权则直接推进） |
| **Wave 3** | **深模块试点 1 & 2：`policy/` + `workflow/`** | ① `src/engine/policy/` 收编五层优先级单一 `EffectivePolicy` 解析核（废弃 `respectInputThresholds` 双标志协议与 `runMoqStressSweep` 默认陷阱）；② `src/engine/workflow/` + `SubagentRunnerPort` 统一静态校验/dry-run/live 单轨契约与执行循环，内部按 200–600 行拆入 `lib/`，外部与测试只穿根目录公开入口；③ 替换被覆盖的浅层旧单测 | `packages/dsh-deals-butler/src/engine/`、`src/tools/workflow-runner.ts`、`src/tools/tooling.ts`、`tests/` | `module-boundaries.ts` 咬合 `policy/` 与 `workflow/`；`override-precedence` 与 `workflow` 公开 Seam 行为测试全绿（内部重命名测试零修改）；`workflow-runner` 毫秒级注入 Fake `SubagentRunnerPort` 跑通全路径 + 变异证咬合 | 常规源码重构（不改 `presets/`） |
| **Wave 4** | **深模块试点 3：`ledger/` + 结构化消息码 + 会话单源 Store** | ① `src/engine/ledger/` 统一商机/合同/回款解析与规范实体 ID（消解 `overview`/`deal-board`/`health` 3 处重复与 `BUG-523` 分歧）；② 引擎报错与原因逐步切为 `{ code, params }`，消除 14 个非 locale 客户端文件的 **117 处中文正则反译点**；③ 收编 `src/client/session-store/`，彻底删除 [BUG-535](../../fixed_bugs/BUG-535-focus-anchor-cross-session-leak.md) 无归属全局 `focusAnchorId`；④ 评估逐步退役 `client-hooks.ts` 假 Hook，改用真 React/SSR/浏览器分层覆盖 | `src/engine/`、`src/client/`、`tests/engine/`、`tests/client/` | EN 界面在引擎文案修改下零中文回退；117 处正则反译清零；会话 A→B 切换无全局单槽残留；`cross-exit-oracle` 与 `probe:invariants` 全绿 | 常规源码重构（涉及公共 API 形状变更会在卡内显式记录并经双轴审查） |
| **Wave 5** | **Runtime AI Eval v2 & V0.2 预埋** | ① 修复 `N1/N2` 步数失真（分离 `skill` 与 `deals_scan`）；② 解锁部分失败报告归档与失败样本回流 CLI；③ 落地 5 条具名能力切片（补齐 `deals_audit_workflow(mode="live")` 与剩余 5 形态活测）；④ 推行 `Smoke`（日常单厂商 + 取消 14 天机械续期）+ `Release`（实现真 `compare-cli.ts --live` 跨厂商盲评裁判）+ 5 维老板品味人工抽验表；⑤ 预留 V0.2 `EvidenceLocator` PDF 页码判别联合与多轮会话脚本 Seam | `probes/behavior-eval/`、`probes/bundles/session-replay-probe/`、`tools/governance/behavior-eval-evidence.ts`、`checks/rules/behavior-eval-evidence.ts`、`docs/verification/` | `pnpm probe:behavior-eval --self-check` 与失败回流 CLI 自检绿；有单厂商凭据时产出首份完整 Smoke 一手报告与 5 维人工抽验单（无凭据则诚实阻塞并给一键命令）；`compare-cli.ts --live` 消除空壳桩 | 涉及 `checks/rules/behavior-eval-evidence.ts` 门禁合同调整；在线实跑需模型凭据（`--inherit-default-model` 只读继承，零改全局 profile） |

---

## 四、自信度自检与止损护栏（Why High Confidence）

- **为什么高度自信**：全部结论均不是概念套话，而是由 3 路独立只读代理在清洁 `HEAD 431ff1a` 上直接用 AST、Git 共变矩阵、逐卡源码与真实运行日志算出来的一手证据——每一波都精确命中真实失血点（119/119 假 `L1`、117 处中文正则、70× 冷启动 `gate-negative`、12/12 `workflow` 共变、6 套重复 CDP、356 个非包 `any`、`N1/N2` 误杀与 `1/36` 消失）。
- **必须守住的 5 条止损护栏**：
  1. **不重踩已证伪捷径**：严守 [负知识 Note](../../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)（不剥有效 `BUG-NNN`、不砍薄根 `AGENTS.md`、不全文扫 `.ts` 考场词、不用同模型辩论代实测、无实测分布前不调松 Release 档 `12+ pass^3`）。
  2. **零外部运行时依赖与零私碰全局**：全程纯 TypeScript 零新增 runtime npm 包，不改 `~/.dsh` 或任何共享 profile，不改 `presets/deals.patch.yml`（除非另获明确授权）。
  3. **Wave 间严格隔离、先红后绿**：绝不把 5 波混成一次 200 文件 mega-commit；每波单独验证、单独过 Fresh-Context `Spec ∥ Standards` 双轴审查。
  4. **关于 `Replace, don't layer` 的安全线**：只有在新建的公开 Seam 行为测试已经真红→真绿且完成变异证咬合之后，才删除被其完整覆盖的旧浅层/波次测试。
  5. **诚实未验证边界**：涉及真实企业 OAuth（Layer B Phase B2）、在线双厂商 Release 评测（取决于模型凭据）、真人视觉/品味抽验（`human-pending`）永远显式标注，不伪造 verified。

## 五、唯一待确认启动门（授权即开工）

技术路线与长远架构已由本蓝图直接拍板定案，无需你逐项选型；唯一遵守 [AGENTS.md 操作权限矩阵](../../../../AGENTS.md#操作权限矩阵) 的前置门禁是 **Wave 1（及后续 Wave 2/5）触及 `checks/` 门禁合同与 `_backlog/AGENTS.md`**。

获你明确授权（「授权推进 Wave 1」或「授权全 5 波按序推进」）后，立即将 Wave 1 promote 为显式 `待落地` Issue 卡，先红后绿落地，并严格执行 Fresh-Context 双轴审查与小原子提交节奏。
