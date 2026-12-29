---
topic: full-ui-defect-and-polish-audit
intent: 将 35 张实机截图与静态扫描发现升维为 6 大根因 UX 问题，并沉淀可直接驱动后续逐波立卡与施工的 FIX-01 至 FIX-18 修复蓝图与验证判据
---

# UX 升维诊断与可执行 UI/UX 修复施工蓝图

> 对应题名页：[README.md](README.md) ｜ 实证与截图台账：[2026-12-29-full-ui-scan-methodology-and-findings.md](2026-12-29-full-ui-scan-methodology-and-findings.md) ｜ 截图目录：[screenshots/](screenshots/) ｜ 基准日期：2026-12-29

本文件回答的不是「截图里哪里不好看」，而是：**「为什么这些界面会让老板困惑或不信任，后面怎么按顺序一项项彻底修完并防复发」**。

---

## 一、从 UI 表象升维到 6 大根因 UX 问题

表面上的 5 项 P0、12 类 P1、6 类 P2 并非孤立像素瑕疵，而是 6 个深层 UX / 心智 / 信息架构根因的集中显影：

| 根因编号 | 深层 UX 根因 | 为什么不只是小修 UI（涉及心智与信任） | 集中显影证据 | 改造原则 |
|---|---|---|---|---|
| **UX-1** | **信任信号与入口重复混沌** | 同屏两个「只读」、两个「演示数据」、两个刷新、红框太阳按钮紧邻主入口、Tab 1 三入口同指「高级配置」、Tab 4 叫「AI 代配」却声明不调大模型——会让老板怀疑「到底哪个才是真的？点哪边不一样？是不是在忽悠我？」 | [01](screenshots/01-home-list-light.png)、[10](screenshots/10-config-hub-sources.png)、[15](screenshots/15-config-hub-advanced-ai.png) | **一件事只留一个主入口、一条信任提示、一句诚实承诺**（没有真实大模型就不要写「AI 代配」）。 |
| **UX-2** | **零可发现性与 Mouse Over 脚手架缺失** | 234 个交互控件仅 7 个带慢速原生 `title`，10/11 状态芯片无悬停释义，图标按钮/预设数/行数量/截断文本均无提示——老板面对陌生标签只能盲猜或放弃点击 | `cockpit-dock.ts`、`deal-board-view.ts`、`sandbox-view.ts`、`archetype-hub-view.ts` | **所有非自解释控件、状态芯片、缩写指标、纯图标与截断文本必带统一 `PortalTooltip`**（~150ms hover+focus 瞬时弹出，高对比不裁切）。 |
| **UX-3** | **工程师视角渗透老板决策台** | `quote-core.ts` / `deals_quote` / `floorMarginBps` / `Pipeline 虚高 (+2000 bps)` / `opportunities.OPP-1101` / `L1` / 裸分 `1200000000` / 同阶段「从商务谈判到商务谈判」/ 冷启动原始 `.csv` 报错墙——把内部实现泄漏到老板眼里，直接摧毁专业感与可理解性 | [06](screenshots/06-deal-drawer-overview.png)、[09](screenshots/09-deal-drawer-original.png)、[13](screenshots/13-config-hub-rules-formula.png)、[14](screenshots/14-config-hub-rules-customize.png)、[25](screenshots/25-session-decision-desk.png)、[37](screenshots/37-coldstart-home.png)、[39](screenshots/39-imperfect-reality-home.png) | **默认视图只讲生意人话与可行动结论**；内部代码/参数键/原始路径全部下沉到默认折叠的「实施顾问/核对明细」层。 |
| **UX-4** | **空间布局与交互反馈断裂** | 点快捷菜单变 32px 细缝、打开右栏爆出 1440px 砍掉正文、点刷新图标消失成空白框、空态按钮拉成巨型蓝方块、四列看板撞字、工具栏错位断行、4+2 缺角网格、时间线半截箭头——用户点击后得不到稳定可预期的视觉反馈 | [02](screenshots/02-home-dock-after-refresh.png)、[03](screenshots/03-home-cash-timeline.png)、[04](screenshots/04-home-board-kanban.png)、[10](screenshots/10-config-hub-sources.png)、[18](screenshots/18-blank-hero-plus-menu.png)、[20](screenshots/20-session-toolview-dossier.png)、[38](screenshots/38-coldstart-config-hub-lineage.png) | **任何交互态/瞬态/空态/窄屏态都必须有稳固几何边界**；杜绝绝对/固定定位混战与无约束 Grid 拉伸。 |
| **UX-5** | **亮色视觉层级与语义色失调** | 默认亮色下最需要醒目的风险/状态徽章（`距本季目标差`、`建议留意`、`关注`、`底表变`）对比度仅 `1.98–2.40`，成本图例蓝点撞色，15+ 处 `<24px` 小目标，`styles.ts` 171 处重复选择器导致改 A 漏 B | [01](screenshots/01-home-list-light.png)、[13](screenshots/13-config-hub-rules-formula.png)、[20](screenshots/20-session-toolview-dossier.png)、[35](screenshots/35-mobile-390-deal-drawer.png) | **单源颜色与组件令牌**：正文/徽章文字色强制走高对比 `--dbt-*-text`；样式表单处定义，杜绝双份拷贝。 |
| **UX-6** | **跨页信息架构与状态心智断裂** | 已读资料与设置 4 KPI 卡副标题牛头不对马嘴、研判台重复锚点芯片、同一目的地出现「资料与规程 / 我的标准与规程 / 数据与口径」多种叫法、抽屉三按钮无主次、定制页未改动仍显示红箭头对照、移动端底栏遮挡卡片 | [06](screenshots/06-deal-drawer-overview.png)、[11](screenshots/11-config-hub-lineage.png)、[14](screenshots/14-config-hub-rules-customize.png)、[25](screenshots/25-session-decision-desk.png)、[28](screenshots/28-settings-deals-butler.png)、[36](screenshots/36-mobile-390-config-hub.png) | **每个数字必有语义单位、每个页面只有一个主名称与清晰主次行动按钮**；无变化状态诚实标「与当前一致」。 |

