---
topic: boss-first-minute
intent: 独立审计前作 boss-first-minute 研究与原型，给出中国中小 To B 企业真实数据接入架构、DSH 0.3.0-rc.4 原生定制化 Harness V2 蓝图、红蓝对抗实录与实证验收边界
---

# 独立审计与 V2 蓝图：把「老板的第一分钟」做成 DSH 原生定制化 Harness

> 2026-12-19｜**新交互原型入口**：[prototype-v2/boss-harness-v2.html](prototype-v2/boss-harness-v2.html)（说明与复验命令见 [prototype-v2/README.md](prototype-v2/README.md)）。
>
> 前作早期研究稿（2026-12-18）及已审计的 Q-014B 原型（`prototype/`、设计说明、验收记录与复核任务单）已于 2026-12-19 清理，以降低活跃研究目录噪点；审计实证摘要保留在本文件第一节，原始文件可在 Git 历史中回查，关键一手外部来源已精炼附于文末。本文不代表正式 DSH 插件已落地，未改动 `packages/`、`presets/*.patch.yml`、`docs/`、`checks/`、`tests/` 或任何 DSH profile。

## 按执行卡快速导航（00–04 速查）

新会话 Agent 接手任一 V2 issue 卡时，无需通读全文；先按本表直达对应蓝图章节、原型参考文件与视觉目标截图：

