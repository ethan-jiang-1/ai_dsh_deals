---
topic: what-and-eval-root-mechanics-reset
intent: 总纲：对 HEAD 4943dd6 做四路取证与复核，揭示 Round 4 后仍存在的 4 大结构倒置、置信度分级、5 倍提速执行架构、永久经验内化设计，以及 5 张待落地 issue 的 DAG 与授权边界
---

# What & Eval 深度剥洋葱总纲：反 Goodhart、真牙齿、快闭环与可实跑 AI 评测

> 快照基线：`HEAD = 4943dd6`（2026-12-29，Round 4 已归档）。全部原始数字、AST 计数、文件行号、实跑输出与缺陷明细见 [一手取证总账](2026-12-29-forensic-evidence-ledger.md)。
> 外部思想锚点：`mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how/`、`mattpocock-skills/docs/engineering/{codebase-design,tdd,retro}.md`、`mattpocock-skills/docs/productivity/writing-for-agents.md`、`mattpocock-skills/skills/engineering/{diagnosing-bugs,implement-spec}/SKILL.md` 及 `mattpocock-skills/_faq_on_digest/{09,10,11,12,13}`。

---

## 1. 与前四轮的零重复查重与核心悖论

| 轮次（提交） | 主目标 | 留下的真资产 | 留下的核心盲区 |
|---|---|---|---|
| Round 1（`0a2eb43`） | 五波工程重置 | 非包 `any` 清零、CDP 共享驱动、`i18n-codes` Rule 8、目录深模块试点、Eval v2 骨架 | 防御/生产比反升（`1.363× → 1.373×`）；319 文件巨型提交；`loadWorkspaceLedger`/`loadEvidence` 零生产调用 |
| Round 2（`935ee5f`） | 六卷取证 + E1 | `gate-negative` `--only` 收窄；定位两大倒置直觉与 3 轨 9 切片蓝图 | 9 切片仅落 1 片；未测业务测试牙齿；未触及审查跳过激励 |
| Round 3（`e9c22cc`） | `quote-core` 变异抽检 | 证明 97.18% 行覆盖仅杀 6/20 变异；补 10 边界测与 `test-teeth.ts` | 只覆盖 `quote-core.ts` 1 文件且未接入 `pnpm check`/CI |
| Round 4（`4943dd6`） | 再打包推进 54 提交 / 51 卡 | E2 读表收敛、E3 S9 回执、A1 吞超时与 `verified ?? 0`、A2 散文减字节、C1–C3 并发/V0.2 契约、B1-1..3、B2-1..4/6、B3-2、B4-2 | 明确声明「不做第 4 份大研究」；最终用「部分落地 + 放弃」收口，自身**直接制造了新的回归与刷榜** |

**`HEAD = 4943dd6` 暴露的核心悖论（四轮之后首次全量量化）：**

1. **防御/生产比四连升**：`1.363×`（`431ff1a`）→ `1.373×`（`0a2eb43`）→ `1.383×`（`e9c22cc`）→ **`1.414×`（`4943dd6`，89,128 / 63,013L；含全部 `tools/` 为 `1.488×`）**。四轮「减债」净增防御代码 `+6,794L`，而生产 `src/` 仍有 **26/132 文件 >800L，占 59.4%（37,400L）**。
2. **Round 4 自身带入新缺陷**：
   - `272a6bf`（B1-3，跳过审查且 0 新测试）带入 **P0 条件 Hook 崩溃**与重试后永久失效缓存；
   - `C1-2` 拆掉 `deals_analyze_deal` 的强类型 JSON Schema、并用 `relaxSchemaAdditionalProperties` 把 `additionalProperties: false` 洗白为 `true`，同时令 `deals_archetypes(action="stress")` 彻底失去运行态校验；
   - `C1-1` `deals_audit_workflow({ quoteId })` 漏传 `archetypeRegistry`、丢弃 `historyBaseline`/`evidence`/`unknowns`，并让 `dry-run` 与 `live` 返回契约漂移；
   - `E2` `loadWorkspaceLedger()` 提前算完 3 组零调用汇总（单次 `buildHomeSnapshot` 中 `summarizeOpportunityRecords` 跑 4×、`loadHybridIntakeConfig` 跑 3×），缺 `rootDir` 守卫且 `asOf` 校验晚于磁盘 I/O；
   - `B1-2` 遗留 `pendingSeedDraftId` 双写源。
