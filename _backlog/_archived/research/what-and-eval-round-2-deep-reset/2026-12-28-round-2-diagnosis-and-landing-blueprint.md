---
topic: what-and-eval-round-2-deep-reset
intent: 总纲：基于清洁基线 0a2eb43 诚实复盘 Round 1、拆解 542 缺陷两大倒置直觉、设定反剧场硬指标、给出 3 轨 9 切片蓝图与 Step 0 Design-Tree Frontier 拍板题 Q1–Q6
---

# What & Eval 第二轮剥洋葱研究：总诊断、反剧场硬指标与 3 轨 9 切片蓝图

> 快照基准：`HEAD = 0a2eb43`（2026-12-28，Round 1 Waves 1–5 已提交态）。全部原始计数、行号与源码引证见五份分卷：
> [卷一：硬功夫与深模块](2026-12-28-vol1-hard-craft-and-deep-modules-forensics.md) ·
> [卷二：验证速度与假测试](2026-12-28-vol2-verification-speed-and-fake-tests-forensics.md) ·
> [卷三：工作流、控制面与 542 缺陷因果](2026-12-28-vol3-workflow-control-plane-and-542-bugs-causality.md) ·
> [卷四：运行态 AI 质量与评测重构](2026-12-28-vol4-runtime-ai-quality-and-eval-rethink.md) ·
> [卷五：复算审校、置信度与落地前最小验证](2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md)（**先看 §1.1 口径修正与 §四 的前置实验**）。
>
> 外部思想锚点：`mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how/`（`INDEX.md` / `what-to-build.md` / `what-to-evaluate.md` / `what-to-evaluate-ai.md` / `cut-the-how.md`），辅以 `01`–`05` 与 `_faq_on_digest/{09,10,11,12,13}`。

---

## 一、Round 1（`0a2eb43`）诚实复盘：真进步 vs 8 颗未剥开的洋葱核

### 1.1 真进步（保留并建立在其上，绝不推倒重做）

- **门禁与运行基建**：非包 356 处显式 `any` 清零并退役 `code-invariants-ratchet.json`；`_backlog/research/` 非 `.ts` 脱离 `sourceDigest`；`probes/shared/cdp-driver.ts` + `cloneReusableProfile()` 收敛多套重复 CDP 驱动并把 `check:runtime + probe:dist` 从 `4m32s` 压到 `3m31s`。
- **局部架构与安全缺陷**：`EffectivePolicy` 清除 `respectInputThresholds` 双标志协议；`module-boundaries.ts` Rule 4 扩至浏览器安全根传递检查；Rule 8 `no-client-chinese-reverse-translator` 清零 175 处非 locale 客户端中文反译；删除无归属全局 `focusAnchorId`/`focusAnchorOwner`；`behavior-eval-redact.ts` 去除 `/gi` 根治 `lastIndex` fail-open；`compare-cli.ts` `fetch()` 补上 `redirect: 'error'` 与环境变量名白名单；Fresh-Context 双轴审查在**局部正确性/安全/契约边界**上展现了极强的拦截价值（见 [卷三 §3.1](2026-12-28-vol3-workflow-control-plane-and-542-bugs-causality.md)）。

### 1.2 8 颗未剥开的洋葱核（`0a2eb43` 工作树一手实证）