---

## 二、可直接驱动施工的修复清单（`FIX-01`–`FIX-18`，分 4 波）

### 总览表

| ID | 波次 | 类型 | 优先级 | 根因 | 一句话任务 | 状态 |
|---|---|---|---|---|---|---|
| `FIX-01` | Wave 1 | UX 去噪 / UI Bug | P0 | UX-1 | 剔除红框 `deals-ledger-config-gear` 太阳形冗余按钮并清理错位文案 | 待排期 |
| `FIX-02` | Wave 1 | UI Bug | P0 | UX-4 | 补齐 `Icon name="check"`，修复刷新后空白框瞬态 | 待排期 |
| `FIX-03` | Wave 1 | UX 可发现性 | P0 | UX-2 | 落地零依赖 `PortalTooltip` 原语并覆盖首批 5 类元素 | 待排期 |
| `FIX-04` | Wave 1 | UI Bug | P0 | UX-4 | 修复 `PortalPopover` + `.dbt-input-popover` `bottom: auto` 压扁细缝 | 待排期 |
| `FIX-05` | Wave 1 | UI Bug | P0 | UX-4 | 修复活跃会话右栏 `1440px` 横向溢出并补拍全部 6 个未成图表面 | 待排期 |
| `FIX-06` | Wave 1 | 对比度与无障碍 | P0 | UX-5 | 合并重复 `.dbt-tag` 并新增 `--dbt-success-text`，清零亮色 WCAG AA `rgb()` 违例 | 待排期 |
| `FIX-07` | Wave 2 | UX 架构 | P1 | UX-1/6 | 首页同屏信任提示/刷新去重、Tab 4 诚实改名、统一「资料与规程」主命名 | 待排期 |
| `FIX-08` | Wave 2 | UX 文案与心智 | P1 | UX-3 | 老板人话净化：同阶段判等、清零源码/参数键/黑话/Emoji/语病/复数 `(s)` | 待排期 |
| `FIX-09` | Wave 2 | UX 口径一致 | P1 | UX-3/6 | 统一金额格式（摘要万、底线精确分并注明、原表裸分→元/万）与客户名优先 | 待排期 |
| `FIX-10` | Wave 2 | UX 信息架构 | P1 | UX-3/6 | 修正 KPI 副标题与单位、研判台锚点去重、定制平静态、冷启动折叠、友好路径 | 待排期 |
| `FIX-11` | Wave 3 | UI 排版 | P1 | UX-4 | 修复首页工具栏 `.dbt-v8-search` 与「清单/四列看板」错位断行 | 待排期 |
| `FIX-12` | Wave 3 | UI 排版 | P1 | UX-4/5 | 重排四列看板窄卡底部、提高探索列圆点对比度并补 Tooltip | 待排期 |
| `FIX-13` | Wave 3 | UI 排版 | P1 | UX-4 | 修复回款时间线半裁切箭头与冷启动 `.dbt-hub-empty` 巨型蓝方块 | 待排期 |
| `FIX-14` | Wave 3 | UI 排版 | P1 | UX-4/6 | 恢复资料接入真 `3×2` 网格、定制页数值框收窄、单子抽屉三按钮主次分层 | 待排期 |
| `FIX-15` | Wave 3 | UI 视觉/响应式 | P1 | UX-5/6 | 成本图例紫/蓝去撞色、移动端 390px 孤儿折行保护与底栏 `padding-bottom` | 待排期 |
| `FIX-16` | Wave 3 | 样式与无障碍债 | P2 | UX-5 | 清理 `styles.ts` 171 处重复选择器、抬高 `<24px` 触控目标、清理重复 `testid` 与 backdrop 键盘语义 | 待排期 |
| `FIX-17` | Wave 4 | 永久门禁 | P1 | 全类 | `client-contracts.ts` 新增 `no-unknown-icon-name` 与 Tooltip 覆盖守卫 | 待排期 |
| `FIX-18` | Wave 4 | 永久门禁 | P1 | 全类 | `interaction-invariants.ts` 升级瞬态 `emptySvg`/Popover 高度/全 DOM 对比度（含 `color-mix()`）+ 42 屏复核 | 待排期 |

