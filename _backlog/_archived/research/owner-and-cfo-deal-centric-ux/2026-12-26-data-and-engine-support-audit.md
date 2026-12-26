---
topic: owner-and-cfo-deal-centric-ux
intent: 逐行核验当前真实引擎、Host 路由、数据合同与探针代码，盘点将 V8.2 原型 promote 为正式 issue 前必须补齐的底层数据底座、只读持久化边界、V6.1/V7.2 复用接线与契约迁移清单
---

# 底层数据与引擎支持实码审计：把 V8.2 推向正式 Issue 前必须补齐的 5 块底座

> 审计日期：2026-12-26（Promote 前置技术与数据底座调研）
> 承接：[2026-12-26-v8-2-ultimate-craft-polish.md](2026-12-26-v8-2-ultimate-craft-polish.md) · [V8.2 原型](prototype/owner-deal-desk-v8.html)
> 核验源码范围：`packages/dsh-deals-butler/src/engine/{home,overview,quote,table-specs}.ts`、`src/host/index.ts`、`docs/design/DATA-CONTRACT.md`、`probes/{page-smoke,v2-page-e2e,ledger-quick-refresh,link-access-diagnostics}.ts`

---

## 一、核心结论：体验原型已经到位，但底层数据底座确实有 5 处硬缺口必须先补齐

V8.2 原型里之所以能呈现完整的「14 单四态盘子 + ¥840万 未排期合同对账 + 跨季未来回款轴 + 4 单历史老账」，是因为原型脚本 `extract-data.ts` 绕开了一部分旧接口、直接读了 5 张原始 CSV。

一旦进入正式插件落地，按本仓硬约束（**数字由确定性代码算、不留影子契约、客户端只消费 Host `/deals-butler/snapshot`**），我们逐行核对真实引擎后发现：**现行 `buildHomeSnapshot` 尚不能直接喂饱 V8.2，存在 5 处结构性数据与接线缺口**，需要在 promote 成 issue 时列为 Wave 1 必做底座。

---

## 二、实码盘点出的 5 处底层数据与架构缺口

### 缺口 1（最硬的数据盲区）：现行引擎按“单季度切片”，直接丢弃了跨季合同与下月回款！
核对 [overview.ts](../../../../packages/dsh-deals-butler/src/engine/overview.ts)：
1. **`parseContracts()`（L24–L61）**：只累加 `isInQuarter(date, quarter)` 的合同总额，**直接 `continue` 跳过了前期签约但仍在执行的合同**（演示数据里 `HT-2026-039 青禾一期 ¥520万` 签于 `2026-09-28` 属于 Q3，在 Q4 快照里彻底消失！），且根本**没有输出结构化的 `contracts[]` 列表**。
2. **`parseReceivables()`（L63–L124）**：同样只取 `isInQuarter(dueDate, quarter)`，**直接丢掉了跨季到期的回款**（演示数据里 `HT-2026-047 宁海化工 2027-01-15 应回 ¥175万` 在 `2026Q4` 快照里彻底隐身！老板在 12 月底看“接下来钱怎么进兜”，居然看不见 15 天后要进账的 175 万！）。
3. **缺少「未排期合同余额」对账（`unscheduledCents`）**：现行引擎没有把每份合同的 `合同金额` 与其名下 `回款计划.csv` 的合计 `应回款金额` 做整数分减法，因此算不出 V8.2 里极有价值的 **「另有 ¥840万 已签合同尚未登记回款排期」** 提醒。

**补齐方案（100% 向后兼容）**：
- 保留 `overview.figures.signedCents`（本季新签）与 `overview.collections`（本季回款）口径**零改动**，确保 `deals_overview` 工具与既有测试零回归；
- 在引擎新增纯 BigInt/整数分模块 **`src/engine/deal-board.ts`**，消费已读的全量 `contracts` 与全量 `receivables`（不按单季截断），输出：
  - 全量在手合同列表 `activeContracts[]`（含每单 `receivedCents`、`scheduledOutstandingCents`、`overdueCents`、`maxOverdueDays`、`unscheduledCents`、`milestones[]` 与逐行证据）；
  - 全盘现金水位 `cashSummary` 与跨季 `cashTimeline[]`（已超期 → 未来 30/90 天按日期排序 → 未登记日期汇总）。

