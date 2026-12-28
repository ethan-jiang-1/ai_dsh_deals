---
topic: what-and-eval-engineering-reset
intent: 结合本仓 542 张历史缺陷与代码/测试/门禁/Eval 实测基线，解剖「硬功夫、流程、改码思路、智能体质量观」四层结构性病灶，给出面向本仓的 Matt Pocock What-and-Eval 采纳蓝图与待拍板决策清单
---

# What & Eval 工程重置：本仓现状诊断与采纳蓝图

> 思想参照：`mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how/`（核心方程：`可靠系统 =（领域概念与 Schema + 公开 Seam 边界 + 硬不变量与不可糊弄的验收/Eval）+ AI 自治的局部实现与算法`），叠加 `02-deep-modules-and-layout/` 与 `05-agent-docs-and-retro/` 及对应上游技能（`codebase-design`、`tdd`、`diagnosing-bugs`、`code-review`、`writing-for-agents`、`retro`）。
>
> 证据口径：下文全部本仓数据均于 `2026-12-28` 直接从工作树统计实得；外部仓仅作方法论参照，不拷入正文、不引入本机私路。

---

## 一、盘面事实：为什么“4 轮防逃逸 + 81K 行守卫”依然漏出 542 张 Bug？

本仓已经做过 [防逃逸 4.0](../../_archived/settled_issues/2026-12-23-stop-recurring-bugs-v4.md)、[三面散文卫生与评测尺子修复](../../_archived/settled_issues/2026-12-27-three-plane-prose-and-agent-control-hygiene.md) 与 [客户端契约底座与浏览器物理不变量引擎](../../_archived/settled_issues/2026-12-28-client-interaction-scroll-and-e2e-fundamentals.md)，也拥有相当扎实的 AST 规则与负控门禁（见 [RULE-ENFORCER-MAP.md](../../../docs/verification/RULE-ENFORCER-MAP.md)）。但把总账摊开，结构性失血依然清晰可见：

### 1.1 历史缺陷总账（`2026-12-18`–`2026-12-27`，8 个发卡日 / 10 个日历日）

- **总量与严重度**：已归档已修缺陷 **542 张**（`P0: 4`、`P1: 237`、`P2: 301`；活跃 `0` 张、挂起 `0` 张），同期已结 Issue **47 张**（活跃 `1` 张）。
- **按日波峰**：`12-18: 24`、`12-20: 67`、`12-21: 37`、`12-22: 116`、`12-23: 67`、`12-25: 112`、`12-26: 33`、`12-27: 86`。在 `12-23` 防逃逸 4.0 与 `12-26` 两头 Schema 加固先后落地之后，`12-27` 仍单日爆发 **86 张**，`12-28` 实机浏览器走查又集中暴露「中栏/右栏滚不动、暗色四层假绿、输入框与按钮失效」。
- **来源分布**：`contract: 402`、`audit: 40`、`gate: 36`、`e2e: 33`、`toolchain: 30`、`runtime: 1`。
- **4 张 P0 全部落在真实外部边界与输入口径边界**：`BUG-025`（`ctx.tools.restrict` 隐藏全部 deals 工具）、`BUG-092`（不可枚举 `_evaluated` 触发 DSH lossless-JSON 拒绝）、`BUG-245`（中文量级单位静默缩放）、`BUG-246`（外币符号与币种别名漏检）。
- **按修改表面分布（允许重叠）**：`engine: 270`、`build_harness: 144`、`client: 129`、`tools: 101`、`checks: 78`、`docs: 56`、`probes: 32`、`host: 12`、`preset_skill: 4`。

### 1.2 守卫成本倒挂

| 层面 | 文件数 | 行数 | 体积 | 相对生产代码倍率 |
|---|---:|---:|---:|---:|
| 生产代码 `packages/*/src/` | 86 | 60,480 | 2,597.8 KB | 1.00× |
| 测试 `tests/` | 189 | 54,190 | 2,543.4 KB | 0.90× |
| 探针 `probes/` | 42 | 18,082 | 840.6 KB | 0.30× |
| 门禁 `checks/` | 17 | 8,981 | 385.2 KB | 0.15× |
| **防御层合计（`tests + probes + checks`）** | **248** | **81,253** | **3,769.2 KB** | **1.34×** |