---

### Wave 1 — P0 阻断止血 + 红框剔除 + 全局 Mouse Over + 亮色可读性

#### `FIX-01` 剔除红框 `deals-ledger-config-gear` 太阳形冗余按钮
- **目标文件**：`packages/dsh-deals-butler/src/client/cockpit-dock.ts:356-365`、`helpers.ts:429-432`、`locales.ts:350,1751`；联动 `probes/browser/interaction-invariants.ts:295,340,705` 及相关 `tests/client/*.test.ts`。
- **精确规格**：
  1. 删除左下角底栏 `deals-ledger-config-gear` 按钮（保留左侧「资料与规程」主按钮与紧邻的快速刷新按钮）。
  2. 移除未使用的 `dockConfigGear` 中英文键；检查 `settings` 图标是否还有其它调用，无调用则删，有调用则重绘为真实齿轮轮廓（非 8 射线太阳）。
  3. 将 `interaction-invariants.ts` 中点击 `deals-ledger-config-gear` 进入 `deals-config-hub` 的步骤改为点击 `.dbt-ledger-dock-trigger`。
- **红→绿判据**：红态 `deals-ledger-config-gear` 存在于底栏且 `settings` 为 8 射线圆；绿态按钮消失、点击 `.dbt-ledger-dock-trigger` 正常进入 `deals-config-hub` 全部 4 个 Tab，`pnpm test` + `pnpm probe:invariants` 通过。

#### `FIX-02` 补齐 `Icon name="check"` 修复刷新空白框
- **目标文件**：`packages/dsh-deals-butler/src/client/helpers.ts:387-449`（关联调用点 `cockpit-dock.ts:354`）。
- **精确规格**：在 `paths` 对象新增标准勾号路径 `check: [['path', { d: 'm9.5 18.5 5.8 5.8L26.5 12.5', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }]]`。
- **红→绿判据**：红态点击 `[data-testid="deals-ledger-quick-refresh"]` 进入 `.is-done` 后 `emptySvg=1, primitives=0`（见 [02](screenshots/02-home-dock-after-refresh.png)）；绿态 `.is-done` 期间 `emptySvg=0, primitives>=1`，1.6s 后平滑恢复 `refresh`。

