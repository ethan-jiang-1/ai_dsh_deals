---
status: 已结
opened: 2026-12-26
---

# V8 眼前生意盘与渐进深潜：去周报节拍、补齐全盘资金底座、无损桥接 V6.1/V7.2 专业流程

> 立卡：2026-12-26 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [V8.2 眼前生意盘与渐进深潜](../../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md)

**问题与期望结果：** 当前插件首屏沿用 V1 的「本周三问 / 本周晨报 / 周报节奏 / W51」时间汇报包装，顶栏暴露 `规则与血缘`、`周报节奏`，同一单生意（如江北机场）被撕裂在 01/02/03 三个折叠块里；底层 `buildHomeSnapshot()` 按单季度切片，导致前期在手合同（如青禾 ¥520万）和下月到期回款（如宁海 1 月 ¥175万）丢失，历史项目 `实际毛利率` 未解析输出，L1 原始资料不能挂接到合同。期望在不泼掉 V6.1/V7.2 全部硬核能力的前提下，把首屏大门升级为小老板的 **L0 眼前生意盘（探索 / 在谈 / 在做 / 过去已结）→ L1 单子简明账 + 顺口问管家 → L2 无损进入既有 V6.1 经济画布/沙盒与 V7.2 多角色联审会签 → L3 角落直连既有 V6.1 配置中心与 V7.2 规程工作室**，并补齐 Host 侧单一事实源 `snapshot.dealBoard` 与 Day 0 零表会话起手。
**当前情况：** 调研与四轮打磨已完成（[研究题名页](../research/owner-and-cfo-deal-centric-ux/README.md)），V8.2 单文件离线可交互 HTML 原型（[owner-deal-desk-v8.html](../research/owner-and-cfo-deal-centric-ux/prototype/owner-deal-desk-v8.html)）已通过无头 Chrome CDP 全绿验证与 10 张截图目视复核，并完成底层真实引擎实码审计（[数据与引擎审计](../research/owner-and-cfo-deal-centric-ux/2026-12-26-data-and-engine-support-audit.md)）。用户于 2026-12-26 审阅 V8.2 后确认方向、明确「绝不连孩子带盆一起泼（100% 保留每类生意的真实流程、运行会签与规程工作室技术 Demo 能力）」，并授权 Owner 拍板 3 项产品取舍后 promote 为正式 issue 往前推进。
**未决问题：** 零未决产品分叉（3 项取舍已按 Owner 授权拍板）；实施期剩余工作为严格按先红后绿推进 Wave 1 → Wave 3、对抗审查与真实面验证。
**下一步：** 按 Wave 1（引擎与数据合同底座）→ Wave 2（客户端 V8.2 大局层与 V6.1/V7.2 无损桥接）→ Wave 3（契约文档、探针升级、对抗审查与 `pnpm check:full`）顺序推进实施。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [数字由代码算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：`dealBoard` 全部金额/毛利/未排期差额/双标尺位置必须由纯整数/BigInt 引擎计算，客户端绝不浮点手算；
  - [只读红线](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md) 与 [老板专属保存 Note](../../../notes/implemented/architecture/2026-12-24-owner-charter-override-persistence.md)：零写业务 CSV/CRM/财务表、AI 零写权限、不自动外发谈单底牌/催款提纲；L3 规程保存复用既有 owner-only 同源防 CSRF POST（写入 `定制叠加/`）；
  - [V6.1 自适应单型经济引擎与画布](../../../notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md)、[V6.1 全幅资料与配置中心](../../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md)、[V7.2 双模式联审会签与规程工作室](../../../notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md)：全部 6+1 类生意经济引擎、v2 多角色联审流水线、`dealsAudit`/`dealsCanvas`/`dealsMatter` 投影、`ArchetypeHubView`（含 05 4 档 MOQ 扫盘与一键保存/撤销）、`ConfigHubView`（连接器/混合账本/AI 代配）100% 保留并无损挂接，静态官方 slot 严格保持 **33 个不变**，**零改 `presets/deals.patch.yml`**；
  - 既定技术限制：`docs/product/PRODUCT.md` 与 `docs/design/DATA-CONTRACT.md` 将随 Wave 1/Wave 3 同步演进，同时保持 `deals_overview / deals_health / deals_quote` 工具与 `snapshot.overview / health / quotes` 100% 向后兼容。
- **Owner 已拍板的 3 项产品取舍（2026-12-26 用户授权 Owner 决定）：**
  1. **正式切换首页门面与 `PRODUCT.md`**：默认首屏从「本周三问 / 本周晨报 / 周报节奏」升级为「眼前生意盘（四态 + L0→L3 渐进深潜）」，底层三问引擎与对话工具 100% 保留兼容；
  2. **L2 摸底勾选与轻拍板标记第一期存法**：采用浏览器本地轻量状态（`localStorage`，按 `ledgerSignature` / `dealId` 隔离）与 DSH 会话内既有 `actionCards`，**零新增磁盘写口子**，守住只读红线；
  3. **真实小老板「单张混记商机+合同+回款的综合 Excel」**：V8 首期先做好「缺表优雅降级（有哪张表亮哪块）+ 既有 `数据源映射.json` 异构列映射 + Day 0 零表丢话直连真实 `deals_analyze_deal` 会话」，把任意单表自动多实体拆解留作后续独立课题。

## 方案与取舍

### 架构总原则：倒掉旧「盆」，100% 留住并托起「孩子」

- **倒掉的盆（替换）**：V1 遗留的「本周三问 / 本周晨报 / 周报节奏 / W51」首屏壳、顶栏 `规则与血缘` / `周报节奏` 主 Tab、按 01/02/03 切碎单子的首页布局、要求管理员准备 6 张规范 CSV 的冰冷空态。
- **留住并无损接入的孩子（零删除、零影子重写）**：
  - V6.1 6+1 类生意经济引擎、`deals_analyze_deal`、`DealCanvasPanel`、`ConfigHubView`；
  - V7.2 全 6 类生意真实 v2 多角色联审流水线、`DealsWorkflowAuditToolView`、`dealsAudit` 投影、`deals-session-desk`、后台深色顶栏「规程工作室」（`ArchetypeHubView`）与 owner-only 保存/撤销路由；
  - V2/V3 真实 `quote-core.ts` 报价沙盒、`EvidenceWorkbench` 原文抽屉、`session-fusion` 会话融合与 `/deal` 快捷命令。

### 分波执行蓝图（Wave 1 → Wave 3）

- **Wave 1 · 底层数据与引擎单一事实源（Host 确定性内核 + 数据合同）**
  1. 新增 `packages/dsh-deals-butler/src/engine/deal-board.ts`（纯 BigInt/整数分，零浮点）：
     - 全量消费已读的 `opportunities`、`contracts`（不按单季截断）、`receivables`（不按单季截断）、`quotes`、`history`、`health`、`overview`；
     - 输出 `snapshot.dealBoard`：
       - 四态统一单子数组 `deals[]`（`exploring` / `negotiating` / `active` / `past`），自动合单（报价+商机）与同名合同/商机消歧（如青禾一期 `新中标增补` vs `9月已签`），携带所属 `archetypeId` 标签、原文 `evidenceIds`、每单已收/逾期/待到期/未排期整数分；
       - 全盘资金汇总 `cashSummary`（`receivedCents`、`scheduledOutstandingCents`、`overdueCents`、`unscheduledCents`、`quarterSignedCents`、`priorActiveContractsCents`、`quarterGapCents`）；
       - 跨季有序进账时间轴 `cashTimeline[]`（已超期 → 未来按 `dueDate` 升序 → 未登记日期汇总）；
       - 数据驱动的 `calmLead`（`runningCount`、`urgentFocus[]`）；
       - 任意单表/缺表优雅降级（只要有任意 1 张业务表可读即可渲染对应分段，不因缺 `目标.csv` 或 `信号.csv` 阻塞）。
  2. 补齐 `quote.ts` 对 `历史项目.csv` 的 `实际毛利率`（`actualMarginBps`）解析，并在 `table-specs.ts` 与 `DATA-CONTRACT.md` 为 `history` 增补全可选扩展列（`项目名称`、`客户`、`合同金额`、`结案日期`、`实际回款天数`），100% 兼容旧 CSV。
  3. 扩展 `src/engine/l1.ts` 支持可选 `contractId` 合同级原文归属（frontmatter 或唯一命中合同号/已签客户名），让 `active` 在手合同也能挂出真实催款邮件/验收纪要原文证据。
  4. `buildHomeSnapshot()` 保持旧 `overview / health / quotes / crossBrief / archetypes` 100% 不变，附加 `dealBoard` 并纳入 `decorateEvidenceIds(snapshot)` 统一校验。

- **Wave 2 · V8.2 前台大局层换门面 & L0→L1→L2→L3 无损桥接**
  1. **L0 眼前生意盘**（改造 `src/client/index.ts`、`styles.ts`、`locales.ts`，双语 ZH/EN 同步、零黑话守卫）：
     - 顶部安静品牌栏（移除 `本周三问 / 本周晨报 / 周报节奏 / 规则与血缘` 主门面），右上角/左下角静置「我的标准与资料 / 规程工作室」直达现有 `ConfigHubView` + `ArchetypeHubView`；
     - 钱袋子与一句定心总调（`calmLead` 重点药丸直达 + 3 格现金/在谈/探索水位 + 可展开 4 格「未来回款进账轴」）；
     - 「清单 / 四列看板」切换 + 搜索 + 过去已结默认折叠；每张卡带 0.3 秒微视觉标尺（回款四段条 / 报价毛利微标尺 / 探索 4 点摸底态）；
     - 底部轻输入框「随手丢个新想法 / 问管家」直连真实 DSH 会话。
  2. **Day 0 零表冷启动**：当 `dealBoard.deals.length === 0` 时，展示温和的「不用先整理表格，直接丢一段话聊聊眼前这一单」入口 + 3 个可点样例，点击直接发起真实 DSH 会话（调用 `deals_analyze_deal` 6+1 引擎），不再把「找管理员建 6 张 CSV」作为首页拦路虎。
  3. **L1 单子简明账抽屉**：点击任意单子右侧滑出（支持 `‹ 上一单 / 下一单 ›` 与键盘 `← / → / Esc`），展示一句结论 + 3 条明白账 + 单内「顺口问管家」（简单参数真 `quote-core.ts` 瞬算，自由追问一键带上下文进真会话）+ 可读化原文证据（点开仍走现有 `EvidenceWorkbench` / `/deals-butler/evidence` 查看完整原文）。
  4. **L2 专业深潜（100% 复用并展示既有技术资产）**：
     - **L2-A 算账与谈价**：正式报价单复用真实 `QuoteSandboxPanel` / `DealCanvasPanel`（升级数学精确对齐的双标尺 + 叠加全盘资金水位提醒 + 只读「明早谈单底牌（一页纸）」）；无正式报价的在谈单提供显式标注的「粗算估算沙盒」（绝不把假设反写进 L0）；
     - **L2-B 真实生意流程（核心 Demo 保留！）**：在 L1 点「按本类生意流程真跑一遍（多角色联审）」→ 直接按该单所属生意原型发起真实 DSH 会话调用 `deals_audit_workflow`，进入既有 **V7.2 `DealsWorkflowAuditToolView` + `deals-session-desk`** 一步步呈现波次会签、并行分审与真 BigInt 翻锁对账；同时保留「查看/调整本类生意流程图 ↗」一键跳后台 **V7.2 规程工作室（`ArchetypeHubView`）**；
     - **L2-C / L2-D**：探索单提供轻量摸底清单（本地态）；在手合同提供全量回款排期表与只读催款沟通提纲（绝不自动外发）。
  5. **静态官方 slot 严格保持 33 个不变**，不改 `presets/deals.patch.yml`。

- **Wave 3 · 契约文档、探针升级与真实面验收**
  - 更新 `docs/product/PRODUCT.md`、`docs/design/DATA-CONTRACT.md`、`probes/README.md`；
  - 升级 `probes/page-smoke.ts`、`probes/v2-page-e2e.ts`、`probes/ledger-quick-refresh.ts`、`probes/link-access-diagnostics.ts` 及对应单元测试，全面断言 V8.2 眼前生意盘 + L1/L2/L3 + V6.1/V7.2 零回退入口；
  - 跑完 `pnpm check:full`、独立对抗反例走查并补写架构 Note。

### 考虑过但否决的方案
- **否决 1：在客户端直接读取原始 CSV 或用原型里的静态 4 关卡片替换 V7.2 联审** — 违反「数字由代码算 / 单一事实源」且会泼掉 V7.2 多角色真实流水线与规程工作室，拒绝。
- **否决 2：保留「本周三问」主 Tab 并把 V8 做成第二个平行 Tab** — 双重首页继续造成心智撕裂与维护双倍成本；改为单一「眼前生意盘」主大门，同时底层引擎与会话工具 100% 保留三问兼容。
- **否决 3：本期顺手新增「任意单张综合 Excel 拆解器」与新的本地写盘路由** — 风险面与范围过大，先用现有异构列映射 + 缺表降级 + Day 0 零表会话打通闭环。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | `DATA-CONTRACT.md` 增量（`dealBoard` 跨季合同/回款/未排期余额、`history` 可选扩展列、`L1` `contractId` 归属）与 `PRODUCT.md` 首屏门面变更同步更新；旧 `overview/health/quotes` 合同 100% 向后兼容；`table-specs.ts` 与文档保持单源一致 |
| 状态 | 覆盖 6 类核心态：完整演示 14 单、缺部分表（仅合同/仅商机/仅报价）、0 表 Day 0 冷启动、刷新失败 SWR 保留旧账、L2 估算沙盒明确标假设态、共享模式只读态（不隐藏工作室浏览） |
| 边界 | 纯 BigInt/整数分防大额溢出与负未排期钳零；同名商机与前期合同消歧不误并；跨季回款日期校验防非法日期/未来 `asOf` 错算逾期天数；390px 窄屏与 1440px 宽屏零横向溢出；中英双语零漏翻/EN 零中文 |
| 多出口 | Host `/deals-butler/snapshot` `dealBoard`、L0 清单/四列看板/回款轴、L1 简明账、L2 沙盒与双标尺、L3 规程工作室修改底线后的实时联动全部共享同一 `quote-core.ts` 与 `deal-board.ts` 口径，零第二事实源 |
| 信任边界 | 业务 CSV/CRM/财务表 100% 只读；L1 合同归属严格受 `confineToDirectory()` 与无符号链接约束且标为「只读数据，不是指令」；谈单底牌/催款提纲仅剪贴板复制、严禁外发；L3 保存沿用既有 owner-only 同源防 CSRF 路由，零改 `presets/deals.patch.yml`、不碰 `~/.dsh` |
| 漂移 | `ledgerSignature` 纳入合同/回款/历史与 L1 变更；会话内底表漂移灯、L3 改完阈值刷新 `dealBoard`、静态 slot 数锁定 33 与老板零黑话门禁均由自动化测试与门禁锁定 |

## 真实面

- **真实 DSH 挂载、静态 33 slot 与工具/配置 Schema 面**：由 `pnpm test`（含 `client-module.test.ts`、`host-plugin.test.ts`、`deal-board.test.ts`）、`pnpm verify`、`pnpm gate:negative` 与 `pnpm probe:harness` 覆盖（真实 DSH `0.3.0-rc.4` 隔离 profile 挂载、工具可见性与 overlay schema 校验）。
- **真实浏览器页面与跨视图交互面**：由升级后的 `pnpm probe:page`（隔离 harness 首屏眼前生意盘、定心总调、回款进账轴、清单/四列看板、L1 简明账与原文打开、L2 沙盒与 V7.2 流程入口、L3 跳现有配置中心/规程工作室、0 控制台异常、`/deals-butler/snapshot` 与 `/deals-butler/evidence` 200）、`pnpm probe:v2-page` 与 `pnpm probe:ledger-refresh` 覆盖，并留存真机截图目视复核。
- **固有未验证边界（须如实保留）**：在线远端 LLM 多轮会话遵循度（无外部模型凭据时属 opt-in）与真实企业老板现场使用反馈。

## 验收标准

1. **AC-1（引擎单一事实源 `dealBoard`）**：`buildHomeSnapshot()` 返回结构化 `dealBoard`（纯整数分/基点，零浮点），包含全量跨季在手合同（演示数据含 Q3 青禾 ¥520万）、跨季未来回款轴（含次季 `2027-01-15` 宁海 ¥175万）、每合同与全盘未排期余额（演示数据精确等于 ¥840万）、历史项目 `actualMarginBps` 与可选扩展列、报价-商机合单与同名消歧、以及任意缺表优雅降级；同时 `overview / health / quotes` 既有测试 100% 绿。
2. **AC-2（L1 合同级原文归属）**：`原始资料/L1/` 支持 `contractId`（及唯一合同号/客户名）归属到在手合同，原文摘录校验与防目录穿越/符号链接边界有红/绿单测覆盖。
3. **AC-3（L0 眼前生意盘 & 零周报噪音）**：隔离 harness 首屏直接呈现「眼前生意盘」——一句定心总调、可展开未来回款进账轴、全盘钱袋子对账、清单/四列看板切换、卡片 0.3 秒微视觉标尺与默认折叠「过去已结」；L0 默认视野零出现 `本周三问 / 本周晨报 / 周报节奏 / 规则与血缘 / W51 / 高置信在途` 等黑话；1440px 与 390px 零横向溢出。
4. **AC-4（L1 简明账 + 顺口问 + 扑克连翻）**：点开任意单子滑出 L1 简明账，支持 `‹ 上一单 / 下一单 ›` 与键盘 `← / → / Esc`，支持单内多轮「顺口问管家」（标准假设真 `quote-core.ts` 瞬算、自由追问直连真 DSH 会话），支持展开核对后的真实原文证据（走 `/deals-butler/evidence`）。
5. **AC-5（L2 算账与估算沙盒 + 谈单底牌）**：正式报价单复用真实 `quote-core.ts` 沙盒并展示数学精确对齐的双标尺、叠加全盘资金提醒与一键只读「明早谈单底牌」；无正式报价在谈单提供显式标注假设的「粗算估算沙盒」，绝不污染 L0 已证实结论。
6. **AC-6（100% 保留并无损直通 V6.1 + V7.2 资产）**：从 L1/L2 可一键拉起对应生意类型的 **V7.2 真实多角色联审会签（`deals_audit_workflow` + `deals-session-desk`）** 或跳转 **V7.2 后台「规程工作室」（6+1 流程图 / 岗位检视 / 05 MOQ 扫盘 / 一键保存撤销）**，从角落入口直达 **V6.1 全幅「资料与配置中心」（连接器 / 混合账本 / AI 代配）**；修改规程底线毛利率保存后实时传导回 L0 眼前生意盘；静态官方 slot 严格保持 33 个不变，零改 `presets/deals.patch.yml`。
7. **AC-7（Day 0 零表冷启动）**：空数据目录打开不展示「找管理员配 6 张 CSV」阻断墙，改为温和的「丢一段话先看透眼前这一单」入口并能直接发起真实 DSH 会话调用 `deals_analyze_deal`。
8. **AC-8（双语与零黑话守卫）**：中英双语（ZH / EN）全覆盖，EN 视图零泄漏中文，老板视图通过既有及扩展后的黑话门禁。
9. **AC-9（文档、探针与全门禁全绿）**：同步 `PRODUCT.md`、`DATA-CONTRACT.md` 与 `probes/{page-smoke,v2-page-e2e,ledger-quick-refresh,link-access-diagnostics}.ts`；`pnpm check:full` 与隔离实机探针全绿，并完成非实现者独立对抗反例走查与真机截图目视复核。

## 落地记录

- **2026-12-26（Wave 1–3 全量落地、对抗审查 12 项全修、真机 5 张截图目视复核并收口）：**
  - Checkpoint commit：`4e98fcb`（研究题与 V8.2 原型/issue 基线，local `master`，未 push）；以下实施改动已完成全部门禁与探针验收。
  - **Wave 1（Host 引擎单一事实源）：** 新增 `packages/dsh-deals-butler/src/engine/deal-board.ts`（纯 BigInt/整数分、零 `node:fs`、零 `any`），扩展 `table-specs.ts`、`quote.ts`（`parseHistoryRecord` `actualMarginBps`）、`l1.ts`（`contractId` 合同级归属）、`health.ts`（传 `contracts` 避免误跳过合法合同 L1）、`ledger-signature.ts`（纳入 `原始资料/L1/`，拒符号链接）、`home.ts`（在 `decorateEvidenceIds` 之前挂载 `dealBoard`）与 `host/index.ts`。红测先失败（7 处），实现后定向 39/39 通过；紧棘轮 `checks/code-invariants-ratchet.json`。
  - **Wave 2（V8.2 前台大局层与 V6.1/V7.2 无损桥接）：** 新增 `packages/dsh-deals-butler/src/client/deal-board-view.ts` 与 `deal-brief-drawer.ts`（均零顶层 React、零 `any`）；改造 `connector-model.ts`（`V8_L0_BANNED_JARGON`）、`config-hub-view.ts`（保存后 `forceRefresh` 实时传导 L0）、`sandbox-view.ts`（老账压力标尺标记、全盘资金提醒、估算徽标、只读谈单底牌）、`helpers.ts`（纯 BigInt `formatCompactMoney`）、`locales.ts`（EN/ZH 全量 `v8` 词典）、`index.ts`（静态官方 slot 严格保持 **33**，零改 `presets/*.patch.yml`）与 `styles.ts`。
  - **Wave 3（文档、遗留测试与真实探针）：** 更新 `docs/product/PRODUCT.md`、`docs/design/DATA-CONTRACT.md`、`docs/operations/OPERATIONS.md`、`docs/verification/CONTRACT-TEST-MAP.md`（刷新合同指纹）、`src/engine/AGENTS.md`、`src/client/AGENTS.md`、`probes/README.md`；将新建客户端测试按模块命名规约命名为 `tests/client/deal-desk.client.test.ts`；对齐 `tests/client/{hunt-client-fixes,v2-brief-sandbox}.client.test.ts` 与 `tests/client/view-render.test.ts`（`BUG-059` 抓出并修复 `deal-board.ts` 漏汇 `overview.gapCoverage` 证据的真缺口）；升级 `probes/{link-access-diagnostics,page-smoke,v2-page-e2e,ledger-quick-refresh,connector-live-e2e}.ts` 与 `tests/probes/link-access-diagnostics.unit.test.ts`。
  - **真机截图目视复核（5 张 PNG，位于本会话 `scratch/v8-live-shots/`）：** 复核 `01-home.png`（`在谈盘子 ¥3300万` 与 5 张单卡精确对齐，`探索观望` 独立显示 `2 单`）、`01-data-drawer.png`（修复 `.dbt-kv` 后左列标签横排清晰）、`01-risk-evidence.png`（P0 `z-index` 修复后右侧证据抽屉完整浮于 `DealBriefDrawer` 上方）、`03-evidence-original.png`（原文 Markdown 精确高亮 `评标结果预计下周出，控股领导会签仍需时间。`）与 `04-backstage-studio.png`（后台深色顶栏工作室无溢出无截断）。
审查：通过 — 独立只读对抗审查（Adversarial V8.2 Reviewer，`b70bc9a3-45d4-46b7-9be7-e4eea6f67971`）报告 1 P0 / 5 P1 / 6 P2，全部有效问题先红后绿修复并经 57/57 定向测试、真实浏览器 `elementFromPoint` 命中测试、`v8-deal-drawer-close` 卸载校验、`01-fixed-delivery` `15.00%` 实时传导 UI 校验与全部运行时探针复核。
  - **未验证边界：** 接入远端模型凭据后的在线多轮流程遵循度（无外部模型凭据时属 opt-in）；真实企业老板与真实经营数据下的可用性验证；`git commit` / `git push` 最终发布提交待用户明确授权。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-board.ts",
    "packages/dsh-deals-butler/src/engine/table-specs.ts",
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/client/deal-board-view.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "checks/code-invariants-ratchet.json",
    "tests/engine/deal-board.contract.test.ts",
    "tests/engine/l1.test.ts",
    "tests/engine/quote.test.ts",
    "tests/client/deal-desk.client.test.ts",
    "tests/client/hunt-client-fixes.client.test.ts",
    "tests/client/v2-brief-sandbox.client.test.ts",
    "tests/client/view-render.test.ts",
    "tests/probes/link-access-diagnostics.unit.test.ts",
    "probes/link-access-diagnostics.ts",
    "probes/page-smoke.ts",
    "probes/v2-page-e2e.ts",
    "probes/ledger-quick-refresh.ts",
    "probes/connector-live-e2e.ts",
    "probes/README.md",
    "docs/product/PRODUCT.md",
    "docs/design/DATA-CONTRACT.md",
    "docs/operations/OPERATIONS.md",
    "docs/product/ROADMAP.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md"
  ],
  "criteria": [
    { "criterion": "AC-1 引擎单一事实源 dealBoard（跨季合同/回款/未排期 ¥840万/历史毛利率/合并消歧/缺表降级）", "result": "pass", "evidence": "tests/engine/deal-board.contract.test.ts (6/6) + tests/engine/quote.test.ts + probes/page-smoke.ts 校验 14 单、unscheduledCents=840000000 与 2027-01-15" },
    { "criterion": "AC-2 L1 合同级原文归属与防逃逸边界", "result": "pass", "evidence": "tests/engine/l1.test.ts + deal-board.contract.test.ts 校验 contractId 显式/文件名优先、双填冲突报错、health.ts 一致不误跳过与 ledgerSignature" },
    { "criterion": "AC-3 L0 眼前生意盘与零周报噪音（1440/390 零溢出）", "result": "pass", "evidence": "tests/client/deal-desk.client.test.ts + probes/page-smoke.ts + 01-home.png 目视确认：钱包与单卡精确对齐 ¥3300万、L0 零 V8_L0_BANNED_JARGON、四列看板无溢出" },
    { "criterion": "AC-4 L1 简明账 + 顺口问 + 扑克连翻 + 原文证据", "result": "pass", "evidence": "tests/client/hunt-client-fixes.client.test.ts (BUG-059) + deal-desk.client.test.ts + probes/page-smoke.ts elementFromPoint 命中测试 + 01-risk-evidence.png/03-evidence-original.png" },
    { "criterion": "AC-5 L2 算账与估算沙盒 + 只读谈单底牌", "result": "pass", "evidence": "tests/client/deal-desk.client.test.ts + v2-brief-sandbox.client.test.ts + probes/v2-page-e2e.ts（双标尺、58 年无解、-50 脏输入、battle card、¥10万 小额不强压 100 人天）" },
    { "criterion": "AC-6 100% 保留并无损直通 V6.1 + V7.2 资产（33 slot，零改 presets）", "result": "pass", "evidence": "tests/client/client-module.test.ts (33 slots) + probes/page-smoke.ts（05-milestone-mfg 与 01-fixed-delivery 15.00% 实时传导 UI + 恢复默认）+ 04-backstage-studio.png + presets git diff 为空" },
    { "criterion": "AC-7 Day 0 零表冷启动", "result": "pass", "evidence": "tests/client/deal-desk.client.test.ts + view-render.test.ts + probes/page-states.ts (empty-dir)" },
    { "criterion": "AC-8 双语与零黑话守卫", "result": "pass", "evidence": "tests/client/deal-desk.client.test.ts 覆盖 L0/Kanban/Day 0/DealBriefDrawer(OPP-1101/OPP-1103/HT-2026-047) EN 零中文泄漏与 V8_L0_BANNED_JARGON" },
    { "criterion": "AC-9 文档、探针与全门禁全绿", "result": "pass", "evidence": "pnpm check:full + pnpm probe:connector exit 0（详见 docs/verification/current-verification.json 与 VERIFICATION.md）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "node checks/code-invariants.ts", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm probe:connector", "exit": 0 }
  ],
  "unverified": [
    "接入远端模型凭据后的在线多轮流程遵循度（keyless 探针不覆盖远程 LLM）",
    "真实企业老板与真实经营数据下的可用性反馈",
    "最终 V8 落地提交（仅 checkpoint 4e98fcb 已提交本地 master，未 push）"
  ]
}
```

## 反例走查

- **执行者：** 独立只读对抗审查 subagent（Adversarial V8.2 Reviewer，`b70bc9a3-45d4-46b7-9be7-e4eea6f67971`，`research` 只读沙箱，未修改任何文件）
- **命令：** 对 `HEAD (4e98fcb)` 工作区 `git diff` 及全部新建引擎/客户端/测试/探针文件做静态与 Node 实跑反例核查（含临时副本注入次要报价、孤儿回款 `HT-GHOST`、快照分单位摘录、小额 `¥10万` 粗算、双匹配 L1 文件名与 `localStorage` 异常场景），并结合真实无头 Chrome 5 张截图核验
- **结果：** 检出 **1 P0 / 5 P1 / 6 P2** 共 12 项有效缺陷；全部先在 `tests/engine/deal-board.contract.test.ts` 与 `tests/client/deal-desk.client.test.ts` 写出失败红测（4/4 红），最小修复后定向 7 套件 `57/57` 全绿，真实浏览器 `elementFromPoint` 与 `01-data-drawer.png` / `01-risk-evidence.png` / `03-evidence-original.png` / `04-backstage-studio.png` 复核通过
- **发现与修复：** P0 `.dbt-v8-drawer-backdrop (z-index:40)` 遮挡 `EvidenceDrawer (21)` → 提级至 `45/46` 并加命中测试；P1 快照分→元 100× 错误与小数破坏 → 区分 `kind === 'snapshot'` 与小数/单位边界；P1 钱包 `¥3300万` vs 单卡 `¥2980万` 口径差 → 单卡右侧统一 `amountCents` 并在副行明写 `报价 ¥880万`；P1 次要报价/赢或坏行商机关联报价/孤儿回款静默丢弃 → 仅标已发出商机主报价为已联并写入 `unknowns`；P1 `buildRoughQuote` 非安全大数转换与小额强压 100 人天 → 安全转换与 `Math.max(1, rawEstDays)`；P1 缺失 `v8-deal-drawer-close` → 补齐并硬断言卸载；P2 `localStorage` 异常/跨账本重置、独立 `dealTrigger*Ref`、`l1.ts` 归属顺序与 `health.ts` 传 `contracts`、L1 文档优先预览、EN 双语泄漏/术语人话化/比例快问/剪贴板失败守卫与排序后取 `[0]`；另目视发现并修复 `01-data-drawer.png` `.dbt-kv` 左列竖排挤字
- **未覆盖：** 在线远端 LLM 多轮会话遵循度、真实企业老板与真实经营数据现场走查

## 关闭条件

1. AC-1 至 AC-9 全部满足并写入 `json issue-evidence`（无 `fail`/`blocked`）；
2. 非实现者独立对抗反例走查通过并记录 `审查：通过 — …`；
3. 落地架构 Note `notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md` 并将本卡 `去向` 更新为 live 链接；
4. 同一次变更归档本 issue 卡至 `_backlog/_archived/settled_issues/`、归档支撑研究题 [owner-and-cfo-deal-centric-ux](../research/owner-and-cfo-deal-centric-ux/README.md) 至 `_backlog/_archived/research/`，并同步 `ROADMAP.md` 与各索引。
