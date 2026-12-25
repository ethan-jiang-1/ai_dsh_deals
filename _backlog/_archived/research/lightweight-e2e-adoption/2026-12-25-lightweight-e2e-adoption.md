---
topic: 轻盈 E2E 进本仓的采纳判断（Story Charter × 下沉漏斗 × 真实面门禁）
intent: 记录 2026-12-25 Owner 决策的依据与 Phase 0 材料：本仓缺陷来源、六条 Story Charter、probe 级 E2E 资产初盘、门禁/流程建议、不采纳项与未验证边界。
---

# 轻盈 E2E 进本仓：采纳判断与 Phase 0 材料

> 依据：外部 focused brief `ai_dev_harness_testing/40-for-coding-agents/focused-briefs/lightweight-user-story-e2e.md`（2026-12-25 读）＋本仓 422 张已修 bug 的 `source` 分布＋现有 `probes/` / `tests/` / `checks/` 盘点。本文是决策材料；实施见 [issue](../../settled_issues/2026-12-25-lightweight-e2e-adoption.md)。

## 一、Owner 结论

**采纳四件：**

1. **Story Charter 先于探索。** 下一轮只报不修的探索不再按模块/函数撒网，先写 6 条一页纸用户故事（见 §三），从 PRODUCT、UI 文案、错误提示、历史 bug 推预期，不读实现分支反写预期。探索完把稳定发现编译进便宜层。
2. **断言下沉漏斗（最优先）。** 每条 e2e 断言必须能回答「为什么低层测不到」；只有真实 DSH 挂载/工具可见/配置 schema、真实 DOM/CSS/布局/焦点、真实 HTTP/安装包、跨层用户旅程留在浏览器。文本、算账、状态机、投影一致一律下沉 `tests/` 的 node:test。先盘点、再下沉，浏览器只留一条最小真实旅程。
3. **双轨 oracle + 零异常底线。** page 旅程同时断言「用户可见」与「只读领域真态」；所有 page probe 共用零 console error、零未捕获异常、零未处理 Promise、零 4xx/5xx 的默认底线（现有 v2 / page-smoke / connector 各自为政，ledger-refresh 只查 exceptions）。
4. **E2E 摩擦反推产品接缝与流程字段。** 一条 e2e 要 10+ 步点击才能到状态，优先补 fixture / 只读验态接口 / 可见语义角色，而不是写更长的脚本；issue 卡补「真实 DSH/页面面：由哪条 probe 覆盖 / 未验证及原因」。

**不采纳（及理由）：**

- 运行时 LLM/VLM/桌面 CU 进阻塞 CI 或夜间确定性回归：本仓 node:test 与探针本来就零 LLM，L4 保持 opt-in。
- 完整五层降本栈 / WebMCP 层：本仓没有 WebMCP 面，五层里只有「零 LLM 回归 + 极薄真端门」两三层有对应物。
- 「修完后追踪 ≥100 次 CI」：本仓未 push、没有远端 CI；改成新探针进 `check:runtime` 前本地 3 连绿 + 记录耗时。
- 5–10 条 charter + 真人 3 分钟校准：6 条一页纸，只有业务口径拿不准才标 `[待业务确认]`。
- 测试/产码比例刹车、剪通用 skill：不是本仓瓶颈（本仓已有性能/测试预算与领域 skill）。
- 逐条照搬六条底线：多数已是本仓更硬的既有规则（零 LLM node:test、`knownBug()` XPASS、49 条 gate-negative、合同—测试账、真 DSH 探针）；只补缺的。

**停止规则（事先写死）：** 下一轮探索后，若 e2e 来源仍 <5%（当前 8/422 ≈ 1.9%），不再为「多覆盖」投资 E2E；E2E 只保留「真实边界判官」角色，力气放回 contract / invariant 测试与类级守卫。**不加新的 e2e 大工程。**

## 二、本仓的账：为什么不是「再加 E2E」

| source | 张数 | 占比 |
|---|---|---|
| contract | 330 | 78.2% |
| gate | 34 | 8.1% |
| audit | 30 | 7.1% |
| toolchain | 19 | 4.5% |
| e2e | 8 | 1.9% |
| runtime | 1 | 0.2% |

