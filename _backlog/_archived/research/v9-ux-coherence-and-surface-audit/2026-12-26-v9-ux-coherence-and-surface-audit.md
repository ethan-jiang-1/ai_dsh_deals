---
topic: v9-ux-coherence-and-surface-audit
intent: 系统性逐页走查生意管家全部用户可见页面、页间转化、配置中心与会话右边 VIEW 的真实运行现状，定位所有令用户困惑的 UX/UI 与信息架构问题并给出分层收口判断
---

# V9 跨页 UX/UI 现状系统性走查与防困惑诊断

> 走查时间：2026-12-26 ｜ 环境：隔离 `business-butler` 演示实例（`deals-workspace/生意管家/`，`1440×900`，中文界面，headless Chrome 实拍 35 屏，0 条 console error） ｜ 源码范围：`packages/dsh-deals-butler/src/client/`

## 一、总判断与根因画像

用户体感「**首页很好了，但配置、页间转化、右边 VIEW 等还有不少困惑**」与实机走查高度吻合。

首页「眼前生意盘」（[deal-board-view.ts](../../../../packages/dsh-deals-butler/src/client/deal-board-view.ts)）已经建立了很好的小老板心智锚点：定心总调、钱袋子、跨季回款轴、四态分类、清单/看板切换都克制清晰。但产品历史上经历五代叠层——**V1「本周三问 / 规则.json」→ V2 会话融合 / 右栏伴读台 / 决策研判 → V6.1 全幅配置中心 / 连接器 → V7.2 审单规程工作室 → V8.2 眼前生意盘**——由于后代版本主要替换了「首页门面」并保留了既有路由、面板、配置表单与旧文案，导致用户只要离开首页半步，立刻撞上 4 类系统性病灶：

1. **命名与心智分裂**：同一页面有 4 个入口 4 个名字；首页外 V1「本周三问 / Pipeline 虚高 / 高置信在途」全面复活，与首页 V8 语境断层。
2. **同功能多套平行视图打架**：同一会话内并存 **3 套** 80% 重合的右边/副 VIEW；规则编辑并存 **2 套** 互不同步的表单；已读来源并存 **2 套** 展示方式（首页「数据与口径」抽屉 vs 配置中心 Tab 2）。
3. **工程实现细节与假演示直漏给老板**：原始基点 `1200`、内部复合键 `HT-2026-047#2026-12-15#2`、代码文件名 `quote-core.ts`、工作区开发说明 `AGENTS.md`、硬编码假「用友财务」待确认方案、红队单元测试报告、英文状态值 `read` 直接暴露在用户界面。
4. **真实 UI / 逻辑缺陷**：重复事实卡、会议纪要错标「已签合同表」、双层抽屉硬叠、快捷菜单顶出视口被裁切、左下 Dock 文本硬截断、表格列与胶囊文案裁切。

---

## 二、逐页系统性走查台账

### 1. 首页「眼前生意盘」与左栏框架

**已做得好的部分**：首屏主区域信息密度克制，定心总调三颗焦点胶囊直接可点，钱袋子三格 + 跨季回款轴 + 清单/四列看板切换流畅直观，演示标记清晰。

| 严重度 | 现状与实测现象 | 用户困惑点 | 源码位置 |
|---|---|---|---|
| **P1** | 左下 Dock 主按钮文案为「规程工作室」，点击却落在 Tab 1「常用资料接入」；副标题在 `"8 表已"` 处硬截断（无省略号）；右侧无文案齿轮图标直达 Tab 4「高级与 AI 代配」。 | 名字写「规程工作室」，点开却是「常用资料接入」；文字截断显粗糙；齿轮和主卡片关系模糊。 | [cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts)、[styles.ts](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2098)、[styles.ts](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2726)（`.dbt-ledger-dock-line2` 被 `display: inline-flex` 覆盖导致 `text-overflow: ellipsis` 失效） |
| **P1** | 顶部活动条显示 `1 条活跃议题 · 0 条待拍板 · 1 条口径滞后`，紧挨下方分组标签 `在谈待拍板 (5)`；会话行徽章为 `底表变`。 | 同词异义：为什么上面写「0 条待拍板」，下面明明写「在谈待拍板 (5)」？「口径滞后」「底表变」偏内部术语。 | [session-fusion.ts](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts)、[locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts) |
| **P2** | 首页底部快捷追问条占位符仍为 `看简报顺手开口，或贴一段客户报价/纪要…`。 | 残留 V1「简报」语境，与上方「眼前生意盘」不统一。 | [locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts) |
| **P2** | 首页右上「数据与口径」抽屉与配置中心 Tab 2「已读账本与来源」展示高度重叠。 | 用户分不清核对数据该点右上「数据与口径」还是左下入口的 Tab 2。 | [index.ts](../../../../packages/dsh-deals-butler/src/client/index.ts)、[config-hub-view.ts](../../../../packages/dsh-deals-butler/src/client/config-hub-view.ts) |