---

### 缺口 2：「过去已结」历史项目在引擎里未输出，且 `实际毛利率` 列目前被丢弃
核对 [table-specs.ts](../../../../packages/dsh-deals-butler/src/engine/table-specs.ts) 与 [quote.ts](../../../../packages/dsh-deals-butler/src/engine/quote.ts)：
- `table-specs.ts`（L116–L128）已经定义了 `history.fields.actualMargin = '实际毛利率'`；
- 但 `quote.ts` 的 `parseHistoryRecord()`（L104–L113）**只解析了 `id / projectType / personDaysHundredths / dayRateCents / durationDays`，压根没有解析 `actualMargin`**，也没有向 `snapshot` 输出 `pastProjects[]` 列表（历史表只被用来在后台算同类人天中位数）。
- 此外，真实企业翻老账时，光看一个 `HJ-2025-03` 编号不够直观。

**补齐方案（纯可选列、100% 向后兼容旧 CSV）**：
- 在 `quote.ts` / `deal-board.ts` 中解析 `实际毛利率`（整数基点 `actualMarginBps`），并输出结构化 `pastDeals[]`（附带行级原文证据）；
- 在 `DATA-CONTRACT.md` 与 `table-specs.ts` 中为 `报价/历史项目.csv` 增加 **全可选扩展列**：`项目名称`、`客户`、`合同金额`、`结案日期`、`实际回款天数`（缺省时静默降级用 `项目ID + 项目类型` 展示，不破坏现有任何历史 CSV 夹具）。

---

### 缺口 3：缺少 Host 侧单一事实源 `snapshot.dealBoard`（严禁客户端手拼四态与同名消歧）
核对 [home.ts](../../../../packages/dsh-deals-butler/src/engine/home.ts)：
- 目前跨表关联只有 `crossBrief.quoteOpportunityLinks`（仅把报价连到商机）；商机、合同、回款、报价、历史项目的四态归并规则尚未沉淀为 Host 单一事实源。
- 必须把以下确定性规则收口进 **`src/engine/deal-board.ts`**，由 `buildHomeSnapshot()` 产出 `snapshot.dealBoard`（客户端只做展示与调用真 `quote-core.ts` 试算）：
  1. **四态归并确定性规则（无浮点、无猜测）**：
     - `exploring`（在探索/观望）：商机阶段属于早期（可配置，默认阶段概率 `< 4000 bps` 如「线索/初步接触/需求确认」），**或** `已见决策人` 与 `已见预算口` 均为未知/未确认且无正式报价；
     - `negotiating`（在谈/待拍板）：其余开放商机（并自动挂接唯一命中的正式报价单 `BJ-*`，如江北机场 `OPP-1101 + BJ-2026-1201` 合并为同一单）；
     - `active`（正在做/等回款）：`合同.csv` 中的全部有效合同（自动挂接名下全量回款节点与未排期余额）；若商机名与历史已签合同同名（如演示数据的 `青禾食品产线数字化一期`），由引擎基于 `商机ID / 签约日` 明确区分显示标签，避免重复错觉；
     - `past`（过去已结）：`历史项目.csv` 的全部有效记录 + `商机表.csv` 中显式标为 `丢单` 的记录（可选分“已结清 / 已放弃”）。
  2. **一句定心总调（`calmLead`）的数据驱动生成**：由确定性规则计算 `runningCount`（非 `past` 数量）与 `urgentFocus[]`（优先：逾期尾款 > 破底线报价 > 未排期大额合同），绝不在客户端硬编码客户名或条数。
  3. **缺表/部分表的优雅降级**：真实小老板往往只有其中 1–2 张表（例如只有合同+回款表，或只有商机表，或只有 1 份报价表）。`dealBoard` 必须保证**任意 1 张业务表可读即可渲染对应泳道/分段**，其余缺失分段安静标为「暂未接入该类表格」，不再因为缺 `目标.csv` 或 `信号.csv` 让首屏显得支离破碎。

---

