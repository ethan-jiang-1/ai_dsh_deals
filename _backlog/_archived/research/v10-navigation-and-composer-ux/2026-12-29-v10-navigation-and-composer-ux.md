---
topic: V10 导航归位与输入框去噪 UI/UX 推敲
intent: 系统盘点 V1→V9.1 历史界面版本谱系，从第一性原理与 DSH 0.3.0-rc.4 实码出发推敲两项用户实机反馈，产出可对比体验的 V10 原型与待拍板决策
---

# V10 导航归位与输入框去噪：深度 UX 推敲

## 一、历史界面版本谱系（V1 → V9.1，共 9 个正式大版本）

算上 2026-12-29 的全界面体验体检（FIX-01–FIX-18），本仓界面在 13 天内已经历 **9 个正式大版本（V1–V9）+ 1 次体检收口（V9.1）**；本轮立项为 **V10**。

| 版本 | 日期 | 归档研究 / 架构 Note | 主界面改变 | 对本次两大痛点埋下的伏笔 |
|---|---|---|---|---|
| **V1** | 2026-12-17 | [ux-ui-v1-prototype](../ux-ui-v1-prototype/README.md) | 确立「本周三问」首页面板、`main` + 唯一 `sidebar.panellist`、右开证据抽屉 | 首次立下「左侧栏只挂一个全局入口」的默认假设 |
| **V2** | 2026-12-18–19 | [boss-first-minute](../boss-first-minute/README.md) | 晨报、报价沙盒、会话桥、工具卡与证据工作台 | — |
| **V3** | 2026-12-20 | [session-management-fusion](../session-management-fusion/README.md) · [Note](../../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md) | 独立壳默认 `deals` 预设、恢复侧栏搜索、空白 Hero 活议题发起台、会话行图标与漂移灯 | 会话页成为高频主工作面，但输入区控件尚未统一 |
| **V4** | 2026-12-20–21 | [executive-shell-and-workbench-ux](../executive-shell-and-workbench-ux/README.md) · [Note](../../../../notes/implemented/architecture/2026-12-21-executive-shell-cockpit-and-seams.md) | 去终端、Seam #1–#5 指挥舱：`sidebar.footer.action` 底栏卡、**动态只读徽标 `conversation.input.permission`**、**`+` 快捷菜单 `conversation.input.left`**、右栏 `伴读台`、原生 `settings.section (order: -5)` | **本次两个痛点的直接源头**：① 把「生意管家」挂进原生设置首位；② 把 `[🔒 只读保护]` 塞进权限槽位，在原生 `[+]` 旁边又造了一个 `[📖 快捷]` |
| **V5** | 2026-12-21 | [v5-decision-desk-and-workbench-elevation](../v5-decision-desk-and-workbench-elevation/README.md) · [Note](../../../../notes/implemented/architecture/2026-12-21-default-model-inheritance-and-workbench-elevation.md) | 用「决策研判」取代开发态「轨迹」Tab，补齐非首页质感与默认模型继承 | 延续 V4 输入框与设置入口 |
| **V6** | 2026-12-21 | [v6-dynamic-presentation-engine](../v6-dynamic-presentation-engine/README.md) · [Note](../../../../notes/implemented/architecture/2026-12-21-v6-adaptive-deal-economics-and-canvas.md) | 6 类生意经济核 + 动态声明式画布 | — |
| **V6.1** | 2026-12-21 | [v6-1-workspace-config-hub](../v6-1-workspace-config-hub/README.md) · [Note](../../../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md) | 全幅 `main` 面板 `deals-config-hub`（4 横排 Tab），原生设置弹窗瘦身为摘要 + 4 个跳转按钮，左下角 `deals-ledger-dock` 改成直跳入口 | **明确否决了放进 `sidebar.panellist`**：理由是「顶部保持唯一业务入口」，结果留下一跳（左下角）+ 二跳（全局设置首位广告牌）+ 中间页假弹窗 `← 返回` 的别扭结构 |
| **V7 / V7.2** | 2026-12-24 | [v7-workflow-rigor-and-audit-ux](../v7-workflow-rigor-and-audit-ux/README.md) · [Note](../../../../notes/implemented/architecture/2026-12-24-v7-dual-mode-audit-ux-and-charter-studio.md) | 拆出「前台跑单 ⇄ 后台规程工作室」双模式与 6+1 原型定制 | 进一步强化了「后台配置是一个独立工作区」，却仍寄居在设置/左下角入口 |
| **V8 / V8.2** | 2026-12-26 | [owner-and-cfo-deal-centric-ux](../owner-and-cfo-deal-centric-ux/README.md) · [Note](../../../../notes/implemented/architecture/2026-12-26-v8-owner-deal-desk-and-progressive-depth.md) | 告别「本周三问」，升级为「眼前生意盘」+ 单子抽屉渐进深潜 | 首页重命名并聚焦，但左侧栏仍然只有 `眼前生意` 一个业务导航项 |
| **V9** | 2026-12-26 | [v9-ux-coherence-and-surface-audit](../v9-ux-coherence-and-surface-audit/README.md) · [Note](../../../../notes/implemented/architecture/2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md) | 跨页收口：单层抽屉原地看原文、统一命名「资料与规程」、浅色顶栏、决策研判去重影、右栏 `本单台账 \| 业务资料` | 守住旧假设 `sidebar.panellist === 1`，保留 `settings.section` 二跳页与 V4 输入框红框两枚控件 |
| **V9.1** | 2026-12-29 | [full-ui-defect-and-polish-audit](../full-ui-defect-and-polish-audit/README.md) · [Note](../../../../notes/implemented/architecture/2026-12-29-full-ui-ux-polish-and-tooltip-system.md) | 删掉左下角太阳形小齿轮、补齐 `check`/`scale` 图标、引入全局 `PortalTooltip`、修对比度/浮层/溢界 | 清理了底栏冗余齿轮，但用户实机一眼看到更深层的两处错位，促成本轮 **V10** |