- 合计 422 张已修 bug（6 批：24 / 67 / 93 / 60 / 67 / 111），活跃 bug 0；口径为 `_backlog/_archived/fixed_bugs/*.md` 的 `source` 字段。
- 最近第五轮 111 张（BUG-312–422，打 1.7 万行 V7.1/V7.2 新源码）：contract 96 / audit 6 / toolchain 4 / gate 5 / **e2e 0**。新表面才是漏 bug 的主战场。
- e2e 的 8 张恰是快测试的「假边界」看不见的：[BUG-025](../../../_archived/fixed_bugs/BUG-025-restrict-hides-deals-tools.md)（真实 child scope 下 `ctx.tools.restrict` 把 14 个工具过滤）、[BUG-026](../../../_archived/fixed_bugs/BUG-026-llm-overlay-config-schema-mismatch.md)（LLM overlay schema 在真 DSH 下不生效）、真实页面状态与刷新。**E2E 的价值是证明测试替身没有说谎，不是覆盖量。**
- E2E 成本已经不低：`v2-page-e2e.ts` 1549 行、`page-smoke.ts` 646 行、`connector-live-e2e.ts` 531 行；都不在 `pnpm check`，只在 `check:runtime` / `check:full` 另起真 harness + Chrome。日常快门是 869 条 node:test（128 个文件）+ 49 条 gate-negative。E2E 只会更薄。
- 历史证据说明「全绿 ≠ 行为对」：第五轮收口时 `pnpm check:full` 绿，仍被下一轮只读猎取找出 111 张；e2e 假绿也有前科（[BUG-422](../../../_archived/fixed_bugs/BUG-422-wall-clock-perf-assertions-flaky-under-host-load.md) 墙钟断言在负载下假红）。

## 三、六条 Story Charter（下一轮探索的输入）

> 格式：角色 / 前置 / 互异动作 / 可见预期 / 只读领域真态 / 对抗变体 / 推导来源。
> 规则：预期从 PRODUCT、UI 文案、错误提示、历史 bug 推；**不读实现分支反写预期**；业务口径拿不准标 `[待业务确认]`。
> 统一对抗变体清单：连点、双开、刷新、返回、过期链接、并发保存、撤销后重放、空值/极值/单位错配、共享/非 owner。

### S1 老板第一分钟：三问 → 证据原文 → 改口径 → 刷新

- **角色：** 第一次打开独立 harness 的老板；数据目录是自建 `company-data`（不叫「生意管家」）。
- **前置：** 隔离 DSH_HOME + 自定义 dataDir；`规则.json` 自定义阈值；`原始资料/L1/来源状态.json` 滞后 11 天；`财务/应收对账.csv`。
- **动作：** 首屏看三问 → 展开「钱够不够」→ 点证据芯片打开原文 → 在规则页改一个阈值并预览 → 生效 → 刷新页面。
- **可见预期：** 三问、asOf/季度、自定义阈值、滞后 banner、原文证据、无「演示数据」；刷新后新阈值生效。
- **领域真态：** `/deals-butler/snapshot` 与 `buildHomeSnapshot` 同值；规则文件与预览逐字一致；不改源表。
- **对抗变体：** 非法阈值/空值；连点保存；保存中刷新；改完撤销；同日两次数据变化。
- **推导：** PRODUCT 三问、01/08 验收、BUG-010/011 类。

### S2 这一笔报价：analyze → 画布 → 调参 → 带入会话 → 回读

- **角色：** 老板在「这笔报价能不能接」的会话里追问。
- **前置：** 至少两笔报价（含 12.5 人天）；可选 blueprint 叠加/自定义成本项。
- **动作：** 从商机进入 → 让 `deals_analyze_deal` 出结论 → 打开画布调报价/人天/成本 → 重置 → 带入会话 → 刷新后重新打开。
- **可见预期：** 结论/必须谈条款/现金流图与滑块一致；切报价不串 callId 草稿；EN 零中文；8 KiB 裁剪不丢「待核实」。
- **领域真态：** `evaluateDealEconomics` / `evaluateDealWithBlueprint` / `quote-core` / `dealsCanvas` 同输入同 verdict；`presentationMeta` 同值。
- **对抗变体：** 0/负数/极值/小数人天；两笔切换；滑块后刷新；超 8 KiB 输入；composite 子包。
- **推导：** V6.1 画布、报价沙盒。

### S3 资料接入：映射 → 离线 → 重读 → 撤源

- **角色：** 老板/IT 在配置中心接上混合账本。
- **前置：** `缓存/L0/`、`缓存/L1/`、`数据源映射.json`（别名、10,000× 单位）、符号链接诱饵、坏行。
- **动作：** 配置中心 Tab 1 → 查看混合源 → 断网刷新 → 恢复 → 重新读取 → 禁用一个源。
- **可见预期：** 跨源冲突并列不平均；离线保留旧数据 + stale；不假连接；来源头 `untrustedExternal` + 32 KiB 截断；单位错配拦截。
- **领域真态：** `snapshot.hybridSources`、`ledgerSignature`、evidence `provenanceHeader`。
- **对抗变体：** 符号链接、重复表头、重复 ID、坏金额、外币列、并发改文件。
- **推导：** 连接器 B1/B1.5、V6.1 配置中心。