1. **防御/生产比未降反增**：`tests/` + `checks/` + `probes/` + `tools/test/` 从 `82,658L` 涨至 **`86,703L`（`+4,045L`）**，对比生产代码 `63,152L`（`src/` 118 文件 `63,073L` + companion `79L`）仍为 **`1.37×`**；`tests/` `.test.ts` 从 `186` 增至 **`192`（0 删除）**；`checks/*.ts` 净增 **`+716L`**（`9,677L → 10,393L`）。
2. **「终结巨石提交」的提交本身成了全仓历史最大巨石**：`0a2eb43` 单提交改动 **319 文件（`+20,544 / -12,000`）**，远超此前的 `bc52308`（225 文件）与 `3426cbb`（174 文件）。
3. **Wave 3–4「深模块」实为 363 导出槽的宽桶重导出 + 2 个死旗舰门面**（见 [卷一](2026-12-28-vol1-hard-craft-and-deep-modules-forensics.md)）：`ledger/` 漏出 **`64/64`（100%）** `lib/` 符号（`index.ts` 68 导出）、`policy/` 漏出 **`61/67`（91.0%）**（`index.ts` 64 导出）、`workflow/` 漏出 **`64/85`（75.3%）**（`index.ts` 63 导出）；**`loadWorkspaceLedger()` 全仓 0 调用**（`home.ts` 仍重复解析 2–7 次磁盘表），**`sessionStore.loadEvidence()` 0 生产调用**（生产视图仍绕过 store 直引 `evidence-load.ts`）；`archetype-override-store.ts`（1,102L）与 `archetype-registry.ts`（981L）仍在 `policy/` 外形成三分身重复。
4. **Wave 2「53 份测试收编」= 53/53 纯 `git mv` 改名、0 删除**（见 [卷二](2026-12-28-vol2-verification-speed-and-fake-tests-forensics.md)）：`CONSOLIDATED_GUARD_REDIRECTS` 53 键指向 53 个不同目标（0 合并），其中 **`38/53` 为 `R100` 字节一致**、`11/53` 为 `R099` 仅改 import 路径，留下 `15` 个 `*-regressions*`（`2,277L`）垃圾桶逃逸 `BATCH_TEST_NAME_RE`；**`22` 份测试（`9,821L`）仍跑 246 行假 React Hook 模拟器 `client-hooks.ts`**（且 `tests/AGENTS.md:18` 仍强制要求！）；`37` 份测试仍 `readFileSync` 扫源码/CSS/散文；`tests/` 内隐藏 **`1,731` 处显式 `any`**（103 文件，TS AST；见 [卷五 §1.1](2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md)）。
5. **反馈环依然笨重，且残留 7 个活跃假绿/Goodhart 漏洞**（见 [卷二](2026-12-28-vol2-verification-speed-and-fake-tests-forensics.md)）：`pnpm check` 仍 `~3+ 分钟`（`gate-negative.ts` `82–115s`：21 串行 `spawnSync` + 44× 全仓 AST 扫 + 5 处误入 `mustSpawn`；`pnpm test` 升至 `74.46s`：129 `spawnSync` + `gate-invariants` 9× 全仓 `cpSync`）；`check:runtime + probe:dist` 仍 `3m31s`（14 次 DSH 冷启、10 次 Chrome、3 次 `pnpm build`、`demo` 启 5×）；**`142` 处 `waitFor`/`waitForDom` `.catch(() => {})` 绕过 Rule 12**；**`behavior-eval-evidence.ts:268-270` `verified` 分支用 `?? 0` fail-open**。
6. **控制面 48 文件 / 248 KiB 散文淤积且立刻漂移**（见 [卷三](2026-12-28-vol3-workflow-control-plane-and-542-bugs-causality.md)）：`70L/80L` 硬行限把 `src/client/AGENTS.md` 与 `src/engine/AGENTS.md` 压成 `206 B/行`、`177 B/行` 的规则压缩饼干；自动「经验内化」在没有人类勾选与剪枝的情况下同时往 5 份子树 `AGENTS.md` 和 `CODING_STANDARDS.md` 追加战史，Wave 5 刚落完已产出 **5 处过期缓存漂移**（已删的 `blueprint-loader.ts`、旧 `archetype-override-store.ts`、旧 `12 场景`、旧 `14 天过期制`、已深化 `workflow-contract.ts`）。
7. **运行态工具与提示词把复杂度全甩给模型**（见 [卷四](2026-12-28-vol4-runtime-ai-quality-and-eval-rethink.md)）：8 个工具每轮发送 **`28,120` 字符 / `37.6 KB` / `291` 个递归 JSON schema 属性**（`deals_analyze_deal` 独占 **`81.1%` = `29.4 KB` / `252` 属性**）；`deals_audit_workflow` 缺 `quoteId` 自动读表（违反 `PRODUCT.md`「零录入」第一原则）；`deals.patch.yml` 停在「只回答三个问题」与 `PRODUCT.md` 及自身第 25 行自相矛盾；含 **`72` 处 Pink Elephants 否定**、只读重复 **`56×`**、末尾条款顺序重复 **`21×`**；L3「AI 代配顾问」仍是写死 `ts: '09:45'` 的假桩。
8. **8,915 行评测代码守护 0 次 Wave 5 后真模型运行**（见 [卷四](2026-12-28-vol4-runtime-ai-quality-and-eval-rethink.md)）：`6,127L` 评测/治理 + `2,788L` 自测，但 `behavior-eval-current.json` 仍为 `status: "unverified"`；`organic-scenarios.ts` 塞了 **`42` 个字面正则 + `6` `new RegExp` + `6` `.includes` = `54` 处自然语言中文散文匹配**，却 **0 次读取 `ParsedToolResult.text`**，导致 **`S9` 在 `ctx.subagents` 缺失或子代理全崩时 100% 假绿**；`turns[]` 是 **`0/18` 死脚手架**；**9 类真实老板失败路径完全空白**；`compare-cli.ts --live` 与 `live-runner.ts` 断开（只接单对手动 `--packet`）。