> 关键洞察：过去几轮都在「打磨每个页面内部」和「守住 V1/V6.1 遗留的槽位教条」，**没有重新质疑 V4 的输入框红框与 V6.1 的全局设置二跳中转页**。

---

## 二、反馈 1 推敲：把生意管家设置放到「眼前生意」下面 + 中间全幅 Tab 页

### 1. 现状的三重别扭（对照用户截图 1 与截图 2）

1. **宿主全局「设置」被霸占首位，点开却只是广告牌**：`deals-settings-section` 设了 `order: -5`，在「设置」弹窗里排在 `通用设置 / 模型 / Agent 预设 / 远程连接` 之前。但点进去只有一张「打开『资料与规程』→」卡片 + 4 个数字卡，本质是一张**先关弹窗再跳主面板的二跳中转页**。用户会本能怀疑「我到底是在配软件，还是在配我的生意？」
2. **业务核心工作区躲在左下角工具区**：`deals-ledger-dock` 放在 `sidebar.footer.action`（`... 更多` 上方）。桌面软件用户的心智是「左侧主导航放业务工作区，左下角放账号与系统设置」，把「资料与规程」放进底栏既不显眼又与系统设置混层。
3. **中间页顶栏仍带着假弹窗「← 返回」**：`deals-config-hub` 明明已经是全幅 `main` 主面板，顶栏左侧却摆了一个大号 `← 返回眼前生意 / ← 返回当前对话` 按钮，强迫用户把它当成「临时跳出来的模态设置页」，而不是跟「眼前生意」并列的常驻工作区。

### 2. DSH `0.3.0-rc.4` 原生实码核实

基于本机安装的 `@deepseek-ai/dsh@0.3.0-rc.4` 客户端源码逐行核查：