### 2. 单子详情抽屉、原文抽屉与智能路由弹窗

| 严重度 | 现状与实测现象 | 用户困惑点 | 源码位置 |
|---|---|---|---|
| **P0** | **重复事实卡**：无正式报价的在谈单（如北岸医院）与探索单（如海川新材）同时渲染两张标题均为 `眼下卡点与风险` 的卡片；北岸医院两张卡正文完全一字不差（`合同条款待法务；质保年限有争议`）。 | 明显像页面出错或漏了什么信息，破坏对判断结果的信任。 | [deal-brief-drawer.ts](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts)（构建 `factItems` 时未按有无 `quoteSummary` 互斥，连续两次 push `drawerFactStatus`） |
| **P0** | **会议纪要错标「已签合同表」**：`原始资料/2026-12-15-北岸医院-合同沟通.md` 在尚未出正式报价、尚未签约的商机抽屉里被标成 `已签合同表 · 第 1 段`。 | 老板误以为「已经签过合同了？」，属于事实性标签误导。 | [deal-brief-drawer.ts](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts)（`friendlySourceLabel` 先判断 `file.includes('合同')` 再判断 `kind === 'document'`） |
| **P1** | **双层右侧抽屉硬叠 + 依据 3 次重复**：从单子抽屉点「看完整原文」，会再叠出一层 430px 证据抽屉，把单子抽屉切半露在背后形成 4 栏碎片；同时 `deal.evidences` 未按 `(file, locator)` 去重，同一行 `商机登记表 · 第 2 行` 连续出现 3 条原始分号串，原表表格金额未格式化且横向裁切。 | 屏幕被切成左列表 + 灰背景 + 半张单子抽屉 + 原文抽屉 4 块，视觉压迫重；同一条依据重复出现 3 次。 | [index.ts](../../../../packages/dsh-deals-butler/src/client/index.ts)、[deal-brief-drawer.ts](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts)、[evidence-workbench.ts](../../../../packages/dsh-deals-butler/src/client/evidence-workbench.ts) |
| **P1** | **金额口径混用 & 动作预期不清**：同一抽屉混用 `¥1200万`、`¥750,000.00`、`¥9,135,165.65`、`¥1,750,000`；宁海化工「催款核对提纲（只读草稿）」按钮却叫 `复制底牌`；主蓝按钮 `按本类生意流程真跑一遍` 未明示点击后会跳进 AI 对话（且可能触发路由弹窗）。 | 老板需要心算对齐「万」和「元」；催款提纲不是谈判底牌；点击主按钮后跳转预期突兀。 | [deal-brief-drawer.ts](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts)、[locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts) |
| **P2** | `SmartRouterModal` 副标题写 `无需手动选草稿模式。可续聊上次上下文…`；已有会话标题被硬截成 `试算结`。 | 老板不知道什么是「草稿模式」，半截标题显生硬。 | [session-fusion.ts](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts)、[locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts) |

### 3. 配置中心 / 审单规程工作室与原生 Settings（全站困惑最重区域）

