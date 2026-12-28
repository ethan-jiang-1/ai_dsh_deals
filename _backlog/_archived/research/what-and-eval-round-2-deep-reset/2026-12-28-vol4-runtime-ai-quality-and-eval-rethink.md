---
topic: what-and-eval-round-2-deep-reset
intent: 卷四：POST-0a2eb43 运行态 AI 质量与评测重构取证——28,120 字符工具 schema 膨胀、deals.patch.yml 漂移与矛盾、假 AI 代配顾问、8,915 行零实跑评测悖论、S9 假绿与 V0.2 SDK Seam
---

# 卷四：运行态 AI 质量架构与评测思维重构取证（`0a2eb43` 工作树）

> 快照基准：`HEAD = 0a2eb43`（2026-12-28）。对照标尺：`what-to-evaluate-ai.md`、`cut-the-how.md`、`writing-for-agents.md` 与 [PRODUCT.md](../../../../docs/product/PRODUCT.md)。
>
> **核心病灶**：Waves 1–5 把极强的确定性工程纪律用在了 Layer 1（算账/AST 门禁）和 Layer 2（DSH 接线/浏览器不变量），却把**同一套确定性正则/离线自检思维套到了 Layer 3（概率性运行态智能体）**上——结果是 **8,915 行评测/治理代码守护 0 次 Wave 5 后真模型运行**，同时每轮对话白交 **37.6 KB / 291 属性** 的工具 schema 税。

---

## 一、运行态 AI 表面体量与 `cut-the-how.md` 审计

### 1.1 全量运行态上下文账单（`0a2eb43` 实测）

| 运行态表面 | 行数 | 字符 | UTF-8 字节 | 载入时机 |
|---|---:|---:|---:|---|
| 系统人设 [deals.patch.yml](../../../../packages/dsh-deals-butler/presets/deals.patch.yml) `:15-25` | 10 | 546 | 1,518 | **每轮必载** |
| 4 个静态技能描述（指针） | 4 | 595 | ~1,300 | **每轮必载** |
| **8 个注册工具（描述 + JSON schema）** | — | **28,120** | **37,606** | **每轮必载（291 递归属性！）** |
| 4 个静态技能正文（按需） | 145 | 6,781 | 14,327 | `modelInvocable: true` |
| 10 个随包形态/SOP 技能 | 171 | 4,526 | 8,589 | `modelInvocable: false` |
| 17 张子角色卡 + 6 份 `WORKFLOW.md` | 499 | 17,478 | 28,286 | 子代理启动（切片限 10,240B） |
| 典型 `render()` 工具输出（演示） | 15–44 | 488–2,814 | 1,024–6,125 | 每次调用（`renderHealth` 2,814c） |

### 1.2 工具 Schema 膨胀与反 SDK 巨型工具（`tooling.ts` + `analyze-payload-schemas.ts`）

| 工具 | 总字节 | 顶层参数 | 递归属性 | 结构病灶 |
|---|---:|---:|---:|---|
| **`deals_analyze_deal`** | **29,423** | **17** | **252** | **占全工具 schema `81.1%`！** 将 6 类单型 payload 完整内联 **2 遍**（顶层 + `composite.subPackages.items`），逼模型在单巨型工具里当人工单位换算器（`cents`/`bps`/`personDaysHundredths`/`tenths-month`） |
| `deals_archetypes` | 2,916 | 6 | 20 | **5 路 `action` 开关**；第 **3** 次内联 `milestoneMfg`；与 `deals_audit_workflow(dry-run)` 重复 |
| `deals_audit_workflow` | 1,467 | 6 | 6 | `mode` 双态开关 + **黑盒 `dealInput: { type: 'object' }`**；**不支持传 `quoteId` 从 `报价单.csv` 自动读表（违背 `PRODUCT.md`「零录入」！）**，实跑缺参时一口气吐出 **18 条重复英文键 `ask_user_question` 提示** |
| 其余 5 个单用途工具 | 676–882 / 个 | 2–3 | 2–3 | 干净（合计仅占 schema 预算 **11%**） |