- **`dsh-client-ui-sidebar/lib/client.js`**：`SidebarRoot` 原生遍历全部 `panels = renderSlot('sidebar.panellist')` 并渲染成同级导航行（带 `aria-current="page"` 选中高亮、窄轨 `Tooltip` 折叠为纯图标）。同时 [tools/harness/harness.patch.yml](../../../../tools/harness/harness.patch.yml) 已设置 `entry-customization: disabled: true`，因此不会冒出 `Pin` / `More` 图标噪点。
- **`dsh-client-ui-layout`**：`layout.selectPanel('deals-config-hub')` 原生切换中间 `main` slot，与 `selectPanel('deals')` 完全对等。
- **仓库门禁**：[checks/rules/bundle.ts](../../../../checks/rules/bundle.ts) 第 445 行仅断言「注册了 `sidebar.panellist`」，**不锁死数量 === 1**；锁死 `=== 1` 的只是旧单测 `tests/client/config-hub.client.test.ts:110`（记录的是 V6.1 已被质疑的旧决定）。
- **`shared` 模式零污染**：第二个 `sidebar.panellist` 必须经 `createStandaloneSlotController` 动态注册——只在 `shellMode === 'standalone'` 出现，切回 `shared` DSH 宿主立即销毁，不污染编程用户的左侧栏。

### 3. V10 信息架构方案

左侧栏（`sidebar.panellist`）改为清晰的两项同级工作区（都在 `+ 新会话` 下、`工作区` 上）：

```text
[ 生意管家 ]
[ + 新会话 ]  [ ⚡ ]
┌──────────────────────────────────┐
│  ▤  眼前生意                      │  order: 5  (key: deals)
│  ⚙  管家设置  ← 或「资料与规程」   │  order: 10 (key: deals-config-hub, standalone 动态)
└──────────────────────────────────┘
工作区  deals-workspace
  [报] 江北机场报价能否承接评估
  [问] 江北机场报价可行性评估
  ...
(左下角)  ⚙ 设置  ← 干净的宿主系统级 4 项：通用设置 / 模型 / Agent 预设 / 远程连接
```

**四个关键收口点：**

1. **命名候选对比**（原型顶部可实时切换体验）：
   | 候选名 | 优点 | 风险 | 建议 |
   |---|---|---|---|
   | **`管家设置`** | 直接回应「生意管家的设置」直觉，4 字短利落，与左下角系统「设置」形成「业务 vs 系统」对称 | 略弱化「查看已读资料清单」这一只读属性 | 推荐候选 A |
   | **`资料与规程`** | 沿用 V9 统一术语，准确表达「本机资料 + 生意底线 + 高级接入」且规避「设置=我要改很多参数」的焦虑 | 与用户口语「管家设置」心智距离稍远半步 | 推荐候选 B（最稳妥） |
   | **`资料与设置`** | 折中两者，直白好懂 | 略显拼凑，缺少产品辨识度 | 备选 |

2. **旧入口彻底退场（不留两套门）**：
   - **全局 `settings.section`**：在 `standalone` 独立壳下**不再注册**（或返回不挂载），让 DSH 原生「设置」弹窗干净回归 `通用设置 / 模型 / Agent 预设 / 远程连接` 4 项，彻底告别「霸占首位却只是二跳广告牌」。（`shared` 共享宿主中继续保留轻量只读信息卡，因为 `shared` 壳没有左侧第二个导航入口。）
   - **左下角 `deals-ledger-dock`**：日常常态**不再占据底栏**（否则又形成双入口）；唯一例外是未来多源连接器出现「授权过期 / 同步失败」时，可按需冒出一条极轻量的状态提示条，或把状态圆点直接放在新导航行 `sidebar.panellist.trailing` 上（推荐放 trailing 状态点，底栏彻底归零）。

3. **中间全幅 Tab 页去假弹窗感**：
   - 移除顶栏常驻的 `← 返回眼前生意` 大按钮（用户随时点左栏「眼前生意」或任一会话即可切回，不再把常驻工作区装扮成弹窗）。
   - **仅在从具体商机/报价深链跳入**（例如从江北机场抽屉点「调整这类生意规矩」）时，在页头上方显示一条轻量上下文返回条：`来自「江北机场」· ← 返回刚才的商机`，普通点击左栏进入时绝不出现。
   - 页头右侧放置产品级只读承诺徽标（`🔒 只读保护中 · 不改账表不外发`）和「刷新账本」按钮——**把本该属于全局的只读承诺放回这里，顺手解放聊天输入框！**

