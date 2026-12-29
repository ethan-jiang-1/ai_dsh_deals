---
topic: full-ui-defect-and-polish-audit
intent: 系统扫描生意管家全部 UI 表面，定位红框多余控件、消失图标、Mouse Over 缺失及低级 UX/视觉/对比度/文案缺陷，并提出六层扫描法与三波收口路线
---

# 全界面体验与低级缺陷体检：扫描方法论与实证台账

> 对应题名页：[README.md](README.md) ｜ 可执行 UX/UI 修复蓝图：[2026-12-29-ux-and-ui-remediation-plan.md](2026-12-29-ux-and-ui-remediation-plan.md) ｜ 截图目录：[screenshots/](screenshots/) ｜ 基准日期：2026-12-29

## 一、为什么现有门禁全绿仍漏低级 UI 错

当前仓库已有 `client-contracts.ts`（9 条静态规则）、`interaction-invariants.ts`（7 项物理不变量）与 `v2-page-e2e.ts`，但以下 **7 类结构性盲区** 仍会让肉眼一眼穿帮的低级错误穿过全部绿灯：

1. **未校验 `Icon` 名称存在性**：`helpers.ts` 的 `Icon({ name })` 用 `paths[name] ?? []` 静默回退为空 `<svg></svg>`，AST 静态门禁不核对调用名是否在 `paths` 键集中，导致未定义的 `'check'` 顺利入库。
2. **只采初始态，不采交互后瞬态**：`interaction-invariants.ts` 的 `emptySvg` 只在首屏静态状态采样，用户点击快速刷新后 1.6s 内变成空白框的瞬态完全漏检。
3. **对比度只抽样 3 个选择器**：现有对比度巡检未扫描全量可见叶子文本，导致亮色模式下大量徽章/标签直接复用 `--dbt-warn`（`#f59e0b`）/ `--dbt-success`（`#22c55e`）作前景字（对比度仅 `2.06–2.28`）。
4. **未检测 Popover 几何高度与 CSS 声明冲突**：`PortalPopover` 同时挂载 `.dbt-portal-popover`（inline `top`/`left`）与 `.dbt-input-popover`（`bottom: calc(100% + 8px)`），门禁只断言 `[data-testid="deals-input-menu-popover"]` 存在于 DOM，不测 `height` 是否被压成细缝。
5. **未检全站 Hover Tooltip 语义覆盖**：234 个交互控件中仅 7 个带原生 `title`、10/11 类状态芯片缺提示；原生 `title` 还存在 ~1.5s 延迟、无主题样式、文案过短等问题。
6. **缺乏 CSS 重复选择器与排版对齐巡检**：`styles.ts` 内存在 171 处重复 `.dbt-*` 选择器（整块 `.dbt-btn`/`.dbt-btn-primary`/`.dbt-tag`/`.dbt-nav-tab` 在 ~131 行与 ~1458 行完整双份复制），容易改了 A 处漏了 B 处。
7. **机器无法替老板审视语义与观感**：如「阶段从『商务谈判』到『商务谈判』」「100% 委托 quote-core.ts」「`floorMarginBps`」「`Pipeline 虚高 (+2000 bps)`」、5 种金额格式混用、红框 `settings` 图标长得像太阳、KPI 副标题牛头不对马嘴等，必须靠多模态逐图目视复核捕获。

---

## 二、六层全界面扫描方法论与本次覆盖边界

回答「有什么好的手段走一遍全部界面」——推荐把 **六层扫描法** 固化为版本收口标准流程：