---

## 二、542 张历史缺陷的深层因果：两大倒置工程直觉 × 四大支柱

### 2.1 全量归档缺陷定量总账（`BUG-001`–`BUG-542`，`2026-12-18` 至 `2026-12-27`）

- **严重度**：`P0: 4` · `P1: 237` · `P2: 301`（合计 **542 张**，全带 `fix-evidence`，其中 **`102` 张含 `premiseFalsified` 复发记录**）。
- **来源**：`contract: 402`（74.2%）· `audit: 40` · `gate: 36` · `e2e: 33` · `toolchain: 30` · `runtime: 1`。
- **受影响区域（多标签）**：`engine: 270` · `client: 129` · `repo-tools: 123` · `tools: 101` · `checks: 78` · `docs/skills: 46` · `probes: 32` · `host: 12` · `presets: 4`。
- **治理层异化轨迹**：`2026-12-18..23` 缺层标注（311）→ `2026-12-25` **`112/112` 全 `L3`** → `2026-12-26..27` **`119/119` 全 `L1`**（详见 [卷三 §1](2026-12-28-vol3-workflow-control-plane-and-542-bugs-causality.md)）。

### 2.2 为什么你觉得「硬功夫、流程、下笔思路、智能体质量」都没做对？

四条表象背后，其实只藏着 **2 条倒置的底层工程直觉**：

| 倒置工程直觉 | 对应的用户痛点 | 本仓 `0a2eb43` 现场铁证 |
|---|---|---|
| **直觉 A：用「堆叠、改名、仪式与门禁剧场」替代「压缩、删除与真架构」** | **硬功夫没做对** | 宽桶导出 363 槽、死门面 2 个、196 `*Like` 影子接口、26 个平铺巨石、仅 1 个品牌类型 `ConfinedPath`、`0` 个 `useReducer`、防御层 `86.7K > 63.2K` 生产代码 |
| | **流程没做对** | 单张卡 10–15 份跨文件仪式税 + `git commit` 需单批授权 + `bug-to-fix.md` 鼓吹 `widen the wave` → 逼出 72–319 文件巨型波次，把 Smart Zone 与 Review 低上下文优势一起毁掉 |
| | **下笔改代码思路没做对** | 跳过 Step 0 Design-Tree Grilling（「自我定案」）、卡里写满易过期文件路径/行号/函数名而非 Behavioral What + 失败路径 User Stories；测试做 `R100` 改名而不是 `Replace, don't layer` |
| **直觉 B：用「确定性正则 / 静态治理思维」去管「概率性运行态智能体」** | **智能体质量思路根本没想对** | 8,915 行离线自测/摘要锁/54 处脆中文散文正则；工具 schema 29.4 KB 逼模型做 JSON 单位换算器；`S9` 不查子代理回执却查中文关键字；用 `--unverified` 1 秒印章替代 `<3 min` 真模型 Smoke 闭环 |