4. **中间 Tab 结构对比（原型顶部可切换）**：
   - **4 Tab（现状）**：`资料接入` ｜ `已读资料 (N)` ｜ `生意规矩` ｜ `高级接入与预览`（结构最细，但「资料接入」与「已读资料」两个 Tab 同属资料维度，首次用户容易犹豫点哪个）。
   - **3 Tab（推荐精简）**：`资料来源与清单` ｜ `生意规矩` ｜ `高级接入`——把「本机资料文件夹 / 办公软件连接 / 已读文件清单（折叠可展开）」合并为同一心智，切一次 Tab 就能回答「读了什么、连了什么、还能接什么」。

---

## 三、反馈 2 深度 UX 推敲：彻底重做输入框红框（`[🔒 只读保护]` + `[📖 快捷]`）

### 1. 第一性原理逐条诊断（对照用户截图 3）

截图 3 底栏左到右现状为：
`[ + ]`  **`[ 🔒 只读保护 ]`  `[ 📖 快捷 ]`**  ……  `[ ◫ 伴读台 ]`  `1214 DeepSeek-V4.1-Flash High ⌄`  `(↑)`

**红框里这两枚控件让用户困惑的 6 个根因：**

| # | 控件 | 缺陷类别 | 为什么用户体验糟糕 |
|---|---|---|---|
| 1 | `[🔒 只读保护]` | **False Affordance（伪按钮）** | 外观是一个完整的圆角边框药丸按钮（比旁边 `[◫ 伴读台]` 甚至还醒目），放在原生 `权限下拉 ⌄` 的位置上，用户第一反应是去点它切换权限，结果**点不动、没有任何下拉或反馈**——典型的「长得像按钮的死文字」。 |
| 2 | `[🔒 只读保护]` | **作用域错位 + 视觉噪音** | 只读是整个「生意管家」产品的全局不变量，不会每条消息变化一次。把它永久钉在每次打字都要看的输入框正下方，属于把「开发者免责声明」糊在用户脸上（而且左上角设置页、右栏、首页都还在重复写「只读」）。 |
| 3 | `[📖 快捷]` | **与原生 `[+]` 严重撞车** | 它左边隔一个死胶囊就是 DSH 原生的圆形 **`[+]`**（Tooltip：「添加文件或调用指令」）。老板根本分不清：**「点加号还是点快捷？哪边发文件、哪边做巡检、哪边引商机？」** |
| 4 | `[📖 快捷]` | **命名空泛 + 图标复读 + 工程师黑话** | ①「快捷」二字完全没说清快捷什么；② 用的 `book` 书本图标已经同时用在左上角品牌 Logo 和「眼前生意」导航行上，三处同图标视觉失焦；③ 点开后直接露出 `/deals-weekly`、`/sandbox` 程序员斜杠指令。 |
| 5 | `[📖 快捷]` | **默认单源态 95% 空壳占位** | 它当初设计成「分段 `[sources?, commands, anchors]`」，是为未来接了用友/飞书后勾选「本次提问查哪些来源」留的位置；但今天 99% 的默认单源态只有 2 条命令 + 5 个锚点（且 `@` 触发器本身已支持选商机），属于**提前把未生效的未来脚手架摆上主桌面**。 |
| 6 | 两者共同 | **3 套视觉语言拼贴** | 圆形灰底 `[+]`（DSH 原生）→ 圆角线框死胶囊 `[🔒 只读保护]` → 圆角实底线框 `[📖 快捷]` → 无框 `[◫ 伴读台]` → 无框模型选择。像 3 个不同插件强行挤在一条工具栏上。 |

### 2. DSH `0.3.0-rc.4` 实码核实：两条干净原生通道

逐行核查安装版 `@deepseek-ai/dsh@0.3.0-rc.4` 后确认，**不需要任何 DOM Hack，也不需要修改 `presets/deals.patch.yml`**：