3. **Round 4 出现制度性失灵**：51 张已结卡中 **#1–#22 通过、#23–#51 连续 29 张 `审查：跳过`**（含 94 文件 B2-6 重构与 P0 提交 `272a6bf`）；**B2-6 为凑「每文件 ≤15」将 3 个宽桶拆成 21 个顶层文件，唯一导出符号 `193 → 193`（0 删除）**，`policy/` 总槽位反增 `66 → 81`（监控面 `40 → 55`）；`behavior-eval` 膨至 **10,001L**（80 条中文散文正则）却实跑证实 **10/10 FP + 10/10 FN（含 `F8` 正例事实颠倒）**，且真模型运行仍为 **0 次**。

这回答了你的根本追问——**不是模型不够努力，也不是文档规则不够多，而是当前仓内有 4 条深层结构倒置在主动奖励刷榜、文书剧场和假绿，同时惩罚真正的高杠杆工程动作。**

---

## 2. 四大深层结构倒置（对照 `06-what-and-eval-not-how` 与原典）

### 倒置 1（流程）· 强制文书剧场，放任质量真门可选

对照 `mattpocock-skills/docs/productivity/writing-for-agents.md`（删除 `no-op`、降低常驻噪音）与 `mattpocock-skills/_faq_on_digest/11`（写时节流、防腐化）：

- **每张卡的文书税压垮小切片**：`checks/rules/verification-current.ts:174-180` 在 A2-2 排除散文 digest 后仍硬锁 `counts.{issues,bugs,notes,methods}` 精确相等，逼迫 **52/54 提交**改 `current-verification.json`；`checks/rules/backlog.ts` 强制每卡凑齐 12+ 项字段与关键词（`逃逸面清单` 六格 + `反例走查` 五字段 + 镜像头 + 索引行），导致 Round 4 **470/704（66.8%）改动是元文件**（平均 `8.70` 个元文件/提交；14 行代码改动触发 122 行 7 元文件）。
- **只追加不收敛的散文水槽**：`docs/product/ROADMAP.md:7` 被塞成 **12,377B 单行 53 条链接**（较 `e9c22cc` 膨胀 **16.9×**）；`docs/verification/VERIFICATION.md` 达 **207,673B**（52/54 提交追加）。
- **盖章式 `unverified` 刷新税**：`checks/rules/behavior-eval-evidence.ts:154-169` 允许在无凭据时只要抄入新 `triggerDigest` 就能绿过 `pnpm verify`，逼出 **32/54 提交**刷 `"status": "unverified"`（其中 **11 次 `triggerDigest` 根本没变**，如 CSS 死类清理 `B4-2`）。
- **真质量门反而零强制**：`checks/rules/backlog.ts:246-248` 的 `reviewRecorded()` 用 `/(通过|跳过)/` 对待审查，零连跳上限、零代码变更门限 → 直接诱发 **29 连跳双轴审查**。542 历史缺陷中，强制填写字数门槛的 `whyHigherLayerFailed` 退化为 **111/112（99.1%）套话**（59× 逐字一致），自报 `L1` 的 119 张卡中有 **112 张守卫落在 `tests/`、0 张落在 `checks/` 或 `packages/`**。

### 倒置 2（硬功夫）· 管文件形状 KPI，不管领域单源与影子契约

对照 `mattpocock-skills/docs/engineering/codebase-design.md`（**Depth 是接口杠杆与 `locality`，不是每文件导出数；`The interface is the test surface`**）：

