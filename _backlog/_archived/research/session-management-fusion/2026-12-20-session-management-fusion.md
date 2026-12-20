---
topic: session-management-fusion
intent: 基于本仓代码与运行版 DSH 0.3.0-rc.4 真实源码，以老板一周心流、3个月规模膨胀、信任防呆与共享 DSH 用户多视角换位思考，系统诊断「新会话」与「会话管理」的 7 处源码根因，提出「零整理的经营议题活体网络」突破性范式、4 项伪突破排雷、DSH 原生落点、三路径架构对比、7 类逃逸面预演与 4 项待拍板决策
---

# 新会话自然融合与突破性会话管理：系统性架构与产品思考

> 调研日期：2026-12-20 ｜ 依据版本：本仓当前 `master` + 本机运行版 `@deepseek-ai/dsh@0.3.0-rc.4`（下文 `$DSH` 均指 `/Users/bowhead/.nvm/versions/node/v24.23.0/lib/node_modules/@deepseek-ai/dsh`，包路径在其 `node_modules/@deepseek-ai/` 下）。
>
> 本文是一次**只读调研与第一性原理推敲**，不修改任何插件代码、preset、文档合同或 DSH profile。相关现行合同见 [产品意图](../../../../docs/product/PRODUCT.md)、[系统架构](../../../../docs/design/ARCHITECTURE.md)、[路线图](../../../../docs/product/ROADMAP.md) 与 [会话桥与证据工作台 Note](../../../../notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md)。
>
> **执行与原型入口**：[00 会话融合总计划](../../settled_issues/2026-12-20-00-session-fusion-plan.md)（待用户拍板） · [可交互 HTML 原型](prototype/session-fusion-prototype.html) · [原型说明与迁入避坑表](prototype/README.md#迁入正式插件对照与避坑表0104-执行必读)。

## 按执行卡快速导航（00–04 速查）

新会话 Agent 接手任一会话融合 issue 卡时，无需通读全文；先按本表直达对应研究章节、原型文件、迁入避坑表与目标截图：

| 序号 / 卡片 | 必读研究章节 | 原型参考文件 | 目标截图 |
|---|---|---|---|
| [00 会话融合总计划](../../settled_issues/2026-12-20-00-session-fusion-plan.md) | [§二 源码级诊断](#二源码级诊断7-处结构性割裂全部核对实码) · [§六 三条架构路径对比](#六三条架构路径对比与推荐演进方案) · [§七 反例预演](#七反例与逃逸面预演7-类高危失败面与防线) · [§八 待拍板清单](#八需要用户拍板的-4-个关键决策点) | [prototype/README.md](prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · [session-fusion-prototype.html](prototype/session-fusion-prototype.html) | 按 `01–04` 子集查看 |
| [01 专属壳默认预设与搜索恢复](../../settled_issues/2026-12-20-01-session-shell-defaults-and-search.md) | [§1.5 空间与共享边界](#15-信任防呆空间体验与共享-dsh-用户视角) · [§二 源码级诊断](#二源码级诊断7-处结构性割裂全部核对实码) · [§五.1 Host 配置](#51-配置与-host-侧原生能力) · [§6.1 双层解耦铁律](#61-双层解耦铁律专属壳-vs-共享插件) | [prototype/README.md](prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · [styles.ts](prototype/styles.ts) · [app.ts](prototype/app.ts) | [07-phase1-slot-xray.png](prototype/screenshots/07-phase1-slot-xray.png) · [08-current-pain-contrast.png](prototype/screenshots/08-current-pain-contrast.png) · [09-dark-theme-rail.png](prototype/screenshots/09-dark-theme-rail.png) |
| [02 活议题发起台与粘贴即识别](../../settled_issues/2026-12-20-02-intent-launcher-and-paste-to-anchor.md) | [§1.2 触发场景](#12-老板发起对话的-3-种真实触发场景不是只有一种) · [§3.1 五大设计原则](#31-五大突破性设计原则) · [§3.2 二三轮增量](#32-二轮深度推敲增量已在可交互-html-原型中具象表达) · [§5.2 官方槽位矩阵](#52-client-侧-11-组官方槽位矩阵) | [sessions-model.ts](prototype/sessions-model.ts) · [app.ts](prototype/app.ts) · [styles.ts](prototype/styles.ts) | [01-launcher-phase2-light.png](prototype/screenshots/01-launcher-phase2-light.png) · [02-paste-to-anchor-light.png](prototype/screenshots/02-paste-to-anchor-light.png) · [10-mobile-390.png](prototype/screenshots/10-mobile-390.png) |
| [03 智能路由、双向回链与漂移灯](../../settled_issues/2026-12-20-03-smart-router-bidirectional-links-and-drift.md) | [§3.1 五大设计原则](#31-五大突破性设计原则) · [§五 DSH 原生能力底座](#五dsh-030-rc4-原生能力底座实盘盘点与-4-处上游边界) · [§七 反例预演](#七反例与逃逸面预演7-类高危失败面与防线) | [sessions-model.ts](prototype/sessions-model.ts) · [app.ts](prototype/app.ts) · [extract-snapshot.ts](prototype/extract-snapshot.ts) | [03-active-session-evidence.png](prototype/screenshots/03-active-session-evidence.png) · [04-drift-banner-12-20.png](prototype/screenshots/04-drift-banner-12-20.png) · [05-brief-smart-router.png](prototype/screenshots/05-brief-smart-router.png) |
| [04 侧栏活水代谢与按事聚合卷宗](../../settled_issues/2026-12-20-04-matter-dossiers-sidebar-and-metabolism.md) | [§1.4 3个月压力测试](#14-三个月后的规模压力测试80-条会话的真实世界) · [§3.1 五大设计原则](#31-五大突破性设计原则) · [§四 伪突破排雷](#四反复推敲与红蓝自审主动排掉-4-个诱人但必翻车的伪突破) | [sessions-model.ts](prototype/sessions-model.ts) · [styles.ts](prototype/styles.ts) · [app.ts](prototype/app.ts) | [06-scale-3months-search.png](prototype/screenshots/06-scale-3months-search.png) · [07-phase1-slot-xray.png](prototype/screenshots/07-phase1-slot-xray.png) · [01-launcher-phase2-light.png](prototype/screenshots/01-launcher-phase2-light.png) |

---

## 一、换位思考：把工程视角放下，站进三个真实角色的鞋子里

在翻任何扩展位和代码之前，先把“熟悉 DSH 机制的工程师”视角彻底关掉，站回**老板本人、三个月后的重度使用者、以及共享 DSH 环境的管理员**三个真实角色，走一遍真实的一周和真实的一个季度。

### 1.1 老板真实一周的 4 个卡壳瞬间

| 时间与场景 | 老板的真实意图与心理预期 | 当前系统的真实反应 | 心理落差与信任损耗 |
|---|---|---|---|
| **周一 08:25 · 例会前 5 分钟** | 看完「本周三问」发现 Q4 缺口 850 万、岚山港 4 红灯。想随口问管家“今天早会先点谁的名”，顺手点左上角**「新会话」**（或想回首页点了左上角「生意管家」Logo）。 | 点「新会话」（或点品牌区）直接掉进 **DSH 通用编程页**：小鲸鱼动画、「探索未至之境 · 预览版」、「选择工作区（默认工作区）」、预设默认选中 **Standard（编程助手）**、输入框写着 **「描述你想要构建的内容」**。 | **一秒穿帮。** 老板刚进入经营决策心流，瞬间被打回“程序员软件”；还要猜什么是工作区、什么是预设，也不知道它读没读到自家账本。 |
| **周二 14:40 · 客户压价电话刚挂** | 刚在首页报价沙盒里把江北机场（`BJ-2026-1201`）试算到 920 万/首付 30%，点「带入会话核查」进入草稿。还没发出去，顺手回首页想核一眼岚山港风险，点「在会话中追问」。 | 底层**只复用同一个空白会话**，且默认 `whenDraftExists: 'keep'`；新点的岚山港追问被旧草稿静默挡住。而“草稿处理：保留 / 追加 / 替换”这个下拉框还藏在「周报节奏」子视图里。 | **心智摩擦。** 老板只是想同时核两件事，系统却逼他理解“唯一空白草稿槽冲突”这种工程实现细节。 |
| **周三 11:10 · 想翻上周结论与归档** | 记得昨天和管家核过岚山港与宁海化工，想续聊；顺便找一条上月归档的会话，再搜一下“垫资 180 天”是在哪次聊过。 | 左侧列表排着一串长得一模一样的 **「请用「生意管家」只读复核商机…」「请用「生意管家」只读核查报价…」**；**搜索框被 CSS 隐藏了**；**归档筛选被 CSS 隐藏了**（错过 toast 就永久找不回）；全文搜索默认关闭。 | **会话沦为一次性纸屑。** 聊完就沉底、分不清、搜不到、归档即黑洞——谈不上“管理”。 |
| **周五 16:30 · 底表更新后复盘** | 销售刚更新了《商机台账.xlsx》，老板打开周一聊过的岚山港会话想接着问，或回首页看岚山港卡片。 | 首页卡片完全不知道“这单周一已聊过 3 轮”；老会话里也毫无提示“底表已更新，当时讨论的数字已滞后”，且没有一键跳回首页对应商机/报价沙盒的回程口。 | **账本和对话彻底断联。** 首页是一份静态周报，会话是一堆失忆聊天框，两张皮各跑各的。 |

### 1.2 老板发起对话的 3 种真实触发场景（不是只有一种！）

做产品设计最容易犯的错，是把「新会话」想象成单一入口。换位到老板的真实工作流，发起对话其实分三类，诉求完全不同：

| 场景 | 大致占比 | 真实触发动作 | 「新会话」最该提供什么 | 最忌讳什么 |
|---|---|---|---|---|
| **场景 A：看账本顺手深挖** | ~60% | 在「本周三问」看到某商机红灯、某笔报价破底线，点「追问 / 带入会话核查」。 | **续聊优先 + 对象自动锚定**：有近期未归档会话就接着聊，不丢前序谈判脉络；没有才新开。 | 每次都丢进空窗口重头解释背景，或被无关未发草稿卡住。 |
| **场景 B：带着外部突发新信息倒进来** | ~25% | 刚挂客户压价电话、刚拿到会议纪要或一份新报价表，点「新会话」想**立刻粘贴文字或拖文件**，让管家结合账本算账。 | **极速可输可拖的主输入框 + 克制辅助**（一行账本脉搏 + 3 个最急筹码 + 可选对象锚定器）。 | 把首页重卡片原样再抄一遍，把输入框挤到首屏以下，逼用户先选分类才能开口。 |
| **场景 C：周期性例行复盘** | ~15% | 周一晨检 / 周中复核 / 周五快照复盘。 | **按周次形成时间线**，本周置顶可读，进入下周后自然退潮不霸屏。 | 12 周之后 36 条周检和活商机搅成一团，淹没真正待拍板的事。 |

### 1.3 换位思考的第一条铁律：「零整理」是「零录入」的必然推论

[产品意图](../../../../docs/product/PRODUCT.md) 的第一设计约束是**「零录入：不要求任何人填表」**。换位到老板视角，在会话管理上有一个同等强度的推论：

> **老板绝对不会主动“整理会话”。**
> 老板不会像程序员维护 Git 分支一样，给每次对话起规范标题、打业务标签、建分类文件夹、理解“工作区 vs 预设”、选“草稿保留/追加/替换”，或者定期清理归档。
> **任何把“分类、命名、切工作区、处理草稿冲突”推给用户的会话管理，上线两周必烂成一坨无法回看的聊天流水账。**

因此，突破性思考的方向绝不是“给老板加更多管理按钮、标签栏和文件夹树”，恰恰相反：
**让系统替老板消化全部组织成本——自动归位、自动命名、自动关联账本对象、自动感知底表变更、自动浮现待拍板事项、用完轻点退潮归档。**

### 1.4 三个月后的规模压力测试（80 条会话的真实世界）

把时间快进 3 个月，想象一位真正每周用 3 次的老板，左侧会话列表里已经攒了大约 **80 条会话**：
- 12 周的例行周检（12–36 条）
- 25 条已经赢单或丢单的历史商机核查
- 30 条早已报完或放弃的旧报价试算
- 13 条**当前仍在途、本周真正要盯的活商机/活报价**

放在现在的默认时间倒序列表里，再叠加 `SESSION_WATERMARK_BASE = 5`（默认折叠 5 条以外的会话），会发生什么？
- 上周刚聊过的一条活商机，会被本周 6 次临时追问和 3 次周检直接顶出折叠区；
- 已经签完或丢掉的旧单，依然在视觉权重上和“明天要投标的 8.86% 破底线报价”平起平坐；
- 12 条「周一晨检」长得一模一样，根本想不起哪周讨论过宁海化工回款争议。

**由此导出「活水代谢」原则**：
- **活议题自然上浮**（运行中、等待 `ask_user_question` 拍板、未读回复、或关联本周红灯/破底线对象）；
- **周期周检自动退潮**（仅本周/最近 1 期醒目，旧周检安静沉入时间线或可搜历史）；
- **已结案商机礼貌建议归档**（当底表里某商机变为已签/已丢，悬停或列表轻声提示“该单已结案，可归档收纳”，**绝不擅自替老板删除或归档**）。

### 1.5 信任防呆、空间体验与共享 DSH 用户视角

- **信任与审计底线**：老板最怕的不是“功能少”，而是**错把旧数字当现状**（周三改了表，周五打开周一的会话继续算账却毫不知情），或**未发送的敏感谈判草稿被静默覆盖**。系统同时绝不能为了“看起来永远最新”而去篡改历史会话消息——那是毁掉证据链与审计真相。
- **窄栏 / 折叠态空间压力测试**：当前 [styles.ts](../../../../packages/dsh-deals-butler/src/client/styles.ts) 隐藏了宽栏的 `[data-sidebar-workspace-header]`，却没有隐藏窄栏 rail 的独立搜索按钮（`WorkspaceBrowser.tsx:1368` 附近，位于 `sectionHeader` 之外）。结果用户点窄栏的放大镜展开侧栏后，搜索输入框压根不可见，变成一个**货真价实的死按钮**。
- **共享 DSH profile 的礼貌边界**：`@local/dsh-deals-butler` 是标准 DSH bundle。除了通过 `pnpm start` 运行的**独立生意管家产品壳**，未来也可能装进某个同时包含编程 preset 的共享 DSH profile。**绝对不能在共享 profile 里劫持别人的默认编程预设、破坏别人的工作区树，或污染非 `deals` 会话的空白页。**

---

## 二、源码级诊断：7 处结构性割裂（全部核对实码）

以下 7 项问题全部逐行核对本仓与运行版 DSH `0.3.0-rc.4` 真实源码，无一处猜测：

| # | 割裂现象 | 源码级根因（已核对位置） | 真实后果 |
|---|---|---|---|
| **1** | **双入口通往两个世界（身份穿帮）** | `$DSH/node_modules/@deepseek-ai/dsh-web-app/cordis.patch.yml:711-714` 将 `agent-preset-registry.config.default` 设为 `standard`（编程助手），并预装 `standard / chat / ptc / minimal / cordis` 五套预设；本仓 [cordis.patch.yml](../../../../packages/dsh-deals-butler/cordis.patch.yml) 与 [harness.patch.yml](../../../../tools/harness.patch.yml) 均未配置默认 preset。首页按钮走 [session-bridge.ts](../../../../packages/dsh-deals-butler/src/client/session-bridge.ts) 的 `launchDealsSession()`（带 `agentPreset: 'deals'` + `expectedWorkspaceDir`），而侧栏「新会话」按钮与品牌区点击（`$DSH/node_modules/@deepseek-ai/dsh-client-ui-sidebar/src/client/SidebarRoot.tsx:194,314,332`）均调用无参 `uiWorkspace.startSession()`。 | 点侧栏「新会话」或点左上角品牌区，直接掉回 `standard` 编程助手 + 冷启动自动创建的 `~/Documents/deepseek-harness/default-workspace`（`$DSH/node_modules/@deepseek-ai/dsh-api-workspace-controller/src/default-directory.ts:76`、`$DSH/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/navigation.ts:520`）+ 鲸鱼动效 +「探索未至之境 · 预览版」（`EmptyHero.tsx:157`、`dsh-client-ui-conversation/src/client/locales.ts:76-77`）+「描述你想要构建的内容」（`locales.ts:24`）。 |
| **2** | **CSS 粗暴隐藏把原生会话管理打残** | [styles.ts](../../../../packages/dsh-deals-butler/src/client/styles.ts) L799-802 的 `SHELL_CSS` 写死了 `[data-sidebar-workspace-header] { display: none !important; }` 与 `[data-row-key^="workspace:"] { display: none !important; }`（源自 [2026-12-18 产品壳卡](../../settled_issues/2026-12-18-bilingual-brand-harness-shell.md) 的侧栏瘦身折中）。对照 `$DSH/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/rows/WorkspaceBrowser.tsx:1268,1300,1333`，整个搜索输入框与 `ViewOptionsMenu` 都长在 `data-sidebar-workspace-header` 内部。 | ① 宽栏下**会话搜索框彻底失踪**，窄栏 rail 搜索图标变成展开后无输入框的死按钮；② **归档筛选彻底失踪**，错过瞬态 toast 后归档即永久黑洞；③ 默认 `groupBy: 'workspace'` 下工作区一旦被折叠，其下会话凭空消失且无法展开；多工作区混排无分界，每满 5 条（`SESSION_WATERMARK_BASE = 5`，`WorkspaceBrowser.tsx:58`）突然冒出「展开其余 N 个会话」。 |
| **3** | **单空白会话复用与多议题并行冲突** | `UiWorkspaceService.connectBlank`（`$DSH/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/navigation.ts:241-251`）按「每个 Workspace 复用第一个匹配 preset 的未归档 blank 会话」设计。为此 [session-bridge.ts](../../../../packages/dsh-deals-butler/src/client/session-bridge.ts) L26,37,92,150-159 与 [index.ts](../../../../packages/dsh-deals-butler/src/client/index.ts) L717,898,971,980 引入 `draftMode: 'keep' \| 'append' \| 'replace'`。 | 老板连续点两个不同对象的追问会撞在同一空白草稿槽里；默认 `keep` 会让第二次点击被旧草稿默默挡住；更糟的是草稿模式下拉框只放在 `RhythmView`（周报节奏）子页里，在主晨报页连切都切不到。 |
| **4** | **会话标题高度撞脸、行信息密度极低** | [session-bridge.ts](../../../../packages/dsh-deals-butler/src/client/session-bridge.ts) L97-111 生成的预填文本全以固定套话开头：`请用「生意管家」只读核查报价…` / `请用「生意管家」只读复核商机…`。未注册自定义 `sessionTitle` 提供者时，经默认 `fallbackSessionTitle` 截断，侧栏标题前半段高度撞脸；右键菜单仍保留开发项「复制 Session ID」（`$DSH/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/session-actions/context-menus.tsx:73`）。 | 侧栏排出一串几乎一样的「请用「生意管家」只读…」，肉眼完全无法区分江北机场、岚山港和周一晨检。 |
| **5** | **全文历史搜索默认关闭** | `$DSH/node_modules/@deepseek-ai/dsh-web-app/cordis.patch.yml:27-29` 将 `session-query-sqlite.config.openAt` 设为 `never`（默认延迟打开 SQLite 内存索引）。 | 即使恢复了侧栏搜索框，也只能模糊匹配标题，搜不到正文里的客户名、合同号、垫资天数或法务红线。 |
| **6** | **首页账本与会话只有单向跳跃** | [index.ts](../../../../packages/dsh-deals-butler/src/client/index.ts) 的 `HomeView` 仅通过 `onLaunchPrompt` 单向跳去 Conversation，未消费 `useSessions()` 建立对象级反向索引；[toolview.ts](../../../../packages/dsh-deals-butler/src/client/toolview.ts) 只注册了工具卡与右栏原文 tab，未在会话 Header 或 `SessionPanel` 挂回首页锚点或底表漂移感知。 | 首页看不到某单是否已有核查会话、无法一键续聊；老会话里看不到底表已更新、也无法一键跳回对应商机或报价沙盒。 |
| **7** | **底层范式错位：Chat-First vs Matter-First** | DSH 默认 `web` 壳的核心模型是面向编程/通用聊天的 **工作区文件夹 → 空白聊天框 → 时间倒序流水**；而生意的本质模型是 **全局三问账本 ↔ 活经营议题（商机/报价/周检）↔ 证据与判断**。 | 只在表皮上换品牌名、藏按钮，本质仍是“给通用聊天软件贴了块晨报首页”；老板点进「新会话」立刻出戏。 |

---

## 三、突破性范式重构：「零整理的经营议题活体网络」

真正的突破，不是把「新会话」美化成另一种空页面，而是**重写「新会话」和「会话管理」在生意管家里的存在意义**：

- **旧范式（Chat-First）**：`首页简报` 与 `新会话 + 聊天记录列表` 是两张并列割裂的皮；「新会话」= 空白画布；「会话管理」= 一堆聊天文件。
- **新范式（Matter-Centric Living Ledger · 经营议题活体网络）**：
  - **「本周三问」是全局雷达**：回答今天全局哪 3 件事最该看。
  - **每一条「会话」是一个活的经营议题（Matter）**：天然附着于账本里的具体对象（商机 / 报价 / 周次 / 自由专题），携带当时的快照口径与证据链。
  - **「新会话」是轻量化「活议题发起台（Intent Launcher）」**：同时承接场景 A（顺手深挖）、场景 B（突发信息直接贴/拖）、场景 C（周检例会）。
  - **「会话管理」是「零整理的活水代谢系统」**：系统自动归类、自动命名、自动回链、自动感知底表过期、自动提示已结案归档，老板零整理成本。

```mermaid
flowchart LR
    Ledger["活账本 /deals-butler/snapshot (三问实时事实 + inputHash)"]
    Home["本周三问首页 (全局雷达 · 报价沙盒 · 商机卡片)"]
    Launcher["新会话 = 活议题发起台 (一行脉搏 + 3 个急事筹码 + 对象锚定 + 极速输入)"]
    Router["对象级智能路由 (续聊优先 · 可新开专题 · 零 draftMode 术语)"]
    Session["活议题会话 (deals 预设 · 结构化工具卡 · Header 回链 · 漂移提醒)"]
    Evidence["右栏原文工作台 (全文高亮 · 表格原行 · SHA-256)"]
    Archive["活水代谢与归档 (全文搜索 · 周检退潮 · 预埋 V1.0 M7 判断账)"]

    Ledger --> Home
    Ledger --> Launcher
    Ledger -. "inputHash / asOf 变更检测" .-> Session
    Home -- "商机/报价/周检一键追问" --> Router
    Launcher -- "急事筹码 / 锚定对象 / 直接粘贴或拖文件" --> Router
    Router --> Session
    Session -- "点证据芯片" --> Evidence
    Session -- "Header 锚定胶囊 ↗ 回到沙盒/商机" --> Home
    Session -. "反向徽标: 本单有 N 条核查记录" .-> Home
    Session -- "拍板完结 / 结案建议归档" --> Archive
    Archive -- "全文检索 / 类型筛选随时唤回" --> Session
```

### 3.1 五大突破性设计原则

#### 原则 1：「新会话」= 轻量化「活议题发起台（Intent Launcher）」

同时照顾 §1.2 的 A / B / C 三种触发场景，**绝不把首页重卡片原样塞进新会话**：
1. **零穿帮默认态**：在专属生意管家壳下点击「新会话」，永远落入 `deals` 预设与唯一受信任业务工作区；没有编程预设下拉框，没有「描述你想要构建的内容」。
2. **输入为主角，上方极轻辅助**（注入空白 `deals` 会话的 `conversation.input.dock`）：
   - **一行实时脉搏**（直读 `/deals-butler/snapshot`，零模型等待）：如 `2026-12-17 · Q4 缺口 ¥850万 · 4 单红灯商机 · 1 笔报价破底线`。
   - **最多 3 个活急事筹码**（源自 `crossBrief.priorityAlerts`）：点一下直接填入清晰议题起手语（例：「江北机场 8.86% 破底线，怎么谈条件？」「岚山港 4 红灯，本周先核哪条？」「宁海化工逾期 75 万，回款怎么追？」）。空数据态自动切为冷启动接入引导。
   - **可选的一键对象锚定器**：在途商机 / 报价 / 本周周检轻量下拉，老板**不用背 `OPP-1102` 或 `BJ-2026-1201`**；场景 B（突发信息想直接贴文字或拖文件）可完全跳过它直接敲字发送。
   - **业务化占位符**（`conversation.input.placeholder`）：`问钱够不够、某单卡在哪，或贴一段报价/纪要让管家结合账本算账…`。
3. **底部极简口径条**（`conversation.composer.dock`）：单行克制提示 `当前账本：2026-12-17（演示/真实） · 只读不写回`，替代满屏重复免责声明。

#### 原则 2：「会话管理」= 「零整理的活水代谢系统」

系统自动为每条 `deals` 会话派生 3 个维度，不要求老板手工填任何字段：
1. **自动议题类型与对象锚点**：`💰 总览/回款`、`🚨 商机核查`（锚定 `opportunityId`）、`🧮 报价谈判`（锚定 `quoteId`）、`📅 周检节奏`（锚定周次如 `2026-W51`）、`💬 自由咨询`。
2. **自动经营生命态**：
   - **需关注（待拍板 / 运行中 / 未读）**：复用 DSH 原生 `useSessionStatus`（`running` / `pendingInteraction: 'question'` / `completed`），自然排在最前。
   - **跟进中（活议题）**：未归档、近期活跃或老板手动置顶的重点单子。
   - **底表已更新（Drift 提示）**：该会话关联的底表数据已变化，悬停与会话顶部提醒可按最新账本续问。
   - **已办结（归档）**：老板拍板完轻点归档收纳；底表显示某商机已赢/输时，可礼貌提示“该单已结案，可归档”（**绝不擅自自动归档或删除**）。
3. **恢复前台搜索 + 开启全文内容检索**：彻底撤除整块隐藏 `[data-sidebar-workspace-header]` 的 CSS hack，开启 `session-query-sqlite`（`openAt: first-search`），让老板搜客户名、合同号、垫资天数、法务红线直接定位历史结论。

#### 原则 3：对象级智能路由与双向神经回链

彻底消灭让老板发懵的 `draftMode: 'keep' | 'append' | 'replace'` 工程下拉框：
1. **续聊优先，但不锁死一对一**：从首页某商机（如 `OPP-1102 岚山港`）或报价（如 `BJ-2026-1201 江北机场`）发起追问时：
   - 若该对象**已有近期未归档且非运行中/非待回答的会话**：默认主推荐「**继续上次核查（昨天 16:20）**」，打开该会话并把最新沙盒参数/追问预填进去，保留前序上下文；同时并列提供「**新开独立议题**」。
   - 若该对象**无活跃会话**：直接开专属新议题会话；若唯一空白会话里躺着另一个对象的未发草稿，优先尝试独立创建新会话（待隔离实测 `sessions.create`），绝不静默覆盖或丢弃原草稿。
2. **首页 → 会话反向徽标**：商机卡、报价卡若存在关联的未归档会话，展示一枚轻量徽标（如 `💬 1 条核查 · 昨日`），点一下直达续聊。
3. **会话 → 首页回程锚点**：在会话顶栏 `conversation.session.header.actions` 挂载对象胶囊（如 `🧮 江北机场 · 8.86% ↗ 回到沙盒`），一键切回首页并自动展开定位到对应沙盒或商机；在 `conversation.session.panel.section` 中嵌入当前对象的最新账本核心指标与底表日期，避免多轮对话里来回切屏背数字。

#### 原则 4：快照时间锚与底表漂移灯（活账本的灵魂）

每一条涉及 `deals_*` 工具调用的会话，天然包含工具返回时的 `asOf`、`quarter` 和底表签名（未来可扩展 `inputHash`）。当老板几天后重新打开该会话：
- 对比该会话最后一次取数的口径签名与当前 `/deals-butler/snapshot` 的最新签名；
- 若底表已变化且目录一致（复用 `evidenceRouteCompatible` 同源校验），在 `conversation.input.dock` 呈现一条克制的琥珀色提醒：**「底表已更新至 2026-12-20（原对话基于 2026-12-17） · 一键按最新账本续问」**；
- 历史对话气泡原样保留，绝不静默覆写。

#### 原则 5：标题即业务摘要 + 零迁移衔接 V1.0 M7「判断账」

1. **对象前置的自然句式**（立竿见影消除撞脸，注意**保留命令触发兼容性**）：
   - 报价核查：`江北机场报价谈判（BJ-2026-1201）：沙盒 ¥920万/首付30% 如何谈底线？`
   - 商机复核：`岚山港商机核查（OPP-1102）：4项红灯与本周待核清单`
   - 周检节奏：**重要约束**——DSH 的 `/deals-weekly` 技能命令触发器要求检查 `/` 是否处于行首位置（`position: 'leading'`，见 `$DSH/node_modules/@deepseek-ai/dsh-client-ui-conversation/src/client/apply.ts:557` 附近），因此**不能**简单在 `/deals-weekly` 前加中文标签破坏命令识别；应保留 `/deals-weekly` 在行首，或交由自定义 `sessionTitle` 归一化显示为 `周一晨检 · 2026-W51`。
2. **严守只读边界，零迁移通向 M7**：所有议题类型、对象锚点、当时口径与漂移信号均为**只读派生投影**，附着在 DSH 原生只追加会话日志上，不写回任何业务系统、不建第二套影子数据库。未来 [路线图](../../../../docs/product/ROADMAP.md) V1.0 的 M7「客户账 / 项目账 / 判断账」可以直接基于这些结构化议题汇总。

### 3.2 二轮深度推敲增量（已在可交互 HTML 原型中具象表达）

为便于直接手感评审而非空谈概念，本轮进一步把 6 项更贴近老板真实直觉的 UI/UX 突破落进了离线可交互原型 [prototype/session-fusion-prototype.html](prototype/session-fusion-prototype.html)（导览与截图见 [prototype/README.md](prototype/README.md)）：

1. **消灭侧栏「新会话」幽灵行与 `draftMode` 下拉框，引入「待发便签（Draft Tray）」**：未发出的空白会话不再占列表第一行；跨卡片跳转时若发起台有未发文字，自动泊车进顶部轻量便签栏，随时 1 键「召回」或「丢弃」，零覆盖、零工程师术语。
2. **侧栏零手工双视角（「按事聚合」默认 + 「时间线」切换）**：默认自动按商机 / 报价 / 逾期合同把历史对话聚拢为活卷宗（需你关注 → 正在跟进的单子 → 本周周检〔往期自动折叠〕→ 自由问答 → 已办结归档），3 个月攒下 44 条会话后依然只浮现当下最该盯的几件事；结案单子礼貌提示「已赢单结案 · 建议归档」且提供一键归档，绝不擅自替人删除。
3. **2 秒决策摘要卡（Decision Digest Hover）**：悬停任意历史会话即展示口径日期、核心数字/结论与底表漂移状态，不必点开就能 2 秒回忆上次谈到哪。
4. **粘贴即识别（Paste-to-Anchor）**：老板把客户压价微信或会议纪要粘进发起台时，实时匹配真实账本中的商机/报价并点亮可取消的「已关联账本」胶囊；回车即直接复用仓库零依赖 [quote-core.ts](../../../../packages/dsh-deals-butler/src/engine/quote-core.ts) 做 BigInt 算账，输出带真实原文证据芯片的工具卡与 1,600 人天压力护栏。
5. **首页底部顺手开口条 + 双向神经回链**：首页三问卡片实时显示关联会话徽标，点击触发「继续上次核查 vs 新开独立议题」对象级路由浮层；会话顶栏挂载对象胶囊一键跳回首页高亮定位；12-20 底表更新态下，旧会话消息原样保留（审计真相），底部浮现琥珀色漂移提醒条与「按新账本续问对比」。
6. **一屏三态真对照 + DSH Slot 透视**：顶部评审条可瞬切 `Phase 2 · 活议题工作台` / `Phase 1 · 原生增强` / `现状痛点对照`、4 套数据态（本周 7 条 / 3 个月 44 条 / 12-20 底表更新 / 首次空态）、浅/深色、56px 窄栏折叠与 `DSH Slot 透视`。

**三轮打磨增量（已实测通过并完成全 10 张截图视觉复核）**：
1. **消除侧栏重复行与空白留白**：在按事聚合模式下移除顶部重复的 `需你关注` 列表，改为「待处理 (N)」筛选胶囊 + 卷宗头标直显 `待拍板 / 未读 / 底表变` 状态，并把 `info / pin / archive` 操作收进悬停浮层（收回约 58px 标题宽度）。
2. **输入流无缝化 + 粘贴即时试算与纪要附件**：将 `待发便签` 无缝贴合到主输入卡底缘；粘贴报价参数即实时调用 `quote-core.ts` 预览 BigInt 毛利与 1,600 人天压力护栏（`14.18%` / `5.78%`），支持 `📎 附纪要` 筹码自动锚定并随消息带入会话流。
3. **会话内交互式 `ask_user_question` 拍板落账**：江北机场会话支持点选拍板方案，自动清除侧栏 `待拍板` 徽标、生成执行清单并沉淀至右侧 **「本单账本」** 4 格实时指标与 `已拍板要点`（同时同步进 2 秒悬停摘要卡）。
4. **12-20 底表漂移精确 Delta 对比条**：点击「按新账本续问对比」由真实 `quote-core.ts` 计算旧/新差异并呈现内嵌对比条（`880 万 → 925 万`、`180天 → 150天`、`8.86% → 13.31%`、`不能接 → 有条件接 · 已过底线`）。
5. **本周三问活跃汇总条与 `draftMode` 痛点实景对照**：首页顶部增加活跃议题与直达待拍板条，智能路由浮层展示草稿自动泊车保护提示；「现状痛点对照」切到本周三问同步暴露 `draftMode: keep/append/replace` 工程下拉框。
6. **移动端单行可滚动评审条 & Slot 透视零遮挡**：390×844 视口 `.review-bar` 稳定 40px 单行横向滚动；`sidebar.session.row.leading` 增加透视间距避免压字。

---

## 四、反复推敲与红蓝自审：主动排掉 4 个诱人但必翻车的伪突破

| 诱人的伪突破想法 | 为什么经不起换位推敲（否决理由） | 正确的替代做法 |
|---|---|---|
| **伪突破 1：取消独立会话页，在首页硬嵌一个聊天抽屉** | ① **违背 DSH 架构边界**：主列同时只有一个 `main` 面板，右侧栏与 `ui-conversation` 严格绑定 Session（见 [DSH UI 能力调研](../ux-ui-v1-prototype/2026-12-17-dsh-ui-capabilities.md)），自写聊天框会丢掉工具卡、流式生成、右栏原文工作台、排队/打断、附件与快捷键；② **核查体验倒退**：报价深挖需要结构化卡片 + 右侧全文高亮双栏对照，塞进窄抽屉只会退化成廉价客服弹窗。 | 保持首页与 Conversation 两个主视角各自专注，靠**活议题发起台 + 对象级智能路由 + 双向回链**焊成一体。 |
| **伪突破 2：做豪华“多级文件夹 + 自定义标签 + 看板泳道”** | 直接违背**「零整理」铁律**。连 CRM 字段都不愿填的老板，不可能天天给对话打标签、拖泳道；任何靠手工维持秩序的设计，两周后比纯列表更乱。 | **零手工分类**：议题类型、对象锚点、漂移状态全自动派生；只保留「置顶重点盯」「办结归档」「全文搜索」三个最轻动作。 |
| **伪突破 3：底表更新后，自动重算并静默覆写老会话的旧数字** | 摧毁「有账本」和可追溯性。周一对着旧表格拍下的判断是当时真实决策历史，静默篡改会造成严重的“记忆幻觉”与复盘穿帮。 | 老会话忠实保留当时记录，只在顶部与悬停展示**非破坏性「底表已更新」提醒条** + 一键按新账本续问。 |
| **伪突破 4：强行锁死「一个商机 / 一笔报价全局只能有一条会话」** | 忽视大单的跨月多阶段现实。岚山港上月聊技术风险、本月聊商务降价、下月聊回款催收，硬塞进一条 60 轮长会话会导致上下文污染、compaction 失焦、标题失真。 | **续聊优先，永不锁死一对一**：默认推荐续聊最近一条未归档会话，同时永远提供一键「新开独立议题」。 |

---

## 五、DSH `0.3.0-rc.4` 原生能力底座实盘盘点与 4 处上游边界

### 5.1 配置与 Host 侧原生能力

| 能力 | DSH 源码位置 | 能力与用法 | 关键限制 / 坑点 |
|---|---|---|---|
| **默认预设与预设裁剪** | `$DSH/node_modules/@deepseek-ai/dsh-agent-preset-registry/src/index.ts:88`；`$DSH/node_modules/@deepseek-ai/dsh-web-app/cordis.patch.yml:711-714` | 支持 `config.default: deals`，内置 `preset-standard / chat / ptc / minimal / cordis` 可在专属 overlay 中设 `disabled: true`。 | **绝不可写入 bundle `cordis.patch.yml`**（会劫持共享 profile）；只能放进专属生意管家壳 [tools/harness.patch.yml](../../../../tools/harness.patch.yml) 或独立企业 overlay。 |
| **按需全文会话搜索** | `$DSH/node_modules/@deepseek-ai/dsh-web-app/cordis.patch.yml:27-29`；`$DSH/node_modules/@deepseek-ai/dsh-api-session-controller/src/list.ts:166-260` | 将 `session-query-sqlite.config.openAt` 从 `never` 改为 `first-search`，零启动开销启用按需 SQLite 全文索引。 | 仅检索 `surface: 'current'` 的 `user/message` 与 `assistant/message`；命中上限受 `SESSION_SEARCH_RESULT_LIMIT` 约束。 |
| **自定义会话摘要投影** | `$DSH/node_modules/@deepseek-ai/dsh-session-projection/src/index.ts:561,615`；`$DSH/node_modules/@deepseek-ai/dsh-api-session-controller/src/list.ts:268-295` | `ctx.sessionProjections.register()` 声明 `wire: { summary: true }` 后，值自动随 `useSessions().byId[id].projectionValues` 下发至客户端（冷热会话统一通道）。 | **与硬约束 4 的冲突点**：`ProjectionDefinition` 要求 `ZodType` 校验器，而本仓运行时禁止外部 npm 依赖。**动工前必须实测**：① duck-typed `{ parse }` 对象能否通过运行态校验；② 若不能，改走 Host 侧 owner-only 轻量只读投影路由（如 `/deals-butler/session-matters`）或纯客户端派生。 |
| **自定义会话标题** | `$DSH/node_modules/@deepseek-ai/dsh-session-title/src/index.ts:500,528,565` | `ctx.sessionTitle.register(provider)` 注册标题提供者，自动尊重用户手动重命名（`source.kind === 'user'` 永不覆盖）。 | 全局唯一单 provider 槽位（重复注册会抛错）；只适合专属生意管家壳谨慎启用，不应在共享 profile 抢占。 |
| **冷启动默认工作区** | `$DSH/node_modules/@deepseek-ai/dsh-api-workspace-controller/src/default-directory.ts:76`；`$DSH/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/navigation.ts:520` | 冷启动且 0 workspace 时，`restoreSelection()` 自动调用 `initializeDefault()` 创建 `~/Documents/deepseek-harness/default-workspace`。 | 造成无关 `default-workspace` 悄然冒出的元凶。专属启动壳需在首用时即确保受信任 `expectedWorkspaceDir` 就绪，避免时序竞态落入错误空目录。 |

### 5.2 Client 侧 11 组官方槽位矩阵

| 体验落点 | 官方 Slot 名与基数 | 源码依据 | 在生意管家中的融合用法 |
|---|---|---|---|
| **侧栏「新会话」行** | `sidebar.session.action`（`hoc`, `root`） | `dsh-client-ui-sidebar/src/client/SidebarRoot.tsx:332`、`contract/slots.ts:96` | 包裹或替换原生新会话按钮：在专属模式确保点击始终绑定 `deals` preset + 受信任业务工作区。 |
| **侧栏「本周三问」计数标** | `sidebar.panellist.trailing`（`list`, `root`, `inline`） | `SidebarRoot.tsx:96`、`contract/slots.ts:57` | 非交互微标：轻声提示本周紧急拍板项数，折叠态亦可见。 |
| **侧栏会话列表整体** | `sidebar.workspaces`（`single`, `root`） | `SidebarRoot.tsx:383`、`dsh-client-ui-workspace/src/client/index.ts` | 路线 A 保留官方 `WorkspaceBrowser`；路线 B 可在专属壳以 `priority: -1` 接管为原生「经营议题栏」。 |
| **单条会话行增强**（5 个子槽位） | `sidebar.session.row.leading`（`list`, `inline`）<br>`sidebar.session.row.trailing`（`list`, `inline`）<br>`sidebar.session.row.hover`（`list`）<br>`sidebar.workspaces.session.row.action`（`list`）<br>`sidebar.workspaces.session.menu.item`（`list`） | `dsh-client-ui-workspace/src/client/rows/Rows.tsx:405,649,669,685`、`contract/slots.ts` | `leading` 在空闲态画议题类型标；`trailing` 画对象微标/漂移点；`hover` 展示关联商机/报价、口径日期与漂移状态。不保留后台 Session，零额外负载。 |
| **空白 Hero 品牌标** | `conversation.hero.brand.mark`（`single`, `root`） | `dsh-client-ui-conversation/src/client/skeleton/EmptyHero.tsx:151` | 用生意管家账本图标替换默认 34px 鲸鱼标（`priority < 0`）。 |
| **空白 Hero 滚动体包裹层** | `conversation.hero.frame`（`hoc`, `root`） | `ConversationContent.tsx:226`、`dsh-client-ui-brand-official/src/client/index.ts:17` | 接收 `{ hero: boolean }`，按需包裹或弱化像素鲸背景层，实现视觉一体化。 |
| **空白 Hero 输入占位符** | `conversation.input.placeholder`（`chain`, `session`, `inline`） | `InputBar.tsx:500` | **已核实源码**：Hero 可编辑态（`editable && !canSteerQueue`）同样经过该 chain slot；对 `deals` 会话替换占位符，非 `deals` 会话返回 `null` 礼貌放行。 |
| **输入框上方全宽区** | `conversation.input.dock`（`list`, `session`） | `ConversationContent.tsx:194` | **核心融合位**：空白 `deals` 会话渲染「活议题发起台」（一行脉搏 + 3 个急事筹码 + 可选对象锚定器）；非空白 `deals` 会话在底表变更时渲染琥珀色「底表已更新」漂移提醒。 |
| **输入框下方环境区** | `conversation.composer.dock`（`list`, `session`） | `dsh-client-ui-conversation/src/client/contract/slots.ts` | 单行克制状态条：当前绑定账本日期、演示/真实标识、只读红线。 |
| **会话顶栏动作区** | `conversation.session.header.actions`（`list`, `session`） | `dsh-client-ui-conversation/src/client/contract/slots.ts` | 挂载对象锚定胶囊（如 `🧮 江北机场 · 8.86% ↗ 回到沙盒`），一键切回首页并自动展开定位。 |
| **会话内侧上下文面板** | `conversation.session.panel.section`（`list`, `session`） | `dsh-client-ui-session-panel/README.md` | 嵌入当前会话关联商机/报价的最新账本摘要与底表日期，减少多轮对话切屏。 |

### 5.3 必须诚实披露的 4 处 DSH `0.3.0-rc.4` 上游边界 / 待实测项

1. **Hero 主标题「探索未至之境 · 预览版」无独立 slot**：`EmptyHero.tsx:157` 仅在父级传 `headline` prop 时覆盖默认标题，而 `ConversationMainPanel.tsx:39-44` 未传该 prop，也未暴露 `conversation.hero.headline` slot。若要替换，只有专属壳限定样式/locale 适配（有升级脆性）、`conversation.hero.frame` HOC 介入，或向 DSH 上游建议补充 `conversation.hero.headline` single slot。
2. **Web 端品牌区点击被 `SidebarRoot` 硬编码为「新建会话」**：`SidebarRoot.tsx:314-322` 在非 macOS 桌面下将品牌区包成 `<button onClick={openNewSession}>`，而非回首页「本周三问」。插件仅靠 `sidebar.brand.mark/name` 无法合规改写外层按钮行为（硬塞嵌套按钮会破坏无障碍规范），需确认接受宿主默认约定或向上游提配置化需求。
3. **`sessions.create` 绕开单空白会话复用需隔离实测**：源码契约存在 `ClientSessions.create`（`$DSH/node_modules/@deepseek-ai/dsh-api-session-controller/src/client/contract/sessions.ts:99`），但此前 [DSH UI 能力调研](../ux-ui-v1-prototype/2026-12-17-dsh-ui-capabilities.md) 曾记录 live inspect 未列出 `create`。若要实现“不动旧空白草稿、另起独立专题会话”，开工前必须在隔离 DSH `0.3.0-rc.4` 实测确认，并注意 `tree.ts` 默认只展示当前选中的 blank session。
4. **Hero 行的 `WorkspaceChip` 与 `AgentPresetSeat`**：`ConversationContent.tsx:158` 之前固定渲染工作区芯片与 `conversation.hero.agentPreset`。当专属生意管家壳只有 1 个受信任工作区 + 仅启用 1 个 `deals` 预设时，两个下拉芯片会退化为“只有一个选项的假下拉框”；但在共享 profile 下它们又是必需控件，精简策略必须严守专属壳边界。

---

## 六、三条架构路径对比与推荐演进方案

| 维度 | 路线 A：渐进原生增强<br>（保留 `ui-workspace` + 官方子槽位） | 路线 B：深度接管工作台<br>（`priority < 0` 接管 `sidebar.workspaces` + 自绘侧栏） | **路线 C（推荐）：双层解耦、两阶段演进**<br>（Phase 1 原生融合 → Phase 2 按实测决定重塑） |
|---|---|---|---|
| **消除「新会话穿帮」** | 彻底解决 | 彻底解决 | **彻底解决** |
| **修复「搜索/归档残废」** | 彻底解决（撤除粗暴 CSS + 开启全文检索） | 彻底解决（自绘搜索与筛选） | **Phase 1 即彻底解决** |
| **侧栏经营议题组织力** | 中等（依赖官方列表 + `leading/trailing/hover` 语义增强） | **极强**（原生按「待拍板 / 跟进中 / 已办结」组织，零开发菜单项） | **Phase 1 强、Phase 2 极强**（用真实使用反馈校准是否值得重绘侧栏） |
| **DSH 升级抗脆性** | **高**（100% 复用官方拖拽、置顶、分叉、快捷键、归档确认、未读状态） | **低–中**（须自行承接 5 个子槽位、右键菜单与 `shell.overlay` 的同步演进） | **高**（核心能力不绑死在重绘侧栏上，风险分期隔离） |
| **共享 profile 共存性** | **极佳** | 中等（必须严格加壳层开关） | **极佳**（专属配置与共享插件物理隔离） |
| **投入产出比** | 高 | 中（重写简化版 `ui-workspace` 成本高） | **最优**（Phase 1 快速拿走 80% 突破，用事实驱动 Phase 2） |

### 6.1 双层解耦铁律（专属壳 vs 共享插件）

- **专属「生意管家」壳层**（[tools/harness.patch.yml](../../../../tools/harness.patch.yml) / 独立企业 overlay）：
  - `agent-preset-registry.config.default: deals`
  - 评估在老板专属壳中 `disabled: true` 掉 `preset-standard / chat / ptc / minimal / cordis`（开发者仍可通过独立 profile 或 CLI 覆写）
  - `session-query-sqlite.config.openAt: first-search`
  - 冷启动工作区自洽：首用即绑定通过安全校验的 `expectedWorkspaceDir`
  - **红线**：以上策略**一律禁止**写入 [packages/dsh-deals-butler/cordis.patch.yml](../../../../packages/dsh-deals-butler/cordis.patch.yml)。
- **插件本体层**（`@local/dsh-deals-butler`）：
  - 所有 Conversation / Hero / Header / SessionPanel 槽位均以**当前会话属于 `deals` preset** 为守卫条件（非 `deals` 会话渲染 `null` 或链式放行）。
  - 撤除 [styles.ts](../../../../packages/dsh-deals-butler/src/client/styles.ts) 中整块隐藏 `[data-sidebar-workspace-header]` 的 CSS 补丁，恢复搜索框与归档筛选。

### 6.2 路线 C 两阶段演进参考（已拆为活跃 issue 00–04，待拍板）

> **状态说明（2026-12-20）：** 本节演进方案已升格为活跃 issue 序列（`00` 处于 `等人拍板`，`01–04` 处于 `推敲中`，活跃 `待落地` 仍为 `0`），详见 [00 会话融合总计划](../../settled_issues/2026-12-20-00-session-fusion-plan.md)。

- **Phase 1：消除割裂感 + 打通双向闭环（高确定性、零脆弱替换）**
  1. 专属壳默认 `deals` + 隐藏开发预设 + 开启 `session-query-sqlite` + `sidebar.session.action` HOC 绑定业务工作区与 `deals`。
  2. 恢复搜索与归档筛选；通过 `sidebar.panellist.trailing` + `sidebar.session.row.{leading,trailing,hover}` 赋予侧栏经营语义。
  3. 空白 Hero 变身轻量化「活议题发起台」：`conversation.hero.brand.mark` + `conversation.input.placeholder` + `conversation.input.dock` + `conversation.composer.dock`。
  4. 智能对象路由与双向回链：报价/商机起手语对象前置化（并保住 `/deals-weekly` 行首触发）；续聊优先但可一键新开独立议题；首页卡片显示关联会话徽标；会话顶栏与 `SessionPanel` 回链首页并展示账本摘要。
- **Phase 2：结构化漂移投影与议题工作台深化（依 Phase 1 试用反馈推进）**
  1. 验证零外部依赖方案（duck-typed projection 或只读 `/deals-butler/session-matters` 路由），从只追加日志提取 `{ matterKind, anchorType, anchorId, lastSnapshotAsOf, lastInputHash, lastVerdict }`，驱动精确的**底表漂移灯**与**已结案建议归档**。
  2. 若实测中老板仍觉得官方侧栏单列表不够直观，再拍板：① 在专属壳接管 `sidebar.workspaces` 自绘「待拍板 / 跟进中 / 已办结」经营议题栏；或 ② 在 `deals` 主面板增加轻量「议题与决策复盘」子视图（更稳健，且直接演进为 V1.0 M7 判断账）。

---

## 七、反例与逃逸面预演（7 类高危失败面与防线）

| # | 失败面 | 典型反例场景 | 必须前置的防线 |
|---|---|---|---|
| **1** | **共享 profile 被劫持** | 把 `agent-preset-registry.default: deals` 或禁用 `preset-standard` 写进了 `packages/dsh-deals-butler/cordis.patch.yml`，导致装了本插件的开发者所有新会话都写不了代码。 | 双层隔离门禁：`cordis.patch.yml` 禁止禁用内置预设或改全局默认 preset，专属策略只进 `tools/harness.patch.yml`。 |
| **2** | **多工作区串账与冷启动竞态** | 冷启动先生成 `default-workspace`，老板点左侧「新会话」落入空目录，首页却读着 `DEALS_DATA_DIR`（“首页有数、会话喊没数据”）。 | `sidebar.session.action` 统一走 `resolveExpectedWorkspaceDir` + `workspaceBinding` 安全校验（阻断 `/`、`$HOME`、`/tmp` 及符号链接逃逸）；`composer.dock` 显式展示当前绑定账本状态。 |
| **3** | **归档黑洞与窄栏搜索死按钮** | 再次用宽泛 CSS 选择器隐藏 `data-sidebar-workspace-header`，导致宽栏搜不到、窄栏放大镜点了展开也看不见输入框、归档后永久失踪。 | 禁止整块隐藏 `data-sidebar-workspace-header`；用 E2E 探针正向验证「搜索输入框可见可输入」「窄栏点搜索展开后聚焦输入框」「归档 → 显示已归档 → 恢复」全链路。 |
| **4** | **运行中会话被误续聊 / 草稿丢失** | 某单会话正在流式输出或等待 `ask_user_question` 回答，老板回首页又点该单追问时强行覆盖草稿或打断当前轮次。 | 路由优先跳过 `running` / `pendingInteraction` 中的会话或给出显式选择；任何预填保留非破坏性草稿保护，绝不静默清空未发文字。 |
| **5** | **美化标题破坏 `/deals-weekly` 触发** | 为了列表标题好看，在 `/deals-weekly` 前加了 `【周一晨检】`，导致 DSH 输入触发器不再把它识别为行首 slash 命令。 | 保留 `/deals-weekly` 处于行首 `leading` 位置；列表显示美化走标题层（`sessionTitle`），不污染命令语法。 |
| **6** | **运行时偷渡 `zod` 违背硬约束 4** | 为调用 `ctx.sessionProjections.register()` 在 `packages/dsh-deals-butler` 引入 `zod` 运行时依赖。 | 坚持运行时零外部 npm 依赖；动工前先过 `pnpm verify` 外部依赖门禁，优先纯内置模块或只读 Host 路由。 |
| **7** | **跨目录/切 `asOf` 导致漂移误报** | 切换 `DEALS_DATA_DIR` 或临时回看历史 `asOf` 后，老会话错绑到另一目录的同名 `OPP-1102`，或把旧结论静默改写。 | 漂移比对必须同时校验目录一致性（复用 `evidenceRouteCompatible` 同源逻辑）与 `inputHash`；只做非破坏性提示，永不改写历史会话消息。 |

---

## 八、需要用户拍板的 4 个关键决策点

在翻为 `待落地` 或改动任何代码之前，请结合 [00 会话融合总计划](../../settled_issues/2026-12-20-00-session-fusion-plan.md) 拍板以下 4 项取舍：

1. **独立生意管家壳（`pnpm start`）的预设纯度**
   - **推荐**：在 `tools/harness.patch.yml` 专属壳中，默认 preset 设为 `deals`，并隐藏/禁用 `standard / chat / ptc / minimal / cordis` 五套开发预设（开发者仍可用独立 profile 或 CLI 覆写）。
   - **备选**：仅把默认 preset 改为 `deals`，保留其他预设在下拉框中可见。

2. **侧栏会话管理的突破尺度**
   - **推荐**：先走 **路线 C Phase 1**——撤除粗暴 CSS 恢复搜索与归档、开启 `session-query-sqlite` 全文搜索，用官方 `leading / trailing / hover` 补齐经营语义，集中把**「新会话 = 活议题发起台」+「对象级智能续聊」+「首页↔会话双向回链」+「底表漂移灯」**打透；实测后再拍板 Phase 2 是否重绘侧栏。
   - **备选**：一步到位走 **路线 B**，在专属壳中接管 `sidebar.workspaces` 自绘「待拍板 / 跟进中 / 已办结」经营议题栏（体验最彻底，但需接受较高 DSH 升级维护成本）。

3. **点击左侧「新会话」的理想落点**
   - **推荐**：留在 DSH 原生 Conversation 空白 Hero 页，通过 `conversation.input.dock` + `conversation.input.placeholder` + `conversation.hero.brand.mark` 改造成轻量化**「活议题发起台」**（保留原生极速输入、拖文件、`/` 命令、`@` 引用与无缝上推过渡）。
   - **备选**：把点击「新会话」导向生意管家自定义的分流器页面，选完议题后再跳入 Conversation。

4. **两处 DSH 上游壳行为的取舍**
   - Web 端左上角品牌区点击被 `SidebarRoot` 硬编码为「新建会话」（而非回首页），且 `EmptyHero` 主标题「探索未至之境 · 预览版」暂未开放独立 slot。
   - 请拍板：**（A）** 先做最克制、零脆弱 hack 的兼容并同步沉淀为 DSH 上游扩展位需求；还是 **（B）** 本期就要求彻底替换掉 Hero 主标题（接受 `conversation.hero.frame` HOC 或限定 CSS 的维护成本）？

---

## 九、主要一手依据索引

### 本仓文件

- 产品与架构合同：[PRODUCT.md](../../../../docs/product/PRODUCT.md) · [ARCHITECTURE.md](../../../../docs/design/ARCHITECTURE.md) · [ROADMAP.md](../../../../docs/product/ROADMAP.md)
- 既有架构决策与研究：[会话桥与工具卡证据 Note](../../../../notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md) · [产品壳与侧栏清理卡](../../settled_issues/2026-12-18-bilingual-brand-harness-shell.md) · [DSH UI 能力调研](../ux-ui-v1-prototype/2026-12-17-dsh-ui-capabilities.md) · [V2 蓝图与审计](../boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md)
- 插件现行实现：[client/index.ts](../../../../packages/dsh-deals-butler/src/client/index.ts) · [client/session-bridge.ts](../../../../packages/dsh-deals-butler/src/client/session-bridge.ts) · [client/styles.ts](../../../../packages/dsh-deals-butler/src/client/styles.ts) · [client/toolview.ts](../../../../packages/dsh-deals-butler/src/client/toolview.ts) · [host/index.ts](../../../../packages/dsh-deals-butler/src/host/index.ts) · [tools/tooling.ts](../../../../packages/dsh-deals-butler/src/tools/tooling.ts)
- Bundle 与启动壳配置：[cordis.patch.yml](../../../../packages/dsh-deals-butler/cordis.patch.yml) · [presets/deals.patch.yml](../../../../packages/dsh-deals-butler/presets/deals.patch.yml) · [tools/harness.patch.yml](../../../../tools/harness.patch.yml) · [tools/harness.ts](../../../../tools/harness.ts)

### 运行版 DSH `0.3.0-rc.4` 源码（仓外路径，以行内代码记录）

- 侧栏壳与新会话入口：`$DSH/node_modules/@deepseek-ai/dsh-client-ui-sidebar/src/client/SidebarRoot.tsx`（L96, L194, L314-350, L383）、`contract/slots.ts`（L57, L96）
- 工作区与会话浏览/路由：`$DSH/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/navigation.ts`（L241-251, L373-404, L520）、`rows/WorkspaceBrowser.tsx`（L58, L144, L1268, L1300, L1333, L1368 附近）、`rows/Rows.tsx`（L405, L649, L669, L685）、`session-actions/context-menus.tsx`（L73）、`contract/slots.ts`
- 默认工作区创建：`$DSH/node_modules/@deepseek-ai/dsh-api-workspace-controller/src/default-directory.ts`（L76）
- 对话壳、Hero 与输入占位符：`$DSH/node_modules/@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/EmptyHero.tsx`（L151, L157）、`ConversationContent.tsx`（L158, L194, L226）、`ConversationMainPanel.tsx`（L39-44）、`InputBar.tsx`（L500）、`apply.ts`（L557 附近）、`locales.ts`（L24, L76-77）、`contract/slots.ts`
- 预设注册与 Web 模板默认配置：`$DSH/node_modules/@deepseek-ai/dsh-web-app/cordis.patch.yml`（L27-29, L711-714）、`$DSH/node_modules/@deepseek-ai/dsh-agent-preset-registry/src/index.ts`（L88）、`$DSH/node_modules/@deepseek-ai/dsh-client-ui-agent-preset/src/client/index.ts`
- 会话投影、搜索与标题服务：`$DSH/node_modules/@deepseek-ai/dsh-session-projection/src/index.ts`（L561, L615）、`$DSH/node_modules/@deepseek-ai/dsh-api-session-controller/src/list.ts`（L166-295）、`$DSH/node_modules/@deepseek-ai/dsh-session-title/src/index.ts`（L500, L528, L565）
- Slots 架构文档：`$DSH/docs/subsystems/slots.zh.md`