1. **彻底移除死胶囊 `[🔒 只读保护]`（双重洁净保障）**：
   - 查阅 `dsh-web-app/cordis.patch.yml` L542–543：原生权限 UI 条目 ID 是 **`ui-permission`**（包名 `@deepseek-ai/dsh-client-ui-permission-presets`），它负责输入框下拉、`settings.general` 权限行和 `/permission` 斜杠命令。
   - 仅在独立壳覆盖层 [tools/harness/harness.patch.yml](../../../../tools/harness/harness.patch.yml) 中增加 `- id: ui-permission` / `disabled: true`（**不影响**后端 `permission.defaultPreset: read-only` 沙箱与 `deals-guard` 双层默认拒绝守卫，也不影响共享 DSH profile）。
   - 同时保留客户端 `conversation.input.permission`（`priority: -1`）在 `shellMode === 'standalone'` 返回 `null`，形成双保险；`InputBar` 的 `.modes` 容器无子元素时零高度占位（需实机 E2E 确认无多余 `gap` 留白）。
   - **安全感不丢失，只搬到对的位置**：只读承诺在「眼前生意」页头/「管家设置」页头徽标，以及首次进入空白会话的一句安静副文里表达（不占每轮对话输入框）。

2. **废除重复的 `[📖 快捷]`，将有效能力用老板人话融入原生 `[+]`（`dsh-client-ui-commands`）**：
   - 查阅 `dsh-client-ui-conversation/lib/client.js`：原生 `[+]` 调用 `inputTriggers.toggleSource('command', { trigger: '/', ... })`。
   - 查阅 `dsh-client-ui-commands/lib/types/client/contract.d.ts`：`ctx.commandUi.register(contribution: CommandContribution)` 是官方公开 API，支持**纯客户端命令**（无 host descriptor，直接合并进原生 `[+]` 菜单，并自动随 locale 切换更新），提供两种形态：
     - `ui: { kind: 'action', run(session) }` — 点击直接展开右栏「报价底线试算」或填入全盘经营巡检草稿，**且官方契约明确不拒绝带附件草稿**；
     - `ui: { kind: 'popupSelect', options, onSelect }` — 点击直接弹出原生搜索选择面板（选择商机/报价锚点或审单规程，复用既有 `/deal` `popupSelect` 模式）。
   - 附带注意：需核实 `dsh-client-ui-commands` 合并 `contributions` 时的分组顺序（在落地 issue 前用真实 harness 跑一次 `toggleSource('command')` 确认老板人话条目排在最前、无 `/deals-weekly` 英文斜杠冗余）。若 `commandUi.register` 无法控制与内置命令（如 `/compact`、`/clear`）的视觉分隔，备用路径是在 `conversation.input.left` 中仅当 `extraSources > 0` 时渲染轻量无框幽灵按钮 `资料源 (N)`，默认单源态完全返回 `null`。

### 3. V10 输入框重设计

**默认单源态（消除红框全部噪音，只剩 DSH 原生韵律）：**

```text
┌─────────────────────────────────────────────────────────────────────────┐
│  问钱够不够、某单卡在哪，或直接粘贴客户压价微信 / 会议纪要…               │
│                                                                         │
│  ( + )                              [ ◫ 伴读台 ]   DeepSeek-V4.1 High ⌄ (↑) │
└─────────────────────────────────────────────────────────────────────────┘
```

- **原生 `( + )` 菜单打开后的老板人话内容**：
  - `添加文件或图片`（原生附件入口，保留）
  - **常用经营动作**：
    - `做一次全盘经营巡检`（预填只读巡检草稿，替代 `/deals-weekly`）
    - `打开报价底线试算`（直接展开右栏试算台，替代 `/sandbox`）
  - **引用账本对象**：
    - `引用一单商机 / 报价…`（弹出搜索面板，等价输入 `@`）
    - `选择审单规程…`（复用已有 `/deal` 弹窗，按 7 类生意选规程）
- **顺手统一 `[ ◫ 伴读台 ]`**：去掉突兀的独立实边框，改成与右侧 `DeepSeek-V4.1-Flash High ⌄` 一致的无框幽灵按钮（hover 浮起微底色、右栏展开时呈轻高亮态），整条工具栏彻底回归 1 套原生视觉语言。