---

## 三、Round 2 的「反剧场硬指标」（防再次走样）

把 `06-what-and-eval-not-how` 四篇核心纪律逐条翻译为**不可通过改名、加桶或写文档糊弄过去的数值/二元验收红线**：

| 思想锚点（`06-what-and-eval-not-how`） | Round 1 走样方式 | Round 2 反剧场硬指标（Pass/Fail） |
|---|---|---|
| `what-to-build`：Step 0 Grilling + Behavioral What + 垂直切片 | 自我定案 5 波蓝图；卡里写行号；`0a2eb43` = 319 文件 | 本轮停在 Q1–Q6 拍板处；后续每切片 **≤25 文件**（宽重构走 Expand–Contract）、**含失败路径 User Stories**、**零易过期行号**、**1 切片 1 小提交** |
| `codebase-design`：Deep Module = 小接口 + 厚实现 | 64/63/68 导出槽宽桶；`loadWorkspaceLedger`/`loadEvidence` 零生产调用 | 每个深模块公开入口 **≤15 导出槽**（`lib/` 符号外泄率 **≤25%**）；**死旗舰门面 = 0**；新增导出宽度棘轮与死导出检查 |
| `what-to-evaluate`：Replace, Don't Layer + 2s/亚分钟紧反馈环 | 53/53 `git mv` 零删除；22 份 `client-hooks.ts`；`pnpm check` ~3+ 分钟 | **净删除测试文件 > 0**；`client-hooks.ts` 引用 **`22 → 0`**；源码/散文正则测 **`37 → ≤5`**（仅留真 AST/产物测试）；`pnpm check` **`< 45s`**；`check:runtime + probe:dist` **`< 90s`** |
| `cut-the-how`：砍 No-ops / 机械转工具 / `AGENTS.md` 越用越短 | 48 文件 / 248 KiB 散文；`70L/80L` 压成 206 B/行；自动追加战史 | 拆除 `docs-and-links` `AGENTS_MAX_LINES` 与 `contract-map` 散文 SHA-256；**删净 5 处过期漂移与自动追加机制**；判断规范只留 `CODING_STANDARDS.md`；**142 处吞超时 `.catch` 清零** |
| `what-to-evaluate-ai`：三层切分 + SDK LLM Seam + 真模型一手证据 | 29.4 KB 工具 schema；54 处中文散文正则；`S9` 假绿；0 次 Wave 5 后真跑 | 工具总 schema **`37.6 KB → < 10 KB`**（`deals_analyze_deal` 减半+或拆小，`deals_audit_workflow` 支持 `quoteId`）；`organic-scenarios.ts` **必读 `res.text` 且子代理崩必红**；激活真实多轮 `turns[]`；`Smoke` **`< 3 min` 留一手真模型报告** |

---

## 四、根本改观本仓的 3 轨 9 切片落地蓝图（Track A / B / C）

每个切片均按 **Behavioral What + Pre-Agreed Seam（1 行权衡）+ 反剧场硬指标 + Out of Scope + 授权边界** 设计，控制在单一 fresh context window 与 **≤25 文件原子提交** 内（机械宽迁移改走 Expand–Contract）：