| 严重度 | 现状与实测现象 | 用户困惑点 | 源码位置 |
|---|---|---|---|
| **P0** | **4 个入口 4 个名字 + 错位返回标签**：① 首页顶栏 `我的标准与规程`（落 Tab 3）；② 左下 Dock `规程工作室`（落 Tab 1）；③ 齿轮 `进入高级配置`（落 Tab 4）；④ 原生 Settings `打开全幅「资料与配置中心」`。而页面深色顶栏叫 `审单规程工作室`，左上返回按钮写死 `← 返回日常审单`，Tab 3 右上 `回前台看此类跑单 →` 实际只是普通返回并不按当前模型筛选。 | 用户完全无法建立「这是一个页面」的心智模型，且被「回前台看此类跑单」承诺误导。 | [index.ts](../../../../packages/dsh-deals-butler/src/client/index.ts)、[cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts)、[config-hub-view.ts](../../../../packages/dsh-deals-butler/src/client/config-hub-view.ts)、[archetype-hub-view.ts](../../../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts) |
| **P0** | **致命输入陷阱：百分比标签配基点输入框**：Tab 3「定制本类规矩」上方标签写 `底线毛利率 12%`、`目标毛利率 18%`、`最低首付比例 30%`，下方 `<input type="number">` 却直接显示和接收原始基点 `1200`、`1800`、`3000`。 | 老板想改成 15% 顺手输 `15`，实际会被当成 **`0.15%`**（缩小 100 倍），极其危险。 | [archetype-hub-view.ts](../../../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts) |
| **P0** | **同一页堆叠两套互不同步的规则编辑器**：Tab 3 上半段是 V7.2 `ArchetypeHubView`（基点输入 + 一键保存生效 + 折叠顾问 JSON）；下半段直接接出 V1 `rulesBody`，并列渲染两张同名 `规则.json 实时整数口径预览` 卡片（百分数输入 `12`/`18` + 裸露整块 JSON + 要求手动下载保存 + 泄露 `高置信在途`、`tools/deals/export-overlay.ts`）。 | 用户懵了：「改毛利率到底改上面还是下面？上面点保存就能生效，下面为什么还要下载 `规则.json`？为什么两边数字不联动？」 | [customization-view.ts](../../../../packages/dsh-deals-butler/src/client/customization-view.ts) |
| **P1** | **Tab 1「常用资料接入」5 张卡片全灰禁用无原因说明 + 重复按钮**：腾讯文档、企微、飞书、钉钉、腾讯会议 5 个大按钮全部 `disabled` 却无可见原因（仅藏在 hover `title`）；`让 AI 帮我接 →` 在第 6 张卡和页脚连续出现两次。 | 点不了也不知道是「没装插件」「没联网」还是「版本不支持」；页脚两个按钮与上面重复。 | [connector-intake-view.ts](../../../../packages/dsh-deals-butler/src/client/connector-intake-view.ts) |
| **P1** | **Tab 4 默认躺着写死的假「用友财务」方案 + 工程红队自检台**：用户从未提问就看到「待确认生效」的 `用友财务 · 只读回款查询方案` 及原始工具名 `query_receivables`/`create_voucher`；切到「高级控制台」后又套 4 层子 Tab，其中「字段与单位映射」只是写死的样例表（「单子叫啥」），「只读防火墙与红队」完全是工程单元测试报告。 | 让人误以为「系统已经扫到了我家的用友财务？」或「这是还没接通的演示假页面？」 | [config-bay-view.ts](../../../../packages/dsh-deals-butler/src/client/config-bay-view.ts)、[connector-model.ts](../../../../packages/dsh-deals-butler/src/client/connector-model.ts) |
| **P1** | **Tab 2 / Tab 3 / 原生 Settings 的状态冲突与工程词泄漏**：Tab 2 露出英文状态 `read`；Tab 3 卡片 `01` 标 `已定制` 但上方总徽章标 `随包默认`（`deals-workspace/生意管家/定制叠加/` 目录本身不存在）；Tab 3 出现双斜杠 `原始资料/ / 报价/ / 销售/`、源码文件名 `quote-core.ts`、工程词 `宿主确定性算账与守恒裁判` / `结构化输出符合契约` / `4/4 会计守恒`；原生 Settings 文案写着开发者变更日志（`资料与配置已升级至全幅工作区 · 为避免在窄弹窗内挤压表格或叠出双层弹窗…`）。 | 像工程调试台拼进产品页面，普通用户读不懂也不敢点。 | [customization-view.ts](../../../../packages/dsh-deals-butler/src/client/customization-view.ts)、[archetype-hub-view.ts](../../../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts)、[cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts)、[locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts) |