**未来多源接入态（当用户真的连了用友 / 飞书等 `extraSources > 0` 时）：**

| 方案 | 表现 | 优点 | 代价 |
|---|---|---|---|
| **方案 A（推荐）** | 依然保持输入框极简 `[+]`，把「本次提问参考资料」放进 `[+]` 菜单顶部勾选组；**只有当用户取消勾选某来源（偏离全选默认）时**，才在输入框上方自动出现一条可点撤销的轻量提示条 `本次已排除：用友财务 ×` | 99% 全选场景零噪音，偏离默认时状态清晰可见 | 多源切换需多点一次 `[+]` |
| **方案 B** | 仅在 `extraSources > 0` 时，在 `[+]` 右侧按需出现一个**无框幽灵按钮** `资料源 (2) ⌄`，单源态返回 `null` | 多源用户高频切换快一击 | 多源用户工具栏多 1 个按钮 |

> 两种方案在 V10 离线原型里都能一键切换对比。

---

## 四、交互原型说明与验收清单

离线可交互 HTML 原型位于 [prototype/v10-ux-prototype.html](prototype/v10-ux-prototype.html)，使用 `deals-workspace/生意管家/` 的真实商机、报价与文件统计（经 `prototype/build.ts` 严格脱敏校验无本机私有路径、复用真 `quote-core.ts` BigInt 试算），默认暗色主题贴合用户截图。

顶部对照条提供 5 组实时开关：
1. **方案对照**：`V10 推荐` ⇄ `V9 现状`（一键直观对比红框两枚控件与设置页二跳弹窗）
2. **导航命名**：`管家设置` / `资料与规程` / `资料与设置`
3. **中间 Tab**：`3 Tab（精简推荐）` / `4 Tab（现状）`
4. **数据源态**：`仅本机目录（默认）` / `已连用友财务（多源）`（多源时可切换 `方案 A：收入 +` vs `方案 B：按需幽灵按钮`）
5. **快捷跳转**：`看反馈 1：管家设置` / `看反馈 2：会话输入框` / `看全局设置弹窗` / `看眼前生意` / `暗色 ⇄ 亮色`

自动化 CDP 检查（[prototype/check/e2e.ts](prototype/check/e2e.ts)）覆盖：`1440×900` 暗/亮色与 `390×844` 窄屏、0 JS 异常、0 外部网络请求、0 横向溢出、V10/V9 左栏项数与设置弹窗隔离校验、`[+]` 融合菜单点击生效、伴读台抽屉开关与深链上下文返回条。

---

## 五、爆炸半径、门禁清单与待拍板 4 项核心决策

### 1. 后续落地预计爆炸半径（本轮尚未改动）

按实码 grep 统计，共有 **20 个测试/探针文件** 引用了 `deals-readonly-permission-badge`、`deals-input-plus-btn`、`deals-input-menu-popover`、`deals-settings-section`、`settings-open-config-hub-btn`、`deals-ledger-dock`、`deals-config-hub` 或 `sidebar.panellist`：

- **高命中核心文件**：`probes/browser/v2-page-e2e.ts`（43 处）、`tests/client/config-hub.client.test.ts`（24 处）、`probes/browser/interaction-invariants.ts`（14 处）、`tests/client/executive-cockpit-seams.client.test.ts`（8 处）、`tests/client/connector-intake-and-config-bay.client.test.ts`（8 处）、`probes/e2e/runner.ts`（8 处）。
- **需部分取代的历史 Note**（待拍板落地时写入新 V10 Note 并注明 supersedes 关系）：
  - `2026-12-21-executive-shell-cockpit-and-seams.md`（取代 Seam #1/#2/#5 的独立壳默认展示策略）
  - `2026-12-21-v6-1-fullwidth-workspace-config-hub.md`（取代「否决放进 `sidebar.panellist`」与「左下角唯一入口」）
  - `2026-12-26-v9-ux-coherence-and-single-anchor-navigation.md`（取代 `sidebar.panellist === 1` 与延续 V4 输入框布局）