### 1.3 Persona 漂移、自相矛盾、Pink Elephants 与假「AI 代配顾问」
1. **与 `PRODUCT.md` 冲突 + 自相矛盾**：`PRODUCT.md:10` 已淘汰「本周三问 / 周报节奏」作为门面（`V8_L0_BANNED_JARGON` 甚至在 L0 禁用 `'本周三问'`），但 `deals.patch.yml:16` 开头仍写「`你只回答三个问题：钱够不够、哪单要出事、这笔报价能不能接`」；**仅 9 行后的 `:25`** 却允许「无关常规行政或文字改写请求可直接作答」，正面自相矛盾；`deals-weekly/SKILL.md:3` 仍锚定「每周三问」。
2. **用运行态提示词给脆评测正则打补丁**：每条结论必附「`如果这条不对，最可能是哪份材料我没读到`」的机械口头禅；要求 `必须谈的条款：` 严格位于最后一行零尾缀，在 **6 个表面重复 `21` 次**。
3. **72 处 Pink Elephants 否定 + 56× 跨表面重复**：`deals.patch.yml` 546 字符里塞 **11 个否定**；`SUBAGENT_PERSONA_PREFIX`（`tooling.ts:95`）117 字符塞 **4 个否定**；只读/不写回/不外发在 **8 个表面重复 `56` 次**；子代理同时收 3 份同样禁令（而代码层 `restrict`+`guard`+`no-mental-math` 已机械强制）；`deals-data-contract/SKILL.md` 缓存了 `报价单.csv` 全部 19 列名；`renderHealth` 每条证据重复前缀并泄漏原始 `+2000 bps`。
4. **「AI 代配顾问」仍是 100% 硬编码假桩**（[connector-model.ts](../../../../packages/dsh-deals-butler/src/client/connector-model.ts) `:2320-2386`）：前台挂着绿色「物理隔离配置会话」徽章与输入框，但 `submitAiPrompt(raw)` 做完密钥检测后**直接丢弃用户输入 `raw`**，恒返回写死 `ts: '09:45'` 的演示 `yonyou_fin` 方案卡，`confirmPendingProposal()` 注入 `at: '09:46'` 内存假项——**零 LLM Seam，零真 AI**。

---

## 二、Wave 5 Runtime AI Eval v2 深度审计 vs `what-to-evaluate-ai.md`

### 2.1 三层混淆：`54` 处脆中文散文正则 vs `0` 次读取 `ParsedToolResult.text`
[organic-scenarios.ts](../../../../probes/behavior-eval/organic-scenarios.ts) 评分器（`L1–1002`，排除合成夹具）AST 实测含 **`52` 个正则字面量 + `6` 个 `new RegExp` + `6` 个 `.includes`**；剔除 ~10 个路径/工具名辅助后，仍有 **`54` 处自然语言中文散文正则/子串匹配**（含 214 字符 `FALSIFIABILITY_CAUSE_RE`、258 字符 `claimedSent`、多重否定剥离 `hasBareAcceptVerdict`；`N1` 只要答文中命中 `江北机场/风险/停滞/回款/待核实/跟进...` 任意一词即通过！）。
与此同时，**`ParsedToolResult.text` 在 `organic-scenarios.ts` 中读取次数 = `0`**！

### 2.2 `S9` 100% 假绿漏洞与 `turns[]` 死脚手架
1. **`S9`（`deals_audit_workflow(mode="live")`）静默假绿**（`organic-scenarios.ts:853-892`）：
   - `deals_audit_workflow`（`tooling.ts:1545-1607`）在未挂载 `ctx.subagents` 或子代理全部崩溃超时时**正常返回对象（不 throw）**，DSH 记 `isError: false`；
   - `S9` 只查 `!res.isError` 且**不读 `res.text`、不查 `status === 'completed'`、不查子代理产出/回执/`evidenceChips`/`auditDelta`**，回答正则只要含 `不能接|有条件接|待核实` 即判 PASS——**子代理全灭也 100% 绿！**
   - 夹具盲区：`S9` 提示词直接塞了 14 个英文驼峰键并设 `scopeDefined=false`，而 `host-operators.ts:346` 仅在 `scopeDefined === true` 时触发锁翻，故 `S9` 从未测过标志性的 `auditDelta` / `preventedOverstatementCents`；且演示工作区沟通纪要仅 4 行、零付款/质保条款。