| 轨道 / 切片 | Behavioral What（`Current -> Desired`） | Pre-Agreed Seam（1 行权衡） | 反剧场硬目标 | 爆炸半径 / 授权 |
|---|---|---|---|---|
| **A1 · 提速与封假绿洞** | `gate-negative` 82–115s / `pnpm test` 74s / 142 处吞超时 / `verified ?? 0` / 100L 死棘轮 → 亚 45s 紧反馈环且真假绿零漏洞 | `checks/verify.ts --only` + `verifyCodeInvariants({ files })`（快 8×；漏跨文件依赖由默认全量 `pnpm verify` 兜底） | `gate-negative` **`< 15s`**；`pnpm test` **`< 25s`**（删 `gate-invariants` 9× `cpSync`、删死 `--print-ratchet` 与默认 `scale-bench`、报表改按文件统计）；吞超时 `.catch` **`142 → 0`**；`verified ?? 0` 修复 | ≤20 文件；**需授权改 `checks/`** |
| **A2 · 拆除官僚锁与控制面真瘦身** | 48 文件 / 248 KiB 淤泥 + `contract-map` SHA-256 锁 + `verification-current` 散文哈希 + 自动追加「经验内化」 → 极薄导航指针 + 人工勾选 Retro + 低仪式税 | `checks/rules/verification-current.ts` 仅哈希代码/配置/契约（防误报；文档一致性交由链接检查） | 拆除 `contract-map` 4 份文档 SHA-256、`agent-notes` 排版锁、`ROADMAP` 句式正则、`AGENTS` 70/80L 行限；清理 5 处过期漂移与 4× 重复表；**控制面字节数净减 ≥35%**；`bug-to-fix` 取消「widen the wave」与 10 文件仪式税 | ≤25 文件；**需授权改 `checks/` 与 `AGENTS.md`/`methods/`** |
| **C1 · 运行态工具与提示词瘦身（零录入）** | 29.4 KB `deals_analyze_deal` + `deals_audit_workflow` 缺 `quoteId` + `deals.patch.yml` 停在「只答三问」与自相矛盾 + 72 处 Pink Elephants → SDK 风格小工具、自动读表、零矛盾精炼提示词 | `deals_audit_workflow({ quoteId })` + `deals_analyze_*` 分解（模型少填 90% 原始 JSON 字段；需确保 `quoteId` 与显式参数互斥校验） | 工具 schema 总字节 **`37.6 KB → < 10 KB`**；`deals_audit_workflow` 从 `报价单.csv` 自动水合消除 18 项重复英文键追问；清零 `56×` 只读/`21×` 末尾条款重复（依赖代码守卫）；诚实标注「AI 代配顾问」演示态或切真 Seam | ≤20 文件；**改 `presets/deals.patch.yml` 须明确授权** |
| **C2 · 评测核正位与真实失败路径** | 54 处中文散文正则 + 0 读 `res.text`（`S9` 假绿）+ `turns[]` 0/18 死脚手架 + 缺失 9 类老板失败路径 + `compare-cli --live` 断开 → 三层真分界评测核 | `evaluateScenarioTranscript` 读取结构化 `res.text` + `auditDelta` + 子代理轨迹（Tier 1 判确定性硬事实，Tier 2 跨厂商量表判语义；不再用正则猜中文语义） | `S9` 在 `ctx.subagents` 缺失或子代理崩溃时 **100% 必红**；`S9` 夹具真正触发 lock-flip 与原文引用；激活 `A7` 等 **≥3 条真多轮 `turns[]` 场景**；补齐 **9 类真实老板失败路径**（含老板施压降底线、表与邮件矛盾、脏数据、微妙注入、误拒内部提纲）；`compare-cli --live` 接通批量消费 `live-runner` 报告 | ≤18 文件；**需授权改 `checks/rules/behavior-eval-evidence.ts`** |
| **B1 · 接活两大死门面（性能+真单源）** | `loadWorkspaceLedger()` 0 调用（`home.ts` 2–7× 重读、`GET /evidence` 全量重算）+ `sessionStore.loadEvidence()` 0 生产调用 → 全链单源读写 | `loadWorkspaceLedger(rootDir)` & `sessionStore.loadEvidence(key)`（复用已有门面，零新抽象；漏单文件细粒缓存由 `ledgerSignature` 失效兜底） | `buildHomeSnapshot` 每张表/目录扫描次数降为 **`1×`**；`GET /deals-butler/evidence?scope=session` 走 O(1) Map 查表；删除 `evidence-load.ts` 及 6 份拷贝的 `useSyncExternalStore` 垫片；清理 `pendingSeedPrompts` 双写镜像 | ≤18 文件；常规源码（小提交） |
| **B2 · 收缩宽桶 + 合并 `policy` 三分身 + 领域建模** | 363 导出槽宽桶 + `policy/` 与 `archetype-override-store`/`archetype-registry` 6 处重复 + 1 品牌类型 + 布尔汤状态机 → 真深模块 + 编译器防错 | `module-boundaries.ts` 新增 **导出宽度上限 + 死门面检**（机械防复发；需经 Expand–Contract 先迁调用方再删导出） | `policy/`/`workflow/`/`ledger/` 各根目录入口导出 **`≤15` 槽**（零死导出、零测试专用泄出）；吸收 `archetype-override-store.ts` 与 `archetype-registry.ts` 进 `policy/` 消灭 3 份污染表/正则/白名单；引入 `Cents`/`Bps`/`OpportunityId`/`ContractId`/`QuoteId`/`EvidenceId` 品牌类型；`WorkflowAuditRunResult`、`ParseResult`、连接器状态去布尔汤转判别联合 | 拆 2–3 个 Expand–Contract 子提交（各 ≤25 文件） |
| **B3 · 真 Replace-Don't-Layer 退役假测试 & 压缩 `check:runtime`** | 22 份 `client-hooks.ts` + 37 份源码/散文正则测 + 15 份 `*-regressions*` + 102L 内联打包器 + `check:runtime+dist` 14 DSH / 10 Chrome / 3 构建 → 真行为测试 + 快速真实浏览器 | 三层零依赖替代：纯 store/reducer（Node）、真 React 19 `renderToStaticMarkup`（真抓 #300/#321）、共享 Chrome CDP（真抓 lanes/焦点/滚动） | **`client-hooks.ts` 引用 `22 → 0` 并删除该文件**；源码/散文正则测 **`37 → ≤5`**；清理 `15` 份 `*-regressions*` 并将其行为并入领域测试（净删测试文件 **≥15**）；`BATCH_TEST_NAME_RE` 封堵 `-regressions`；`check:runtime + probe:dist` 去重 `demo`/`empty-dir`/`build`（**`3m31s → < 90s`**）；评估 `tests/` 1,472 处 `any` 棘轮 | 分 3–4 个原子子提交（按领域替换删旧） |
| **C3 · 并发 `<3 min` Smoke 破冰 + V0.2 Seam 预埋** | 54 串行全 Host 会话（预算 122.5 min）→ 并发快跑 `<3 min` Smoke 打破永驻 `unverified`；补齐 5/6 工作流盲区 → 一手真模型证据 | 并发池复用已准备 profile + SDK 风格单能力 Seam（先覆盖高频主路径与 `workflow-subagent-roles`；Release 档维持 `18 场景 pass^3` 硬门槛） | **产出 Round 2 首份真模型一手 Smoke 报告**（含 Tier 2 跨厂商抽检与 Tier 3 五维老板品味记录；无凭据则交付一键 Wizard 并诚实阻塞）；扩充 `workflow-subagent` 覆盖 ≥3 条核心工作流；为 V0.2 M3 预埋具名 `extractBidDisqualificationClauses(pages)` 接口契约与 `tool-result-pruner`/10 KiB 分片评估 | ≤15 文件；真模型需只读 `--inherit-default-model` 或 API Key |
| **B4 · 收编剩余巨石（`deal-economics`/`connector-model`/`styles`/`locales`/`*Like`）** | 26 个平铺文件 >800L、196 `*Like` 影子接口、28 文件单型散弹修改、`styles.ts` 61 死类/132 重复、`locales.ts` 3,022L + 引擎双轨中文 → 统一契约 + 可一次读完模块 | 导出唯一 `HomeSnapshot` / `DealBoard` 线型契约 + 扩展 `ai-first-file-length-budget` 棘轮至平铺源码（按热点渐进 Strangler，禁一次性重排） | 消灭 `quote-core.ts` ↔ `deal-economics-core.ts` 5 组重复类型；清除 `styles.ts` 61 死类与 132 重复选择器；引擎核心（`deal-economics-core`、`home`、`health`、`quote`、`overview`）退除中文冗余字段与 `DealVerdict` 中文联合（收口双源漂移）；`connector-model.ts` 状态并入单一 reducer 并拆掉 1,401L 巨函数；`src/client/` 111 `useState` 显著下降 | 长期按需求顺路 Strangler 拆小提交（**不做大搬家**） |