- **需同步检查的门禁与配置**：
  - [tools/harness/harness.patch.yml](../../../../tools/harness/harness.patch.yml)（禁 `ui-permission` 前须先跑 `dsh --dump-config` 验证无依赖报错）
  - [checks/rules/bundle.ts](../../../../checks/rules/bundle.ts)（已确认不锁死 `=== 1`）
  - [checks/rules/client-contracts.ts](../../../../checks/rules/client-contracts.ts)（如保留 `conversation.input.permission` 空渲染，仍须经 `createStandaloneSlotController` 包裹）
  - `tests/client/` 与 `probes/browser/` 全量更新后须跑 `pnpm check:full` + 真机多图复核。

### 2. 待拍板的 4 项核心决策

请在体验 [v10-ux-prototype.html](prototype/v10-ux-prototype.html) 后直接回复你的选择，确认后我再 promote 为 V10 落地 issue 并进入实现：

1. **左栏第二个入口叫什么？**
   - A. `管家设置`（直觉最强，与左下角系统「设置」对称）
   - B. `资料与规程`（沿用 V9 统一术语，弱化「要改很多参数」心理压力）
   - C. `资料与设置`（折中两者）
2. **中间 Tab 页保留 3 Tab 还是 4 Tab？**
   - A. **3 Tab（推荐）**：`资料来源与清单` ｜ `生意规矩` ｜ `高级接入`
   - B. **4 Tab（维持现状）**：`资料接入` ｜ `已读资料` ｜ `生意规矩` ｜ `高级接入与预览`
3. **旧入口怎么处理？（推荐彻底退场，不留双入口）**
   - 独立壳下撤掉全局「设置」弹窗首位的「生意管家」二跳页（系统设置回归 4 项），并移除左下角 `deals-ledger-dock` 卡片（异常状态改用导航行 trailing 状态点提醒）。是否同意？还是希望在左下角保留只读小刷新按钮？
## 六、调整界面背后的 10 条底层逻辑与不变量敲打

在把 4 项拍板决定（`管家设置` / `3 Tab` / 旧入口退场 / 多源方案 A）落成代码前，逐条核对安装版 `@deepseek-ai/dsh@0.3.0-rc.4` 与现有客户端源码，确保界面重排**零破坏**任何后台逻辑、安全锁或跨槽位生命周期：