#### `FIX-03` 落地零依赖统一 `PortalTooltip` 原语（全站 Mouse Over 脚手架）
- **目标文件**：`packages/dsh-deals-butler/src/client/interaction-primitives.ts`（新增 `createPortalTooltip`）、`styles.ts`（`body` / `body[data-ds-dark-theme]` 样式，`z-index: 160`）、`cockpit-dock.ts`、`deal-board-view.ts`、`deal-brief-drawer.ts`、`sandbox-view.ts`、`evidence-workbench.ts`、`archetype-hub-view.ts`、`index.ts`、`locales.ts`。
- **精确规格**：
  1. 支持 `mouseEnter`/`mouseLeave` + `focus`/`blur` 触发，显示延迟 `150ms`、关闭延迟 `80ms`，`Escape` 关闭，指针移入 Tooltip 本身保持显示（WCAG 1.4.13）。
  2. 通过 `useDocumentPortal()` 挂到文档顶层，复用 `clampPopoverPosition` 逻辑自动上下左右翻转防裁切，最大宽度 `260px`，自动绑定 `aria-describedby`。
  3. **分 4 级覆盖**：
     - **A 级必配（纯图标按钮）**：`v8-deal-drawer-close`、`dbt-drawer-close`、`EvidenceButton`（同步补 `aria-label`）、快速刷新、折叠/展开箭头、快捷 `+`。
     - **B 级必配（底栏/顶栏与状态芯片）**：`资料与规程`（说明只读账本 vs 可改规程）、`只读`、`演示数据`、`底表变更`、`低于底线 · 别接`、`需要重点盯`、`建议留意`、`先核关键前提`、`已发现`/`推断`/`待核实`、`关注`/`红线`。
     - **C 级必配（缩写数字与规则）**：试算台快捷数字预设（`836/1200/1600` 说明来源公式）、标尺上的基准/推演/底线/目标/压价 6%、已读资料右端行数（注明单位含义）、流程卡锁/锤计数。
     - **D 级增强（截断文本）**：20 个 `text-overflow: ellipsis` 类在 `scrollWidth > clientWidth` 时 hover 展示全文。
- **红→绿判据**：单测验证延迟弹出、键盘 focus 触发、`Escape` 关闭、`aria-describedby` 与视口翻转；真机 CDP 验证亮/暗双主题下不裁切、对比度 `≥ 4.5:1`，纯图标按钮 100% 有可读提示。

#### `FIX-04` 修复输入框「快捷」菜单 Popover 被压成 32px 细缝
- **目标文件**：`packages/dsh-deals-butler/src/client/interaction-primitives.ts:375-382`、`styles.ts:2046-2060`。
- **精确规格**：`PortalPopover` 的 inline `style` 明确补齐 `bottom: 'auto', right: 'auto'`，并移除 `.dbt-input-popover` 中仅用于非 portal 绝对定位的 `position: absolute; bottom: calc(100% + 8px); left: 0;`（避免与 `position: fixed; top: pos.top` 夹击）。
- **红→绿判据**：红态 [18-blank-hero-plus-menu.png](screenshots/18-blank-hero-plus-menu.png) `height ≈ 32px`；绿态菜单完整展示 `/deals-weekly`、`/sandbox` 及 5 个锚点（`height >= 160px` 或 `=== scrollHeight` 且 `top >= 8, bottom <= viewportHeight - 8`）。

#### `FIX-05` 修复活跃会话右栏横向爆出 `1440px` 视口并补拍 6 个未成图表面
- **目标文件**：`packages/dsh-deals-butler/src/client/styles.ts:2210-2320`、`cockpit-dock.ts:640-760`（具体溢出节点须在修前用 CDP 查出右栏实际 `scrollWidth` 责任祖先，优先检查 flex 子项缺 `min-width: 0` 或 DSH split pane 最小宽度与 `.dbt-dossier-switcher`）。
- **精确规格**：给右栏根容器及全部 flex/grid 子项补 `min-width: 0; box-sizing: border-box; overflow-x: hidden`，标签/芯片栏允许 `flex-wrap` 或内部水平滚动而不顶破宿主面板。修复后重跑爬虫补拍：`21-session-dossier-files`、`22-session-evidence-split`、`23-session-rightbar-guide`、`24-session-sandbox`、`19-blank-hero-preflight`、`26-smart-router-modal` 及 `exploring`/`active` 抽屉分支（`OPP-1103`、`HT-2026-047`）。
- **红→绿判据**：红态 `20` 右栏控件 `right` 达 `1527–1693px` 且阻塞 `21`–`24` 的 `realClick`；绿态 `1440×900` 下打开右栏后全部子表面 `right <= 1440`、零视口外裁切、`21`–`24` 均可正常 `realClick` 到达。