**推荐推进顺序**：`A1 → A2 → C1 → C2 → B1 → B2 → B3 → C3 → B4`（先把反馈环打快、拆除造巨型提交的仪式税、立刻纠正运行态 AI 质量思路，再系统还清深模块与测试硬债，最后渐进收编剩余巨石）。

---

## 五、Step 0 Design-Tree Frontier：请人类拍板的 6 个关键决策

按 `what-to-build.md` 与 `design-tree-grilling.md` 的规矩——**事实归 Agent 自查，决定归人拍板**；Round 1 的教训之一正是跳过追问直接「自我定案」。以下 6 题的前置事实均已查清，**每题回复 `yes` 即采纳 `➡️` 推荐**，拍板前仓库保持零代码改动：

❓ **Q1 - 切片粒度与每切片本地原子 `git commit` 授权**: 为避免再次憋出 319 文件的 `0a2eb43` 巨石提交，是否授权在后续获批切片的推进中，**每完成 1 个 ≤25 文件的验证通过切片即做 1 次本地原子 `git commit`（绝不 `git push`）**？

➡️ 授权「每切片 1 次本地原子 `git commit`（不 `push`）」，并硬限单次提交爆炸半径 ≤25 文件（宽机械迁移走 Expand–Contract 分批提交），让 Review 回到低上下文压力且随时可精准回退。