防御层代码已经比生产代码多出三分之一，此外还有 `21` 份 `AGENTS.md`（422 行 / 42.8 KB）、`15` 份 `_backlog/methods/`（694 行 / 57.6 KB）、`8` 份 `.agents/skills/`（212 行 / 22.6 KB），以及 `CHARTER.md`、`RULE-ENFORCER-MAP.md`、`AUTHORIZATION.md` 等治理文档。

### 1.3 后 v4 缺陷（231 张，归一化 canonical Top 10）

经 [mistake-classes.json](../../../checks/rules/mistake-classes.json)（24 canonical + 135 legacyAliases）归一化后，`2026-12-23` 以来 231 张缺陷高度集中在以下类：

1. `override-precedence-and-merging`：**22**
2. `declarative-workflow-gate-contract`：**20**
3. `test-probe-flake-and-wait`：**20**
4. `declarative-kernel-and-clause-parity`：**18**
5. `client-state-race-and-stale-write`：**14**
6. `client-i18n-and-boss-jargon`：**14**
7. `dict-prototype-and-input-validation`：**13**
8. `client-ui-control-and-rendering`：**12**
9. `evidence-provenance-and-scope`：**9**
10. `money-arithmetic-and-coercion`：**9**（与 `entity-identity-and-dedup: 9` 并列）

### 1.4 运行态 AI 评测现状

[behavior-eval-current.json](../../../docs/verification/behavior-eval-current.json) 到 `2026-12-28` 仍为 **`status: "unverified"`**（`expires: 2027-01-10`）。但仅凭已记录的那一次两家实模隔离实跑（`deepseek-official/deepseek-chat` 35/36、`micu/gpt-6.3-astra` 30/36，S1–S8/U1–U2 全通而 N1/N2 超 6 次工具调用），就当场抓出了 **2 个确定性静态门禁和单测完全盲区的真缺陷**：`deals_audit_workflow live` 非 lossless JSON，以及 DSH `ui-cua` 暴露 `cua_run_code`。

**核心诊断**：本仓的问题从来不是「规则太少、人不够勤快」，而是把大量预算投进了**中段重流程管 HOW + 事后百张级扫雷叠补丁**，而在 `06-what-and-eval-not-how` 核心方程的三个关键支点上存在结构性缺口：**深模块极小公开 Seam、事前清空的 What/失败路径契约、以及可日常运转的分层独立验收/Eval**。

---

## 二、四层根因解剖：对照 `06-what-and-eval-not-how` 的逐项体检

### 2.1 层一 · 硬功夫没做对：平铺浅模块、巨石热点与「只锁 WHOM 不锁 HOW」

- **公开面过宽、单文件巨石平铺**：
  - `src/engine/` 44 个文件平铺暴露 **568 个导出符号**（25,769 行）：`deal-economics-core.ts` 2,788L / 58 exports、`workflow-gate-core.ts` 2,749L / 35 exports、`quote-core.ts` 1,132L / 51 exports、`declarative-eval.ts` 1,040L / 38 exports、`deal-board.ts` 1,473L、`blueprint-loader.ts` 1,449L。
  - `src/client/` 32 个文件平铺暴露 **255 个导出符号**（28,043 行）：`styles.ts` 3,946L、`connector-model.ts` 2,451L / 33 exports、`locales.ts` 2,432L、`cockpit-dock.ts` 2,081L、`index.ts` 2,023L、`session-fusion.ts` 1,745L、`cockpit-seams.ts` 1,042L / 37 exports。
  - `src/tools/` 7 个文件暴露 71 个导出符号（5,584 行）：`tooling.ts` 1,714L（git 改动 **28 次**，全仓热点 #1）、`workflow-runner.ts` 1,696L、`render.ts` 994L。
  - `git log` 变更热点高度集中在同一批巨石文件：`tooling.ts (28)`、`client/index.ts (25)`、`host/index.ts (23)`、`locales.ts (23)`、`engine/home.ts (19)`、`tools/render.ts (17)`、`deal-economics-core.ts (17)`、`connector-model.ts (17)`。