#### `FIX-06` 合并重复 `.dbt-tag` 并清零亮色模式 WCAG AA `rgb()` 对比度违例
- **目标文件**：`packages/dsh-deals-butler/src/client/styles.ts:1-40`（新增 `--dbt-success-text`）、`styles.ts:1499-1535`（合并重复 `.dbt-tag` 块并全部改用 `--dbt-brand-text` / `--dbt-danger-text` / `--dbt-warn-text` / `--dbt-success-text`）、`styles.ts:1855,2570,2575`（`deals-row-glyph`、`deals-row-drift`、`.dbt-intake-pill` 等同步切换高对比文字色）。
- **精确规格**：删除第二份重复 `.dbt-tag` 定义；前景文字一律使用 `color-mix` 深色衍生或高对比令牌，严禁把 `#f59e0b` / `#22c55e` 直接当白底文字色；暗色 `body[data-ds-dark-theme]` 同步验证保持 ≥ `4.5:1`。
- **红→绿判据**：红态亮色模式 75 条唯一 `rgb()` 违例（低至 `1.98–2.28`）；绿态全 DOM 扫描（亮色 + 暗色）实测 `rgb()` 与解析后 `color-mix()` 文本对比度违例 **0 条**。

---

### Wave 2 — UX 架构重构与老板人话净化

#### `FIX-07` 同屏去重与入口诚实命名
- **目标文件**：`packages/dsh-deals-butler/src/client/index.ts:1275-1305`、`connector-intake-view.ts:120-165`、`locales.ts`（`v8.openStudioBtn`、`hubTabAdvanced` 等）。
- **精确规格**（待 §三 拍板确认后执行）：
  1. 独立模式下首页只保留 **1 处**「只读」标志、**1 处**「演示数据」说明条、**1 个**主刷新按钮；
  2. Tab 1「资料接入」合并重复指向「高级配置」的 3 个入口为 1 个主 CTA；
  3. Tab 4「AI 代配与高级」诚实改名为「高级接入与预览」（不再在标题承诺 AI 而在正文声明不调用模型）；
  4. 统一目的地主命名：`v8.openStudioBtn` 从「我的标准与规程」对齐到「资料与规程」。
- **红→绿判据**：人工 + 单测核查同屏无重复信任/刷新按钮、Tab 4 标题与正文承诺一致、全站目的地中文名称唯一。

#### `FIX-08` 老板界面人话净化（清零逻辑语病、工程黑话与无说明 Emoji）
- **目标文件**：
  - `packages/dsh-deals-butler/src/engine/health.ts:469` 与 `locales.ts:1372,2773`（同阶段判断：`fromStage === toStage` 时写「阶段仍停留在『{stage}』未推进」，不再写「从『商务谈判』到『商务谈判』」）；
  - `engine/risks.ts:11` 与 `locales.ts:2794`（`Pipeline 虚高` → `在谈金额虚高`、`+2000 bps` → `+20.0%`）；
  - `archetypes/01-fixed-delivery/economics.json:5`（去 `100% 委托 quote-core.ts，与 deals_quote 零误差`，改为「与单笔报价试算口径完全一致」）；
  - `archetype-hub-view.ts:829,868,877,1012,1081`（默认视图隐藏 `floorMarginBps`/`targetMarginBps` 英文参数键与 `fixed-delivery` 代码 slug，下沉到折叠实施顾问视图；`🔒 4 · 🔨 3` 改为带文字标签和 Tooltip 的语义图标如 `硬红线 4 · 核查项 3`）；
  - `locales.ts:348,1301,1552,1626,2169,2702`（`opportunities.{id}` 改为友好文案「周快照记录」；`L1 原始资料同步滞后` 改为「沟通纪要同步滞后」；`项已发现：1` 改为「已发现风险 1 项」；`底表变` 放宽为「底表有变」或完整「底表已变」；`显性呈现` 改为自然表达；英文 `table(s)`/`note(s)` 做单复数分支）；
  - IT 控制台未安装包名 `@deepseek-ai/dsh-*` 折叠进次级技术详情。