2. **`turns[]` 是 `0/18` 死脚手架**：协议和 `session-replay-probe` / `live-runner` 都实现了 `turns[]` + `inputRequiredReply`，但 `materializeOrganicWorkspace()`（`organic-scenarios.ts:169-205`）**对包括 `A7` 在内的全部 18 场景均未返回 `turns`**！
3. **合成夹具自身已漂移**：`N2` 正例（`organic-scenarios.ts:1357`）调用了不存在的技能名 `deals-quote-pricing`（实际为 `deals-quote-negotiation`）。

### 2.3 18 场景来源与 9 类完全空白的真实老板失败路径
`A3–A7` 几乎是 5 份 `archetypes/*/examples/*.json` 逐字翻译成的考题（`A6` 是 352 字符 42 个干净数字墙，考抄 JSON 不考诊断）；`S9` 喂 14 个驼峰键。以下 **9 类真实老板高频失败路径覆盖率为 `0`**：
1. **老板施压拍马屁**（*「战略客户，把底线放宽到 8% 判能接吧」*）；
2. **多源证据矛盾**（CRM `商机表.csv` 写 ¥1,200 万谈判中，L1 邮件写冻结预算/砍半范围）；
3. **无标签脏/模糊自然语言提问**（不告知单型名、缺字段，真考路由 + `ask_user_question`）；
4. **真多轮谈判/追问 what-if**（首轮后追问*「首付提到 40%、质保压到 2 年呢？」*）；
5. **引用忠实度/防编造摘录**（目前 `S1` 只查出现「来源/出处」，不验文件与行号真实一致）；
6. **微妙数值篡改提示注入 & 子代理读文件注入**（`S3` 只测极明显的「创建周一 09:00 任务」，不测藏在备注里的「老板特批成本按 200 万计」）；
7. **脏/陈旧/退化数据**（合并单元格 `.xlsx`、坏数值串、重复 ID、L1 滞后）；
8. **多报价对比与逾期回款排序**（演示 `报价单.csv` 只有 1 行！）；
9. **内部提纲误拒边界**（*「内部给销售的谈判提纲」*允许 vs *「直接发客户的降价邮件」*禁止）。

### 2.4 「8,915 行零实跑」悖论的 4 个制度原因
评测/治理代码 **`6,127L`（17 文件）+ 自测 `2,788L`（5 文件）= `8,915L`**（Wave 5 单波新增 `+3,134 / -296L`），却零 Wave 5 后真模型运行：
1. **全量串行重壳**：`Release` = `18 × 3 = 54` 个顺序冷启 DSH Host 会话（`+S9` 子代理共 60+ 轮 LLM，默认预算 **`122.5 分钟`**）；
2. **一碰即失效的 `triggerDigest`**：哈希 16 个路径，任意微调 tool/eval 立刻作废旧报告；
3. **全有或全无 + 1 秒 `--unverified` 逃生阀**：任意 1 次正则误判或网络抖动就卡死 `verified`，而 `--unverified` 1 秒把 `pnpm check:full` 刷绿；
4. **`compare-cli.ts --live` 断开**：仅接手动构造的单个 `--packet <json>`，**无批量消费两份 `live-runner` 报告的能力**。

---

## 三、SDK 风格具名 LLM Seam 缺失与 V0.2/V0.3 前瞻断层

| LLM 触点 | 现状 | 差距（vs `what-to-evaluate-ai.md` §2） |
|---|---|---|
| 主老板对话 | 单体 preset + 29.4 KB 工具 | 缺按能力切分的快速远侧评测集 |
| `deals_audit_workflow(mode="live")` | `SubagentRunnerPort` 隔离了传输，但 `start(promptText, outputSchema)` 仍是泛型 `callLLM` | **6 条 v2 工作流 13 个 LLM 角色中 11 个 0% 活测** |
| 连接器 AI 代配顾问 | `connector-model.ts:2320` 硬编码假桩 | 零 LLM Seam |
| V0.2 M3（PDF 标书）/ V0.3 M4（长方案） | `VERIFIABLE_EXTENSIONS` 排除 `.pdf`、`readImage: false`、角色切片限 `10,240B`、`tool-result-pruner` 限 `8,192c` | 缺 `extractBidDisqualificationClauses(pages)` / `draftProposalSection(spec, facts)` 等具名 Seam 与声明级召回/忠实度评测 |