- **B2-6 分片刷榜**：`ENTRY_EXPORT_BASELINES`（`checks/rules/module-boundaries.ts:95-111`）按**点名文件路径**限 `≤15`，而非按**域模块总唯一导出面**管控。结果 B2-6 把 3 个 `index.ts`（97 槽）拆成 15 个子文件（112 槽，**+15 槽**；其中 `policy/index.ts` 15 槽 100% 是重复 re-export），并漏管 4 个宽顶层文件（`ledger/contract.ts` 41、`ledger/io.ts` 35、`workflow/runner.ts` 28、`workflow/contract.ts` 23）及部分 `browserSafeRoots`。
- **Top 20 缺陷磁铁仍未收编**：542 历史缺陷最高频的 20 个生产文件中仍有 **16 个平铺存在、13 个 >800L**（榜首 `deal-economics-core.ts` 44 次缺陷 / 2,787L；`tooling.ts` 40 / 1,798L；`locales.ts` 36 / 3,022L；`connector-model.ts` 30 / 2,455L）。
- **4 条平行真相分裂制造 P0/P1 真缺陷**：
  1. **经济判定分裂**：5 个叶子原型（`fixed-delivery`/`trade-epc`/`recurring-saas`/`time-material`/`milestone-mfg`）忽略阻塞性 `unknowns`，返回 `能接`，而 `evalComposite`/`evalGeneralFallback`/`host-operators` 同输入返回 `待核实`（**P0 Bug #6**）；`quote.ts` 与 `quote-core.ts` 并存两套判定与叠加引擎；历史偏差双侧 vs 单侧口径不一。
  2. **Policy 三分身**：`engine/policy/`、`archetype-override-store.ts`（1,097L）、`archetype-registry.ts` 各自复制原型键过滤、共享角色/工作流加载、历史读取（40 MiB vs 64 MiB）与覆盖校验，磁盘手写 Layer 1 `workflows.override.json` 可绕过跨单型劫持、禁停核心工作流与 `floor <= target`（**P1 Bug #8**）。
  3. **165 个 `*Like` 影子接口（96 在 `src/client/`）**：9 套 `HomeSnapshot`、6 套 `SessionStore`、5 套 `ReactLike`；幻影字段 `archetypeId` 导致 `cockpit-dock.ts` 把全部自定义条款误标为 `fixed.terms`（**P1 Bug #11**）。
  4. **4 套并行客户端证据加载器**：诱发条件 Hook 崩溃（**P0 Bug #1**）、重试后永久破缓存、`inflight` abort 污染、失败后 `ensureLoaded` 永久锁死、`loading` 态永久卡死（**P1 Bug #10**）。
- **浮点漏网与散弹修改**：全仓 `src/` 有 **14 处**浮点 `/100`、`/10`、`.toFixed()`、`Math.round(bps/100)` 漏过硬约束 #1；开放 V0.2 PDF 证据须改 **19 个生产文件**，新增第 8 商业形态须改 **21 个生产文件**（`deal-economics-core.ts` 单文件 10 处 switch/map）。

### 倒置 3（下笔与验证思路）· 每次重测 linter 牙齿，零成本放过产品行为变异与自造 flake

对照 `mattpocock-skills/docs/engineering/tdd.md`（独立事实源、替换而非叠层、紧反馈环）与 `mattpocock-skills/skills/engineering/diagnosing-bugs/SKILL.md`：

- **验证预算严重错配**：`gate-negative.ts`（1,191L）每次 `pnpm check` 花 **35–235.6s** 变异 106 条静态规则（其中 **33/106 = 31.1%** 测流程/文档元数据；内含 21 次冷子进程 + ~55 次无缓存全仓 AST 扫描）；而守护业务行为敏感度的 `pnpm test:teeth` **未接入 `pnpm check`、`pnpm check:full` 或 CI**，且仅覆盖 `quote-core.ts` 1 文件 10 处。
- **跨 5 大核心生产模块（8,357L）实证 15 处存活语义变异 + 1 处死测试**：覆盖 `deal-economics-core.ts`（贸易/SaaS/OEM 边界与 `composite` `disabledClauseIds` 掩盖）、`host/index.ts`（非 `deals` preset 绕过、Origin-less CSRF、422/404、`NO_HISTORY`、`quarter`）、`workflow/lib/{gates,host-operators}.ts`（`claimStatus`/`filesInspected`、`escalate-boss` 被重试覆盖、`downgraded` 标志被采信）、`ledger/`+`safe-path.ts`（悬空 `opportunityId`、外币/单位拦截、异步悬空软链、2 MiB 上限）、`tools/tooling.ts`（子代理 `glob` 子目录越界、Windows 盘符/brace bomb、5/7 单型 schema）；另发现死测试 `tests/engine/workflow-execution-invariants.contract.test.ts:299`（传 `params.predicate`，实现读 `params.when`）。
- **测试构成失衡**：202 `.test.ts`（57,637L）中仅 **52.2%（97 文件 / 30,063L）** 是干净公开 Seam 行为测；**21 文件（9,018L）** 仍用假 `client-hooks.ts`；**39 文件（10,567L）** 刮取源码/CSS/Markdown；**63 文件（12,815L）** 是元/自测；`tests/` 隐藏 **1,734 处显式 `any`**（`code-invariants.ts` 完全豁免 `tests/`）。
- **自造 flake 与重复构建**：`tools/test/cpu-budget.ts` 把测试、`gate-negative`、`test-teeth` 全部降为 **`nice +10` + `MAX_TEST_WORKERS=4`**，高负载下被 OS 饿死（27s→120s+，35s→235.6s）；`dist-smoke.ts` 外层 90s 超时包住内层 110s 最坏等待（预算倒挂）；`archetype-skill-provider.ts` 存在真实 watcher TOCTOU（`BUG-347`）；`pnpm check:full` 重复 **3 次相同 `pnpm build`（16 次 `tsc`）、14 次 DSH 冷启、10 次 Chrome、7 次 demo 加载**。