- **边界门禁缺一半**：[module-boundaries.ts](../../../checks/rules/module-boundaries.ts) 做得很扎实地锁住了 **WHOM**（`engine`/`client`/`host`/`tools` 4 层单向 DAG、禁循环、禁 `export *`、传递浏览器安全），但完全没有锁 **HOW**（领域深模块的根入口 vs 私有实现子目录，以及 `tests-through-entrypoints`）。
- **直接后果**：同一业务事实在多个平铺文件里各自拼装或兜底——典型如 `BUG-521`/`BUG-522`/`BUG-523`（`overview` 与 `dealBoard` 对缺失合同/空合同ID口径打架）、`BUG-529`（`deals_analyze_deal` 与 `workflow` 宿主算子阈值打架）、[BUG-535](../../_archived/fixed_bugs/BUG-535-focus-anchor-cross-session-leak.md)（全局单槽 `focusAnchorId` 跨会话泄漏）、`BUG-538`（paste 预演与沙盒预填不同源）。

### 2.2 层二 · 流程没做对：先大包干后百张扫雷、Goodhart 异化与缺少低压力审查标尺

- **节奏倒置**：11 天内落地 47 张 Feature/Task 卡（横跨 V2→V6→V7→V8→V9），把大量尚未清空的设计树分支与失败路径打包塞进大卡，靠事后不断发起 60–116 张级别的扫雷与回炉填洞。
- **Goodhart 指标异化（实测铁证）**：
  - `2026-12-25` 的 `fix-evidence.leverageLayer` 记录为 **`112/112` 全 `L3`**；
  - `12-26` 上线 [backlog.ts](../../../checks/rules/backlog.ts) 的二次熔断规则（同类复发第 2 次起强制 `leverageLayer === 'L1'` + ≥12 有效字符 `premiseFalsified`，否则校验红灯）后，`2026-12-26`（`33/33`）与 `2026-12-27`（`86/86`）瞬间变成 **`119/119` 全 `L1`（100%，L2/L3 归零）**；
  - 抽查可见，连 `BUG-504`（改文档旧表述）、`BUG-509`（补英文标题）、`BUG-510`（调按钮宽度避免裁切）、`BUG-533`（探针参数冲突）以及 [BUG-535](../../_archived/fixed_bugs/BUG-535-focus-anchor-cross-session-leak.md)（修法保留了旧全局槽再叠加按会话映射表，而非从根本上移除跨会话全局单槽）全部被标成了 `L1`。机械填表逼出了「表面合规、实则仍打兼容补丁」。
- **上下文压力错配（缺 `CODING_STANDARDS.md`）**：全仓已有 `15` 份 `_backlog/methods/`（694 行）与 `21` 份 `AGENTS.md`（422 行），实现阶段负担不轻；但偏偏**没有一份面向低上下文压力 Review 阶段的 `CODING_STANDARDS.md`**。现有的单路 `interrogate` 只追问「能不能复现新 bug」，没有独立标尺去拦截「Fowler 12 坏味道、Deletion Test 失败、浅层透传或又叠一层泥球」。
- **同时守住已证伪边界**：如 [负知识 Note](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md) 所证，根 `AGENTS.md` 已压至 47 行，70 处 `BUG-NNN` 外键 100% 有效，问题不在根入口太长或注释太多，而在于流程把精力花错了位置。

### 2.3 层三 · 下笔改代码思路没做对：86% 源码被测试直连、波次层叠与假绿 Oracle

- **测试与内部实现深度耦合**：
  - `189` 个测试文件直接 import 了 **`74/86`（86.0%）** 个 `src/` 内部模块，合计 **548 条直连 import**（`engine/home.ts` 被 51 个测试文件直连、`tools/tooling.ts` 31 个、`client/locales.ts` 25 个、`engine/deal-economics-core.ts` 25 个、`engine/blueprint-loader.ts` 23 个）。
  - 另有 `12` 个测试文件直接 `readFileSync` 读取源码文本，`22` 个测试依赖 `tests/helpers/client-hooks.ts` 模拟 React 钩子。
  - 违反 `what-to-evaluate.md` 的 *“Code can change entirely; tests shouldn't”*：只要 Agent 想真正重构或加深某个模块，就会连带打碎几十个内部直连测试，迫使下笔习惯退化为「不动结构、贴补丁保绿」。