### 缺口 4：`原始资料/L1/` 目前只归属到商机，尚不能挂接到「合同 / 回款」
核对 [DATA-CONTRACT.md](../../../../docs/design/DATA-CONTRACT.md) 与 `src/engine/l1.ts`：
- 当前 `原始资料/L1/` 下的会议纪要/邮件导出仅支持按 `opportunityId`（或商机名/客户名）归属到商机表，尚不支持 `contractId`（合同号）归属。
- 结果：老板在「正在做 / 等回款」点开 **宁海化工（`HT-2026-047`）** 时，只能看到 `回款计划.csv` 的数字行，看不到“对方财务上周邮件回复验收单已入账、预计下周打款”这类原始沟通证据。

**补齐方案**：
- 扩展 `l1.ts` 的可选 frontmatter 支持 `contractId`（及文件名/标题命中唯一合同 ID/已签客户名），把命中合同的 L1 摘录只读挂入对应 `active` 生意卡的 `evidences[]`（继续严格遵守 L1 只读与防注入边界）。

---

### 缺口 5：严守「绝不连孩子带盆一起泼」——V8 大局层与既有 V6.1 / V7.2 硬核流程资产的 100% 无损合体

> **2026-12-26 用户明确校准**：本轮 V8.2 推敲的是**「大局视角（L0 眼前盘子 → L1 单子简明账）」**；当老板掌握大局后进一步往里走进细节时，**每一类生意都有自己的真实流程、跑起来的会签轨迹、以及设置时的规程工作台——这些核心技术能力与 Demo 亮点绝不能被简化或泼掉**，而是要被 L0/L1 完好承接、一步一步丝滑引进去！

因此明确划分**「要倒掉的盆」vs.「100% 保留并优雅承接的孩子」**：
- **要倒掉的「盆」（只换这层旧包装）**：V1 遗留的「本周三问 / 本周晨报 / 周报节奏 / W51」时间汇报大门、顶栏吓人的 `规则与血缘` Tab、把同一单切碎在 01/02/03 三个折叠块的首页布局、以及要求管理员建 6 张 CSV 的冰冷空态。
- **100% 完好保留的「孩子」（绝不砍掉、绝不重写影子版）**：
  1. **6+1 类生意原型经济引擎与自适应画布（V6.1 `DealCanvasPanel` + `deals_analyze_deal`）**（含 `01` 固定交付、`02` 贸易 EPC、`03` SaaS、`04` T&M、`05` 制造 OEM 含 4 档 MOQ 扫盘、`06a` 复合、`06b` 轻澄清）；
  2. **全 6 类生意真实多角色协作流水线（v2 Workflow）+ 双层锁 Gate + 真 BigInt 翻锁对账（V7.2 `DealsWorkflowAuditToolView` + `dealsAudit` + `deals-session-desk`）**——老板真要进流程跑一单时，完整呈现波次会签轨、并行分审、单关核验回执与申报 vs 实锁差额；
  3. **后台独立「规程工作室」（V7.2 `ArchetypeHubView`）**——6+1 流程图、每关岗位职责/必核/禁令点开看、`05` 4 档 MOQ 压力扫盘、老板专属一键保存/撤销/恢复默认（`定制叠加/`）；
  4. **全幅「资料与配置中心」（V6.1 `ConfigHubView`）**——常用资料接入、混合账本、AI 代配顾问、连接器只读防火墙；
  5. **静态官方 slot 严格保持 33 个不变**，所有 V6.1/V7.2 既有交互与技术 Demo 能力 100% 存活、可一键展示。

**V8.2 大局层 × 既有 V6.1/V7.2 专业流程资产 无损接线表**：