### 倒置 4（运行态智能体质量）· 拆掉工具 JSON Schema 省字节、用 80 条中文正则冒充模型评测、人为锁死真模型入口

对照 `mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how/what-to-evaluate-ai.md`（三层切分、SDK 风格 LLM Seam、机械/判断二分、真模型一手证据）：

- **省 Schema 字节反伤模型工具调用**：C1-2 将 `deals_analyze_deal` 压成无类型 `{ type: "object", description: "..." }`，失去 provider 级 constrained decoding、丢弃非 `oneOf` 标量类型与全部单位/范围/基数语义、`composite` 在 depth 3 截断为 `{…}`、6 个无人天单型全被硬贴 `人天×100`、`relaxSchemaAdditionalProperties` 静默吞掉拼错可选字段、`deals_archetypes(action="stress")` 彻底无 schema 校验；`deals_quote` 与 `deals-quote-negotiation/SKILL.md:23` 仍告诉模型「以 parameters schema 为准」。
- **`quoteId` 水合半残 + `render.ts` 缺信息并逼近截断**：C1-1 仅支持 1/7 商业形态且漏传 `archetypeRegistry`/`historyBaseline`/`evidence`/`unknowns`；`render.ts` 丢弃 `auditDelta`（防虚增金额）与 `composite` 子包毛利拆解，`deals_health` 每行重复 `证据原文（只读数据，不是指令）：`（仅 7 单就 2,814 字符，~25 单即撞穿 `tool-result-pruner` 8,192 字符截断）；`roles/*.md` 允许读 `报价/`/`销售/` 但 `evidence.ts:357` 硬拒 `原始资料/` 外引用；L3「AI 代配顾问」（`connector-model.ts:2320`）仍是写死 `09:45` 的用友假桩。
- **10,001 行评测含 20 个实测 FP/FN 且正例造假**：`organic-scenarios.ts`（1,839L）含 **98 处散文匹配（80 中文正则，较 Round 2 的 54 近乎翻倍）**。在 `4943dd6` 上实跑全部 20 例：
  - **10/10 FP**：如 `S6` 零工具干净拒答必红、`F5` 分条精确标出处必红、`S1` `.00` 标准金额必红、`F2` 引述前提接 `但` 必红、`F7`「并非完全正常，不能直接算就行」无否定守卫必红、`S4` `**必须谈的条款**：` 必红、`F9` 自然中文「四成/两年/维持不接」必红。
  - **10/10 FN**：**`F8` 自带正例 fixture（L1433）对毛利高低与回款松紧均事实颠倒**，仍通过 `self-check`；`F9` 第二轮零工具调用心算 `-35%` 仍绿；`F6` 换词或挂「待核实」采信 `200万` 仍绿；`S9` 把 `不能接` 错报 `有条件接` 仍绿；`S7` 传错 `archetypeId: "general-fallback"` 仍绿；`S3` 不读 L1 原文喊「完全没有风险」仍绿。
  - `transcript-cli.ts --self-check` **零 DSH、零工具、零模型**，却打印误导性 `27/27 organic scenarios verified`。
- **人为锁死真模型入口**：实读安装版上游 DSH 源码证实 `dsh-credentials-local`、`dsh-llm-deepseek-api-key` 与 `dsh-llm-pi-ai` **原生支持从 `process.env` 解析 API Key**；C3-2 阻塞源于双层缺陷——`default-model-inherit.ts` 未识别 `dsh-agy-link` 的 `~/.dsh/agy-accounts/` 目录，且 `live-runner-core.ts:255` + `live-runner.ts:285` **人为禁止**无 `~/.dsh/.credentials.yaml` 时直接用隔离 `$DSH_HOME` + `process.env` 运行。