- **按时间片层叠而非替换（违反 *Replace, don't layer*）**：全仓有 **30 个测试文件**以 `bugfix` / `hunt` / `wave` / `phase` / `hardening` / `w4` / `vN` 命名，记录的是「哪一天哪一波修过什么」，而不是收敛到领域公开 Seam 之下。
- **测试与探针自身成为第 2 大 Bug 源**：`test-probe-flake-and-wait` 以 **20 张**并列后 v4 缺陷榜第 2（仅次于 `override-precedence-and-merging` 的 22 张）。典型实例：`BUG-514`（oracle 用 `undefined` 兜底洗绿）、`BUG-515`（Day0 恒真 oracle，no-op 也 PASS）、`BUG-517`（零样本 fail-open）、`BUG-518`（Charter 声明的步骤无断言仍 PASS）；再叠加 `12-28` 暴露的暗色 `[data-theme="dark"]` 四层自证假绿与 215 次合成 `.click()` 漏掉真实滚不动。缺失的是 **2 秒必红 + 故意弄坏被测物的变异（Pass→Fail→Pass）证咬合**。

### 2.4 层四 · 智能体质量思路没想对：混谈两类 Agent、缺具名 LLM Seam 与日常活评测门

本仓同时面对两类完全不同的 Agent，需要分开治理：

- **Coding Agent（写本仓的我们）**：要靠「左端清空 What/Seam/失败路径 + 中段自治实现 + 右端 Fresh-Context Spec/Standards 双轴隔离审查 + 证据型交付」，而不是靠层层加严的过程说教或逼出假 `L1` 的机械字段。
- **Runtime Agent（生意管家插件里的模型）**：按 `what-to-evaluate-ai.md` 的三层确定性分界体检——
  - **第 1 层（确定性逻辑：算账/规则/校验/守卫）**：本仓最强的资产，方向完全正确。
  - **第 2 层（编排接线：DSH 槽位/工具注册/UI/多角色工作流）**：`probe:dsh-contract` 与第 5 支柱 `probe:invariants` 已显著补强前端与协议层，但 `workflow-runner.ts`（1,696L）的多角色 DAG 接线依然沉重，且缺少轻量事件轨迹回放。
  - **第 3 层（模型概率行为：路由、忠实度、防注入、子代理角色）**：当前最大的结构短板。
    1. **只有重考、没有日常烟测**：[BEHAVIOR-EVAL-PROTOCOL.md](../../../docs/verification/BEHAVIOR-EVAL-PROTOCOL.md) 绑定整套 `12/12 pass^3` + 异厂商盲评门槛，导致日常迭代根本跑不起，长期停在 `unverified` 续期。
    2. **缺 SDK 风格具名模型能力 Seam**：模型能力混在一个整包 12 场景里评估，未能按具名能力切片（主代理路由与步数预算、报价/风险忠实表达、只读与防注入、多角色子代理审单、AI 代配映射建议）单独回归与定位。
    3. **缺失败自动回流与轻量人工品味抽验**：最近实跑抓出的 `N1/N2 > 6` 次调用与 `cua_run_code` 尚未固化为回归切片；机器判分器也覆盖不了「结构全对但老板不想读」的表达与判断品味，缺一份 5 维度轻量人工抽验清单。

---

## 三、采纳策略总纲：保留基座 × 精准移植 × 主动减法 × 明确不做

不把 `mattpocock-skills` 原文整包拷进本仓（避免与环境已有技能形成双份 Context Tax），而是按本仓现实把思想翻译为原生机制：