❓ **Q2 - 拆除 `checks/` 官僚锁与把自动「经验内化」改回人工勾选 Retro**: 是否授权修改 `checks/` 与控制面文档，拆除 `contract-map.ts` 4 份文档 SHA-256 哈希、`verification-current.ts` 散文哈希、`docs-and-links.ts` 的 `AGENTS_MAX_LINES` 行限与 `ROADMAP` 句式正则、`agent-notes.ts` 排版锁，并取消每卡自动往 `AGENTS.md` 追加战史的「经验内化」与 10–15 文件收口仪式税（保留全部安全/AST/链接/业务契约门禁）？

➡️ 同意拆除。保留高杠杆安全/契约/AST 门禁并修补 142 处吞超时 `.catch` 与 `verified ?? 0`，同时把 `checks/` 从 10.4K 官僚泥潭瘦身回锋利护栏，让 `AGENTS.md` 真的越用越短。

❓ **Q3 - 深模块真压缩与测试真替换授权**: 是否授权在 `module-boundaries.ts` 新增导出宽度上限（≤15 槽）与死门面检查、将 `policy/`/`workflow/`/`ledger/` 真正收窄并吸收 `archetype-override-store.ts`/`archetype-registry.ts`，以及**真正删除** 22 份 `client-hooks.ts` 依赖（改用纯 store 测试 + 真 React 19 SSR + 共享 Chrome CDP）、源码正则测和 15 份 `*-regressions*` 包装测试？