### S4 6+1 多角色工作流：选型 → 跑单 → 联审 → 保存/撤销/恢复

- **角色：** 老板用某一类生意的多角色流水线看一单。
- **前置：** 6+1 原型之一 + `workflow.json` + `roles/*.md`；owner-only 保存路由。
- **动作：** `/deal` 选型 → 跑多角色 → 看会签单 → 点确认卡 → 保存定制 → 撤销 → 恢复 → 刷新。
- **可见预期：** 波次/角色/门禁/翻锁一致；预览 = 保存 = 重开；撤销/恢复一致；非 owner/CSRF 被拒；共享模式不挂载。
- **领域真态：** `evaluateDealWithBlueprint`、`buildWorkflowAuditMeta`、`dealsAudit`、`dealsCanvas` 同值；`定制叠加/` 文件。
- **对抗变体：** 双开保存、连点、并发、深层覆盖、历史 10 上限、64 KiB、symlink。
- **推导：** V7.1/V7.2。

### S5 周节奏：周报 → 会话锚定 → 数据漂移

- **角色：** 老板在周报会话里回看一单。
- **前置：** 隔离 harness；weekly skill；只验证 `this_session` 语义的隔离探针（不建真实 schedule）；数据目录有商机。
- **动作：** 周报 → 带入会话核查 → 改盘上商机金额 → 刷新/漂移横幅 → 回到首页。
- **可见预期：** 周报引用最新快照；漂移横幅显示新旧值（同日两次变化也正确）；锚点不丢；无锚点会话清 anchor；只读。
- **领域真态：** `ledgerSignature` 变化、snapshot 同值。
- **对抗变体：** 同日两次改动、旧链接/旧锚点、断网刷新、会话中改文件。
- **推导：** 会话融合、周节奏。

### S6 共享与保存边界：共享 profile 只读 → 独立壳保存 → 失败重试

- **角色：** 在共享 web profile 与独立壳之间切换的老板/IT。
- **前置：** 默认 `web` 共享 profile 与 standalone 两种壳；owner-only 保存路由。
- **动作：** 共享 profile 打开 → 确认零 deals slot → 切 standalone → 保存定制 → 断网/失败 → 重试 → 撤销。
- **可见预期：** shared 模式零污染；保存失败不假成功；重试幂等；撤销后读回一致。
- **领域真态：** 文件系统 `定制叠加/` 与 snapshot。
- **对抗变体：** 非 owner、CSRF、并发、超大 body、history cap。
- **推导：** V6.1/V7.2 保存边界。

## 四、E2E 资产初盘（probe 级）

> 行数为 2026-12-25 `wc -l` 近似；**未逐项计时**（只有 `connector-live-e2e` 在 VERIFICATION 记录约 28s）；断言级盘点留给 Phase 1。初盘只用来选「先看谁」。

| probe | 行数 | 不可替代的观察面 | 初判 / 可下沉候选 |
|---|---|---|---|
| [dsh-contract-smoke.ts](../../../../probes/dsh-contract-smoke.ts) | 165 | 真 DSH `snapshotJsonValue()` 6 工具输出契约 | 秒级无 Chrome；留 |
| [harness-smoke.ts](../../../../probes/harness-smoke.ts) | 396 | 真安装 + preset/skill/tool 可见性（child agent scope） | 留（BUG-025 类） |
| [overlay-dump-smoke.ts](../../../../probes/overlay-dump-smoke.ts) | 204 | 真 DSH Config schema | 留（BUG-026 类） |
| [page-smoke.ts](../../../../probes/page-smoke.ts) | 646 | 真页面首屏/抽屉/证据/网络 | 留一条最小 journey；纯文本/排序断言可下沉到 `tests/client` |
| [page-states.ts](../../../../probes/page-states.ts) + [page-inspect.ts](../../../../probes/page-inspect.ts) | 82 + 388 | 4 个非 demo fixture 真页面状态 | 每个 fixture 各起一次 harness+Chrome，最贵候选；状态文案可下沉到 snapshot/view-model 断言，浏览器留 1 条非 demo fixture |
| [v2-page-e2e.ts](../../../../probes/v2-page-e2e.ts) | 1549 | 4 套件：demo / empty / session-fusion / shared-profile；暗色对比度、窄屏溢出、焦点、toolview | 留 CSS/布局/焦点/真实 DSH 部分；纯文本、顺序、投影断言可下沉 |
| [connector-live-e2e.ts](../../../../probes/connector-live-e2e.ts) | 531 | 真 UI + 本地 Mock MCP + 真 DSH RPC（约 28s） | 留协议/挂载；21 项文案可下沉 |
| [schedule-smoke.ts](../../../../probes/schedule-smoke.ts) | 192 | Host schedule service | 留 |
| [ledger-quick-refresh.ts](../../../../probes/ledger-quick-refresh.ts) | 203 | 页面刷新入口（BUG-132） | 候选：状态转移可下沉 client store 测试；留一次真实点击 |
| [dist-smoke.ts](../../../../probes/dist-smoke.ts) | 323 | clean-profile TGZ 安装 + 页面 | 留（发布门） |
| [firefox-link-access.ts](../../../../probes/firefox-link-access.ts) | 270 | Firefox Fetch Metadata | 手工证据，不入 `check:runtime`；留 |
| `l4-*.ts` | — | 真 DSH v4 日志 / 盲评 | opt-in，不入默认门；留 |