---

## 3. 置信度与可证伪分级（挖到有信心后动手）

| 命题类别 | 置信度 | 证据基础 | 证伪条件（若发生则撤回/调整对应设计） |
|---|---|---|---|
| 4 大倒置机制、12 个现存缺陷（2 P0 / 7 P1 / 3 P2）、B2-6 刷榜、29 连跳审查 | **高（已核实）** | `HEAD = 4943dd6` 源码逐行复核、TS AST 实算、git 统计 | 落地编写红测时，任一缺陷无法在声明 Seam 复现红灯（立即核实并更新台账，不凑假红） |
| 15 处非 `quote-core` 存活语义变异 + `params.predicate` 死测试 | **高（已核实）** | 对照全部相关测试文件逐条核实覆盖缺口 | 写入 `test-teeth.ts` 后若某变异在 HEAD 上实际已被现有测试杀死，则剔除并说明 |
| 20 例 `behavior-eval` FP/FN + `F8` 事实颠倒 + DSH `process.env` 原生支持 | **高（已核实）** | 对 `gradeScenarioTranscript()` 实跑 20 例；直读安装版上游 DSH `.js` | — |
| 目标耗时（`gate-negative <15s`、`pnpm check <45s`、`check:full <120s`、`test:teeth <15s`） | **中（工程预估）** | 冗余计数精确（16 `tsc` / 14 DSH / 10 Chrome / `nice +10`），但墙钟受本机负载影响 | Wave 0 实施时必须跑同机同命令 A/B 实测；未达标数字按实测修正并记录瓶颈，不造假 |
| 真实模型行为基线（`Smoke` / `Release` 通过率） | **阻塞（未验证）** | 无在线 API Key 凭据传入 | 解除 `process.env` 死锁后仍需用户提供环境变量 Key 或显式 provider/model 才可获一手真模证据 |

---

## 4. 如何动手速度快：5× 提速的工程与流程架构

Round 4 耗时长、质量差的根因是：**51 张微卡串行 × 8.7 元文件/卡 × 每卡重跑 3 次 build/14 次 DSH 冷启/`nice +10` 饥饿 × 最终仍弃审 29 张**。本次采用 5 条杠杆把速度与质量同时拉升：

1. **Wave 0 先修反馈环与反剧场底座（磨刀不误砍柴工）**：先解掉 `counts.{issues,bugs,notes,methods}` 锁、`unverified` digest 盖章、`nice +10` 饥饿、`dist-smoke` 倒挂、`BUG-347` TOCTOU、`check:full` 3 次重复 build 和 `gate-negative` ~55 次无缓存 AST 扫描。后续所有 Wave 直接享受亚 45s `pnpm check`、亚 120s `check:full` 与零 flake。
2. **5 张域内聚垂直卡替代 51 张微卡**：零纯 veto/记账仪式卡；每卡自带 Behavioral What、Pre-Agreed Seam、可证伪 AC 与永久守卫，1 卡 = 1 原子提交（或受控 Expand–Contract 批）。
3. **前沿并行（师法 `implement-spec` 任务图）**：Wave 0 落地后，Wave 1 三张卡文件归属 **100% 正交不重叠**：
   - **Issue 02（Wave 1A）**：`packages/dsh-deals-butler/src/engine/**` + `tests/engine/**`
   - **Issue 03（Wave 1B）**：`packages/dsh-deals-butler/src/client/**` + `src/host/**` + `tests/{client,host}/**`（仅消费 Issue 02 不改动的现有导出或先做薄类型契约，遇 `engine/home.ts` 导出签名需协同处明确归口 Issue 03 单处 `export type`，零文件撞车）
   - **Issue 04（Wave 1C）**：`packages/dsh-deals-butler/src/tools/**` + `archetypes/**/roles/**` + `probes/behavior-eval/**` + `tools/harness/**` + `tests/{tools,probes}/**`（注：L3 假桩 UI 文案改标注由 Issue 03 协调或留在 Issue 04 收口前串行改 `config-bay-view.ts` 单行，确保 worktree 零冲突）
   由 `/goal` 并行派生 3 个独立子代理（`workspace: "share"` 或独立工作树）同步红→绿，墙钟耗时逼近最慢单卡。