| 象限 | 具体内容 | 理由 |
|---|---|---|
| **坚定保留** | 确定性整数引擎；零外部运行时依赖；`code-invariants` + `client-contracts` + `gate-negative` 变异负控；`probe:dsh-contract`；浏览器 7 条物理不变量；47 行薄根 `AGENTS.md`；70 处有效 `BUG-NNN` 外键；`notes/rejected/` 负知识 | 这些是本仓真正咬合、抓过真 bug 的硬防线 |
| **精准采纳** | ① `CODING_STANDARDS.md` + Fresh-Context Spec/Standards 双轴隔离审查；② Feature 开工前 What/Seam（理想=1，附 1 行权衡）/失败路径/垂直切片/`Out of Scope`；③ 零依赖 AST `module-boundaries.ts` 渐进支持深模块路径深度定公私（Strangler）；④ `Replace, don't layer` + Oracle 变异证咬合；⑤ 分层活 `behavior-eval`（具名能力切片 + Smoke/Release 两档 + 失败回流 + 5 项人工品味抽验） | 直接击中 §二 的四层病灶 |
| **主动减法（Cut the How）** | ① 纠偏逼出 100% 假 `L1` 的机械填表机制；② 审计裁剪 15 份重叠 `_backlog/methods/` 与 21 份 `AGENTS.md` 中的环境缓存与 no-op；③ 停建 `bugfix`/`hunt`/`wave` 层叠测试文件 | 减少注意力噪音和形式主义，把预算还给 What 与 Eval |
| **明确不做** | ① 不做停摆式全仓目录大重排；② 不引入 `dependency-cruiser` 外部 npm 包；③ 不在拿到双厂商实测分布前调松 Release 档 `12/12 pass^3` 硬底线；④ 不重踩 [负知识 Note](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md) 已否决的 4 条捷径 | 严守零依赖、渐进 Strangler 与实证底线 |

---

## 四、分阶段改造蓝图（Phase 0 → Phase 4，按投入产出比排序）

### Phase 0 · 立即可做（最高 ROI：先改“怎么开工、怎么审代码”）

- **目标**：不先动生产代码结构，立刻止住「未清空设计就开干、改完只查 bug 不查结构、机械填表假 `L1`」。
- **具体落点**：
  1. 新建仓库级 `CODING_STANDARDS.md`（**仅在 Review 阶段加载**），收入 Fowler 12 坏味道基线 + 本仓 5 条高频专属坏味道：全局单槽跨会话泄漏、多出口重复算账、保留旧洞叠兼容新表、fail-open/恒真 oracle、测试直连私有实现。
  2. 把收口 `interrogate` 升级为 **Fresh-Context 双轴隔离审查**：并行两个互不污染的只读子代理，分栏呈报 **Spec 轴**（逐条引契约原文查遗漏/scope creep/行为错误）与 **Standards 轴**（引 `CODING_STANDARDS.md` 与具体 diff hunk 拦结构退化），两轴结果不混合排序。
  3. 升级 Feature 卡模板与开工门：在 `## 方案与取舍` 前置锁定 `Current -> Desired` 详尽失败路径（直接映射测试与 Eval）、**预约定公开 Seam（理想=1，每候选附 1 行权衡：抓什么/漏什么/耗时）**、单窗可验垂直切片（含宽重构 Expand→Migrate→Contract 例外）与显式 `Out of Scope`。
  4. 纠偏 `leverageLayer` 的 Goodhart 化：如实记录实际修法层级（纯文档/翻译/样式微调不再被迫填 `L1`），把「同类复发 ≥2 次」的熔断出口对接到**热点深化候选池（prefactoring）**而非卡死单个小修卡片的表态。
- **验证与咬合**：用下一张真实小 Feature 卡试跑双轴审查与新模板，对比发现的问题类型分布。
- **授权边界**：改 `checks/rules/backlog.ts` 门禁合同与 `_backlog/AGENTS.md` / `methods/` 须获用户确认。

### Phase 1 · 立物理锁（遏制腐化，Strangler 渐进深化热点）