➡️ 同意。用「净删除测试文件 > 0、导出宽度 ≤15、死门面 = 0」防止再次出现 `R100` 改名凑数和 68 符号宽桶；保留既有行为覆盖不减（且通过变异证咬合）。

❓ **Q4 - `presets/deals.patch.yml` 同步治理授权**: `deals.patch.yml` 当前仍写「只回答三个问题」（违背 `PRODUCT.md` V8/V9）且第 16 行与第 25 行自相矛盾，还强迫每条回答机械背诵固定反证句和末尾条款顺序。是否授权在切片 C1 中一并精炼 `presets/deals.patch.yml`（不放松任何只读/无写回/防注入/不私建日程红线）？

➡️ 授权最小精炼 `presets/deals.patch.yml` 并与 `src/tools/` schema 瘦身同步推进；若暂不授权改 preset，则 C1 仅改 `src/tools/` 与 `deals_audit_workflow({ quoteId })` 并显式留存 preset 矛盾项。

❓ **Q5 - 打破 `behavior-eval` 永驻 `unverified` 死锁的实模策略**: 本仓已有 8,915 行评测代码但 Wave 5 后实跑为 0。是否同意保留 Release 档 `18 场景 pass^3` 硬门槛（严守 [2026-12-27 负知识 Note](../../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)），同时把 `Smoke` 改为 `<3 min` 并发快跑切片，并在切片 C3 中通过只读 `--inherit-default-model`（或你提供的隔离环境变量 API Key）实跑首份一手真模型证据？

➡️ 同意。先靠 C2 把 `S9` 假绿和 54 处中文正则换对，再靠 C3 真正跑出 1 份可复查的一手真模型报告与 5 维老板品味抽验单，终结「建 8,915 行评测却永驻 `unverified`」的悖论。

❓ **Q6 - 三轨推进顺序与长程执行节拍**: 是否认可按 **`A1 → A2 → C1 → C2 → B1 → B2 → B3 → C3 → B4`** 的顺序推进（先把反馈环打快 + 解掉运行态 AI 质量思路倒置，再还深模块与假测试硬债，最后渐进收编剩余巨石），并在你拍板 Q1–Q5 后由你发起 `/goal` 来驱动已授权切片逐个闭环？

➡️ 认可该顺序（先打通速度与 AI 评测真值，再做深重构最省返工）。由于 `/goal` 是用户侧斜杠命令（Agent 不能代调），你确认 Q1–Q6 后直接输入 `/goal` 指定授权范围即可启动长程闭环。

---

## 六、止损护栏与诚实未验证边界

- **严格尊重负知识**：不剥除有效 `BUG-NNN` 外键注释、不盲砍薄根 `AGENTS.md`、不对 `.ts` 源码全文扫考场词、不用同模型辩论替代源码与实跑证据、在拿到双厂商实测分布前不调松 Release 档 `pass^3` 硬门槛。
- **零外部运行时依赖、零碰 `~/.dsh`**：全程纯 TS 零新增 runtime npm 包，不改全局或共享 profile。
- **关于 `B4` 的边界**：`deal-economics-core.ts`、`connector-model.ts`、`styles.ts`、`locales.ts` 属于高体量长线热点，不强求一次全拆，遵循 Strangler 渐进原则每触及一处收编一处，防止制造新的巨型回归。
- **本轮未验证**：本轮只读诊断与研究规划期间实跑 `pnpm verify`（5.79s）、`pnpm typecheck`（6.01s）、`pnpm test`（43.00s，1335/1335）、`pnpm gate:negative`（86.3s，109 mutations）均 exit 0；**未运行** `pnpm check:runtime`、`pnpm probe:dist` 或任何真实模型评测。复算与口径修正见 [卷五](2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md)。
