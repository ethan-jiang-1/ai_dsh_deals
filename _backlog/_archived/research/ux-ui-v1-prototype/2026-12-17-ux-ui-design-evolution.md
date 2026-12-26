---
topic: ux-ui-v1-prototype
intent: 按阶段一 01–08 实现序号记录 UI/UX 的基线、每步的增量变化与验证凭证，供老板查看迭代、供后续实现追溯
---

# UI/UX 设计演进：按阶段一 01–08 累加

> 这是界面的**活账**。第一轮界面设计（[round-one.html](round-one.html)）把 01–08 八个实现序号放在同一个 tab 页里，每个 tab 是到该序号为止的累加状态；之后每完成一个会影响界面的执行卡，就在这里追加该序号的设计变化、截图和验证，再进入下一个。**不要覆盖旧记录**：设计方向变了，写清改了什么、为什么，旧截图留下。
> 这里的设计序号与 [阶段一计划](../../settled_issues/2026-12-17-00-v01-stage-one-plan.md) 的 issue 编号一致，不另建一套 UI 版本号。规则口径的并行 gate 是 [00a](../../settled_issues/2026-12-17-00a-rule-threshold-calibration.md)，不改版面，但可能改变数字与措辞。

## 当前状态

- **第一轮设计 / 2026-12-17：** [round-one.html](round-one.html)（01–08 八个 tab） · [静态截图](round-one.png) · [方向草案](2026-12-17-ux-ui-first-version.md)。第一轮设计已作为 01 的实现输入；用户 2026-12-17 要求按阶段一计划推进。
- **第 01 步（第一版 UX 实现）：** 2026-12-17 已交付并归档。真实 DSH 页面由隔离 harness 探针与深色 1440×1000 截图观察（[首屏](screenshots/01-home.png) · [数据与口径](screenshots/01-data-drawer.png) · [风险证据](screenshots/01-risk-evidence.png)）；浅色、窄屏、键盘焦点与真人可用性仍未验证。
- **第 02 步（数据源绑定）：** 2026-12-17 已交付并归档；无 UI 变化。`DEALS_DATA_DIR` 同时被首页与会话工具读取。
- **第 03 步（证据点开原文）：** 2026-12-17 已交付并归档；证据抽屉原地打开原文（[真实原文预览](screenshots/03-evidence-original.png)）；浅色/窄屏/键盘焦点仍待人工走查。
- **第 04 步（L0 xlsx 直读）：** 2026-12-17 已交付并归档；数据与口径显示 xlsx 工作簿/工作表（[xlsx 数据源截图](screenshots/04-xlsx-data-drawer.png)）；证据带工作表/行/列坐标；版面未重做。
- **第 05 步（L1 本地只读导出）：** 2026-12-17 已交付并归档；数据与口径显示 `· L1 · Meeting`（邮件/会议/电话/文档）来源与跳过原因（[L1 数据源截图](screenshots/05-l1-data-drawer.png)）；证据项显示 L1 来源类型；无远程连接器、无授权 UI、无版面重做。
- **第 08 步（引擎/证据/回放加固）：** 2026-12-17 已交付并归档；数据与口径合并 overview/health/quotes 的规则警告（[规则警告截图](screenshots/08-rules-warnings.png)）；重复商机/报价 ID 进入未知；坏信号/坏报价按异常隔离；无版面重做。
- **第 06 步（每周三次主动开口）：** 2026-12-18 已交付并归档；无 UI 变化。创建/查重/核对在专用「生意管家」会话内由 schedule 工具完成，状态看 DSH 自带 Automation tasks 页；未新增面板状态入口。
- **第 07 步（验收指标载体）：** 2026-12-18 已交付并归档；无 UI 变化。V0.1 不自动记录点击/采纳、不落本地账本、不做反馈控件或仪表盘；纸面/JSON 模板 + 只读统计工具；证据点击率不测。
- **2026-12-18 产品壳：** 已结并归档。默认中文；侧栏品牌换成「生意管家」与账本图标，页面标题/favicon 同步；侧栏隐藏通用 Plugins / Automation tasks / 面板 More / Workspaces 头部与 folder 行。固定 UI 文案中英双语；英文引擎正文仍是已明示未决边界（见 [产品壳实现记录](#2026-12-18-产品壳默认中文品牌与侧栏清理)）。
- **设计口径：** 只读、不生成对外文件；面板只呈现确定性引擎的结论/证据/未知；不把模型内容伪装成计算结论；不放假按钮。

## 迭代总览

| 序号 | 界面上的主要累加 | 当前设计状态 |
|---|---|---|
| [01](../../settled_issues/2026-12-17-01-first-version-ux.md) | 起点 → 真实 DSH 面板；三问答案、展开依据、证据抽屉、数据与口径、空态、演示标识 | 已交付（2026-12-17）；见实现记录与截图 |
| [02](../../settled_issues/2026-12-17-02-home-workspace-binding.md) | 数据与口径显示唯一公司/工作区来源；「问管家」入口是否加入待定 | 已交付（2026-12-17）；无 UI 变化 |
| [03](../../settled_issues/2026-12-17-03-evidence-open-original.md) | 证据抽屉增加「打开原文」；保留定位与返回上下文 | 已交付（2026-12-17）；见截图与实现记录 |
| [04](../../settled_issues/2026-12-17-04-l0-xlsx-direct-read.md) | 工作簿/工作表/单元格类证据与读取跳过状态；不重做版面 | 已交付（2026-12-17）；见实现记录与截图 |
| [05](../../settled_issues/2026-12-17-05-l1-evidence-intake.md) | 外部来源种类、连接状态与对应证据坐标；缺来源仍待核实 | 已交付（2026-12-17）；见实现记录与截图 |
| [06](../../settled_issues/2026-12-17-06-weekly-rhythm.md) | 轻量的「主动节奏」状态/入口；只能由用户明确要求创建 | 已交付（2026-12-18）；无 UI 变化；状态看 DSH Automation tasks 页 |
| [07](../../settled_issues/2026-12-17-07-acceptance-metrics.md) | 证据点击/采纳的同意与反馈载体；不做仪表盘 | 已交付（2026-12-18）；无 UI 变化；纸面模板/只读工具，不自动记录 |
| [08](../../settled_issues/2026-12-17-08-engine-evidence-hardening.md) | 回放/证据措辞校正、规则警告与异常状态 | 已交付（2026-12-17）；见实现记录与截图 |

## 这份记录怎么更新

每个会改变界面的执行卡完成后，在该序号的「实现记录」里追加一行，包含：

1. 日期、实现卡（文件名）、实际改动的界面面（首屏 / 展开 / 证据抽屉 / 数据与口径 / 空态 / 文案等）；
2. 变更前后的截图或可点击原型（放在本目录或子目录，按文件点名）；
3. 验证证据（测试、真实 harness 页面观察、未验证处的边界）；
4. 未完成或推迟的项，以及对应 issue / 下一步。

不改变界面的执行卡也写一行「无 UI 变化」并说明原因，避免以后误以为漏记。若实现中发现需要新的界面变化，先在计划/对应 issue 里落一个归属，再回来追加；不为好看静默加功能。当前编号 02–08 下的描述都是**目标设计**，进入实现时以各自 issue 为准，有冲突先改记录和 issue。

## 设计不变量（每版都保留）

- 三个问题、固定顺序：钱够不够 → 哪单要出事 → 这笔报价能不能接。
- 答案先出现；首屏先给可复述的结论，细节、证据、假设按需展开。
- 证据在抽屉里：能看到文件/定位、摘录、核对状态与置信度；证据不足就写「待核实」。
- 未知/缺数据/演示数据可见；不把没读到的说成没有问题。
- 只读边界可见；没有记数、写回、对外发送的动作。
- 走 DSH 主题 token 与宿主字体/字号设置；不用 iframe、不另起应用外壳；键盘、焦点、窄屏要能用。
- 不被「聊天框或仪表盘」带走：面板不用输入提示词才能看，会话仍是追问的地方。

## 按实现序号的设计变化

### [01 第一版 UX 实现](../../settled_issues/2026-12-17-01-first-version-ux.md)

**基线落地，不新增数据能力。** 把第一轮第 01 步的界面落成真实的 DSH 主面板（`main`），用当前已有快照渲染：

- 页面结构：产品行 + 「本周三问」、日期/季度/读取时间；只读、数据与口径、重新读取；演示数据时显示演示横幅；一屏内三问答案，默认收起依据，展开后是缺口候选/周环比/回款、风险与待核实、报价指标与条款；底部只有只读说明。
- 证据抽屉：每组判断打开后有来源、原文摘录、来源种类和核对状态；没有「打开原文」按钮（03 前不做）。
- 数据与口径：数据日期、季度、数据目录、已读/跳过、规则与假设；数据来源不放在首屏主位。
- 无数据首启：还没有读到生意数据时给清楚的放置/读取提示，不显示空卡片；缺失表、首次读取失败、刷新失败分别处理，旧数据不能标成新数据。
- 吸收 [归档的框架评审](../../settled_issues/2026-12-17-post-framework-review-iteration.md) 里的首页信任项：演示标识、证据 kind 标签、推断原因、周环比/回款证据、去掉无计算依据的「最可能」、待核实/空态/重试/过期提示。
- **不在 01：** 从面板直接进会话（依赖 02；原型里不出现假入口）、点开真实原文（03）、Excel 直读（04）、L1 来源（05）、主动节奏（06）、验收埋点（07）。
- **实现记录（2026-12-17，issue 01 已归档）：**
  - 变更面：`src/client/index.ts` 重写为「本周三问」简报：三问答案先行、可展开依据、证据抽屉、数据与口径抽屉、演示横幅、首次加载/首启失败/刷新失败（保留旧结果并标 stale）/空目录状态、多报价紧凑列表；移除「最可能」措辞，补齐证据 kind 标签、推断原因、数字/周环比/回款证据与未知入口。Host/engine 增加显式 `demo` 事实（`config.demo` 或 `DEALS_DEMO`，不按路径猜）；`tools/harness.ts start` 默认演示目录时设置 `DEALS_DEMO=1`。页面探针同步验证三问、演示横幅、数据与口径抽屉、风险展开与证据抽屉。
  - 截图（隔离 harness，临时 Chrome profile，深色，1440×1000）：[首屏](screenshots/01-home.png) · [数据与口径](screenshots/01-data-drawer.png) · [风险证据抽屉](screenshots/01-risk-evidence.png)。首屏不显示数据目录；路径只在数据与口径；数据目录与演示事实来自 snapshots，不靠路径猜。
  - 验证：先写 `tests/client/view-render.test.ts` 与 demo/host/harness 断言（红：旧界面缺答案层/demo 事实/抽屉与多报价状态，旧 engine 仍出现「最可能」），再实现；绿为 `node --test tests/client/view-render.test.ts`（10 项）、`tests/client/client-module.test.ts`（3 项）、`pnpm test` 66/66、`pnpm check` exit 0、`PAGE_SMOKE_SCREENSHOT_DIR=… pnpm probe:page` exit 0。无头 Chrome 截图前关闭了预览提示与登录引导。
  - 未验证边界：浅色主题、窄屏、真实键盘/焦点与真人可用性；真实业务数据、真实模型会话。无数据/缺表/刷新失败用组件测试覆盖，未在真实页面逐项操作。02 的会话入口、03 的打开原文、04 的 Excel、05 的 L1、06 的节奏、07 的反馈埋点均未进入本卡。
  - 后续归属：02 数据同源；03 证据打开原文；04 工作簿/表/行证据；05 外部来源状态；08 规则警告/重复 ID 进入数据与口径。

### [02 首页与会话的数据源绑定](../../settled_issues/2026-12-17-02-home-workspace-binding.md)

**目标：** 面板、会话和证据打开读同一个公司/工作区，不再出现「页面这份、会话那份」两本账。

- **owner 决定（2026-12-17）：** V0.1 用单一公司目录 + `DEALS_DATA_DIR`；root `main` 面板保留；不做当前工作区自动发现、多公司/多工作区或会话内面板；直接「问管家」入口不在 02。预计无视觉变化，数据与口径继续显示数据目录。
- 首屏不用新增导航；「数据与口径」里显示当前公司/工作区的唯一数据来源，旧的双读取面提示从界面里消失。
- 不再靠管理员猜路径；无数据首启时显示的也是同一来源。
- **可能出现的入口：** 数据同源后，「继续追问」才有条件做。入口应该克制——各问底部或页面底部一个「问管家」入口，点击打开/新建生意管家会话并预填当前问题；不嵌入聊天、不做首屏输入框。**是否属于 02 由 02 卡决定**，未定前不画按钮。
- **实现记录（2026-12-17，issue 02 已归档）：** 无 UI 变化。首页原本没有双读取面提示；数据与口径继续显示唯一数据目录。`DEALS_DATA_DIR` 现在同时被首页 Host 路由与 `deals_*` 工具读取（工具参数/preset 行仍优先；只设置 Host `dataDir` 时需镜像 preset 行）。直接追问入口仍不在 02，留待后续卡；证据打开仍归 03。

### [03 证据点开原文](../../settled_issues/2026-12-17-03-evidence-open-original.md)

**目标：** 证据抽屉里的摘录能落到真实原文/原表。

- 证据抽屉保留摘录与定位，在可打开的前提下增加「打开原文」：跳到文件面板、会话中的文件视图，或面板内只读预览；以 03 的落点和 DSH 能力为准。
- 打开后保留当前简报上下文；返回时回到原来的问题和滚动位置。
- 文件不存在、路径不允许、读取失败时写清原因，不假装打开；仍然保留摘录与定位。
- **不做：** 在浏览器里绕过 Host 读本地路径；嵌入不可信 HTML/iframe；在来源无法校验时显示已核对。
- **实现记录（2026-12-17，issue 03 已归档）：**
  - 变更面：首页快照证据加不透明 `evidenceId`；新增 owner-only 只读 `/deals-butler/evidence`（只接受 `id`/`asOf`/`quarter`，不接受路径），返回文档全文 + 摘录高亮、表格原行、快照条目；证据抽屉加「打开原文」原地预览与收起，保留摘录/定位与当前简报；无写入/会话跳转。
  - 截图（隔离 harness，深色，1440×1000）：[03-evidence-original.png](screenshots/03-evidence-original.png)（从风险证据抽屉打开 `原始资料/2026-11-03-岚山港-方案交流.md` 的真实全文，摘录高亮）。
  - 验证：先写 `tests/engine/home.test.ts`（evidenceId/findEvidenceById）、`tests/host/host-route.test.ts`（document/table/snapshot + 权限/错误/缺文件）、`tests/client/view-render.test.ts`（带 evidenceId 的打开按钮、OriginalContent 高亮与表格）红后实现；绿为 `node --test` 对应文件、`pnpm test` 72/72、`pnpm check` exit 0、`pnpm probe:harness`、`PAGE_SMOKE_SCREENSHOT_DIR=… pnpm probe:page` exit 0。页面探针实际点击「打开原文」并断言原文独有句子出现，再收起。
  - 未验证边界：浅色/窄屏/键盘焦点与真人可用性；真实数据；xlsx 原工作簿、PDF/Word、飞书/邮件远程原文；未走会话/工作区文件服务（本实现有意不用会话路径）。
  - 后续：04 扩展 xlsx 原工作簿原文；05 远程来源；07 仍不记录点击率。

### [04 L0：Excel 直接读取](../../settled_issues/2026-12-17-04-l0-xlsx-direct-read.md)

**目标：** 老板现有 `.xlsx` 成为 L0 数据源，界面要知道「这份证据来自哪个工作簿、哪张表、哪一行/单元格」。

- 数据与口径：数据源列表里显示工作簿/工作表，读不到的文件进入跳过原因；不把整本工作簿读不到说成「没有数据」。
- 证据：出现工作簿单元格类证据，定位写清 sheet/行/列；「表格行已读」「原文摘录已核对」等标签继续区分。
- 无数据首启可提示需要的 Excel 文件，但不要求老板为了界面改文件名/重填。
- 版面不重做；如果太长的 sheet 名/路径，用省略 + 抽屉展开。
- **实现记录（2026-12-17，issue 04 已归档）：**
  - 变更面：L0 表读取支持同路径 `.xlsx`（同名工作表，单表回退；xlsx 优先，CSV 兼容入口进跳过清单）；自写受限读取器只读缓存值并拒绝合并单元格、隐藏行列/表、加密、ZIP64、1904、错误值、公式无缓存等；xlsx 表格证据带 `format/sheet/row/columns`，03 原文路由可读原表行；数据与口径显示工作簿/工作表、读取警告与跳过原因。
  - 截图（隔离 harness，深色，1440×1000，xlsx 数据目录）：[04-xlsx-data-drawer.png](screenshots/04-xlsx-data-drawer.png)（数据源列表显示 `销售/目标.xlsx · 目标 · 2` 等）。
  - 验证：pre-04 的 HEAD worktree 中只放 xlsx 时旧 `loadTable` 返回 missing（红）；先写 DataDrawer 工作簿/工作表与 EvidenceDrawer columns 断言，在改显示前 2 项失败（红）。绿为 `node --test tests/engine/xlsx.test.ts`、`node --test tests/client/view-render.test.ts`、`pnpm test` 78/78、`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`（CSV demo 与 xlsx demo 数据目录）exit 0。
  - 未验证边界：老板真实工作簿、共享多表工作簿布局、支持矩阵之外的 Excel 特性、浅色/窄屏/键盘焦点与真人可用性；真实页面未逐项点击 xlsx 表格证据原文（引擎/宿主测试覆盖行读取）。
  - 后续：真实工作簿样例若要求共享多表布局或更多格式，另开卡并按支持矩阵扩展；05 接远程来源。

### [05 L1：第一条只读采证来源](../../settled_issues/2026-12-17-05-l1-evidence-intake.md)

**目标：** 至少一类外部原始材料（邮件/会议纪要/飞书等）进入证据链，且不新增填表。

- 证据抽屉出现来源种类（如邮件、飞书消息/文档、会议纪要）和对应定位；能读到的原文会落在同一套摘录/核对结构里。
- 数据与口径显示来源连接/已读/跳过状态。未连接的来源仍会让相关判断进入「待核实」，不显示「无异常」。
- 不在界面里要求老板授权或录入；授权属于连接器/管理员侧。也不把 prompt-injection 问题包装成一个 UI 开关——DSH 0.3.0-rc.2 没有通用外部内容隔离，05 的安全边界由 issue 处理。
- 如用户确认要「需要谁补」，在这里显示可执行的补件对象/角色；未确认前只写缺什么。
- **实现记录（2026-12-17，issue 05 已归档）：**
  - 变更面：本地 `原始资料/L1/` 的 Markdown/文本导出进入 M2；数据与口径把 L1 来源标成 `· L1 · Meeting/邮件/电话/文档`，并显示无日期/无法归属等跳过原因；证据抽屉的 L1 证据项显示 `L1 · Meeting` 等来源类型；沿用 03 的原文打开。无远程连接器、无授权 UI、无 prompt-injection 开关、无版面重做。
  - 截图（隔离 harness，深色，1440×1000，临时 L1 数据目录；演示数据 + 一份有效 L1 + 一份跳过 L1）：[05-l1-data-drawer.png](screenshots/05-l1-data-drawer.png)。图中 L1 文件在 Read 中标为 `L1 · Meeting`，无日期文件在 Skipped 中给出原因。
  - 验证：`tests/engine/l1.test.ts` 在 `l1.ts` 不存在时红（ERR_MODULE_NOT_FOUND）；L1 来源类型断言先红（`undefined !== 'l1'`）后绿；DataDrawer/EvidenceDrawer 的 L1 标签先红后绿。绿为 `node --test tests/engine/l1.test.ts`、`node --test tests/client/view-render.test.ts`、`pnpm test` 85/85、`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`（CSV demo 与临时 L1 数据目录）exit 0。
  - 未验证边界：真实邮箱/飞书连接器与真实来源授权；真实模型会话中的 prompt-injection 行为；保留期/撤回账本；当前 preset 的 schedule/只读 fs 工具面重审（需用户授权）；浅色/窄屏/键盘焦点与真人可用性。无 UI 版面重做。

### [06 每周三次主动开口](../../settled_issues/2026-12-17-06-weekly-rhythm.md)

**目标：** 让「有节奏」成为可看见、可控制的用户状态，同时遵守只在用户明确要求时创建。

- 计划新增一个轻量的「主动节奏」状态入口（位置在 06 开始时定；候选是数据与口径或页面底部），显示未设置/已设置、下次投递时间、投递目标会话。
- 创建动作必须由用户发起；可从面板进入一个生意管家会话说清需求，由会话按 DSH `schedule` 的 `this_session` / `new_once` 语义创建并确认。无数据、未连接来源时如实说明；Host 不在时不投递，投递不等于模型已执行。
- 不自动弹出提醒设置，不默认创建任务，不把节奏塞成首屏第四条。
- **实现记录（2026-12-18，issue 06 已归档）：无 UI 变化。** 06 决定不新增面板「主动节奏」状态入口：创建、查重、核对在专用「生意管家」会话内由 `schedule_create`/`schedule_list`/`schedule_view` 完成；状态看 DSH 自带 Automation tasks 页。没有自动弹出、没有默认创建、没有首屏第四条。`deals-weekly` skill 与 OPERATIONS 写清周一/周三 08:30、周五 16:30（Asia/Shanghai）、`this_session`、用户明确要求才创建、Host 不在时不投递；隔离探针 `pnpm probe:schedule` 验证 Host schedule service 能创建三条 weekly RRULE 任务并指向同一个专用 deals 会话，随后删除。真实老板工作区/首两轮投递未验证。若以后要在面板显示节奏状态，另开卡处理 Host/Client 读取面。

### [07 验收指标与统计载体](../../settled_issues/2026-12-17-07-acceptance-metrics.md)

**目标：** 让「有没有用」可以被记录，但不在老板不知情时记录行为。

- 证据点击（打开证据抽屉/原文）如果需要计量，先明确同意、范围和保留；界面若显示记录状态，要在数据与口径里有解释。
- 采纳率需要明确的「采纳/不采纳」或事后回访载体，不能用点赞按钮草率代替；原文的标前命中率/方案人天/报价偏差分别属于 M3/M4/真实结算后，不能在第一版面板上假装已经量到。
- 设计上不新增仪表盘；如果要做反馈控件，应贴近对应结论、可撤销、可跳过。
- **实现记录（2026-12-18，issue 07 已归档）：无 UI 变化。** V0.1 不自动记录证据点击/采纳、不落本地账本、不新增反馈控件/仪表盘；记录载体是纸面/JSON 模板与只读统计工具 `tools/metrics.ts`，由老板/指定评审人手动填。证据点击率不测；自动采纳信号、本地存储、M3/M4 指标都后置到用户同意/后续卡。没有在界面新增同意开关或记录状态。

### [08 引擎、证据与回放的加固](../../settled_issues/2026-12-17-08-engine-evidence-hardening.md)

**目标：** 界面文案和状态与真实引擎/DSH 能力一致，不把系统能力说过头。

- 修正「全量可回放」等表述：会话内能重建模型可见上下文，首页 Host 计算不在会话日志；数据与口径里如需展示回放/来源记录，按 08 的决定显示。
- 规则警告、重复 ID、异常隔离等新增提示进入对应分区/数据与口径，不改变三问层级。
- 用户可见的证据类别、置信度、待核实标签保持一致；空/错/部分可读状态不退回「一切正常」。
- **实现记录（2026-12-17，issue 08 已归档）：**
  - 变更面：数据与口径合并 `overview`/`health`/`quotes` 的 `rulesSource`/`rulesWarnings`（不再只看 health）；重复商机/报价 ID 进入对应 `unknowns`；坏信号/坏报价异常隔离；三问层级、首屏和证据抽屉标签未改。文档侧已确认不再声称完整思维链/全量可回放，首页计算不在会话日志。
  - 截图（隔离 harness，深色，1440×1000，临时无效 `规则.json`，数据与口径滚动到底部）：[08-rules-warnings.png](screenshots/08-rules-warnings.png)（显示 `risk.stagnationDays` 越界与未知键警告）。
  - 验证：先加 `tests/engine/hardening.test.ts` 的 overview/quote 规则警告、重复商机/报价 ID 断言，在实现前 3 项失败；client DataDrawer 规则合并断言先失败；补实现后绿。其余既有修复的负向回归（坏信号降级、决策链优先级、证据自引用、符号链接、规则域、报价边界、来源哈希）已补守卫。`pnpm test` 98/98、`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`（CSV demo 与临时规则文件）exit 0。
  - 未验证边界：真实 DSH 会话中的模型可见上下文回放（provider 未返回的 CoT、首页计算、Trajectory live-only 值不在日志）；没有新增产品级 append-only 来源记录或 who-to-fill 字段；浅色/窄屏/键盘焦点与真人可用性。
  - 后续：若要把来源记录或 who-to-fill 变成产品功能，另开卡并写 Note；不把本卡当授权。


### 2026-12-18 产品壳：默认中文、品牌与侧栏清理

**目标：** 启动即中文，英文可在设置中切换；启动壳是生意管家自己的品牌，不再是通用 DSH 开发者导航。

- 启动即默认中文，用户仍可从设置切换 English；固定 UI 文案 en/zh key 对齐。
- 侧栏顶部显示「生意管家」与自己的账本图标，页面标题/favicon 一致；不出现 deepseek HARNESS。
- 通用 Plugins / Automation tasks / 面板 More / Workspaces 头部与 folder 行不出现；保留新会话、本周三问、会话列表和设置入口。

**实现记录（2026-12-18，[产品壳卡](../../settled_issues/2026-12-18-bilingual-brand-harness-shell.md) 已归档）：**

- 变更面：bundle `cordis.patch.yml` 的 `locale.config.preference: zh`；client brand slot priority -1 与 `brandName` / `sidebarLabel` 字典；shell effect 的侧栏隐藏 CSS、document.title 与 favicon；`tools/harness.patch.yml` 禁用 `ui-plugin-manager` / `ui-schedule` / `entry-customization`。
- 截图（隔离 harness，浅色，1440×1000，默认中文）：[2026-12-18-shell-zh.png](screenshots/2026-12-18-shell-zh.png)。
- 验证：`pnpm check` 164 tests、verify、gate-negative；`pnpm probe:harness`；隔离 `pnpm probe:page` 与运行实例 `pnpm probe:page --url`。临时把 profile 的 `locale.preference` 改为 `en` 并重启，实测 English chrome 与 `Business butler` 标题；随后还原中文。
- 未验证边界：英文模式下引擎生成的理由/未知原因/口径句仍为中文；未逐项走 Settings → General → Language 的点击路径；未做真人可用性走查。


### 2026-12-26 V8.2 眼前生意盘与渐进深潜

**目标：** 去周报节拍（移除首屏「本周三问 / 周报节奏 / W51 / 规则与血缘」主门面），把默认首页还给小老板的「眼前几单生意」，同时 100% 保留并无损直通 V6.1/V7.2 全部经济引擎、多角色联审会签与规程工作室。

- **结构升级：** 默认首页改为 `DealBoardHome`（定心总调 + 跨季回款进账轴 + 钱包与单卡精确对齐 `¥3300万` + 清单/四列看板 + 4 态分段、过去已结默认折叠 + Day 0 零表冷启动）+ `DealBriefDrawer`（L1 简明账、顺口问、扑克连翻、L1 原文证据优先展示与 L2 沙盒/估价/摸底/回款/V7.2 流程入口）；静态官方 slot 严格保持 **33**，零改 `presets/deals.patch.yml`。
- **归档与依据：** [V8 眼前生意盘 issue](../../settled_issues/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) · [研究与 V8.2 原型](../owner-and-cfo-deal-centric-ux/README.md) · [V8.2 架构 Note](../../../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md)。
- **验证与视觉复核：** 独立对抗审查 `1 P0 / 5 P1 / 6 P2` 全部先红后绿修复（含 `z-index` 遮挡、快照分→元 100× 错误、钱包/单卡口径、EN 零中文泄漏），目视复核隔离 harness 5 张真机截图（`01-home.png`、`01-data-drawer.png`、`01-risk-evidence.png`、`03-evidence-original.png`、`04-backstage-studio.png`）；在线远端 LLM 多轮遵循度与真实老板可用性测试仍为未验证边界。


## 未决的界面问题（等用户/对应卡）

- 直接追问入口：02 不做（owner 2026-12-17），等后续卡另定。
- 多报价默认展示哪一笔、以上一笔还是全部列表（当前假设：单笔完整、多笔紧凑列表；待确认）。
- 演示数据标记：已由 Host `config.demo` / `DEALS_DEMO` 提供显式事实，不靠路径猜（01）。
- 规则口径确认后，数字/假设/底线条款如何随版本展示（00a 与 07）。
- 「需要谁补」的具体字段和展示（05/08）。
- 主动节奏的面板入口和状态（06 决定本卡不新增；状态看 DSH Automation tasks 页；若要加另开卡）。
- 验收反馈是否可见、如何取得同意（07 决定 V0.1 不做 UI/自动记录；纸面模板与只读工具；若要自动记录另开卡并先取得同意）。

## 验证与凭证

- 第一轮原型的视觉检查以 [round-one.png](round-one.png) 为入口（以及 `round-one.html?step=…` 的各个状态），不是 DSH 页面验证，也不是真人可用性测试。
- 2026-12-17 在无头 Chrome、1440 宽下跑过：01–08 tab 切换、03 打开原文/返回、04 数据与口径的 Excel 段、05 证据来源标签、06 节奏抽屉、07 采纳反馈按钮、08 数据与口径的回放段；均为静态原型验证，未在真实 DSH 页面/真人会话中验证。
- 后续每一步的界面变化以真实 harness 页面或真实 DSH profile 的观察为准，按 [首页浏览器检查单](../../../../docs/verification/VERIFICATION.md#首页浏览器检查单) 记录；没有浏览器控制时写「视觉未验证」，不能用组件测试替代。
- 把页面截图放在本目录并按题名页点名；测试命令、git commit 与 issue 编号写在对应实现记录里。