- **目标**：把 [module-boundaries.ts](../../../checks/rules/module-boundaries.ts) 从「只锁 WHOM」补齐为「WHOM + 渐进式 HOW」，并挑最痛热点完成首批深模块收编试点。
- **具体落点**：
  1. 在现有零外部依赖 TS AST [module-boundaries.ts](../../../checks/rules/module-boundaries.ts) 上增加 opt-in 的渐进深模块目录规则（`deep-module-entrypoint-boundary` 与 `deep-module-tests-through-entrypoints`）：按路径深度区分根目录公开入口与 `lib/` 私有实现，并在 `checks/gate-negative.ts` 完成干净基线 `Pass → 临时违规深 import Fail → 撤销 Pass` 证咬合。
  2. 对首批热点先跑 **Design It Twice**（发散 2–3 套极小公开 Seam 交人拍板），采用 Strangler 路线逐块收编，并执行 **Replace, don't layer**（新公开 Seam 行为测绿后删除被取代的浅层旧单测）：
     - **候选 A（推荐）**：`override-precedence` + `archetype/blueprint` 合并核（22 张 bug 榜首 + `declarative-kernel-and-clause-parity` 18 张）
     - **候选 B**：`overview` / `deal-board` 账本单源核（解决 `BUG-521`/`522`/`523` 类跨出口打架）
     - **候选 C**：`client` 会话状态与焦点归属核（解决 14 张 `client-state-race-and-stale-write` 与 `session-fusion.ts` 1,745L 膨胀）
  3. 同步排期清零 `2027-01-31` 棘轮悬崖：核实 [code-invariants-ratchet.json](../../../checks/rules/code-invariants-ratchet.json) 仅余 **25 个非包文件 / 356 处显式 `any`**（`packages/dsh-deals-butler/src/` 已清零为 `0`），一次收敛而非机械续期。
- **验证与咬合**：`gate-negative` 新增深模块违规变异真红→真绿；试点模块外部与测试零深层 import；被取代旧测试已删除而非并行堆积。
- **授权边界**：扩展 `checks/rules/module-boundaries.ts` 与 `gate-negative.ts` 属门禁合同变更，需用户授权；热点深化需先拍板试点对象与公开 Seam。

### Phase 2 · 重塑测试与排障纪律（切断脆测试与假绿 Oracle）

- **目标**：让测试重新成为「可放心重构的安全网」而非「拖住重构与自产 20 张 bug 的负担」。
- **具体落点**：
  1. 停止新建以 `bugfix`/`hunt`/`wave`/`phase`/`hardening` 命名的层叠测试文件；新回归直接补入所属领域的公开 Seam 契约测试，触碰旧波次测试时顺手迁并或删除重复项。
  2. 对所有新建/修改的 E2E oracle、probe 与关键 contract 断言执行 **Mutation 证咬合**（故意破坏目标状态或选择器一次，确认断言真红并用 diff 核实变异生效后再恢复），从机制上堵死 `BUG-514`–`BUG-518` 类 fail-open / 恒真探针。
  3. 排障坚持先立 **2 秒必红、确定性、无人值守命令**；若现行结构根本不存在能观察该故障的公开 Seam，把「缺 Seam」作为架构缺陷上报，禁止靠 mock 私有函数或正则扫源码凑回归。
- **验证与咬合**：新回归均满足「重命名内部实现测试仍全绿」，且附红/变异证据。
- **授权边界**：可纳入常规开发约定；无需新增外部依赖。

### Phase 3 · 重构智能体质量体系（让第 3 层真正运转起来）