| 序号 / 卡片 | 必读蓝图章节 | 原型参考文件 | 目标截图 |
|---|---|---|---|
| [00 V2 总计划](../../settled_issues/2026-12-19-00-v2-boss-harness-plan.md) | [§三 原生蓝图](#三dsh-030-rc4-原生定制化-harness-v2-蓝图) · [§3.2 工程拍板](#32-迁入-packagesdsh-deals-butler-的-4-个关键工程架构拍板) · [§3.3 扩展口子](#33-面向下游定制的-4-个标准扩展口子customization-seams) | [prototype-v2/README.md](prototype-v2/README.md) · [boss-harness-v2.html](prototype-v2/boss-harness-v2.html) | 按 `01–04` 子集查看 |
| [01 报价内核单源](../../settled_issues/2026-12-19-01-v2-quote-core-shared-engine.md) | [§1.3 算术 Bug](#13-前作代码中实证存在的-4-个算术逻辑-bug已查源码行号) · [§3.2 #1](#32-迁入-packagesdsh-deals-butler-的-4-个关键工程架构拍板) · [§四 第二轮/第四轮](#第四轮深度自审捕获与修复实录逐行审查发现-11-项问题全部闭环) | [quote-engine.ts](prototype-v2/quote-engine.ts) · [build.ts](prototype-v2/build.ts) · [diff-engine.ts](prototype-v2/check/diff-engine.ts) | 无 UI |
| [02 晨报与沙盒面板](../../settled_issues/2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) | [§1.2 方向失误](#12-六大方向性失误为什么前作不能作为-v2-产品方向) · [§三 原生蓝图](#三dsh-030-rc4-原生定制化-harness-v2-蓝图) · [§四 第三轮](#第三轮视觉红蓝终审捕获与修复实录逐张目视-8-张真实截图) · [§四 第四轮](#第四轮深度自审捕获与修复实录逐行审查发现-11-项问题全部闭环) | [cross-links.ts](prototype-v2/cross-links.ts) · [styles.ts](prototype-v2/styles.ts) · [app.ts](prototype-v2/app.ts) · [extract-snapshot.ts](prototype-v2/extract-snapshot.ts) · [red-team-e2e.ts](prototype-v2/check/red-team-e2e.ts) | [brief-light](prototype-v2/screenshots/v2-brief-light.png) · [brief-dark](prototype-v2/screenshots/v2-brief-dark.png) · [evidence-drawer](prototype-v2/screenshots/v2-evidence-drawer.png) · [quote-ruler](prototype-v2/screenshots/v2-quote-ruler.png) · [quote-sandbox](prototype-v2/screenshots/v2-quote-sandbox.png) · [quote-unsolvable](prototype-v2/screenshots/v2-quote-unsolvable.png) · [empty-coldstart](prototype-v2/screenshots/v2-empty-coldstart.png) · [brief-mobile](prototype-v2/screenshots/v2-brief-mobile.png) |
| [03 会话桥与证据工作台](../../settled_issues/2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md) | [§三 原生蓝图](#三dsh-030-rc4-原生定制化-harness-v2-蓝图) · [§3.2 #2–#3](#32-迁入-packagesdsh-deals-butler-的-4-个关键工程架构拍板) · [§四 第四轮](#第四轮深度自审捕获与修复实录逐行审查发现-11-项问题全部闭环) | [cross-links.ts](prototype-v2/cross-links.ts) · [app.ts](prototype-v2/app.ts) · [red-team-e2e.ts](prototype-v2/check/red-team-e2e.ts) | [draft-guard](prototype-v2/screenshots/v2-session-draft-guard.png) · [toolcard](prototype-v2/screenshots/v2-session-toolcard.png) · [rhythm](prototype-v2/screenshots/v2-rhythm.png) |
| [04 只读守卫与定制口子](../../settled_issues/2026-12-19-04-v2-readonly-guard-and-customization-ports.md) | [§二 接入架构](#二中国中小-to-b-企业真实数据现实与四层只读接入架构) · [§3.3 扩展口子](#33-面向下游定制的-4-个标准扩展口子customization-seams) · [§四 第六轮](#第六轮反复推敲与真实-dsh-030-rc4-cli-核验加固) · [§附 一手来源](#附关键一手外部参考来源精炼自早期研究稿) | [extensibility.ts](prototype-v2/extensibility.ts) · [diff-engine.ts](prototype-v2/check/diff-engine.ts) · [red-team-e2e.ts](prototype-v2/check/red-team-e2e.ts) | [imperfect-brief](prototype-v2/screenshots/v2-imperfect-brief.png) · [imperfect-sources](prototype-v2/screenshots/v2-imperfect-sources.png) · [connectors-studio](prototype-v2/screenshots/v2-connectors-studio.png) · [rules-export](prototype-v2/screenshots/v2-rules-export.png) · [freeform-sim](prototype-v2/screenshots/v2-session-freeform-sim.png) |

---

## 一、独立审计结论：前作到底哪里对、哪里彻底走偏

### 1.1 前作做对了的 3 条有效资产（保留）

1. **只读与边界诚实**：不要求老板录新表，不冒充真实 AI/MCP/审批，把「来源撤权 / 未保存草稿 / 待核支出」分开建模，绝不静默拿草稿替已保存版本背书。
2. **整数分/基点与零依赖单文件验证**：用 `BigInt` 算钱、`node:test` + TypeScript strict + 真实 Chrome CDP 键鼠验证，工程纪律高于纯静态稿。
3. **中国场景的一手接口意识**：已开始关注国办发〔2024〕21号、畅捷通好业财/好会计公开 API 与 MCP 广场、光格科技项目台账与会计应收口径差异。

### 1.2 六大方向性失误（为什么前作不能作为 V2 产品方向）

| # | 失误 | 前作证据 | 对老板真实体验的伤害 | V2 颠覆性重构 |
|---|---|---|---|---|
| 1 | **脱离真实仓库与真实引擎，另编孤立故事** | `prototype/scenario.ts` 另造「东港储能站 Q-014B / 92 人天」，完全绕开仓库 `deals-workspace/生意管家` 的 `BJ-2026-1201`、`OPP-1102`、`HT-2026-047` 与真实 `buildHomeSnapshot` | 无法验证跨 M1/M2/M5 的真实联动，也无法证明界面能直接消费现行 Host 快照与 `readOriginalEvidence` | **零手抄假数字**：`prototype-v2/extract-snapshot.ts` 直接调用仓库真实引擎提取全部指标与 **56 份已核对原件** |
| 2 | **把「单笔报价工作坊」误当成「老板的第一分钟」** | `prototype/view.ts` 四页仅围绕一笔虚构配电改造与 ¥25,000 运费，完全丢掉老板真正的三问秩序（**钱够不够 → 哪单要出事 → 这笔报价能不能接**） | 老板打开第一眼不知道本季差 850 万、也不知道头号缺口候选岚山港已亮 4 项红灯、宁海化工已逾期 75 万 | 首屏规则触发「今天先拍板这 3 件事」，跨模块把 **M5 跌破底线 × M2 Pipeline 虚高 × M5 历史人天偏差** 自动串连 |
| 3 | **做成独立象牙绿小应用，背离 DSH 原生 Harness 定制化** | `prototype/interface.ts` 自造深青绿四页导航外壳，没有 `uiWorkspace.startSession` 上下文桥、`tool.call.toolview` 业务账本卡、`sidebarRight` 原文工作台或浅/深双主题 | 用户原本的痛点就是「打开不像替我工作的定制 Harness」，前作反而把 DSH 抛弃在外面，无法落地到 `packages/dsh-deals-butler` | 100% 映射 DSH 0.3.0-rc.4 原生扩展位与 `--dsw-alias-*` 浅/深双主题（左栏仅留晨报/问管家/数据/节奏，零开发者杂音） |
| 4 | **把「审计神经症」铺满每一屏，挤掉老板决策信噪比** | `prototype/view.ts:10`、`:51`、`:57`、`:63` 与截图 `v2-brief-desktop.png` 满屏重复「虚构」「非合同」「不代表」「不会当作零」「不是审批」 | 老板一分钟内被十几句免责声明轰炸，真正该拍板的数字、期限、人和红线反而失焦 | 演示标识收拢为顶栏一枚轻量胶囊 `演示账本`，页脚留一行克制红线；每条业务结论只说事实、动作、出处与 1 句反证盲区 |
| 5 | **把 `基点 / 100` 和死板「编辑→重算→保存→核准」流程塞给老板** | `prototype/view.ts:64` 要求老板输入 `2000` 并标注 `基点 / 100`，`view.ts:58` 把含税价误写成「本次原稿税后报价 / 含税价」 | 违反中小公司老板使用直觉；「拆开算」像财务做账软件而不是实时谈判推演工具 | 全部采用自然单位（万元、天、年、`%`）+ 快捷筹码按钮；**防自欺历史 1,600 人天压力护栏**直接拦住盲目乐观报价 |
| 6 | **视觉布局存在明显工程硬伤** | 截图 `v2-figures-draft.png` 中 sticky 顶栏遮挡滚动后的标题；`view.ts:60` 的 `.cards` 定义 3 列网格却只放 2 张卡片，右侧留下整列空洞 | 第一眼破坏专业感与信任度 | 精确 56px 不透明 sticky 顶栏（正常文档流留白，E2E 几何断言 `topbarBottom <= heroTop`）；3 列警报卡与网格满排零空洞 |

### 1.3 前作代码中实证存在的 4 个算术/逻辑 Bug（已查源码行号）

1. **负毛利舍入方向错误**（`prototype/core.ts:9`）：
   `const round=(n:bigint,d:bigint)=>{const q=n/d,r=n%d;return q+(r*2n>=d?1n:0n);};`
   对负分子未取符号，导致 `r` 为负数时 `r*2n>=d` 恒假且方向与 `engine/money.ts` 的 `roundedDiv`（half-away-from-zero）不一致。
2. **小额负金额丢失负号**（`prototype/core.ts:11`）：
   `n = -5n` 时 `n / 100n` 得 `0n`，格式化输出 `¥0.05` 而非 `-¥0.05`。
3. **写死二分上界、缺分母 ≤ 0 无解判别**（`prototype/core.ts:22`）：
   `hi = p + 102400000n` 写死上界（只比当前价多 102.4 万元）。当人天/成本暴增或质保费率较高使真实底线超出该上界，或分母 `<= 0` 无有限解时，二分法直接停在假上界返回错误「底线价」。
4. **前后端校验范围自相矛盾 + 撤源时显示假 `¥0.00` + 死代码**：
   - `prototype/core.ts:16` 拒绝 `fd > 365n`，但 `prototype/view.ts:65` 输入框允许 `max: 100000`；
   - `prototype/view.ts:58` 在 `r === null`（撤回报价）时仍渲染 `12.00% · ¥0.00`；
   - `prototype/core.ts:35` `canEdit` 写成 `draft[k] !== saved[k]`（与实际编辑判断相反，属于未使用死代码）。

---

## 二、中国中小 To B 企业真实数据现实与四层只读接入架构

基于本轮一手官方文档核验（飞书/钉钉开放平台与 MCP、企业微信会话存档、腾讯/阿里企业邮、畅捷通/金蝶开放平台），面向中国中小方案/投标公司的真实接入必须正视以下硬约束：

| 数据源 | 真实可用路径 | 关键权限 / 成本 / 工程硬坑 | V0.1 / V2 边界决策 |
|---|---|---|---|
| **本地表格与文档（L0）** | CSV、受限同名 `.xlsx`、Markdown/TXT | 合并单元格、隐藏表/行、公式无缓存、1904 日期、多表合一本工作簿必须显式跳过 | **已支持**；缺表或跳过绝不当作 `0` |
| **腾讯 / 阿里企业邮（L1）** | 标准 IMAP `EXAMINE` 只读 + 授权码；阿里邮箱另有 OpenAPI（Cursor 分页） | 管理员与个人网页端**双重开启**；腾讯企业邮默认可能**只同步最近 30 天**，需网页端改为全部；高频拉取会触发流控 | **V2 规划只读接入**；强制使用 `EXAMINE` 不改已读状态，显式展示同步滞后天数 |
| **飞书官方 MCP（L1）** | `@larksuiteoapi/lark-mcp` 自建应用 + OAuth | 支持消息/云文档/多维表格，但需在飞书后台**严格按只读 Scope 裁剪**，不授予发信与编辑权限 | **V2 规划只读接入**；包装在稳定只读工具层后，不裸露写工具 |
| **钉钉官方 MCP（L1）** | 钉钉开放平台 / `dingtalk-mcp`（`ACTIVE_PROFILES` 模块化） | 审批、文档读权限（`Document.WorkspaceDocument.Read`）、AI 表格读权限（`Notable.Base.Read.All`）需管理员开通；隔离机器人发消息 Profile | **V2 规划只读接入**；仅启用只读 Profile，屏蔽群发/DING 写工具 |
| **企业微信会话存档（L1）** | 官方加密存档 SDK/API | **硬门槛**：已认证企业 + 服务版约 900 元/账号/年（企业版约 1800 元/账号/年）+ 需自研或采购 SCRM + **员工与外部客户双向知情同意** | **不作为中小客户默认前提**；优先走导出纪要与审批附件 |
| **用友畅捷通好业财 / 好会计 & 金蝶云星辰（L2）** | 官方 OpenAPI / 受控 MCP 只读子集 | 好业财自建应用消息订阅要求公网回调与管理员证书，不能让老板自己搭；**好会计应收统计表是会计科目余额（含预收/核销），绝不等于合同回款现金流**；好业财 MCP 含通用操作入口须禁用写工具 | **V2 待实测**；由 IT/适配器侧配置只读视图，界面**强制并列展示会计应收 vs 合同回款差异，绝不混算** |

### 三阶段零录入渐进路线

1. **阶段 0（当前可用 · 1 天跑通）**：L0 本地导出（CSV / 受限 `.xlsx`）+ `原始资料/L1/` 导出文档 + 周快照，先证明三问能抓出真问题（如江北机场 `8.86%` 破底线、岚山港 4 红灯、宁海化工逾期 `¥750,000`）。
2. **阶段 1（V2 优先 · 补齐沟通滞后）**：接 1 条企业邮 IMAP `EXAMINE` 或飞书/钉钉只读文档/审批导出适配器，在晨报顶栏持续亮出同步滞后天数（如 `prototype-v2` 中的「滞后与冲突」视角）。
3. **阶段 2（V2 按户实测 · 业财对账）**：针对已使用好业财/金蝶云星辰的试点客户，接最小只读合同与应收查询接口，并启用「业财口径差异卡片」把会计余额与业务回款节点分开核对。

---

## 三、DSH 0.3.0-rc.4 原生定制化 Harness V2 蓝图

未来将本原型迁回 `packages/dsh-deals-butler` 时，**全部走 DSH 官方扩展边界**，不另起 iframe 或第二套 Web 壳：

| 体验模块 | DSH 0.3.0-rc.4 原生机制 | 关键设计要点 |
|---|---|---|
| **定制化启动壳与双主题** | `main` 面板（key `deals`）+ `sidebar.panellist` + `sidebar.brand.*` + `--dsw-alias-*` | 默认浅色、支持一键切深色（对比度 ≥ 4.5:1）；真实 DSH Web 左侧栏由 `@deepseek-ai/dsh-client-ui-sidebar` 托管（`tools/harness.patch.yml` 已禁用 `ui-plugin-manager`/`ui-schedule`/`entry-customization`），`deals` `main` 面板**不得**再自绘重复 `<aside class="sidebar">`，内部子视图在 `main` 内组织、「问管家」跳入真实 Conversation |
| **首屏第一分钟晨报** | `main` 面板消费 owner-only `/deals-butler/snapshot` | 顶部经营眉线 + 3 列规则触发「今天先拍板这 3 件事」+ 三问顺序（01 钱够不够 → 02 哪单要出事 → 03 这笔报价能不能接） |
| **防自欺报价谈判沙盒** | 前端纯 `BigInt` 沙盒复算（与 `engine/quote.ts` 算术同构） | 仅 4 个进公式筹码 + 独立分组的首付比例红线；明确隔离「沙盒试算中 · 原报价未改动」；低于历史中位数 15% 时强制弹出 **1,600 人天压力护栏** |
| **带上下文直达会话** | `ctx.uiWorkspace.startSession(workspaceId?, { agentPreset: 'deals', prompt, whenDraftExists })` | 保留老板未发送草稿（弹出替换 / 追加 / 保留三选一）；带入沙盒参数生成谈判要点，绝不静默覆盖 |
| **原生业务工具账本卡** | `output.presentationMeta(args, value)` → 持久化 `result.meta` + `tool.call.toolview`（key `deals_quote` / `deals_health` / `deals_overview`） | `output.render` 保持纯模型可见文本；`presentationMeta` 仅投影有界 `{ schemaVersion: 1, ... }` + `evidenceId` 进 `result.meta`，由 `tool.call.toolview` 通过 `ToolCallOwnerProps`（`phase: 'preparing' | 'start' | 'result'`、`block.meta`）渲染紧凑账本卡与可点击证据芯片 |
| **同屏原文工作台** | 根 `main` 面板：自绘停靠工作台；会话内：`ctx.sidebarRightTabs.register({ id, kind, title, ... })` + `ctx.slots.inject('sidebar.right.pane.tab', ...)` + `ctx.sidebarRight.openContent` / `openTab` + `/deals-butler/evidence` | 无 on-screen Session 时 `ctx.sidebarRight` 会抛 `no session surface is mounted`，因此根 `main` 面板保留面板内停靠原文工作台（桌面 430px / 窄屏抽屉 / 手机全屏）；会话内通过自定义 tab 类型调 `/deals-butler/evidence` 展示 `<mark>` 高亮、SHA-256 与同对象多证据切换；`Escape` 关闭并精确恢复焦点 |
| **主动周节奏** | `tool-schedule` + `deals-weekly` skill | 仅展示周一/三 08:30、周五 16:30 预览；仅在老板明确确认后创建，明示「仅本机 Host 在线时触发」 |

### 3.2 迁入 `packages/dsh-deals-butler` 的 4 个关键工程架构拍板

1. **共享零依赖 `src/engine/quote-core.ts`（而非新增 `/deals-butler/simulate` 往返接口）**：
   - **拍板**：把纯 `BigInt` 舍入、成本拆解、解析分母判别与指数倍增二分抽成零 Node 依赖的 `src/engine/quote-core.ts`，同时被 Host 引擎（`quote.ts`）与 Client 沙盒直接引用（`pnpm build` / `pnpm build:dist` 将其内联打包进 `window.__ModuleLoader__` 单脚本 `lib/client/index.js`）；仅把规则阈值与快照参数由 Host `/deals-butler/snapshot` 一次性下发。`quote.ts` 保留安全整数 `number | null` 向后兼容导出与既有 CSV 表解析上限（`personDays >= 0`、`warrantyYears: 0..100`、`fundingDays: 0..36_500`），与交互沙盒的 `SANDBOX_INPUT_BOUNDS` 严格分离。
   - **理由**：零网络往返保证键入即算，从结构上消灭「前端影子算法」与双实现漂移；仅当将来引入服务端审计留痕或跨报价动态读盘时，再考虑补 `/deals-butler/simulate`。
2. **`uiWorkspace.startSession` + `DEALS_DATA_DIR` 一致性守卫**：
   - **拍板**：从晨报/沙盒跳入 `deals` 会话时，必须显式绑定并校验当前面板读到的 `workspaceId` / `dataDir` 与目标会话一致；若工作区或配置目录不一致，先阻断跳转并给出提示，绝不允许「首页看 A 账本、会话答 B 账本」。同时复用官方 `whenDraftExists` 草稿保护，保持非破坏性「替换 / 追加 / 保留」。
3. **`output.presentationMeta` → `result.meta` + `tool.call.toolview` 结构化契约（不依赖 `execute()` 返回值或 Host `presentResult`）**：
   - **拍板**：DSH 0.3.0-rc.4 Web Client 不消费 Host 侧 `presentCall`/`presentResult`，也不会把 `execute()` 的规范返回值转发到浏览器；只有 **`output.presentationMeta(args, value)`** 派生的有界 JSON 会持久化在 `tool/result` 的 **`result.meta`** 中并随 `ToolResultNode.meta` 进入 Client（同时遵循 DSH 规则：UI 格式绝不污染 `output.render` 模型可见文本）。因此 `deals_quote` / `deals_health` / `deals_overview` 通过 `output.presentationMeta` 暴露带 `schemaVersion: 1` 的有界结构化字段与同源 `evidenceId`（从 `src/engine/home.ts` 抽出唯一共享 `evidenceIdOf` owner helper），由定制 `tool.call.toolview` 消费 `block.meta` 渲染账本卡与证据芯片；遇未知版本或字段缺失安全降级为通用行，禁止用正则 scrape 模型/文本输出。
4. **V2 正式顺序 issue 拆分（[V2 总计划 00](../../settled_issues/2026-12-19-00-v2-boss-harness-plan.md) · `01–04` 执行卡）与授权矩阵**：
   - **V2-01（算术真源）**：[2026-12-19-01-v2-quote-core-shared-engine.md](../../settled_issues/2026-12-19-01-v2-quote-core-shared-engine.md) —— 抽出零依赖共享 `quote-core.ts` 并接通 28+ 差分与 1 分钱边界门禁（解决 `lib/client/index.js` classic script 构建接线）。权限：非 preset 源文件，待 `00` 获批后推进。
   - **V2-02（晨报与沙盒）**：[2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md](../../settled_issues/2026-12-19-02-v2-boss-brief-and-quote-sandbox-ui.md) —— 在 `src/client/` 落地三问秩序、3 列警报、快捷跳转条、`-10%..30%` 双层零重叠毛利标尺、脏输入阻断、防自欺压力护栏与根面板停靠原文工作台。权限：非 preset 源文件 + 客户端无状态沙盒边界 Note。
   - **V2-03（会话桥与证据工作台）**：[2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md](../../settled_issues/2026-12-19-03-v2-session-bridge-toolview-evidence-workbench.md) —— 落地 `tool.call.toolview` 结构化账本卡、`sidebarRight` 全文高亮工作台、`startSession` 目录一致性守卫与草稿保护。权限：公共工具输出增加 `schemaVersion` + `evidenceId` 需用户明确授权；默认不改 `presets/*.patch.yml`。
   - **V2-04（默认拒绝只读守卫与定制口子）**：[2026-12-19-04-v2-readonly-guard-and-customization-ports.md](../../settled_issues/2026-12-19-04-v2-readonly-guard-and-customization-ports.md) —— Layer A：加固 `createReadBoundaryGuard` 为默认拒绝 `mcp__*` 白名单、规则/overlay/模型配置定制口子与不完美现实态 UI；Layer B：真实 L1/L2 连接器安装、凭证、改 preset、提示注入评审与 `schedule` 创建继续留作独立按户授权门。

### 3.3 面向下游定制的 4 个标准扩展口子（Customization Seams）

为回应「今后这个框架要被持续定制下去」，在严格保持零外部网络请求、零明文密钥与「本周晨报」首屏低噪音的前提下，已在 `prototype-v2/extensibility.ts` 做出 4 个对齐 DSH 0.3.0-rc.4 官方契约的可交互、可模拟、可导出扩展口子：

| 扩展口子 | 真实 DSH 0.3.0-rc.4 落点 | 原型内可定制 / 可模拟 / 可导出内容 |
|---|---|---|
| **1. 连接器与 MCP 槽位（L0 / L1 / L2）** | `@deepseek-ai/dsh-feishu`、`@deepseek-ai/dsh-dingtalk`、`@deepseek-ai/dsh-mcp-client`、`@deepseek-ai/dsh-mcp-manager`、`@deepseek-ai/dsh-client-ui-connectors`、`ctx.tools.guard()` | 位于「数据与接入 → 连接器与 MCP 定制」：内置 L0 / 企业邮 IMAP / 飞书 / 钉钉 / 好业财 5 个槽位，支持一键切「停用 / 模拟连通 / 模拟滞后 9 天」并实时联动晨报与会话；支持「模拟探测 & 守卫预演」展示放行读工具 vs 被拦截写/发/删/审批工具；支持新增自定义只读 MCP（校验 `serverName` 与 POSIX `CredentialRef`）。 |
| **2. 业务规则定制（`规则.json`）** | `packages/dsh-deals-butler/src/engine/rules.ts`（`loadRules` / `mergeRules`） | 位于「数据与接入 → 规则与配置导出」：在线编辑底线/目标毛利、标准质保上限、最低首付、垫资警报、停滞/承诺泡沫与高置信阈值；实时重算 `BJ-2026-1201` 判定、晨报警报与标尺色带区间；导出的 `规则.json` 经真实 `mergeRules()` 回环校验 **0 告警**。 |
| **3. 可部署配置导出** | `dsh --patch` overlay、`ctx.credentials`（`$DSH_HOME/.credentials.yaml`） | 一键预览与复制 3 份产物：`规则.json`、`company-overlay.cordis.yml`（全走 `${credential:<ENV>}` 与 `apiKeyEnv`，绝无明文密钥）、`readonly-guard-policy.json`（只读放行与单调拒绝清单）。 |
| **4. 模型提供商口子 + 本地确定性自由追问模拟器** | `@deepseek-ai/dsh-llm-pi-ai`、`@deepseek-ai/dsh-llm-deepseek-api-key` | 位于「问管家 → 模型口子」：预置离线确定性路由、DeepSeek API、企业自建网关（`openai-completions`）、Anthropic Messages、Gemini API 5 套模板，可编辑 `providerId` / `baseURL` / `apiKeyEnv` / `modelId` / `reasoningEfforts` 并复制 YAML；自由输入框由 `routeFreeformQuery` 确定性路由至 BigInt 报价试算、单商机检索、连接器状态、只读守卫红线拦截或诚实兜底（零伪造 LLM）。 |

---

## 四、红蓝两队对抗实录（自我颠覆过程）

### 第一轮：架构与设计红蓝对抗（重构前）

- **红队攻击 1（老板真实任务视角）**：如果打开首页只看到一笔虚构配电改造与 14 条免责声明，老板 10 秒内就会关掉——它回答不了「本季钱够不够、哪单最急、今天先找谁谈」。
  - **蓝队颠覆响应**：彻底推翻 Q-014B 孤立样本，改用真实仓库引擎驱动 `deals-workspace/生意管家` 全量数据；把「3 条规则触发的优先拍板警报」放在首屏，打通 M1 缺口候选 × M2 健康度 × M5 报价破底线的交叉关系。
- **红队攻击 2（财务算术与防自欺）**：如果沙盒允许销售调低人天、调高首付去「把毛利调绿」，这就是帮人造假，甚至还可能被负毛利舍入 bug 或死上界二分法算出假底线价。
  - **蓝队颠覆响应**：重写 `quote-engine.ts` 与 `packages/dsh-deals-butler/src/engine/quote.ts` 100% 同构（half-away-from-zero + 解析分母 + 指数倍增二分）；把首付比例移出毛利公式组单独标明「现金流条款红线」；加入 **防自欺历史 1,600 人天压力护栏**，人天低于历史中位数 15% 时当场算出按历史跑满后的真实亏损/毛利。
- **红队攻击 3（不完美数据现实）**：真实中小企业永远不会每天数据齐全、账表一致；如果原型只展示完美演示数据，老板一上真数据就会翻车。
  - **蓝队颠覆响应**：在顶栏内置 `完整账本 / 滞后与冲突 / 首次空态` 一键切换，直面邮箱滞后 9 天、好业财会计应收（¥2,450,000）vs 合同回款未回（¥3,150,000）双口径差异、合并单元格 xlsx 安全跳过、以及零录入冷启动 3 步指引。

### 第二轮：自动化与端到端红队攻击（实测发现并已修复）

- **红队实测捕获 #1（`Escape` 关闭抽屉焦点丢失）**：首轮运行 `prototype-v2/check/red-team-e2e.ts` 在第 3 段失败——按 `Escape` 关闭右侧原文工作台后，`document.activeElement` 落回空而非原触发证据芯片。根因是 `render()` 执行 `root.replaceChildren(frame)` 重建了 DOM，原保存的 `drawerReturnFocusEl` 元素已脱离文档树。
  - **修复与复验**：改为保存稳定的 `drawerReturnTarget`（`data-evidence-id` + 同 ID 序号或元素 `id`），重绘后重新定位并 `.focus({ preventScroll: true })`。复跑 E2E 第 3 段真绿通过。
- **红队实测捕获 #2（28 组极端报价差分与非法输入轰炸）**：在 `diff-engine.ts` 注入负毛利半入、0 人天、5,000 人天大底线价、15 年/58 年高质保分母 ≤ 0 无解、450/1,095 天真实账期、1 分钱最优边界校验，全部 28 组零误差通过；在浏览器实测输入负数 `-50`、小数 `12.5`、高质保 `58`，无 `NaN`/`Infinity`/`¥0.00` 泄漏且非法输入被当场拦截。
- **红队实测捕获 #3（草稿保护验证）**：先在 `deals` 会话输入未发送草稿 `先问一下法务条款`，再从晨报点击「带入沙盒去问管家」，实测弹出非破坏性草稿保护栏且未覆写原草稿。

### 第三轮：视觉红蓝终审捕获与修复实录（逐张目视 8 张真实截图）

首轮 8 张截图经逐张高分辨率目视检查后，捕获并彻底修复以下 6 处具体缺陷，并加装自动化几何/类级守卫：

1. **[P0] SVG 图标未显式约束尺寸导致爆炸**（原 `v2-imperfect-sources.png`、`v2-session-toolcard.png`）：`svgIcon()` 未写 `width/height` 且 `.notice-bar` / `.recon-head` / `.preset-pill` / `.btn` 未限制子 `svg`，在 flex 容器内被撑成巨型图标。
   - **修复与类级守卫**：`svgIcon(name, size = 16)` 显式写 `width/height`，所有容器补齐 `svg` 固定宽高与 `flex: 0 0`；在 `red-team-e2e.ts` 中新增硬断言 `assertIconsBounded`（每张截图前检查全页所有可见 `svg` 均满足 `w <= 48 && h <= 48`）。
2. **[P1] 右侧原文工作台打开时 Sticky 顶栏截断**（原 `v2-evidence-drawer.png`、`v2-session-toolcard.png`）：1440px 展开 430px 抽屉后，顶栏 `source-pill` 被右侧控件挤压裁切。
   - **修复与几何断言**：抽屉开启时 `.app-frame` 加 `has-drawer`，收起次要 `topbar-meta`/`topbar-sep`/`demo-pill`，完整态来源胶囊改为与页脚总数自洽的 `20 份已读来源`（明细 `8 表 · 10 原件 · 1 快照 · 1 规则` 置于 `title`）；在 `red-team-e2e.ts` 增加 `assertTopbarNoClip` 断言 `source-pill.right <= topbar-right.left + 1`。
3. **[P1] 首次空态残留演示信息 + `规则.json` 误标「原始文档」**：
   - **修复**：`reality === 'empty'` 时顶栏隐藏 `演示账本`、侧栏快捷追问替换为 `接入业务数据后自动生成`、页脚显示 `未接入业务数据 · 0 份已读文件`；`renderSourcesView()` 中 `kind === 'rules'` 正确显示 `'规则配置'`。
4. **[P1] 浏览器端补测 58 年高质保「无有限报价解」边界**：
   - **修复**：`INPUT_BOUNDS.warrantyYearsMax` 由 `20` 放宽至 `60`（真实引擎上限 100）；E2E 中实输 `58` 年（58×1.5%=87%），硬断言 `[data-testid="unsolvable-notice"]` 现身且含 `无有限报价解`、沙盒内绝无 `NaN`/`Infinity`/`¥0.00`。
5. **[P2] 细节排版与测试时序加固**：
   - 客户名与金额之间补空格（`青禾食品 200 万`）；`.toast-bar` 迁至右下角避免遮挡居中正文；移动端略收紧侧栏内边距与导航高度；深色截图前 `window.scrollTo(0, 0)`；补截 `v2-imperfect-brief.png` 展示滞后提醒与业财双口径差异卡；截图前移除 `.toast-bar.visible` 避免挡字；E2E 在会话提交后等待 450ms 待 `scrollIntoView` 落定再点工具卡证据芯片，消除瞬态位移竞态。

### 第四轮：深度自审捕获与修复实录（逐行审查发现 11 项问题，全部闭环）

在「再好好 review 一下」触发的逐行审计中，又挖出 4 项 P0、5 项 P1/P2、文档陈旧项与 4 张未截图关键状态，全部修复并加装自动化回归守卫：

1. **[P0] 首次空态跨页泄漏演示内容**（`app.ts`）：`renderSessionView()` 与 `renderSourcesView()` 在 `reality === 'empty'` 下仍暴露江北/岚山回放按钮与 `deals-workspace/生意管家` 20 份文件清单；已改为彻底隐藏演示回放与演示文件（含从完整态切到空态时过滤已播演示消息），E2E 跨 `brief`/`sources`/`session` 断言零演示泄漏。
2. **[P0] 沙盒脏输入下旧值仍可带入会话**（`app.ts` + `styles.ts`）：`formState.errors` 非空时 `#send-sandbox-session-btn` 仍可点击；已改为红色 `.sandbox-banner.invalid` 明示错误数、推演卡标 `.stale` 并强制 `disabled: hasFormErrors`。
3. **[P0] 草稿保护「追加到末尾」发送失效**（`app.ts`）：原 `submitComposer()` 仅做 `===` 全等匹配导致追加后退回离线边界提示；已改为 `includes` 关联识别，完整保留用户气泡追加全文并附诚实说明条 `[data-testid="append-notice"]`。
4. **[P0] `parseWanInputToCents` 拒绝 6 位小数**（`quote-engine.ts`）：原正则限制 4 位小数无法精确输入到 1 分钱（`913.516565` 万）；已放宽至 6 位小数并补齐 7 位小数拒绝测试。
5. **[P1] 毛利标尺裁切负毛利且标签易重叠**（`app.ts` + `styles.ts`）：区间由 `0%..30%` 扩为 `-10%..30%` 四段色带（含 `0% 盈亏线`），超界显示 `←`/`→` 并做边缘对齐，基准/推演改为双层垂直错位标签 + 引线；E2E 新增 `assertRulerNoOverlap` 在正常修改态与 `-10%+` 钳制态两两断言零包围盒相交。
6. **[P1] 浮点金额残留、硬编码剧本数字与滞后态未穿透**（`quote-engine.ts` + `cross-links.ts` + `app.ts`）：新增纯 `BigInt` `parseMoneyYuanToCents` 替换 `extractOverdueItems()` 的 `Math.round(Number(...) * 100)`；`quote-jiangbei` / `risk-lanshan` / `cash-overdue` 全量改为读取 `REAL_SNAPSHOT` 与 `sandboxEval` 动态值（含无有限报价解提示）；`buildSessionScenarios(sandboxPatch, reality)` 与 M2 同步透传滞后 9 天与好业财双口径差异。
7. **[P1] `extract-snapshot.ts` 影子规则源**（`extract-snapshot.ts`）：由导入 `DEFAULT_RULES` 改为调用真实 `loadRules(DATA_DIR)`，直接读取 `规则.json` 并合并告警。
8. **[P1] 硬编码周数、「重新读取」未重绘与节奏状态写死**（`app.ts`）：新增纯 UTC `isoWeekOf(REAL_SNAPSHOT.asOf)`；`#reread-btn` 更新 `本地重读 HH:MM:SS` 并调用 `render()` 刷新 DOM；回放 `schedule-enable` 后侧栏与节奏页均同步更新为 `已预览·未创建`。
9. **[P2] 晨报缺页内快捷跳转**（`app.ts` + `styles.ts`）：在 3 列警报卡正下方补轻量 `.jump-strip` 胶囊条直跳 01/02/03 模块。
10. **文档对齐与 4 个工程拍板**：修正本蓝图 `高质保 18`→`高质保 58`、清理陈旧复验文案、补齐 3.2 节四项迁移工程拍板与本轮实录。
11. **补齐 4 张关键状态截图与回归断言**：总截图由 9 张扩至 **13 张**，新增 `v2-quote-ruler.png`、`v2-quote-unsolvable.png`、`v2-session-draft-guard.png`、`v2-rhythm.png`。
12. **目视终审 3 项细节收口**：目视全部 13 张截图后追加修复并补齐断言——① `.msg-user` 加 `white-space: pre-wrap` 保留追加草稿换行、`.tool-row .tl` 加 `flex-shrink: 0; white-space: nowrap` 消除孤字折行、`deals_health` 工具卡改用自然百分比 `+20.00%`（去除原始 `bps` 术语）；② `.rhythm-card .badge` 设 `align-self: flex-start` 贴字收窄，消除整行拉伸；③ 首次空态顶栏改为「生意管家 · 首次接入」并隐去 `2026Q4` / `2026-12-18`，杜绝与「未接入业务表」矛盾。

### 第五轮：4 个标准扩展口子与本地确定性模拟器落地

针对用户指出的「未接外部数据源与 LLM 的边界至少要留可定制、可模拟的口子，框架才能被持续定制下去」，新增 `prototype-v2/extensibility.ts` 并在不污染「本周晨报」首屏信噪比的前提下，落地了 3.3 节的全部 4 个扩展口子。在单元测试中即抓出并修复 1 处真实中文红线正则漏匹配（`帮我给宁海化工发一封催款邮件` 原先未命中连续词 `发邮件`），已放宽为 `发.{0,8}(?:邮件|微信|消息|通知|短信)|发送|...`。

### 第六轮：反复推敲与真实 DSH 0.3.0-rc.4 CLI 核验加固

针对「再反复推敲、把 `prototype-v2` 完全更新好」执行深度架构审计，挖出并彻底修复 5 项关键工程真伪问题：

1. **导出 YAML 的真实 Loader Patch 语义纠偏**：经实跑 `dsh --profile web --patch <tmp> --dump-config` 验证，内置 `llm-deepseek` / `llm-pi-ai` 必须用**顶层目标行补丁**（`- id: llm-deepseek` / `- id: llm-pi-ai`）覆写，绝不能放进 `- insert:`；同时发现 `@deepseek-ai/dsh-feishu` / `@deepseek-ai/dsh-dingtalk` 未预装在主发行包内，改为在注释中输出 `dsh plugin --profile <profile> add ...` 安装命令，并新增 `diff-engine.ts` 第 7 条测试直接调用真实 `dsh --dump-config` 做零告警/零跳过校验。
2. **只读守卫升级为默认拒绝白名单（Default-Deny Allowlist）**：`evaluateReadOnlyGuard` 不再仅凭黑名单正则放行未知工具，而是扩充写动词集合（含 `submit`/`cancel`/`trigger`/`exec`/`push`/`sign`/`revoke` 等）并强制外部工具命中显式只读白名单，未知工具一律标为 `default-deny（未核准）`。迁入 `packages/dsh-deals-butler/src/tools/tooling.ts` 时，必须按 DSH 0.3.0-rc.4 实测内置工具名白名单放行（`skill`、`ask_user_question`、`schedule_create`、`schedule_list`、`schedule_view`、`schedule_edit`、工作区受限的 `read`/`read_image`/`glob`/`grep` 及 `deals_*`），切勿猜测 `ask_user` / `schedule` 等错误工具名而误杀 preset 工具。
3. **M1 `highConfidenceMinBps` 实时联动与「重扫生效」诚实分组**：新增纯整数 `computeLiveOverviewFigures()`（与 `REAL_SNAPSHOT.overview.figures` 精确到 1 分钱对齐，80% 门槛实算出高置信 `¥2,000,000` / 缺口 `¥26,500,000`）直驱晨报 `01` 与跳转条；规则编辑区明确拆成「实时联动本页引擎（6 项）」与「写入导出 `规则.json`，需 Host 重扫原始文档生效（2 项）」。
4. **模型口子协议级校验与明文密钥阻断**：修正 DeepSeek 默认端点为 `https://api.deepseek.com/anthropic`、型号 `deepseek-v4-pro`、默认 `high`；按协议限定 `allowedReasoningEfforts`（DeepSeek 禁 `medium`，Gemini 禁 `off`）；新增 `validateLlmDraft()` 拒绝明文密钥（如 `sk-leak-123`）、不安全 URL 与非法 Provider ID，校验失败时阻断 YAML 导出且绝不回显密钥。
5. **连接器交互闭环与路由完善**：新增自定义连接器 `移除` 按钮、`toolLoading`（`on-demand`/`eager`）切换、停用态诚实探测文案、顶栏 `+N 模拟` 状态胶囊，以及自由追问路由器支持直接检索新增自定义连接器（如 `kingdee_star`）。

---

## 五、实证验收记录与诚实的未验证边界

### 5.1 已实测通过（2026-12-19，本机命令与真实 headless Chrome）

| 验证面 | 命令 | 结果 |
|---|---|---|
| 真实快照提取与单文件打包 | `node _backlog/research/boss-first-minute/prototype-v2/build.ts` | exit 0；生成 `boss-harness-v2.html`（452,323 字节），通过 `loadRules(DATA_DIR)` 读取真实规则并内嵌 **56 份已验证真实原件**，严格 CSP `default-src 'none'` |
| 严格 TypeScript 类型检查 | `node _backlog/research/boss-first-minute/prototype-v2/check/typecheck.ts` | exit 0；`error count 0` |
| 与仓库真实引擎及 DSH CLI 差分 | `node --test --test-timeout=20000 _backlog/research/boss-first-minute/prototype-v2/check/diff-engine.ts` | exit 0；**7/7 通过**（含 28 组报价 0 误差、规则导出 `mergeRules()` 零告警回环、默认拒绝只读白名单、M1 `highConfidenceMinBps` 到分对齐、明文密钥阻断导出、以及真实 `dsh --profile web --patch <tmp> --dump-config` 只读校验通过） |
| headless Chrome CDP 端到端 + 16 张截图 | `node _backlog/research/boss-first-minute/prototype-v2/check/red-team-e2e.ts` | exit 0；**9/9 段通过**（覆盖前 8 段全部守卫 + 第 8 段飞书守卫预演、`kingdee_star` 默认拒绝拦截、`temp_demo` 添加与移除、底线 8% + 高置信 80% 实时联算 `有条件接` / `¥26,500,000`、顶层 `- id: llm-pi-ai` YAML 导出、`sk-leak-123` 明文密钥阻断、自由追问 BigInt 报价复算与 `smtp_send_email` 红线拦截；390×844 零横向溢出），`errors: 0`，`remoteRequests: 0` |

截图清单（位于 [prototype-v2/screenshots/](prototype-v2/screenshots/)，共 16 张）：
- [v2-brief-light.png](prototype-v2/screenshots/v2-brief-light.png)（1440×960 浅色首屏，含快捷跳转条）
- [v2-brief-dark.png](prototype-v2/screenshots/v2-brief-dark.png)（1440×960 深色顶部完整首屏）
- [v2-evidence-drawer.png](prototype-v2/screenshots/v2-evidence-drawer.png)（右侧原文工作台全文高亮 + 抽屉态顶栏零截断）
- [v2-quote-ruler.png](prototype-v2/screenshots/v2-quote-ruler.png)（`-10%..30%` 动态毛利红线标尺 + 双层零重叠标签）
- [v2-quote-sandbox.png](prototype-v2/screenshots/v2-quote-sandbox.png)（报价谈判沙盒推演对比 + 历史 1,600 人天压力提醒护栏）
- [v2-quote-unsolvable.png](prototype-v2/screenshots/v2-quote-unsolvable.png)（58 年高质保触达分母 ≤ 0 无有限报价解诚实提示）
- [v2-session-draft-guard.png](prototype-v2/screenshots/v2-session-draft-guard.png)（非破坏性草稿保护栏：替换 / 追加 / 保留）
- [v2-session-toolcard.png](prototype-v2/screenshots/v2-session-toolcard.png)（`deals` 会话定制工具卡 + 追加分段换行 + `+20.00%` 自然百分比 + 右侧原文同屏联动）
- [v2-rhythm.png](prototype-v2/screenshots/v2-rhythm.png)（周报节奏页：贴字星期胶囊 + 回放预览后 `已预览·未创建`）
- [v2-imperfect-brief.png](prototype-v2/screenshots/v2-imperfect-brief.png)（不完美现实态晨报：滞后 9 天穿透 M2 + 好业财/合同回款双口径差异卡）
- [v2-imperfect-sources.png](prototype-v2/screenshots/v2-imperfect-sources.png)（滞后 9 天 + 16px 告警图标 + 合并单元格跳过 + `规则配置` 标签 + SHA-256 清单）
- [v2-empty-coldstart.png](prototype-v2/screenshots/v2-empty-coldstart.png)（首次冷启动 3 步零录入空态，顶栏去演示季度/日期、跨 3 页零演示残留）
- [v2-connectors-studio.png](prototype-v2/screenshots/v2-connectors-studio.png)（连接器与 MCP 定制：飞书守卫预演 + 新增自定义 `kingdee_star` 只读 MCP）
- [v2-rules-export.png](prototype-v2/screenshots/v2-rules-export.png)（规则定制实时改判 `有条件接` + `company-overlay.cordis.yml` 零明文导出）
- [v2-session-freeform-sim.png](prototype-v2/screenshots/v2-session-freeform-sim.png)（自由追问确定性路由：960 万/2 年报价 BigInt 复算 + `smtp_send_email` 红线拦截）
- [v2-brief-mobile.png](prototype-v2/screenshots/v2-brief-mobile.png)（390×844 移动端零横向溢出）

### 5.2 未验证边界（绝不夸大）

- **不是正式 DSH 插件落地**：未改动 `packages/dsh-deals-butler`、`presets/*.patch.yml`、`docs/`、`checks/` 或任何用户 profile；会话跳转、`tool.call.toolview` 与 4 个定制口子均为离线原型验证，尚未在真实 DSH 0.3.0-rc.4 运行时挂载。
- **未真正连接外部企业账号与远端 LLM**：虽已提供连接器槽位、守卫预演、`dsh --patch` YAML 与 `llm-pi-ai` 配置口子及本地确定性路由模拟器，但未实际发起 IMAP、飞书/钉钉 CLI、ERP OpenAPI 或 LLM API 网络调用。
- **未做真人老板实景可用性测试**：尚无 3–5 位目标公司老板在真实周一例会场景下计时/复述/核验的实证数据。
- **未做全量无障碍与跨浏览器验收**：仅验证当前 macOS Google Chrome 的 1440×960 与 390×844 视口、`Escape` 焦点恢复与基础语义角色；未做读屏软件（VoiceOver）、全键盘 Tab 遍历、色弱模拟、Safari/Firefox 或打印样式审计。
- **原型视觉终审已签收（2026-12-19）**：第六轮加固后全部 16 张截图（含刷新后的 `v2-connectors-studio.png`、`v2-rules-export.png`、`v2-session-freeform-sim.png`）已完成高分辨率目视复验签收；正式插件迁移、真实外部接入、全量无障碍、跨浏览器与真人老板可用性仍为未验证边界。

---

## 附：关键一手外部参考来源（精炼自早期研究稿）

以下为已清理的 2026-12-18 研究长文中值得保留的一手外部来源索引与核验边界（均不构成目标企业已开通权限或本仓已完成实测的声明）：

| 主题 | 一手来源 | 核验范围与局限 |
|---|---|---|
| 政策方向 | [国办发〔2024〕21号（招标投标市场规范健康发展意见）](https://www.gov.cn/gongbao/2024/issue_11346/202405/content_6951527.html)（2024-05-02） | 核验第（七）（九）（十）条政策方向；非行业使用率统计 |
| 畅捷通公开 API / MCP | [收入合同列表](https://open.chanjet.com/md/docs/file/apiFile/zplus/xmht/ht?id=32650) · [应收统计表](https://open.chanjet.com/md/docs/file/apiFile/accounting/bb/ystjb?id=31248)（与[版本咨询答复](https://www.chanjet.com/sem/wchatask/qa-262866.html)）· [项目执行单](https://open.chanjet.com/md/docs/file/apiFile/zplus/xmht/xmzxd?id=33043) · [好业财 OpenAPI 指南](https://open.chanjet.com/md/docs/file/apiFile/zplus/hycjrgs/hycguide) · [自建应用指南](https://open.chanjet.com/md/docs/file/guide/commonContent/jcwd-ruzz/zn-zjyyjrzn) · [畅捷通 MCP 广场](https://skillhub.chanjet.com/mcp) | 仅线上公开文档核验，未接账套请求，未核实套餐/实际字段完整度 |
| 业财口径差异行业例证 | 苏州光格科技（688450）[2025 年报](https://www.sse.com.cn/disclosure/listedinfo/announcement/c/new/2026-04-25/688450_20260425_EABO.pdf) · [2025 年报问询函回复](https://www.sse.com.cn/disclosure/listedinfo/announcement/c/new/2026-06-26/688450_20260626_EQND.pdf) | 行业反证例证：项目台账/验收付款节点与会计应收口径不可混算；非中小方案公司普遍分布或可对接证明 |
| 审批附件与资金流生态线索 | 钉钉[审批附件帮助页](https://m.dingtalk.com/qidian/help-detail-24114126) · [OA 同步教程](https://open.dingtalk.com/document/connection/oa-approval-attachment-is-synchronized-to-the-knowledge-base) · 陕西人行[资金流信用信息平台报道](https://xian.pbc.gov.cn/xian/129422/5803998/index.html) | 需按企业实际权限与导出限制确认；陕西数字仅试点累计口径 |
| 交互与可用性参考 | [Microsoft HAX AI Guidelines](https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/)（G2D / G10A / G10C）· NN/g [Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/) · NN/g [Thinking Aloud](https://www.nngroup.com/articles/thinking-aloud-the-1-usability-tool/) | 设计与测试方法参考，尚未在本产品执行真人实测 |
| MCP 协议规范 | [MCP 2025-11-25 概览](https://modelcontextprotocol.io/specification/2025-11-25/index.md) · [Authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization#2) | 协议层工具共享与鉴权参考；DSH 适配以本机安装版本源码及隔离实测为准 |