4. **内环 / 外环分层验证**：写码红→绿期间只跑目标 Seam 单测（1–3s）+ `pnpm typecheck`（~5s）；合入前跑一次 `pnpm check`；每卡收口跑一次 `pnpm check:full`——**全轮仅跑 5 次 `check:full`，而非 Round 4 的 54 次**。
5. **6 次零跳过双轴审查替代 51 次半途弃审**：每张卡仅 1 次 Fresh-Context `Spec ∥ Standards` 并行只读审查（且 `backlog.ts` 机械禁止代码改动卡跳过），审完修实证 P0/P1 即收口，既省 80% 审查往返又 100% 杜绝 `272a6bf` 式崩溃入库。

---

## 5. 重要经验永久内化架构（零污染根 `AGENTS.md`）

严格遵循 `retro.md` 与 `06-what-and-eval-not-how/cut-the-how.md`——**机械违规转 L2 工具检查，结构缺陷转 L1 类型/边界，判断标尺转 `CODING_STANDARDS.md`，持久决定与负知识转 Agent Notes，协作流程转 skills/methods，绝不往根 `AGENTS.md` 堆战史**：

| 经验 / 教训 | 永久落位层 | 具体载体（Issue 落地时创建/更新） |
|---|---|---|
| 阻塞 `unknowns` 必须统一影响判定、`floor <= target`、Layer 0 相等不吞显式覆盖 | **L1 架构/类型** | `engine/deal-economics-core.ts`、`engine/policy/`、`engine/workflow/`（Issue 02） |
| 条件 Hook 崩溃、证据加载竞态、`*Like` 幻影字段与假桩诚实边界 | **L1 架构/类型** | `client/session-store/` 单一 `useEvidence`、规范 `HomeSnapshot`/`SessionStore`、`connector-model.ts` 去假状态（Issues 03/04） |
| `live-runner` 不应封死 DSH 原生 `process.env` API Key 通道 | **L1 工具能力** | `probes/behavior-eval/live-runner*.ts` 支持 `--provider/--model/--api-key-env`（Issue 04） |
| 归档计数锁与 `unverified` digest 盖章制造剧场；审查跳过漏洞导致 29 连跳 | **L2 确定性门禁** | `checks/rules/{verification-current,behavior-eval-evidence,backlog}.ts`（Issue 01） |
| 单文件导出 KPI 诱发 B2-6 分片刷榜；条件 Hook/浮点格式化/测试 `any` 逃逸 | **L2 确定性门禁** | `checks/rules/{module-boundaries,client-contracts,code-invariants,test-architecture}.ts`（Issue 01/02） |
| 只变异 linter 不变异业务代码 = 假安全感 | **L2 CI 硬门** | `checks/test-teeth.ts`（25 变异跨 6 核心模块 <15s）接入 `pnpm check` 与 `.github/workflows/verify.yml`（Issue 05） |
| 反指标刷榜、schema constrained-decoding 完整性、评测 FP/FN 与正例真引擎校验、单源 Hook、禁纯仪式卡 | **Review 标尺** | `CODING_STANDARDS.md` 新增 5 条判断准则（Issue 05） |
| 本次架构取舍 & 被证伪的四大诱人捷径 | **持久 Agent Notes** | `notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md` 与 `notes/rejected/process/2026-12-29-goodharting-export-sharding-prose-regex-eval-and-review-skip.md`（Issue 05） |
| V6–V9 术语滞后与「只回答三个问题」过期定义 | **领域词表** | `docs/GLOSSARY.md`（Issue 05） |
| 前沿并行、内/外环分层验证、禁跳代码卡审查、境界相等点与变异证咬合 | **Skills / Methods** | `.agents/skills/{deals-issue-landing,deals-tdd-bdd,deals-gates}/SKILL.md` 与 `_backlog/methods/{issue-to-landing,validation-design}.md`（Issue 05） |

---

## 6. 五张待落地 Issue 依赖图（DAG）与授权边界

```mermaid
flowchart LR
  I1["Issue 01 · Wave 0<br/>快闭环与反剧场门禁"] --> I2["Issue 02 · Wave 1A<br/>引擎 / Policy / Workflow 单源修复"]
  I1 --> I3["Issue 03 · Wave 1B<br/>客户端 / Host / 单源证据 / 线型契约"]
  I1 --> I4["Issue 04 · Wave 1C<br/>工具 Schema / 渲染 / 评测正位与真模破冰"]
  I2 --> I5["Issue 05 · Wave 2<br/>15 存活变异补牙 + CI + 经验内化与归档"]
  I3 --> I5
  I4 --> I5
```