| 老板走进的层次 | 正式插件里的真实底座（100% 复用既有资产） | 持久化与只读边界（硬约束 2） |
|---|---|---|
| **L0 眼前生意盘（大局掌控）** | 新建 `src/engine/deal-board.ts` → `snapshot.dealBoard`；仅替换 `src/client/index.ts` 旧「本周三问」首屏包装；每单自动带出所属生意类型标签（如 `01 固定交付` / `05 制造 OEM`） | 100% 只读 |
| **L0/Day 0 零表起步（丢一段话立第 1 单）** | 直连现有 `launchDealsSession` + V6.1 **`deals_analyze_deal`（6+1 类生意识别与经济引擎）** + `/deal` 快捷选单型，经 `dealsMatter / dealsCanvas / dealsAudit` 会话投影自然呈现 | 零写业务 CSV；只活在 DSH 会话投影内 |
| **L1 单子简明账 + 顺口问管家** | 消费 `snapshot.dealBoard` + 真实原文证据；简单假设本地真 `quote-core.ts` 瞬算；自由口语追问一键带本单上下文进真实 DSH 会话 | 100% 只读 |
| **L2-A 进入本单算账与谈价** | 正式报价单 → 直连现有 **`QuoteSandboxPanel` + V6.1 `DealCanvasPanel`**（升级精确双标尺 + 全盘资金提醒 + 一键谈单底牌，支持全 6+1 类生意）；非报价单提供显式标注的「粗算估算沙盒」 | 纯内存试算；底牌仅剪贴板，绝不自动外发 |
| **L2-B 进入本单真实业务流程（核心技术 Demo 亮点！）** | **绝不用原型里的静态 4 条卡片替代 V7.2！** 在 L1 点「按这类生意的流程真跑一遍（多角色联审）」→ 直接按该单对应的生意原型拉起 **V7.2 真实多角色联审会签流水线**，一步一步展示波次会签、并行分审、真 BigInt 翻锁对账并直达 `deals-session-desk` 卷宗；同时在 L2 角落保留「查看/调整本类生意流程图 ↗」一键跳后台工作室！ | AI 零写权；完整复用 V7.2 `dealsAudit` 会话投影与只读守卫 |
| **L3 角落「规程工作室与资料配置」** | 右上角/左下角安静入口直连现有 **V7.2 后台「规程工作室」（`ArchetypeHubView`：6+1 流程图、岗位检视、MOQ 扫盘、一键保存/撤销）+ V6.1「资料与配置中心」（`ConfigHubView`：连接器/混合账本/AI 代配）**；只从首屏主导航移除旧 `规则与血缘` 和 `周报节奏`，不删任何后台功能！ | 复用 V7.2 已审计的 owner-only 同源防 CSRF POST（写入 `定制叠加/`，AI 零写权） |

> **分阶段推敲节奏（已对齐）**：本次 V8 Issue 专注把**「大局层（L0/L1）+ 底层 `deal-board.ts` 真数据底座 + 丝滑通往现有 V6.1/V7.2 流程与工作室的无损桥梁」**做扎实；V6.1/V7.2 内部每类生意各自的详细流程 UI 与跑单细节**原样完好保留**，后续可再按具体生意类型逐类深度打磨 L2 流程体验。

---

## 三、既有契约、探针与测试的联动影响面（实码检索清单）

切换首页主门面从「本周三问 / 本周晨报 / 周报节奏」→「眼前生意盘」会触及以下既有文件，立项为 issue 后须同步更新并在真实面上跑绿：

1. **产品与数据文档合同（需用户授权变更公共行为）**：
   - [docs/product/PRODUCT.md](../../../../docs/product/PRODUCT.md)：原「每周主动开口三次 / 三个入口问题」主包装需更新为「眼前生意盘四态（探索 / 在谈 / 在做 / 过去已结）+ 按需深潜（L0→L3）」，三问继续作为底层引擎与对话工具能力保留；
   - [docs/design/DATA-CONTRACT.md](../../../../docs/design/DATA-CONTRACT.md)：补充 `snapshot.dealBoard` 跨季合同/回款全盘口径、`历史项目.csv` 可选扩展列、`L1` 合同归属。
2. **现行页面与端到端探针（硬编码了旧文案）**：
   - `probes/page-smoke.ts`（断言了 `钱够不够 / 哪单要出事 / 这笔报价能不能接`）
   - `probes/v2-page-e2e.ts`（点击了 `本周三问` 按钮）
   - `probes/ledger-quick-refresh.ts`（等待了 `本周三问`）
   - `probes/link-access-diagnostics.ts` & `tests/probes/link-access-diagnostics.unit.test.ts`（首屏就绪判定包含了 `本周三问 / 钱够不够`）
3. **本仓权限红线核查**：
   - **不改 `packages/dsh-deals-butler/presets/*.patch.yml`**（无需动 preset 声明即可完成整个 V8 落地！）；
   - **不碰全局 `~/.dsh` profile**，全部在隔离 `runtime/harness-home/` 验证；
   - **不创建真实 `schedule`**（L3 的每周轻提醒仅作草稿/显式二次确认入口）。