| 层级 | 手段 | 本次执行结果 | 能抓什么 |
|---|---|---|---|
| **L1 槽位与入口地图** | 盘点全部 `slots.register`（32 处注册点）、全部 `data-testid`、全部跨页导航触发器与中英核心术语表 | 已完成（37 个 client `.ts` 文件全扫） | 入口冗余、命名漂移、中英语义错位 |
| **L2 静态 AST & CSS 卫生扫描** | TypeScript AST 解析全部 `Icon` 调用/定义、`<button>`/`chip` `title` 与 `aria-label`、嵌套交互、无键盘可点击容器、重复 `data-testid`、`styles.ts` 重复选择器 / `z-index` 阶梯 / `ellipsis` / 硬编码色 | 已完成（234 控件、54 `Icon` 调用、15 图标、171 重复选择器） | 缺图标、缺 Tooltip/ARIA、CSS 双份漂移、可访问性债 |
| **L3 真机隔离 CDP 全界面爬虫** | 启动隔离 `DSH_HOME`（`v8-demo`、`v8-empty`、`v8-imperfect-reality`、`zh`/`en`、3 档视口、亮/暗主题），每屏自动跑 9 项探测器（含点击刷新后瞬态 `emptySvg`、全 DOM 对比度、溢出、截断、重叠、`<24px` 小目标、视口裁切、运行时异常） | 已跑通 36/42 次抓取（耗时 49.6s，零控制台异常/运行时错误）；去重后留存 **35 张有效截图** | 交互瞬态、真实视口溢出、实际对比度、小触控目标、真实重叠 |
| **L4 多模态逐图目视复核** | 对全部 35 张 PNG 逐张目视审查（高密区域放大复核），与 L2/L3 结果交叉去重并回源码定位精确 `file:line` | 已完成（35/35 全部逐图目视） | 像太阳的图标、压扁细缝、巨型蓝块、错位换行、同色撞色、工程黑话、荒谬文案 |
| **L5 核心旅程走查（后续补完）** | 以老板真实任务串联：冷启动→接表→看盘→审单→改规矩→追问→右栏核对原表→回看 | 本次覆盖前 4 段与会话/研判台；右栏子页被 P0 溢出阻断 | 跨页断链、情绪摩擦、概念混淆 |
| **L6 永久门禁固化（Wave 3）** | 把本次高价值检查上收为 `checks/rules/client-contracts.ts` AST 规则与 `probes/browser/interaction-invariants.ts` 断言 | 方案已出（见 §五），待拍板实施 | 防止同类低级错复发 |

### 本次扫描诚实未覆盖与脚本已知局限