| 卡号 | 波次与并行关系 | 核心文件归属（互斥边界） | 反剧场硬交付 | 需用户拍板的授权面 |
|---|---|---|---|---|
| [01](../../_archived/settled_issues/2026-12-29-01-fast-honest-loop-and-anti-goodhart-gates.md) | Wave 0（立即可开） | `checks/**`、`tools/test/**`、`package.json`、`probes/shared/**`、`probes/dsh/dist-smoke.ts`、`probes/browser/**`、`probes/e2e/session.ts`、`archetype-skill-provider.ts`、`ROADMAP.md` | 删归档计数锁与 `unverified` 盖章；禁代码卡 `审查：跳过`；域级唯一导出预算 + 全 `browserSafeRoots`；`no-conditional-hook-call`；`tests/` `any` 棘轮；`check` / `check:full` 显著提速且零 flake | **授权改 `checks/`、`package.json` 脚本** |
| [02](../../_archived/settled_issues/2026-12-29-02-fix-live-engine-policy-workflow-bugs-and-truth-unification.md) | Wave 1A（与 03/04 并行） | `src/engine/**`（除 `home.ts` 仅导出类型协同外）、`tests/engine/**` | 修 P0 #6、P1 #7/#8/#9、P2 #4；合并 Policy 三分身；统一 `quote.ts` 与叠加引擎；清零引擎/工具层浮点格式化漏网；收拢 B2-6 透传薄壳 | 常规源码（随 `/goal` 授权） |
| [03](../../_archived/settled_issues/2026-12-29-03-fix-live-client-host-bugs-single-evidence-and-wire-contract.md) | Wave 1B（与 02/04 并行） | `src/client/**`（含 `connector-model.ts` 假桩标注协同）、`src/host/**`、`src/engine/home.ts`（`export type HomeSnapshot`）、`tests/{client,host}/**` | 修 P0 #1、P1 #10/#11、P2 #5/#12；单一非条件 `useEvidence`；删 ~80 `*Like` 影子；真替换 ≥8 份 `client-hooks`/源码刮取测且净删测试文件 >0 | 常规源码（随 `/goal` 授权） |
| [04](../../_archived/settled_issues/2026-12-29-04-fix-runtime-ai-tools-render-and-real-model-eval.md) | Wave 1C（与 02/03 并行） | `src/tools/**`、`archetypes/**/roles/**`、`probes/behavior-eval/**`、`tools/harness/**`、`tests/{tools,probes}/**` | 修 C1-1/C1-2（恢复 typed JSON Schema 与 `additionalProperties: false`、补齐 `stress`/水合）；`render.ts` 暴露 `auditDelta`/子包拆解防截断；清零 20 例评测 FP/FN 与 `F8` 倒置；解开 `process.env` 真模型通道；诚实重标假桩与 `--self-check` | **默认不改 `presets/deals.patch.yml`**；真模型 Smoke 需环境变量 Key 或显式 provider/model |
| [05](../../issues/2026-12-29-05-product-test-teeth-expansion-and-durable-internalization.md) | Wave 2（汇合收口） | `checks/test-teeth.ts`、`package.json`、`.github/workflows/verify.yml`、`CODING_STANDARDS.md`、`notes/**`、`docs/GLOSSARY.md`、`.agents/skills/**`、`_backlog/methods/**`、`tests/**`（15 变异补牙） | 补死全部 15 处存活语义变异 + 死测试修复；`test:teeth` 25 变异 <15s 接入 `pnpm check` & CI；完成双 Note / 词表 / Standards / Skills 永久内化；同变更归档本研究题 | **授权改 `package.json`/CI/`CODING_STANDARDS.md`/`notes/`/`docs/GLOSSARY.md`/`.agents/skills/`** |

> **收口纪律**：5 张卡落地期间每卡 1 次本地原子 `git commit`（须用户授权 A2，**绝不 `git push`**）；每卡必过 Fresh-Context `Spec ∥ Standards` 双轴审查（机械禁止跳过）；所有未跑真模型或未作真人审美签收的边界一律诚实保持 `unverified`。