---

## 四、建议的 Issue 拆分路线（Promote 蓝图）

如果决定 promote 为正式 issue，建议按 **1 张总计划卡（或单张分 3 Wave 执行卡）** 推进，确保每波可独立验收、零半成品：

- **Wave 1 · 底层数据底座（纯引擎 + 数据合同 + 单元测试）**
  - 新增 `src/engine/deal-board.ts`（纯整数/BigInt 统一四态归并、全量合同与跨季回款轴、未排期余额、历史项目 `实际毛利率` 与可选扩展列、单句定心总调、缺表优雅降级）；
  - 扩展 `src/engine/l1.ts` 支持 `contractId` 合同级原文证据挂接；
  - 接入 `buildHomeSnapshot()` 输出 `snapshot.dealBoard`（旧 `overview / health / quotes` 100% 保持兼容）；
  - 补齐 `tests/engine/deal-board.test.ts`（含跨季合同/回款、大额 BigInt 溢出边界、缺表降级、同名消歧、L1 合同证据挂接）。
- **Wave 2 · V8.2 前台换门面 & L0→L3 渐进深潜（复用 V6.1 + V7.2 底座）**
  - 改造 `src/client/index.ts` 与 `locales.ts`：首页切换为 V8.2「眼前生意盘」（定心总调 + 钱袋子 + 可展开回款轴 + 清单/四列看板 + 微视觉标尺），彻底移除 `本周三问 / 本周晨报 / 周报节奏 / 规则与血缘` 主门面；
  - 落地 L1 单子简明账抽屉（连翻 + 单内顺口问真引擎/真会话桥接 + 原文证据可读化）；
  - 落地 L2 专业深水区：直连真实 `QuoteSandboxPanel`（加精确双标尺 + 叠加全盘资金提醒 + 一键谈单底牌）、估算粗算沙盒（明确标注假设）、以及 V7.2 `dealsAudit` 联审会签入口；
  - 收敛 L3 角落「我的标准与资料」直连现有 V6.1 `ConfigHubView` 与 V7.2 规程工作室；
  - 落地 Day 0 零表冷启动（直接丢一段话发起真实 DSH 会话并调用 `deals_analyze_deal`）。
- **Wave 3 · 契约文档、探针升级与真实面验收**
  - 同步 `PRODUCT.md` / `DATA-CONTRACT.md` / `locales` 双语一致性；
  - 升级 `page-smoke.ts` / `v2-page-e2e.ts` / `ledger-quick-refresh.ts` / `link-access-diagnostics.ts` 与单元测试；
  - 跑全量 `pnpm check:full` + 实机隔离 harness 启动与无头 Chrome 截图目视复核。

---

## 五、Promote 成 Issue 前，只需你最后拍板这 3 个取舍

1. **是否正式切换首页门面与 `PRODUCT.md` 合同？**
   - 推荐：**是**——正式把默认首页从「本周三问 / 周报节奏」升级为「眼前生意盘（四态 + L0→L3 渐进深潜）」，同时 100% 保留底层 `deals_overview / deals_health / deals_quote` 引擎与会话工具兼容。
2. **L2 的「摸底清单勾选」和「签前 4 关老板特批标记」在第一期怎么存？**
   - **选项 A（推荐，最轻最守红线）**：先存**浏览器本地轻量状态 / 会话内 `actionCards` 决策**，零新增磁盘写路由，最快落地；
   - **选项 B**：走 owner-only 同源 POST 落盘到独立个人工作便签文件（需额外设计并发/回退/CSRF 守卫与单独持久化 Note）。
3. **关于真实小老板常见的「一张混记 Excel 台账」怎么处理？**
   - **选项 A（推荐，先稳扎稳打）**：V8 首期先做好**缺表优雅降级（有哪张表亮哪块）+ 现有 `数据源映射.json` 异构列映射 + Day 0 零表直接丢话聊**；把“任意单张综合大表自动拆解成商机/合同/回款”留作后续独立课题，避免本次 issue 战线拉得过长。
   - **选项 B**：在本期一并设计单表综合台账解析器（范围会显著扩大，涉及新的多实体拆分与歧义仲裁规则）。