- **4 个右栏子表面被真实 P0 Bug 阻断（`21`–`24`）**：`21-session-dossier-files`、`22-session-evidence-split`、`23-session-rightbar-guide`、`24-session-sandbox` 因右栏在 `1440×900` 视口下横向爆出右边界（`left: 1223..1527`、`1584..1674`、`1665..1693`），导致 `session.realClick` 拒绝点击视口外元素而未成图。这本身构成 P0 溢出铁证，修复后须补拍核验。
- **2 个交互镜头未捕获（`19`、`26`）**：`19-blank-hero-preflight`（`deals-preflight-preview` 在 4s 内未出现，需复查触发条件）；`26-smart-router-modal`（重载后抽屉中 `session-bridge-btn` 等待超时，需单独复查）。
- **2 个阶段分支未拍**：`08-deal-drawer-qualify-collections` 因 `OPP-1101` 处于 `negotiating` 阶段，而 `v8-toggle-qualify-btn` 仅在 `exploring` 显示、`v8-toggle-collections-btn` 仅在 `active` 显示（[deal-brief-drawer.ts](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts#L791-L806)），原拍重复图已删除；后续修复阶段须用对应阶段单子（如 `OPP-1103` 与 `HT-2026-047`）补拍。
- **对比度脚本 `color-mix()` 局限（避免假阳性）**：临时对比度计算函数仅解析 `rgb()/rgba()`，未解析 `color-mix(in srgb, ...)`，因此报告中 `.dbt-btn-primary` 白字算出的 `ratio=1.0 / 1.04` **不记为真实缺陷**；下文仅将实测为真实 `rgb()` 且肉眼可证实过浅的条目列入 P0/P1。
- **`05-home-data-drawer` 假阳性排除**：脚本报 `重新读取` 与 `关闭` 重叠（`area=467`），经目视与 `z-index` 核查，两者分处不同层级（`z=12` 顶栏在 `z=46` 抽屉下方），**不列为重叠 Bug**。

---

## 三、红框控件剔除、刷新消失图标与全局 Mouse Over 体系

### 3.1 红框按钮（`deals-ledger-config-gear`）：直接剔除

- **位置**：[cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L357-L364)，实拍见 [01-home-list-light.png](screenshots/01-home-list-light.png) 左下角。
- **双重低级错误**：
  1. **图标画错**：[helpers.ts](../../../../packages/dsh-deals-butler/src/client/helpers.ts#L429-L432) 的 `settings` 图标由 1 个圆 + 8 条放射短线构成，肉眼直接误读为「太阳 / 亮暗主题切换（☀）」，而非齿轮。
  2. **功能完全冗余**：紧邻左侧的「资料与规程」主按钮已直达 `deals-config-hub`（第 4 个 Tab 就是「高级配置」），底部狭小侧栏再放一个入口纯属视觉噪音；且 `dockConfigGear` 中英译文错位（中文「进入高级配置」vs 英文 `"Open data configuration"`，[locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts#L350) / [locales.ts](../../../../packages/dsh-deals-butler/src/client/locales.ts#L1751)）。
- **剔除影响清单**（Wave 1 实施时同步清理）：
  - 删除 [cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L356-L365) 中的 `deals-ledger-config-gear` 按钮（同时修正或移除 `helpers.ts:429` 的太阳形 `settings` 图标与孤立 `dockConfigGear` key）。
  - 同步更新断言依赖：[interaction-invariants.ts](../../../../probes/browser/interaction-invariants.ts#L295)、[L340](../../../../probes/browser/interaction-invariants.ts#L340)、[L705](../../../../probes/browser/interaction-invariants.ts#L705)（改点 `.dbt-ledger-dock-trigger` 进入 `deals-config-hub`），并复核 `tests/client/` 中对底栏的快照断言。

### 3.2 紧邻刷新按钮的隐藏 P0：点击后图标变空白框

- **现象**：点击左下角刷新图标（`deals-ledger-quick-refresh`）后，按钮在 1.6s 完成态期间变成**彻底空心的空白框**（实拍见 [02-home-dock-after-refresh.png](screenshots/02-home-dock-after-refresh.png) 左下角，CDP 实测 `emptySvg=1, primitives=0`，且连续波及 `02`–`09`）。
- **根因**：[cockpit-dock.ts](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L354) 渲染 `refreshDone ? 'check' : 'refresh'`，但 [helpers.ts](../../../../packages/dsh-deals-butler/src/client/helpers.ts#L387-L449) 的 `paths` 中**根本没有定义 `'check'`**。
- **修法**：补齐标准勾号 `'check'` SVG 路径，并在 `client-contracts.ts` 新增 `no-unknown-icon-name` AST 规则永久封死此类错误。

### 3.3 全局 Mouse Over 提示体系（零依赖统一 `PortalTooltip`）

**实测现状**：
- 全客户端 234 个交互控件中仅 **7 个** 带 `title`（`2.99%`），仅 **8 个** 带 `aria-label`（`3.42%`）；
- **3 个纯图标按钮**无 `title`：`v8-deal-drawer-close`（[deal-brief-drawer.ts](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts#L704)）、`dbt-drawer-close`（[evidence-workbench.ts](../../../../packages/dsh-deals-butler/src/client/evidence-workbench.ts#L354)）、`EvidenceButton`（[index.ts](../../../../packages/dsh-deals-butler/src/client/index.ts#L343)，甚至缺 `aria-label`）；
- **10/11 类状态芯片**无任何 hover 解释（`只读`、`演示数据`、`低于底线 · 别接`、`需要重点盯`、`观察`、`底表变`、`关注`、`红线`、`在跑 8 单` 等）。
- 仅有的 7 个原生 `title` 存在三大硬伤：浏览器默认 ~1.5s 才弹出、无主题样式、文案过短或与按钮文字重复（例如只写 `"刷新"` 或 `"快捷意图速启舱"`）。

**推荐方案**（零外部依赖，复用现有 `useDocumentPortal()` 与 `interaction-primitives.ts` 定位夹紧逻辑）：
1. **新建统一 `PortalTooltip` 原语**（落 `interaction-primitives.ts` 或相邻叶模块）：
   - 同时响应 `onMouseEnter`/`onMouseLeave` 与 `onFocus`/`onBlur`（键盘用户同等可用），`Escape` 立即关闭；
   - 显示延迟 `150ms`、关闭延迟 `80ms`，指针移入提示气泡本身不闪烁；
   - 渲染在 `useDocumentPortal()`（与 `PortalPopover` 同源防裁切），复用 `clampPopoverPosition` 逻辑自动翻转上下左右并限制最大宽度 `260px`；
   - 自动绑定 `aria-describedby`（遵循 WCAG 1.4.13 Hoverable/Dismissible/Persistent）；
   - 样式锚定 `body` 与 `body[data-ds-dark-theme]`，高对比圆角轻阴影，`z-index` 高于 Drawer/Popover（如 `160`）。
2. **首批必覆盖 5 类元素**：
   - 底栏与顶栏控件：「资料与规程」（说明只读账本 vs 可改规程）、「快速刷新」（说明立即重读本地原表与最近读取时间）、「数据与口径」、「重新读取」；
   - 全站状态/信任芯片：`只读`、`演示数据`、`底表变更`、`低于底线 · 别接`、`需要重点盯`、`建议留意`、`先核关键前提`、`已发现`/`推断`/`待核实`；
   - 纯图标按钮与缩写控件：抽屉关闭 `×`、上一单/下一单、快捷按钮 `+`、折叠/展开箭头、试算台预设小数值（`836`/`1200`/`1600` 说明怎么算出来的）；
   - 截断文本：所有带 `text-overflow: ellipsis` 的 20 个 CSS 类（如 `HT-2026-047 · 2026-12-15`、长标题、文件路径）hover 展示全文；
   - 业务指标与红线：首页三大金额卡、毛利标尺上的基准/推演/底线/目标/压价 6% 标记、已读资料行数数字（说明「行」/「条」单位）。

---

## 四、全界面覆盖矩阵与分级缺陷台账

### 4.1 35 张实机截图覆盖矩阵

| 界面 / 状态 | 截图文件 | 视口 / 主题 / 语言 | 状态 |
|---|---|---|---|
| 首页列表 + 左底栏 | [01-home-list-light.png](screenshots/01-home-list-light.png) | 1440×900 · 亮 · zh | 已拍 · P0/P1 |
| 首页点击快速刷新瞬态 | [02-home-dock-after-refresh.png](screenshots/02-home-dock-after-refresh.png) | 1440×900 · 亮 · zh | 已拍 · **P0 消失图标** |
| 首页展开回款时间线 | [03-home-cash-timeline.png](screenshots/03-home-cash-timeline.png) | 1440×900 · 亮 · zh | 已拍 · P1 箭头裁切 |
| 首页四列看板视图 | [04-home-board-kanban.png](screenshots/04-home-board-kanban.png) | 1440×900 · 亮 · zh | 已拍 · P1 挤压撞字 |
| 数据与口径抽屉 | [05-home-data-drawer.png](screenshots/05-home-data-drawer.png) | 1440×900 · 亮 · zh | 已拍 · P1 暴露路径 |
| 单子详情抽屉 `OPP-1101` | [06-deal-drawer-overview.png](screenshots/06-deal-drawer-overview.png) | 1440×900 · 亮 · zh | 已拍 · P1 同阶段 Bug |
| 单子抽屉展开试算台 | [07-deal-drawer-sandbox.png](screenshots/07-deal-drawer-sandbox.png) | 1440×900 · 亮 · zh | 已拍 · P1 金额混用 |
| 单子抽屉内嵌原文 | [09-deal-drawer-original.png](screenshots/09-deal-drawer-original.png) | 1440×900 · 亮 · zh | 已拍 · P1 JSON 键直漏 |
| 资料与规程 · 资料接入 | [10-config-hub-sources.png](screenshots/10-config-hub-sources.png) | 1440×900 · 亮 · zh | 已拍 · P1 4+2 缺角 |
| 资料与规程 · 已读资料 | [11-config-hub-lineage.png](screenshots/11-config-hub-lineage.png) | 1440×900 · 亮 · zh | 已拍 · P1 KPI 副标题错配 |
| 资料与规程 · 流程与关卡 | [12-config-hub-rules-flow.png](screenshots/12-config-hub-rules-flow.png) | 1440×900 · 亮 · zh | 已拍 · P1 Emoji/slug |
| 资料与规程 · 算账公式 | [13-config-hub-rules-formula.png](screenshots/13-config-hub-rules-formula.png) | 1440×900 · 亮 · zh | 已拍 · P1 源码名直漏 |
| 资料与规程 · 定制规矩 | [14-config-hub-rules-customize.png](screenshots/14-config-hub-rules-customize.png) | 1440×900 · 亮 · zh | 已拍 · P1 参数键直漏 |
| 资料与规程 · 高级 AI 预览 | [15-config-hub-advanced-ai.png](screenshots/15-config-hub-advanced-ai.png) | 1440×900 · 亮 · zh | 已拍 · P1 命名自相矛盾 |
| 资料与规程 · IT 控制台 | [16-config-hub-advanced-it.png](screenshots/16-config-hub-advanced-it.png) | 1440×900 · 亮 · zh | 已拍 · P1 对比度/包名 |
| 新建会话空白 Hero | [17-blank-hero.png](screenshots/17-blank-hero.png) | 1440×900 · 亮 · zh | 已拍 · P2 金额/小目标 |
| 输入框「快捷」菜单弹出 | [18-blank-hero-plus-menu.png](screenshots/18-blank-hero-plus-menu.png) | 1440×900 · 亮 · zh | 已拍 · **P0 压扁细缝** |
| 12 轮会话 + 右栏本单台账 | [20-session-toolview-dossier.png](screenshots/20-session-toolview-dossier.png) | 1440×900 · 亮 · zh | 已拍 · **P0 右栏爆出视口** |
| 决策研判台 | [25-session-decision-desk.png](screenshots/25-session-decision-desk.png) | 1440×900 · 亮 · zh | 已拍 · P1 术语/语病/裸分 |
| 左侧栏折叠窄轨 | [27-sidebar-collapsed-rail.png](screenshots/27-sidebar-collapsed-rail.png) | 1440×900 · 亮 · zh | 已拍 · 正常 |
| 原生设置 → 生意管家 | [28-settings-deals-butler.png](screenshots/28-settings-deals-butler.png) | 1440×900 · 亮 · zh | 已拍 · P1 KPI 副标题错配 |
| 暗色 · 首页 | [29-dark-home.png](screenshots/29-dark-home.png) | 1440×900 · 暗 · zh | 已拍 · 对比度达标 |
| 暗色 · 单子抽屉 | [30-dark-deal-drawer.png](screenshots/30-dark-deal-drawer.png) | 1440×900 · 暗 · zh | 已拍 · 金额格式混用 |
| 暗色 · 定制规矩 | [31-dark-config-hub-rules.png](screenshots/31-dark-config-hub-rules.png) | 1440×900 · 暗 · zh | 已拍 · 参数键直漏 |
| 暗色 · 决策研判台 | [32-dark-session-desk.png](screenshots/32-dark-session-desk.png) | 1440×900 · 暗 · zh | 已拍 · 术语/截断 |
| 窄桌面首页 | [33-narrow-1024-home.png](screenshots/33-narrow-1024-home.png) | 1024×700 · 亮 · zh | 已拍 · P1 工具栏断行 |
| 移动端首页 | [34-mobile-390-home.png](screenshots/34-mobile-390-home.png) | 390×844 · 亮 · zh | 已拍 · 宿主侧栏未收起 |
| 移动端单子抽屉 | [35-mobile-390-deal-drawer.png](screenshots/35-mobile-390-deal-drawer.png) | 390×844 · 亮 · zh | 已拍 · P1 撞色/孤儿折行 |
| 移动端资料与规程 | [36-mobile-390-config-hub.png](screenshots/36-mobile-390-config-hub.png) | 390×844 · 亮 · zh | 已拍 · P1 底栏遮卡 |
| 冷启动首页 | [37-coldstart-home.png](screenshots/37-coldstart-home.png) | 1440×900 · 亮 · zh | 已拍 · P2 原始 csv 报错 |
| 冷启动已读资料空态 | [38-coldstart-config-hub-lineage.png](screenshots/38-coldstart-config-hub-lineage.png) | 1440×900 · 亮 · zh | 已拍 · P1 巨型蓝方块 |
| 不完美现实（滞后）首页 | [39-imperfect-reality-home.png](screenshots/39-imperfect-reality-home.png) | 1440×900 · 亮 · zh | 已拍 · P1 `L1` 代号直漏 |
| 英文 · 首页 | [40-en-home-list.png](screenshots/40-en-home-list.png) | 1440×900 · 亮 · en | 已拍 · P1 `table(s)`/折行 |
| 英文 · 资料接入 | [41-en-config-hub-sources.png](screenshots/41-en-config-hub-sources.png) | 1440×900 · 亮 · en | 已拍 · P1 4+2 缺角 |
| 英文 · 单子抽屉 | [42-en-deal-drawer.png](screenshots/42-en-deal-drawer.png) | 1440×900 · 亮 · en | 已拍 · P1 同阶段 Bug |

### 4.2 P0 级 defects（必立刻修复，5 项）

| 编号 | 缺陷类 | 现象 | 源码定位 | 证据截图 |
|---|---|---|---|---|
| **P0-1** | 缺图标 | 点击左下角刷新后 1.6s 内按钮变为空心空白框（`emptySvg=1, primitives=0`） | `packages/dsh-deals-butler/src/client/cockpit-dock.ts:354`、`helpers.ts:387-449`（缺 `'check'`） | [02-home-dock-after-refresh.png](screenshots/02-home-dock-after-refresh.png) |
| **P0-2** | 歧义 + 冗余控件 | 红框 `deals-ledger-config-gear` 图标为 8 射线太阳（误导为主题切换），且功能与左侧「资料与规程」完全冗余，中英译文错位 | `packages/dsh-deals-butler/src/client/cockpit-dock.ts:357-364`、`helpers.ts:429-432`、`locales.ts:350,1751` | [01-home-list-light.png](screenshots/01-home-list-light.png) |
| **P0-3** | 浮层裁切 | 输入框「快捷」菜单 Popover 被压扁成 ~32px 细缝，仅露半行 `/deals-weekly`，其余命令与 5 个锚点全部消失 | `packages/dsh-deals-butler/src/client/interaction-primitives.ts:378`（inline `top` 未设 `bottom: auto`）与 `styles.ts:2046`（`.dbt-input-popover` `bottom: calc(100% + 8px)` 冲突） | [18-blank-hero-plus-menu.png](screenshots/18-blank-hero-plus-menu.png) |
| **P0-4** | 视口溢出 | 活跃会话展开右栏后横向爆出 `1440px` 右边界（达 `1527–1693px`），裁断右栏子标签/芯片/按钮及中间对话文字，并阻断 `realClick` | [20-session-toolview-dossier.png](screenshots/20-session-toolview-dossier.png)（CDP 报 6 个视口外控件、`ovlp=1`、`HT-2026-047` 截断）；阻塞 `21`–`24` | [20-session-toolview-dossier.png](screenshots/20-session-toolview-dossier.png)、[25-session-decision-desk.png](screenshots/25-session-decision-desk.png) |
| **P0-5** | 对比度失守 | 亮色模式下大面积文本低于 WCAG AA `4.5:1`（实测真实 `rgb()`）：`--dbt-warn` `#f59e0b` 为 `2.06–2.15`（`距本季目标差`、`建议留意`、`关注`、`观察`、`演示数据`、`待预览`）、`--dbt-success` `#22c55e` 为 `2.18–2.28`（`在做`、`已完成`、`已读取`、`只读保护中`、`本地静态预览`）、`--dbt-danger` `#ec1313` 为 `4.31`、`--dbt-brand` `#4176e6` 为 `4.23`、`deals-row-glyph` `1.98`、`deals-row-drift` `2.40` | `packages/dsh-deals-butler/src/client/styles.ts:1499-1535`（重复 `.dbt-tag` 块未使用 `--dbt-*-text`）及各状态胶囊类（暗色模式 `29-dark-home.png` 正常） | [01-home-list-light.png](screenshots/01-home-list-light.png)、[10-config-hub-sources.png](screenshots/10-config-hub-sources.png)、[13-config-hub-rules-formula.png](screenshots/13-config-hub-rules-formula.png)、[20-session-toolview-dossier.png](screenshots/20-session-toolview-dossier.png) |

### 4.3 P1 级缺陷（明显低级错与体验割裂，12 类）

1. **四列看板卡片挤压撞字**：`在谈待拍板` 列中 `商机 ¥1200万` 与折成 3 行的 `首版报 / 价 / ¥880万` 挤压错乱；`探索·观望` 列灰点过浅；`过去已结` 列直接用 `HJ-2025-03` 编号做标题（[04-home-board-kanban.png](screenshots/04-home-board-kanban.png)）。
2. **回款时间线展开箭头被裁 + 裸合同号**：`看接下来钱怎么进兜` 展开后箭头被裁成半个 `┌` 折角；未排期卡片直接列裸编号 `HT-2026-039 · HT-2026-041`（[03-home-cash-timeline.png](screenshots/03-home-cash-timeline.png)）。
3. **首页工具栏错位断行**：`1440×900` / `1024×700` / 英文下，搜索框与「清单 / 四列看板」均断成错位两行（`.dbt-v8-toolbar` + `.dbt-v8-toolbar-right` `styles.ts:904,930-931`、`deal-board-view.ts:636`；[01](screenshots/01-home-list-light.png)、[33](screenshots/33-narrow-1024-home.png)、[40](screenshots/40-en-home-list.png)）。
4. **冷启动空态巨型正方形蓝按钮**：`前往资料接入 →` 在 `.dbt-hub-empty` Grid 布局下被垂直拉伸成约 `140×140px` 正方形大蓝块（`styles.ts:2786,3476`；[38-coldstart-config-hub-lineage.png](screenshots/38-coldstart-config-hub-lineage.png)）。
5. **资料接入 `3×2` 网格排成 `4+2` 缺角**：`data-testid="intake-3x2-grid"` 实际 CSS 为 `grid-template-columns: repeat(auto-fill, minmax(220px, 1fr))`（`styles.ts:3056`），在 `1440px` 下渲染成 4+2 缺两格（[10](screenshots/10-config-hub-sources.png)、[41](screenshots/41-en-config-hub-sources.png)）；7 张生意模型卡亦为 4+3 缺角（[12](screenshots/12-config-hub-rules-flow.png)）。
6. **成本构成图例撞色 + 移动端单字孤儿折行**：`实施人天`（`is-labor` `styles.ts:2196`）与 `垫资与税附`（`is-tax` `styles.ts:2198`）在默认主题下均为蓝色，肉眼无法区分；390px 下标题与三列 KPI 出现「`江北机场智慧运维一 / 期`」「`基准·真实毛利率 / 率`」（[35-mobile-390-deal-drawer.png](screenshots/35-mobile-390-deal-drawer.png)）。
7. **老板界面逻辑/工程黑话与文案低级错**：
   - 同阶段变化文案未判等：**`阶段从「商务谈判」到「商务谈判」`** / `stage from "Negotiation" to "Negotiation"`（`engine/health.ts:469`、`locales.ts:1372,2773`；[06](screenshots/06-deal-drawer-overview.png)、[25](screenshots/25-session-decision-desk.png)、[42](screenshots/42-en-deal-drawer.png)）；
   - 英文术语/单位直漏：**`Pipeline 虚高` + `(+2000 bps)`**（`engine/risks.ts:11`、`locales.ts:2794`；[25](screenshots/25-session-decision-desk.png)）；
   - 源码名与工具名直漏：**`100% 委托 quote-core.ts，与 deals_quote 零误差`**（`archetypes/01-fixed-delivery/economics.json:5`；[13](screenshots/13-config-hub-rules-formula.png)）；
   - 参数键直漏：**`floorMarginBps`、`targetMarginBps`**（`archetype-hub-view.ts:1012`；[14](screenshots/14-config-hub-rules-customize.png)、[31](screenshots/31-dark-config-hub-rules.png)）；
   - JSON 路径键直漏：**`opportunities.OPP-1101`**（`locales.ts:1301,2702`；[09](screenshots/09-deal-drawer-original.png)）；
   - 内部层代号与包名直漏：**`L1 原始资料同步滞后`**（[39](screenshots/39-imperfect-reality-home.png)）、**`@deepseek-ai/dsh-*`**（[16](screenshots/16-config-hub-advanced-it.png)）；
   - 无说明彩色 Emoji：**`🔒 4 · 🔨 3`**（`archetype-hub-view.ts:829,868,877,1081`；[12](screenshots/12-config-hub-rules-flow.png)）；
   - 语病/截断/工程腔：**`项已发现：1`**（`locales.ts:1626`）、**`底表变`**（`locales.ts:1552`）、**`显性呈现`**（`locales.ts:2169`）、英文 **`8 table(s) · 10 note(s)`** 与 `Data & / Rules` 两行断词（`locales.ts:348`；[40](screenshots/40-en-home-list.png)）。
8. **5 种金额口径混用**：同一业务盘在首页写 `¥1200万`、Hero 写 `1,200万`、抽屉写 `¥12,000,000`、底线价写 `¥9,135,165.65`、证据原表甚至露出裸整数分 **`1200000000`**（[01](screenshots/01-home-list-light.png)、[07](screenshots/07-deal-drawer-sandbox.png)、[17](screenshots/17-blank-hero.png)、[25](screenshots/25-session-decision-desk.png)、[30](screenshots/30-dark-deal-drawer.png)）。
9. **同屏重复要素与承诺矛盾**：首页同时出现 2 个「演示数据」、2 个「只读」、2 个刷新按钮（[01](screenshots/01-home-list-light.png)）；「资料接入」Tab 有 3 个入口同指「高级配置」（[10](screenshots/10-config-hub-sources.png)）；顶栏 Tab 叫「AI 代配与高级」，正文却声明「不会调用实时大模型」（[15](screenshots/15-config-hub-advanced-ai.png)）。
10. **KPI 副标题错配 & 重复锚点**：`已读资料` 与 `设置` 弹窗的 4 张 KPI 卡出现 `经营账表 8 / 2026-12-29`、`沟通纪要 10 / 2026Q4`、`跳过或未读项 0 / 演示数据`（[11](screenshots/11-config-hub-lineage.png)、[28](screenshots/28-settings-deals-butler.png)）；`经营账表` 右端 `2/7/3/4` 无单位；决策研判台切换芯片同时出现 `江北机场智慧运维一期` 与 `江北机场`（[25](screenshots/25-session-decision-desk.png)）。
11. **数据抽屉暴露底层临时/本机长路径**：`数据目录` 直接显示 `/var/folders/...` 全路径（[05-home-data-drawer.png](screenshots/05-home-data-drawer.png)）。
12. **移动端适配缺口**：`390px` 窗口缩放后 DSH 宿主左侧栏未收起并盖住首页（注：属宿主响应式行为，非本插件独有，[34](screenshots/34-mobile-390-home.png)）；移动端「资料与规程」底部悬浮导航遮挡卡片（`ovlp=3`，需补 `padding-bottom`，[36](screenshots/36-mobile-390-config-hub.png)）。

### 4.4 P2 级卫生与细节债（6 类）

- **`styles.ts` 171 处重复选择器**：整套 `.dbt-btn` / `.dbt-btn-primary` / `.dbt-btn-ghost` / `.dbt-tag` / `.dbt-nav-tab` 在 ~131 行与 ~1458 行双份重复定义；`z-index` 分散 16 处；20 条 `ellipsis` 规则缺 hover 全文提示；11 处硬编码 hex 未走 `--dsw-alias-*`。
- **15+ 个 `<24px` 小触控目标**：试算台数字预设胶囊（`23px`）、原文档 Tab（`23px`）、规则 ID 标签（`19px`）、Hero 内链（`17px`）等。
- **13 处重复 `data-testid`** 与 **5 个无键盘响应的可点击 backdrop `div`**（`config-bay-view.ts:590`、`connector-intake-view.ts:159`、`deal-brief-drawer.ts:671`、`evidence-workbench.ts:366`、`session-fusion.ts:925`）。
- **术语与命名漂移**：`dockOpenStudio` 叫「资料与规程」，首页右上角 `v8.openStudioBtn` 却叫「我的标准与规程」，`dockConfigGear` 中英错位。
- **定制页比例失衡**：两位数百分比输入框横拉满 1000px 宽度；未改动时「原规矩结论 → 改后结论」两端完全一致无状态说明（[14](screenshots/14-config-hub-rules-customize.png)）。
- **冷启动大段原始报错**：空目录时直接铺出长串 `销售/目标.csv (文件不存在（也没有同名 .xlsx）); ...`（[37-coldstart-home.png](screenshots/37-coldstart-home.png)），对零表老板不够友好。

---

## 五、三波收口路线与永久 L1/L2 门禁建议（待拍板）

> **细化后的 6 大 UX 根因与 4 波 18 项（`FIX-01`–`FIX-18`）可直接驱动施工的规格、红绿判据、待拍板 UX 取舍及闭环协议，见 [2026-12-29-ux-and-ui-remediation-plan.md](2026-12-29-ux-and-ui-remediation-plan.md)。**

建议由用户拍板后 promote 成实施卡分三波落地：

- **Wave 1 — 止血 + 红框剔除 + 全局 Mouse Over（最小高收益）**：
  1. 剔除红框 `deals-ledger-config-gear`（同步清理 `helpers.ts:429`、`interaction-invariants.ts:295,340,705` 及相关测试）。
  2. 补齐 `Icon name="check"`，修复 `02` 空白框。
  3. 修复 `PortalPopover` 与 `.dbt-input-popover` 的 `bottom: auto` 冲突（`18` 细缝）。
  4. 修复活跃会话右栏 `1440px` 横向溢出（`20`），并补拍验证被阻断的 `21`–`24`、`19`、`26` 及 `exploring`/`active` 抽屉分支。
  5. 合并 `styles.ts` 重复 `.dbt-tag` 块并全站改用 `--dbt-*-text` 对比度令牌，清零亮色 WCAG AA `rgb()` 违例。
  6. 落地零依赖 `PortalTooltip`（hover + focus、150ms、防裁切、`aria-describedby`），覆盖底栏/顶栏、全站状态芯片、纯图标按钮、截断文本与缩写指标。
- **Wave 2 — 视觉、排版、文案与口径打磨（P1/P2 收口）**：
  - 统一四列看板卡片底部排版、回款时间线箭头、`3×2` 网格、冷启动空态按钮尺寸、工具栏单行对齐、成本图例去撞色、移动端 `padding-bottom` 与孤儿折行保护。
  - 修复 `阶段从「A」到「A」`、`Pipeline 虚高 (+2000 bps)`、`quote-core.ts`/`deals_quote`、`floorMarginBps`、`opportunities.*`、`L1`、Emoji `🔒 4 · 🔨 3`、`项已发现`、`底表变`、`8 table(s)` 等老板视角文案与 5 种金额格式混用。
  - 去重首页重复提示/入口与 `已读资料`/`设置` KPI 错配副标题；收敛 `styles.ts` 171 处重复选择器与小触控目标。
- **Wave 3 — 永久防回归门禁（防止再次出现同类低级错）**：
  1. `checks/rules/client-contracts.ts` 新增 `no-unknown-icon-name` AST 规则（硬拦任何未在 `helpers.ts` `paths` 注册的 `Icon` 字面量/三元名）。
  2. 新增 Tooltip 覆盖守卫：所有纯图标按钮与核心状态芯片必须绑定 `PortalTooltip` 或明确 `title` + `aria-label`。
  3. 升级 `probes/browser/interaction-invariants.ts`：纳入点击刷新后瞬态 `emptySvg`、Popover 最小可用高度断言、全 DOM `rgb()` 对比度扫描（补齐 `color-mix()` 计算支持）与截断文本 Tooltip 检查。