**结论：** 先拿 `page-states`（4 次 harness+Chrome）、`ledger-quick-refresh`（单点页面回归）、`v2` 里的纯文本/投影断言开刀；`harness-smoke` / `overlay` / `dsh-contract` / `dist-smoke` 不动——它们抓的是别的层永远看不见的边界。

## 五、门禁 / 流程建议（按成本从低到高）

1. **共用零异常底线（测试代码，不改门禁）。** 抽 `probes/page-runtime-guard.ts`（名待定）统一收集 console error / 未捕获异常 / 未处理 Promise rejection / 4xx/5xx；先被 `page-smoke`、`v2`、`connector-live-e2e` 用，`ledger-quick-refresh` 补上；配一个故意触发 console error 的负控。
2. **新探针准入（流程）。** 新探针进 `check:runtime` 前：连续 3 次绿 + 记录耗时；**不得用绝对墙钟阈值断言性能**（BUG-422 教训）；证明它观察的边界无法在低层表达。
3. **issue 卡「真实面」字段（流程/形状门）。** 在 `逃逸面清单` 或 issue 模板中加：`真实 DSH/页面面：<probe> / 未验证（原因）`；对 `opened ≥ 日期` 的已结卡做形状检查（只查形状，不证明语义）。
4. **E2E 资产台账 + 只减不增棘轮（门禁）。** `docs/verification/E2E-ASSET-MAP.md`（或 JSON）：每条 probe 记 `观察面 / 为什么不能下沉 / 行数 / 耗时 / 上次复核`；新探针/新断言必须补行。若要成门禁：先写判据形状与 `gate-negative` 变异，再进 `pnpm check`。
5. **双轨 oracle（测试设计）。** page 探针同时断 DOM 与 snapshot/engine 同值（当前多数只断 DOM 文本）。
6. **E2E 摩擦反推（产品设计）。** 一条旅程要 10+ 步点击才能到状态 → 优先补 fixture / 只读验态接口 / 可见语义角色，而不是更长的脚本。

其中 3、4 属门禁/验收合同改动：按 [checks/AGENTS.md](../../../../checks/AGENTS.md) 先写 `## 判据形状` + 变异矩阵，再改；本轮**不做**，留给 issue 落地。

## 六、计划与边界

- **Phase 1（时间盒 1 天，只报不修）：** 以六条 charter 为输入，选至少 2 条跑真实隔离 harness + 无头 Chrome；每条 bug 卡带确定性复现 + 截图/console 证据 + 只读领域真态。无发现也写「跑过与未覆盖」。不碰真模型/真实企业数据。
- **Phase 2（需本 issue 落地）：** 按 §四 先下沉 2 条候选；抽零异常 helper；补探针准入与 issue 字段；门禁改动按 §五 先红后绿。
- **Phase 3（常态）：** 每轮猎取后更新 source 分布；若 e2e 贡献继续 <5%，停止加 E2E 覆盖。每轮收口多问一句「这轮修的是实例，还是类？」（同类 ≥2 次触发二次熔断，见 [class-level-guards.md](../../../methods/class-level-guards.md)）。

## 七、未验证边界

- 本轮**没有**跑新的 E2E 探索；六条 charter 还没有实跑过。
- 各 probe 的逐项耗时未测（只有历史记录的 connector 约 28s）；「先拿谁开刀」是行数/结构初判，不是测量结论。
- §五 的门禁/流程建议都还没实现；不构成已批准的门禁变更。
- 外部 brief 里的行业数字（如盲探命中率）来自其研究材料，本仓未独立复验，只作方法参考。
- source 分布是 2026-12-25 快照；后续猎取会变。
- 本轮复跑观察（2026-12-25）：宿主 load 87–120 下 `page-smoke` 的 WelcomeNotice 未关闭假红与 `v2` FTS 固定 1600ms 假红已立 [BUG-423](../../../_archived/fixed_bugs/BUG-423-page-probe-wait-early-return.md)；未修，属 Phase 2 探针准入 / 零异常的同批证据。