### 4. 页间转化与会话页（空白 Hero + 快捷菜单 + 活跃会话）

| 严重度 | 现状与实测现象 | 用户困惑点 | 源码位置 |
|---|---|---|---|
| **P0** | **内部复合主键直接渲染给用户**：`HT-2026-047#2026-12-15#2` 同时出现在新会话第 3 张 Hero 卡、右栏伴读台列表、决策研判总览卡片上。 | 用户看不明白 `#2026-12-15#2` 是什么乱码，显粗糙且漏内部实现。 | [cockpit-seams.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-seams.ts#L43)、[session-fusion.ts](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts)、[cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts)、[session-desk-view.ts](../../../../packages/dsh-deals-butler/src/client/session-desk-view.ts) |
| **P0** | **输入框「快捷」弹出菜单向上顶出视口被裁切**：空白会话页点击 `快捷`，弹层顶部第一组命令被视口上边切掉。 | 用户看不到菜单最上面的标题与第一项指令，以为布局坏了。 | [styles.ts](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2053)（`.dbt-input-popover` 在 Hero 居中输入框场景未限制高度与动态翻转方向） |
| **P1** | **新会话 Hero 穿越回 V1「本周三问」且顶着宿主标语**：上方是宿主 `探索未至之境 预览版`，脉搏条写 `2026Q4 缺口 850 万 · 危险商机 4 · 破底线报价 1 · 看本周三问 →`，Hero 卡片写 `Pipeline 虚高`，`⚡` 快捷舱写 `本周三问只读周检`。 | 和首页「眼前生意盘（已排期应收 ¥490 万 / 在谈盘子 ¥3300 万）」像两个不同产品，数字口径之间无衔接说明。 | [session-fusion.ts](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts)、[cockpit-seams.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-seams.ts)、[locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts) |
| **P1** | **入口重叠 & 顶栏回跳胶囊截断**：左栏 `新会话` + `⚡` 与 Hero 3 卡重复；左栏同时露出 `deals-workspace` 与 `默认工作区`；活跃会话顶栏胶囊 `江北机场智慧运维一期 (BJ-2026-1201) ...` 把 `↗ 回首页` 裁进省略号；输入框左端 `+` 与 `快捷` 两个入口语义重叠，且暴露 `/deals-weekly`、`/sandbox`。 | 找不到回首页按钮；不知道 `+` 和 `快捷` 区别是什么；不知道为什么多了个空的 `默认工作区`。 | [session-fusion.ts](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts)、[cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts)、[locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts) |

### 5. 右边 VIEW 三套平行副视图（伴读工作台 × 会话面板 × 顶部决策研判）

这是用户体感「右边 VIEW 多少还是有 UX/UI 问题」的核心症结——**不是某个按钮歪了，而是同一件事情长出了 3 套平行界面**。

| 严重度 | 现状与实测现象 | 用户困惑点 | 源码位置 |
|---|---|---|---|
| **P0** | **3 套 80% 重合的副视图并存**：① 顶部视图切换 `对话 | 决策研判`；② 右上角宿主会话面板里的 `本单账本`（按钮叫 `回到本周三问对应卡片 ↗`）；③ 右侧边栏「伴读工作台」（含 `开始`、`本单台账`、`报价谈判沙盒`、`原始资料库`、`证据`）。仅「本单账本」和「本单台账」就只差一个字，右上角并排 3 个图标令用户不知点哪一个。 | 用户完全搞不懂这三个入口的分工区别——查这单风险、算报价、看证据到底去哪个 View？ | [cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts)、[session-desk-view.ts](../../../../packages/dsh-deals-butler/src/client/session-desk-view.ts)、[session-fusion.ts](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts) |
| **P0** | **左右「照镜子」重复 + IDE 式 Tab 堆积**：在空白会话点「伴读台」先落在 `开始` 引导页，把左侧 Hero 刚看过的 3 个 KPI 和 3 张关注卡在右边原样重画一遍；随后每点一次就新增 Tab，`开始 | 文件 | 本单台账 | 报价谈判沙盒 | 证据` 堆出 5 个不可直觉理解的 Tab。 | 刚在左边看到的数字，点开右边又看一遍一模一样的；Tab 越开越多，像回到了写代码的编辑器。 | [cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts) |
| **P1** | **「原始资料库」直接打开宿主 `文件` Tab，越界暴露 `AGENTS.md` / `README.md` 与本机绝对路径**：点击「原始资料库 (18 份资料)」看到的不是业务目录 `生意管家/`，而是工作区根目录（直接列出 `AGENTS.md`、`README.md`）。 | 老板困惑「这些英文文档跟我做生意有什么关系？」，也违背「工作区说明不是业务指令」的清爽边界。 | [cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts) |
| **P1** | **布局挤压与裁切**：① 打开 640px 右栏后，左侧 Hero 三卡被挤成 2+1 错位列；② 右栏「报价谈判沙盒」信息过重，把底部的结论与「填入对话草稿」按钮挤出首屏；③ 右栏「证据」原表表格最右列（`人天单价`）被硬裁断；④ 顶部切到 `决策研判` 时，底部的漂移横幅被截半截。 | 右栏像把完整大页面硬塞进窄抽屉里；关键操作与关键数字被裁掉。 | [styles.ts](../../../../packages/dsh-deals-butler/src/client/styles.ts)、[session-desk-view.ts](../../../../packages/dsh-deals-butler/src/client/session-desk-view.ts)、[cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts) |

---

## 三、分层收口建议（Wave A / Wave B / Wave C）

建议按**风险由小到大、收益由直接到结构**分三波推进，不一次推翻全部：

### Wave A：止血纠偏（零信息架构争议，纯修真 Bug / 误导 / 截断 / 漏词）

1. 修复 `DealBriefDrawer` 重复渲染两张 `眼下卡点与风险` 卡片。
2. 修复 `friendlySourceLabel` 判断顺序：先判 `kind === 'document'`，禁止把会议纪要错标为 `已签合同表`。
3. 对 `deal.evidences` 按 `(file, locator)` 去重，消除同一行 `商机登记表 · 第 2 行` 连续出现 3 次；原表金额补格式化。
4. 修复 Tab 3 `ArchetypeHubView` 百分比字段输入框：对外只展示/编辑百分数（`12` / `18` / `30`），提交与预览层再换算回整数基点（`1200` / `1800` / `3000`），彻底杜绝输 `15` 变 `0.15%` 的陷阱。
5. 对所有面向用户的显示层剥离复合主键 `#YYYY-MM-DD#N`（只保留展示 `HT-2026-047 · 2026-12-15`），内部继续保留复合键做路由匹配。
6. 修复 `.dbt-input-popover` 向上溢出视口裁切（增加动态视口上下定位/最大高度与内滚动）。
7. 修复左下 Dock `.dbt-ledger-dock-line2` 的 `inline-flex` 截断缺陷，确保完整显示或优雅省略。
8. 修复活跃会话顶栏返回胶囊截断，确保 `← 回首页` 固定可见（只省略项目名称部分）。
9. 清除直接漏出的工程/错位词：Tab 2 英文 `read`、双斜杠 `原始资料/ / 报价/ / 销售/`、`quote-core.ts`、`Pipeline 虚高`、`复制底牌`（改为 `复制催款提纲`）、Tab 3 `已定制` 与总徽章 `随包默认` 冲突。
10. 给 Tab 1「常用资料接入」5 张禁用卡片补明文原因标签（如「暂未安装连接器」），去掉页脚重复的 `让 AI 帮我接 →`。

### Wave B：配置中心与抽屉瘦身（统一心智、去掉假方案与双套编辑器）

1. **统一配置中心命名与跳转**：4 个入口收口为统一名词（例如统一叫「资料与规程」或「资料与规则」），左上返回文案按来源动态展示（`← 返回眼前生意` / `← 返回当前对话`），修正或实装 `回前台看此类跑单 →`。
2. **消除 Tab 3 双重规则编辑器**：将旧 V1 `rulesBody`（「规则.json 实时整数口径预览」）合并/下沉进折叠的「顾问导出与底层 JSON」区，老板主视图只保留一套统一的百分数规则编辑与实时保存按钮。
3. **清理 Tab 4 假演示与受众错位**：移除未提问就默认出现的假「用友财务」待确认方案（改为干净的空态引导或明确标「示例演练」）；评估把「红队自检 / 字段映射样例」收纳进折叠的「IT 诊断与导出」区。
4. **重写原生 Settings 简介文案**：去掉面向开发者的变更日志口吻，改为简洁的当前状态 + 一键跳转入口。
5. **消除双层右侧抽屉硬叠**：在 `DealBriefDrawer` 内点「看完整原文」改为抽屉内原地切换/二级视图（带 `← 返回单子详情`），不再在单子抽屉之上再叠一层 430px 抽屉把背景切成 4 栏碎片；同时统一抽屉内的金额显示格式。

### Wave C：会话页与右边 VIEW 架构重塑（三套并一套，全面对齐 V8）

1. **给 3 套右边 VIEW 做减法与明确分工**（推荐方案）：
   - **保留并做实**：顶部 `对话 | 决策研判`（宽画布深潜视角：总览 / 本单沙盒 / 多角色联审会签单）。
   - **做薄或收敛**：右栏「伴读台」去掉重复左侧 Hero 的 `开始` 引导页，打开直接展示「当前焦点单子台账 / 报价试算 / 原文证据」3 个固定锚定 Tab（不再无限堆叠 Tab），且「原始资料库」默认定位到 `生意管家/` 子目录而不是工作区根（屏蔽 `AGENTS.md`/`README.md`）。
   - **合并消除重名**：宿主会话面板里的 `本单账本` 与右栏 `本单台账` 合并去重（保留轻量关联会话与快捷跳转，去掉重复 4 格 KPI 与「回到本周三问对应卡片」）。
2. **会话页 Hero 与术语全面对齐 V8**：
   - 将脉搏条、`⚡` 快捷菜单、Hero 副文案、活动条「待拍板」撞词、底部追问条统一收口到 V8「眼前生意盘」语言体系，解释清楚「本季目标缺口（签约维度）」与首页「已排期应收（现金维度）」的区别，不再出现「本周三问 / 简报 / 底表变 / 口径滞后」。
   - 左栏只保留必要工作区，收起或明确区分 `快捷` 与宿主 `+` 的职责。
3. **补齐 V9 原型底站**：若用户批准 Wave B / Wave C，按 [research/README.md](../README.md) 规范在本目录产出单文件离线可交互 HTML 原型（`prototype/*.html`）与 headless Chrome E2E 断言，定稿后再 promote 成执行 issue。

---

## 四、待用户拍板的 4 个核心取舍问题

1. **推进节奏**：先直接按 **Wave A（10 项纯止血修复）** 立卡落地，还是先把 Wave A/B/C 打包在 V9 原型里一次对齐再动手？（**建议**：Wave A 零争议可先行；Wave B/C 动结构，先定下面的 2–4。）
2. **右边 VIEW 三套留哪几套**？
   - 选项 A（推荐）：顶部 `对话 | 决策研判`（宽屏深潜）+ 右栏伴读台直达当前单子（固定 `台账 / 沙盒 / 资料` 3 格，取消 `开始` 照镜子页），同时精简右上会话面板避免与「本单台账」重名。
   - 选项 B：彻底去掉顶部 `决策研判` 切换，把会签单与沙盒全部收进右栏（更简单，但窄屏/640px 宽会非常局促）。
3. **Tab 4 的假「用友财务」方案与「红队自检台」怎么处理**？
   - 选项 A（推荐）：默认清空假方案，改成清晰的「暂未接入外部系统」+ 真实提问触发；「红队自检」收进折叠的「IT 诊断」区。
   - 选项 B：保留但明确打上「交互演练示例（非真实数据）」徽标，避免老板误会。
4. **统一配置中心命名与 Tab 1 禁用卡片策略**？
   - 统一入口名建议：「**资料与规程**」或「**资料与规则**」（顶栏、左下 Dock、页面大标题全站一致）；Tab 1 未安装的 5 个办公软件卡片建议明示「暂未启用」并把它们收在折叠的「更多可扩展来源」或明确展示灰态原因标签。