- **红→绿判据**：补充 `tests/client/` 与 `tests/engine/` 人话/单复数/同阶段回归断言；重跑 `zh`/`en` 截图确认上述黑话与病句在默认视图 **零出现**。

#### `FIX-09` 统一金额格式口径与客户名优先展示
- **目标文件**：`packages/dsh-deals-butler/src/client/helpers.ts`、`deal-board-view.ts`、`deal-brief-drawer.ts`、`sandbox-view.ts`、`session-fusion.ts`、`session-desk-view.ts`、`evidence-workbench.ts`。
- **精确规格**（待 §三 拍板确认）：
  1. 摘要/卡片/看板/Hero 统一紧凑万元（`¥1,200万`、`¥75万`，英文 `¥12M`、`¥750K`），统一千分位与 `¥` 符号；
  2. 沙盒与底线测算保留精确到分（如 `¥9,135,165.65`）并显式标注「精确含税底线」；
  3. 证据原表分屏（`25`）把金额列裸分 `1200000000` 格式化为可读元/万（可保留 Tooltip 显示原始值）；
  4. 已结项目卡与未排期合同提醒优先展示客户/项目简称，编号作次级辅助信息。
- **红→绿判据**：同一商机跨首页/Hero/抽屉/看板/研判台金额表示遵循统一规则，无裸分 `1200000000` 直出。

#### `FIX-10` 信息架构修正（KPI 语义、研判台去重、定制平静态、冷启动友好化、路径脱敏）
- **目标文件**：`packages/dsh-deals-butler/src/client/customization-view.ts`、`cockpit-dock.ts`、`session-desk-view.ts`、`archetype-hub-view.ts:980-1005`、`deal-board-view.ts`、`index.ts`。
- **精确规格**：
  1. `已读资料` 与 `设置` 4 KPI 卡副标题改为语义匹配文案（如「经营账表 8 / 张」「沟通纪要 10 / 份」「周快照与口径 2 / 份」「跳过或未读 0 / 项」），表行数数字补单位「行」；
  2. 决策研判台切换芯片去重（同一 `anchorId` 只出现一次，避免 `江北机场智慧运维一期` 与 `江北机场` 并列）；
  3. 定制规矩页未改动参数时显示中性态「当前与默认规矩一致（拖动滑块实时对照）」；
  4. 冷启动首页把长段原始 `.csv` 报错折叠进「查看缺表详情」，主文案只引导「放进文件夹或先粘贴一段报价开聊」；
  5. 数据抽屉 `数据目录` 显示简洁文件夹名（如 `生意管家/` 或相对路径），完整本机绝对路径放入可复制折叠项并避开泄露临时测试路径感观。
- **红→绿判据**：对照截图 [05](screenshots/05-home-data-drawer.png)、[11](screenshots/11-config-hub-lineage.png)、[14](screenshots/14-config-hub-rules-customize.png)、[25](screenshots/25-session-decision-desk.png)、[28](screenshots/28-settings-deals-butler.png)、[37](screenshots/37-coldstart-home.png) 逐项消除。

---

### Wave 3 — 视觉排版、响应式与样式表收口

#### `FIX-11` 首页工具栏单行对齐
- **目标文件**：`packages/dsh-deals-butler/src/client/styles.ts:904-935`、`deal-board-view.ts:636-680`。
- **精确规格**：确保 `.dbt-v8-toolbar-right` 设置 `flex-wrap: nowrap`（桌面宽度）且 `.dbt-v8-search` 不被 `.dbt-input` 的 `width: 100%` 覆盖（限定 `flex: 0 1 210px; width: 210px`），保证 `1440px`/`1024px` 下筛选胶囊、搜索框与「清单 / 四列看板」整齐对齐。
- **红→绿判据**：`1440×900` 下搜索框与「清单 / 四列看板」垂直中心差 `<= 2px`（单行）。