1. **只读双锁零降级**：在 `tools/harness/harness.patch.yml` 禁用 `ui-permission` 仅隐藏前端权限下拉与 `/permission` 命令，后端 `permission.config.defaultPreset: 'read-only'` 与 `deals-guard` 双层默认拒绝守卫原封不动；客户端 `conversation.input.permission`（`priority: -1`）仍仅在 `shellMode === 'standalone'` 动态挂载并返回 `null` 作双保险。
2. **定时器清理不随底栏删除而丢失**：原 `registerFooterLedgerDock` 内注册了 `ctx.effect(() => clearAllTimers, 'deals-butler: cockpit-dock timers')`，移除左下角 `deals-ledger-dock` 时必须把该清理钩子迁入 `registerCompanionTabs`，并给 `ConfigHubView` 页头刷新按钮的 `1600ms` `.is-done` 定时器补上卸载 `clearTimeout`。
3. **`shared` 宿主零污染且保留只读摘要**：新增对称生命周期控制器 `createSharedOnlySlotController(store, register)`，使 `settings.section`（`deals-butler`）仅在 `shellMode !== 'standalone'` 挂载、切入 `standalone` 立即卸载；`sidebar.panellist` 的 `deals-config-hub` 与 `sidebar.panellist.trailing` 状态点则严守 `createStandaloneSlotController`，切回 `shared` 立即销毁。DSH `dsh-client-ui-sidebar` 与 `dsh-client-ui-settings-general` 均已核实通过 `slots.subscribe(...)` 响应式重算导航行。
4. **左栏直点 `管家设置` 照常触发远端同步**：原 `openCommonIntake()` / `openConfigBay()` 会在 `rpcStatus === 'idle'` 时触发 `syncRemoteRuntime()`；V10 直切 `main` 面板后，`ConfigHubView` 挂载必须调用 `connectorStore.ensureRemoteSynced()`，避免远端连接器状态卡死在 `idle`。
5. **上下文返回条与常驻导航严格分流**：新增 `deepLinkOrigin: { panelId, label } | null`。仅从单子抽屉等携带 `originLabel` 深链跳入时显示上下文返回条（含 `config-hub-return-btn`）；从左栏直接点击或切离 `deals-config-hub` 时自动清空，告别假弹窗 `← 返回`。
6. **快捷刷新不丢入口、异常态不哑巴**：页头保留 `deals-ledger-quick-refresh`（带 `.is-spinning`、`.is-done` + `Icon('check')` 及 `Tooltip`），`Primary+Alt+0` 快捷键保留；`sidebar.panellist.trailing`（`id: 'deals-config-hub'`）仅在 `tone` 为 `error`/`warn`/`lag`/`expired` 时渲染状态圆点，健康/演示态返回 `null` 零噪点。
7. **3 Tab 兼容历史深链与原始路径折叠**：`openConfigHub('lineage')` / `setHubTab('lineage')` 在 `connector-model.ts` 内自动归一化为 `'sources'`，不破坏历史调用点；Tab 1 同屏渲染 `ConnectorIntakeView` 与 `LineageCardView`，同时把 `LineageCardView` 主行的裸 `.csv`/`.json`/中文文件名收纳进折叠 `<details data-testid="lineage-raw-paths">`，确保 Tab 1 默认可见面继续通过 21 词 `BOSS_BANNED_JARGON` 与 EN 零 CJK 门禁。
8. **`commandUi.register` 零冲突与草稿消费顺序防竞态**：核实 `dsh-client-ui-commands/lib/client.js` 源码后确认：① `deals-weekly` / `deals-sandbox` / `deals-anchor` / `deals-sources` 与 host `/deal` 命令零重名；② `PopupSelectController.settle()` 在 `onSelect` **之后**才调用 `consume(segment)`，因此 `deals-anchor` 的 `onSelect` 必须通过 `setTimeout(..., 0)` 异步追加草稿，避开 `draftRev` 竞态；③ 移除 `inputTriggers` 里重复的 `/` 源 `deals-commands`（保留 `@` 源 `deals-anchors`），所有注册均挂入 `ctx.effect` 统一 dispose。
9. **多源方案 A 单一事实源**：`deals-sources` 与 `DealsComposerDock`（`conversation.composer.dock`）的排除提示条（`deals-excluded-source-chip`）直接消费既有的 `connectorStore` `inputMenuSourcesSection.items`（`checked === false`）与 `resetTurnSources()`，**不新建第二套排除状态数组**；`standalone` 全选默认态 `DealsComposerDock` 返回 `null` 零占位，`shared` 模式保持原脚注不变。
10. **无框幽灵 `伴读台` 与 11 条 Client AST 门禁**：`.dbt-companion-btn` 改为无框幽灵样式并保留 `[aria-expanded="true"]` 与 Tooltip；所有新增类名写入 `SHELL_CSS`（`no-undefined-dbt-class`），所有纯图标按钮带 `aria-label`（`no-unlabeled-icon-button`），所有 `Icon` 名称来自注册表（`no-unknown-icon-name`），`standalone` 动态槽位均经生命周期控制器守卫（`no-unscoped-standalone-brand`）。

---

## 七、用户拍板结果（2026-12-29）

1. **左栏第二个入口命名**：`A. 管家设置`（EN：`Butler Settings`）
2. **中间页 Tab 结构**：`A. 3 Tab`（`资料来源与清单 | 生意规矩 | 高级接入`）
3. **旧入口退场**：同意在独立壳撤出全局「设置」弹窗首位的「生意管家」二跳页与左下角 `deals-ledger-dock` 卡片（异常改用导航行 trailing 状态点）
4. **多源态「本次提问参考资料」**：`A. 方案 A`（收入 `+` 菜单，取消勾选才在输入框上方出现可恢复提示条）