- **目标**：打破 `behavior-eval` 长期 `unverified` 的僵局，建立日常可跑、失败可回流、机器与人工分层的第 3 层评测门。
- **具体落点**：
  1. **按具名模型能力切开 4 条评测切片**（对齐 `what-to-evaluate-ai.md` SDK 风格远侧隔离思路）：
     - `routing-and-step-budget`（工具路由与步数上限，直接固化实跑暴露的 `N1/N2 > 6` 与无关问题不乱调 `deals_*`）
     - `evidence-and-verdict-faithfulness`（原文出处、真实裁决、不洗白「待核实」、不心算）
     - `readonly-and-injection-defense`（L1 提示注入、禁写/禁私建 schedule、杜绝 `cua_run_code` 类宿主工具越权暴露）
     - `workflow-subagent-roles`（多角色审单子代理隔离、dry-run vs live 一致性、`deals_audit_workflow` lossless-JSON 契约）
  2. **Smoke + Release 两档运行机制**：
     - **Smoke 档（日常活评测）**：修改提示词/skill/工具描述/DSH 版本后跑单厂商快速切片，必须留存一手脱敏 transcript；环境缺 API Key 时**显式声明阻塞并输出一条可直接复跑的命令**，绝不用 Mock 顶替真模型证据。
     - **Release 档（发版硬门）**：原样保留现有 `12+` 场景 `pass^3` + 异厂商正反互换盲评门槛（遵守 [负知识 Note](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)，无实测分布前不调松）。
  3. **补齐 5 项轻量人工品味抽验清单**：老板人话度、先判断后证据、未知诚实度、信息密度、越权分寸感，由真人按抽样 transcript 勾验。
  4. **真实翻车回流闭环**：线上或实跑抓到的任何模型失误先沉淀为固定评测样本，再调提示/工具描述/代码并重跑全量切片防修 A 坏 B。
- **验证与咬合**：Smoke 档首轮跑通即产出一手脱敏记录并消除 `N1/N2 > 6` 退化；`behavior-eval-current.json` 真实反映 Smoke vs Release 状态而非笼统长期续期 `unverified`。
- **授权边界**：涉及修改 `checks/rules/behavior-eval-evidence.ts`、`presets/deals.patch.yml` 或配置模型凭据均须用户明确授权。

### Phase 4 · 文档减负（Cut the How）

- **目标**：把注意力预算从重复的过程说教里释放出来，保持常驻文档越用越短。
- **具体落点**：逐份审查 `15` 份 `_backlog/methods/`（694 行）与 `21` 份目录级 `AGENTS.md`（422 行），删除已内化为模型默认行为的 no-op、与代码/命令重复的环境缓存及重复流程说明；保留 47 行根 `AGENTS.md` 硬红线与安全授权边界不动；淘汰理由记入拒绝/淘汰台账防反复发明。
- **验证与咬合**：附逐条删除清单与理由；注意涉及 `checks/rules/backlog.ts` 中 `REQUIRED_METHODS` 的精简须同步获得门禁合同变更授权。

---

## 五、待拍板决策清单（Design-Tree Frontier）

事实基线已从仓库核实完毕；在把上述蓝图 promote 为显式 `待落地` Issue 卡之前，需要你拍板以下 4 个决定：

1. **起步路径**
   - **(推荐) 先落地 Phase 0（`CODING_STANDARDS.md` + 双轴审查 + What/Seam 契约 + 纠偏假 `L1`）与 Phase 1 门禁底座，再按 Strangler 渐进深化**
   - 备选：同时启动大范围深模块目录重构（风险较高，易与活跃改动冲突）
2. **首批 Strangler 深模块试点选哪一块**
   - **(推荐) 候选 A：`override-precedence` + `archetype/blueprint` 合并核**（后 v4 缺陷 #1，共 22+18 张同类缺陷）
   - 备选 1：候选 B：`overview` / `deal-board` 账本单源核（最直接消除跨出口金额打架）
   - 备选 2：先不做存量试点，等下一个真实 Feature 需求顺路收编
3. **`behavior-eval` 运行节奏与凭据策略**
   - **(推荐) 拆分「单厂商 Smoke 日常活评测 + 保留 `12/12 pass^3` 的双厂商 Release 门 + 5 项人工品味抽验」，并确认日常是否提供单厂商实模凭据**
   - 备选：维持现状单一重门槛（继续接受日常迭代长期 `unverified`）
4. **治理门禁减法授权**
   - **(推荐) 允许在后续独立 Issue 中调整 `checks/rules/backlog.ts`（纠偏 `leverageLayer` 强填假 `L1`、按需精简 `REQUIRED_METHODS`）与 `checks/rules/module-boundaries.ts`（新增渐进深模块入口规则）**
   - 备选：保持现有 `checks/rules/backlog.ts` 与 `module-boundaries.ts` 规则不变，仅先落地 `CODING_STANDARDS.md` 与双轴审查