#### `FIX-12` 四列看板窄卡底部重排与探索列对比度
- **目标文件**：`packages/dsh-deals-butler/src/client/deal-board-view.ts`、`styles.ts:1070-1120`。
- **精确规格**：看板窄卡底部改垂直两行栈布局（主金额独占一行，次级「首版报价 ¥880万」+「看详情 →」对齐底行，杜绝 3 行竖折）；提高 `探索·观望` 空心圆点边框对比度并补 Tooltip。
- **红→绿判据**：对照 [04](screenshots/04-home-board-kanban.png) 零折行撞字、无竖排「首版报 / 价」。

#### `FIX-13` 回款时间线箭头与冷启动空态巨型蓝方块
- **目标文件**：`packages/dsh-deals-butler/src/client/styles.ts:2786-2789,3476`、`deal-board-view.ts`（展开箭头 SVG）。
- **精确规格**：检查 `.dbt-v8-cash-timeline-toggle` 箭头图标尺寸与 `overflow` 消除半截 `┌` 裁切；给 `.dbt-hub-empty` 显式加 `align-content: center; justify-items: center;` 且给其子按钮设 `height: auto; align-self: center;`（严禁被 Grid 垂直拉满）。
- **红→绿判据**：对照 [03](screenshots/03-home-cash-timeline.png) 箭头完整旋转清晰；对照 [38](screenshots/38-coldstart-config-hub-lineage.png) 按钮高度回归 `32–40px` 标准主按钮。

#### `FIX-14` 资料接入真 `3×2` 网格、定制页输入框宽度与抽屉按钮主次
- **目标文件**：`packages/dsh-deals-butler/src/client/styles.ts:3056`（改为桌面 `repeat(3, minmax(0, 1fr))`、中屏 2 列、窄屏 1 列）、`archetype-hub-view.ts`（定制页两位数输入框限制 `max-width: 140px`）、`deal-brief-drawer.ts`（3 个操作按钮明确主按钮 1 个 + 次按钮 1 个 + 幽灵链接 1 个）。
- **红→绿判据**：[10](screenshots/10-config-hub-sources.png) 呈现对称 `3×2` 网格；[14](screenshots/14-config-hub-rules-customize.png) 数值框视觉比例协调；[06](screenshots/06-deal-drawer-overview.png) 抽屉主次一目了然。

#### `FIX-15` 成本图例去撞色与移动端 `390px` 精修
- **目标文件**：`packages/dsh-deals-butler/src/client/styles.ts:2195-2202`（确保 `is-labor` 蓝、`is-tax` 紫/青不撞色，必要时使用语义色兜底）、`styles.ts` 移动端 `@media (max-width: 640px)` 规则。
- **精确规格**：给 `.dbt-hub-body` / `.dbt-page` 在移动端补足 `padding-bottom: 84px` 防止底部导航遮挡末张卡片；标题与三列 KPI 指标加 `word-break: keep-all` / 合理缩字号避免「`期`」「`率`」单字孤儿折行。注：`34-mobile-390-home.png` 侧栏未自动收起属 DSH 宿主行为，本仓仅在研究/文档诚实记录边界，不越界改动宿主。
- **红→绿判据**：对照 [35](screenshots/35-mobile-390-deal-drawer.png)、[36](screenshots/36-mobile-390-config-hub.png) 图例颜色互异、底栏与末卡零重叠、无单字孤儿断行。

#### `FIX-16` 样式表与无障碍卫生债清零（P2 收口）
- **目标文件**：`packages/dsh-deals-butler/src/client/styles.ts`（合并 171 处重复选择器、收敛 `z-index` 阶梯常量注释、清理 11 处硬编码 hex）、各 client 组件（把 15+ 处 `17–23px` 小触控目标扩至 `>= 24×24px`、去重 13 处重复 `data-testid`、给 5 个可点击 backdrop `div` 补全语义或键盘策略，确认 `Escape` 统一走 `dialog-focus-trap.ts`）。
- **红→绿判据**：重跑静态扫描脚本，`duplicateDbtSelectors` 大幅下降（目标只留合理 `@media` 覆盖）、`tinyTargets = 0`、`duplicateTestIds = 0`。

---

### Wave 4 — 永久防回归门禁与全量复核闭环

#### `FIX-17` 静态 AST 新规则（`checks/rules/client-contracts.ts`）
- 新增 **`no-unknown-icon-name`**：解析 `helpers.ts` `paths` 键集，硬拦全客户端任何 `Icon({ name })` 字面量/三元分支中未注册的名称（直接把 `FIX-02` 类 Bug 永久挡在编译/校验前）。
- 新增纯图标按钮 Tooltip 守卫：凡仅含 `Icon` 无文本子节点的 `<button>` 必须具备 `aria-label` 与 Tooltip/`title`（否则红灯）。
- 同步在 `checks/gate-negative.ts` 添加对应负例变异测试证明门禁真有牙齿。

#### `FIX-18` 运行态物理探针升级（`probes/browser/interaction-invariants.ts`）与 42 屏复核
- 在 `interaction-invariants.ts` 新增 4 项硬断言：
  1. **交互后瞬态 `emptySvg`**：点击刷新按钮后在 `.is-done` 瞬态内复核 `emptySvg === 0`；
  2. **Popover 几何健康度**：打开输入框快捷菜单时断言 `height >= 160`（或完整显示）且完全在视口内；
  3. **全 DOM 对比度扫描**：解析 `color-mix()` 与 `rgb()/rgba()`，把对比度巡检从抽样 3 个选择器扩为全量可见插件叶子文本；
  4. **右栏 `1440px` 防溢出**：打开右栏后断言全部可见交互控件 `right <= window.innerWidth`。
- 完成后重跑完整 42 屏爬虫与逐图目视复核，以及 `pnpm check:full`。

---

## 三、动工前需用户拍板的 4 个 UX 取舍点

在立卡开工前，请确认以下 4 项产品/UX 取舍（其余均属明确 Bug 或零争议体验修复）：

1. **首页重复信任信号**：独立模式下，是否把顶栏重复的「只读」标签移除（统一留左下角一处），并把双「演示数据」收敛为 1 条精炼说明？
2. **第 4 Tab 诚实命名**：在未接入真实大模型代配前，是否把「AI 代配与高级」改名为「高级接入与预览」？
3. **全站金额口径**：是否认可「摘要/卡片/看板统一紧凑万（`¥1,200万`、`¥75万`），沙盒与底线保留精确到分（`¥9,135,165.65`）并明确标注『精确含税底线』，证据原表把裸分格式化为元/万」？
4. **波次授权**：是否按 **Wave 1（`FIX-01`–`FIX-06`）→ Wave 2（`FIX-07`–`FIX-10`）→ Wave 3（`FIX-11`–`FIX-16`）→ Wave 4（`FIX-17`–`FIX-18`）** 顺序逐波立卡落地？

---

## 四、如何靠本研究推进后续修复（执行闭环协议）

1. **立卡追溯**：每波启动前从本文 promote 一张（或按 `mistakeClass` 拆分）`_backlog/issues/` 卡，卡片内逐条引用 `FIX-01`…`FIX-18` 编号，并链回 [题名页](README.md)。
2. **先红后绿**：每项 `FIX-xx` 先写对应红单测或红探针（如 `FIX-02` 的瞬态 `emptySvg`、`FIX-04` 的 `height >= 160`、`FIX-06` 的亮色全 DOM 对比度），确认真红后再改最小实现到真绿。
3. **实图对照验收**：每波完工后重跑真机截图与本目录 [screenshots/](screenshots/) 基线做「修前 vs 修后」对比复核，并按 `docs/verification/VERIFICATION.md` 诚实标注已验证/未验证表面。
4. **收口归档**：全部 4 波落地、`pnpm check:full` 全绿且 42 屏复核闭环后，将本研究目录同变更 `git mv` 至 `_backlog/_archived/research/` 冻结留档。
