---
topic: client-interaction-scroll-and-e2e-fundamentals
intent: 汇总无头 Chrome 多视口实测数据与 31 个客户端文件逐行体检，建立滚动/布局/CSS 与交互控件/状态/反馈的完整缺陷清单
---

# 无头 Chrome 实测基线与全量客户端 CSS / 交互控件缺陷清单

本材料结合多轮临时隔离无头 Chrome 实测（Pass 1–7：覆盖截图等效视口 `1346×779@2x`、`1440×900`、`1346×580` 与 `390×844` 移动端、真实 DSH 暗色模式全 8 面对比度扫描、刷新与 `shared` 模式劫持验证、真实 CDP `mousePressed/mouseReleased` 触发器验证、窄右栏 `320px` 模拟，外加内存注入 `display: contents` 模拟修复后的二阶穿透测试）以及 `packages/dsh-deals-butler/src/client/` 全部 31 个文件（30 个 `.ts` 共 26,356 行，含 [styles.ts](../../../../packages/dsh-deals-butler/src/client/styles.ts) 3,545 行，外加 `AGENTS.md`）的逐行审计结果。

---

## 一、无头 Chrome 隔离实测基线

| 实测场景（视口） | 关键测量数据 | 实测结果 |
|---|---|---|
| 活跃长对话中栏（`1440×900`） | `.dbt-hero-calm-frame`: `ch=824, sh=3337`；`.composerSeat`: `top=3283..3413` (`inViewport: false`) | **滚轮 `scrollTop = 0`，输入框被推出视口下方 2,383px** |
| **模拟修复** `.dbt-hero-calm-frame { display: contents }`（`1346×779`） | `.scrollBody`: `ch=703, sh=1241, scrollTop=538`；滚轮上滑 `538→38` / 下滑 `38→538`；输入框 `top=657..693` (`inViewport: true`)；`快捷` 弹层 `top=322..704` (`firstItemHitInsidePop: true`) | 中栏滚动、底部输入框与 `快捷` 菜单全部恢复；但暴露出下面的二阶问题 |
| 决策研判 Tab（修复前 `1440×900` → 模拟修复后 `1346×779`） | 修复前：`.dbt-desk-root` `h=2057`，滚轮 `scrollTop=0`；模拟修复后：`.scrollBody` 可滚至 `1484`，但 `.dbt-desk-root` `scrollTop=0` 且两条 10px `.widthHandle`（`left=438` 与 `left=1178`）**仍显示在研判卡片上方抢点击** | **二阶实锤**：必须同步补齐 `data-conversation-composer-overlay=""` |
| 右栏「报价谈判沙盒」（`1440×900`） | `.tabBody`: `ch=862, sh=997, overflowY=hidden`；`填入左侧对话草稿` 按钮 `top=979..1008` (`inViewport: false`) | **滚轮 `scrollTop = 0`，底端按钮被裁在视口外** |
| 右栏 `+` 开始页点击「报价谈判沙盒」（`1346×779`） | `tabsAfter: [..., "开始", "报价谈判沙盒"]`, `guideStillOpenInStrip: true` | **未替换「开始」标签**，残留重复标签 |
| 右栏证据页点击「分屏对照原表」（`1346×779`） | `tabsBefore: ["本单台账","证据"]` → `tabsAfter: ["本单台账","证据","报价单.csv"]` | **未分屏**，仍在同 pane 新开标签 |
| 右栏「本单台账 → 业务资料」点第 1 行（`1346×779`） | `dossier-file-peek` 渲染于 `top=1292..1367` (`visibleWithoutScrolling: false`) | **静默展开在视口下方 513px**，肉眼无任何变化 |
| 沙盒改 `1440` 人天后点 `原报价` 胶囊（`1440×900`） | `inputs: ["880", "1440", "3", "180", "20"]` | **`原报价` 未重置实施人天**，仍停留在 `1440` |
| 首页抽屉点「按本类生意流程真跑一遍」→ `SmartRouterModal` 点「继续原会话」（`1346×779`） | `modalZIndex: 80 > drawerZIndex: 40`（命中正常）；跳转后 `anchorText: "江北机场..."`，**但 `composerText: ""`** | **严重**：`rp.prompt` 在「继续原会话」分支被彻底丢弃 |
| 剪贴板复制（`1346×779`, `isSecureContext: true`） | 抽屉 `复制底牌`：点击前后均显示 `复制底牌`（零反馈）；`ConfigBayView` `复制 JSON`：抛出 **Uncaught Promise Rejection `NotAllowedError: Write permission denied`**，且按钮文案**变更为 `已复制`** | 失败时一处静默、一处报错并谎报成功 |
| 首页「眼前生意」/ 抽屉 / 「资料与规程」主滚动（`1440×900` / `1346×779`） | `.dbt-scroll` `900/1714`、`dbt-v8-drawer-body` `822/1793`、`.dbt-hub-root` `900/1996`（已读资料）/ `900/1615`（生意规矩） | 滚轮均可正常滚动（但存在下方样式与暗色/窄屏问题） |
| **真实 DSH 暗色模式全 8 面对比度**（`1346×779`，仅启 `prefers-color-scheme: dark`，**不注入假 `data-theme="dark"`**） | `body[data-ds-dark-theme]=true`, `html[data-theme]=null`, `:root --dbt-ink=#0f1115`, `body --dsw-alias-label-primary=#f9fafb` | **4 面爆出 WCAG AA 低对比**：① `DealsActionCardBody` `.dbt-btn`（「暂不处理」）`rgb(15,17,21)` / `rgb(21,21,23)` = **`1.04:1`（肉眼几乎隐身）**、`.dbt-tag` `2.71:1`；② `ConfigHub-Rules` `.dbt-studio-subtab.is-active`（「流程与关卡细节」）`#fff` / `rgb(122,170,255)` = **`2.33:1`**；③ `Home` `.dbt-v8-urgent-card.is-warn .dbt-v8-urgent-meta`（「¥900万」）`rgb(180,83,9)` / `rgb(35,35,36)` = **`3.13:1`**（`matchesDeadSelector: false`）；④ `DealCanvasPanel` `.dbt-tv-studio-link` `3.14:1`、`.dbt-canvas-val-warn` `3.20:1`/`3.63:1`。另 4 面通过：`DealBriefDrawer`（50 节点 `0` 低对比）、`ConfigHub-Sources`（46 节点 `0`）、`Rightbar-Sandbox`（79 节点 `0`）、`DecisionDesk`（22 节点 `0`） |
| **活跃会话浏览器刷新（`Cmd+R` / F5）** | `urlBefore: "/"`, `urlAfter: "/"`, `hijackedBackToHome: true`, `stillOnSession: false` | **P0 严重劫持**：刷新活跃会话必被踢回「眼前生意」首页（见材料 1 Slot #3） |
| **`shared` 模式五面劫持验证** | `shellModeFromApi: "shared"`, `docTitle: "生意管家"`, `faviconReplacedWithDealsSvg: true`, `landedOnDealsHomePanel: true`, `sidebarBrandText: "生意管家"`, `heroMarkInnerHtml: ""` | **P0 严重污染**：安装进普通共享 DSH profile 会同时劫持标题、图标、侧栏品牌、默认落点并抹空官方首页鲸鱼标志 |
| **左栏 `sidebar.panellist` 图标** | `<svg></svg>`（`children: 0`） | **P0 空白图标**：直接把需 `name` 的 `Icon` 组件注册给只传 `{ size, active }` 的 DSH 槽位 |
| **斜杠触发器真实 CDP `mousePressed/mouseReleased` 点击**（`1346×779`） | `/sand` → `sandboxTabFound: true` (`class="dbt-sidebar-sandbox"`)，但 **`composerTextAfter: "/sand"`**；对比 `/week` → `"/deals-weekly"`、`@江北` → `"2026-12-12-江北机场-标前沟通.md"` | **`/sand` 打开右栏后不消耗 token**（`onPick` 误返 `'handled'` 而非 `{ text: '' }`） |
| **`DealCanvasPanel` 非兼容 `dataDir` 证据芯片**（`evidenceRouteCompatible: false`） | `<button class="dbt-evidence-btn dbt-tv-chip" disabled=false>`「报价单.csv · row 2」，点击后 `tabsChanged: false` | **P0 死按钮**：外观可点但点击零响应 |
| **`ArchetypeHubView` 失配类名计算样式** | `.dbt-arch-hub-head`: `display: block; gap: normal; padding: 0px; border: 0px` | **P0 样式丢失**：验证类名与 `styles.ts` 脱节 |
| **窄右栏 `320px`、文本选中与快捷键** | `Rightbar-Sandbox` 模拟 `320px`：`sw=348, cw=348, hOverflow=false`，`8.86%` 处标尺标签未出界；`.dbt-tv-card`/`.dbt-tv-canvas-wrap` `userSelect: auto`、仅 `.dbt-ro-perm-badge` 为 `none`；`Meta+Alt+1` 正常切回首页 | 极值标尺标签仍需边界 `clamp` 护栏；业务文本选择未被误禁；快捷键跳转正常 |

*(注：实测另确认了用户截图中「资料接入」的 5 个办公应用按钮未安装时为预期 `disabled`「暂未启用」；失败轮次的「继续」按钮为 DSH 原生重试，因无 `DEEPSEEK_API_KEY` 会继续报 `MISSING_CREDENTIAL`。)*

---

## 二、全量 CSS、滚动、溢出、叠层、暗色与响应式缺陷台账（22 项，其中 P0 增至 6 项）

### P0（6 项：直接裁切 / 遮挡 / 整页样式失效 / 暗色隐身）

1. **中栏「对话」与「决策研判」无法滚动且底部输入框被推出屏幕**：[cockpit-dock.ts:614-621](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L614-L621)、[styles.ts:2266-2269](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2266-L2269)。根因是 `.dbt-hero-calm-frame` 缺 `display: contents` 且无视 `props.hero`。
2. **右栏 3 个 Tab 无法滚动被 `.tabBody { overflow: hidden }` 裁切**：`.dbt-sidebar-sandbox` 与 `.dbt-companion-guide`（[styles.ts:2444](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2444)）、`.dbt-sidebar-evidence`（[styles.ts:1696](../../../../packages/dsh-deals-butler/src/client/styles.ts#L1696)、[toolview.ts:284](../../../../packages/dsh-deals-butler/src/client/toolview.ts#L284)）均缺 `flex: 1 1 auto; min-height: 0; min-width: 0; overflow-y: auto`。
3. **移动端（`<= 720px`）底部导航栏遮挡 `DealBriefDrawer` 弹窗**：[styles.ts:1146-1149](../../../../packages/dsh-deals-butler/src/client/styles.ts#L1146-L1149)（`.dbt-v8-drawer-backdrop`）与 [styles.ts:3509-3513](../../../../packages/dsh-deals-butler/src/client/styles.ts#L3509-L3513)（`.dbt-mobile-bottom-nav`）同在 `.dbt-root` 堆叠上下文且同为 `z-index: 40`；因 `<nav>` 在 DOM 顺序上位于抽屉之后（[index.ts:1456](../../../../packages/dsh-deals-butler/src/client/index.ts#L1456) vs `1426`），底栏压在 `aria-modal="true"` 抽屉之上并可点击。
4. **`ArchetypeHubView` 16+ 处 CSS 类名失配（整块失去排版样式）**：[archetype-hub-view.ts:704-1147](../../../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts#L704-L1147) 使用了 `dbt-arch-hub-head`、`dbt-arch-hub-title`、`dbt-arch-hub-stats`、`dbt-arch-detail-title-row`、`dbt-studio-flow-panel`、`dbt-arch-stage-code`、`dbt-arch-wf-name`、`dbt-arch-detail-grid`、`dbt-arch-formula-list`、`dbt-arch-clause-list`、`dbt-studio-customize-panel`、`dbt-arch-thresholds`、`dbt-arch-field`、`dbt-arch-field-label`、`dbt-arch-field-cur`、`dbt-sandbox-banner ok`、`dbt-arch-consultant`，但在 `styles.ts` 中全部不存在（遗留旧规则停留在 [styles.ts:2995-3055](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2995-L3055)）。直接导致「生意规矩」页头错位、公式双列塌陷、阈值行失去卡片/间距、保存成功横幅无绿色样式、顾问折叠区无边框。
5. **3 个跨视图共享类仅存在于 `CSS` 而缺失于 `SHELL_CSS`**：直接刷新进入会话或「资料与规程」（未挂载 `HomeView` 内的 `<style>{CSS}</style>`）时，`.dbt-compact-list`（`styles.ts:435-437`，被 `session-desk-view.ts`/`toolview.ts`/`archetype-hub-view.ts` 复用）、`.dbt-evidence-type`（`styles.ts:699`，被 `evidence-workbench.ts` 复用）、`.dbt-ruler-marker-stress`（`styles.ts:1244-1248`，被 `sandbox-view.ts` 复用）全部丢失样式；且 `CSS` 内部未隔离作用域（[index.ts:1279](../../../../packages/dsh-deals-butler/src/client/index.ts#L1279)），切换页面会导致 `.dbt-btn` / `.dbt-ruler-track` / `.dbt-panel-card` / `.dbt-must-list` 等样式在 `HomeView` 与会话页间跳变。
6. **`:root` 令牌冻结 + `[data-theme="dark"]` 死规则 + 3 个不存在的 `--dsw-alias-*` 幽灵令牌 + 白名单漏类，导致真暗色模式 4 面对比度塌陷（最高惨案 `1.04:1` 隐身按钮）**：[styles.ts:857,1407-1434,1463,2326,2335,2806-3183,3414](../../../../packages/dsh-deals-butler/src/client/styles.ts#L1401-L1470)。DSH 把全部 `--dsw-*` 定义在 `body` 与 `body[data-ds-dark-theme]` 上，`:root` 冻结浅色回落；白名单漏掉 `.dbt-ac-card` 与 `.dbt-tv-canvas-wrap` 导致「暂不处理」`1.04:1`、「调整本类规矩 ↗」`3.14:1`；`--dsw-alias-button-info-text`（1 处）导致「流程与关卡细节」`2.33:1`；`[data-theme="dark"]` 死规则导致首页 warn 金额 `3.13:1`；`--dsw-alias-state-warning-primary`（13 处）与 `--dsw-alias-state-warn-strong`（2 处）导致画布警告值 `3.20–3.63:1`。（根因与四层假绿闭环见材料 1 第四节。）

### P1（9 项：横向溢出 / 顶部安全区 / sticky 失效 / 焦点环）

7. **`DealBriefDrawer` 回款明细表 `.dbt-v8-pay-table` 缺横向滚动包装**（[deal-brief-drawer.ts:944-966](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts#L944-L966)、[styles.ts:1250-1252](../../../../packages/dsh-deals-butler/src/client/styles.ts#L1250-L1252)），`390px` 视口下撑爆容器。
8. **`.dbt-v8-drawer-body` 缺 `min-height: 0`、`.dbt-v8-drawer-head` 缺 `flex: 0 0 auto` 与 `--dsh-frame-top-clearance`**（[styles.ts:1164-1184](../../../../packages/dsh-deals-butler/src/client/styles.ts#L1164-L1184)），桌面端窗口控制按钮区会压住「上一单 / 下一单 / 关闭」。
9. **`.dbt-studio-topbar` 缺 `--dsh-frame-top-clearance`**（[styles.ts:3207-3215](../../../../packages/dsh-deals-butler/src/client/styles.ts#L3207-L3215)、[config-hub-view.ts:78](../../../../packages/dsh-deals-butler/src/client/config-hub-view.ts#L78)），macOS 桌面窗口左上红绿灯会遮挡返回按钮与标题。
10. **`ConfigHubView` 移动端底栏 `.dbt-mobile-bottom-nav` 在内容较短时悬停页面半腰**（[styles.ts:2891-2893](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2891-L2893)、[config-hub-view.ts:77,162-178](../../../../packages/dsh-deals-butler/src/client/config-hub-view.ts#L162-L178)），因 `.dbt-hub-root` 为 `display: block` 而非 flex 列布局。
11. **`DealsSessionDeskView` 内 sticky `.dbt-desk-evidence-card` 失效且缺 `max-height` / `overflow-y: auto`**（[styles.ts:2499-2506,2612-2615](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2612-L2615)），被自身外层 `overflow-y: auto` 截获；接入 `data-conversation-composer-overlay` 后需一并校正滚动与 sticky 层级。
12. **`.dbt-input-popover` 在窄屏（`390px`）右溢裁切且被困在 `.composerSeat` 堆叠上下文**（[styles.ts:2162-2177](../../../../packages/dsh-deals-butler/src/client/styles.ts#L2162-L2177)、[cockpit-dock.ts:740-757](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L740-L757)）。
13. **6 处 CSS Grid `min-width: auto` 撑爆内层横向滚动包装**：`.dbt-drawer-content` / `.dbt-evidence-list`（`styles.ts:689,696`）、`.dbt-desk-evidence-card`（`styles.ts:2612`）、`.dbt-it-shell` / `.dbt-bay-grid`（`styles.ts:2761,2763`）、`.dbt-tv-card`（`styles.ts:759,1679`）、`.dbt-dossier-scroll` / `.dbt-dossier-body`（`styles.ts:2351,2456`）、`.dbt-sandbox`（`styles.ts:535,1549`）。
14. **非首页与 V8 控件普遍缺 `:focus-visible` 焦点环**（`styles.ts:164-169` 仅在 `CSS`；`styles.ts:2082-2090` `.dbt-quick-ask-bar input { outline: none }` 且父容器无 `:focus-within`）；另有 `.dbt-topbar-left { overflow: hidden }`（`styles.ts:50-56`）在窄屏 `shared` 工作室页裁切返回按钮。
15. **右栏冷启动空态 `.dbt-dossier` / `.dbt-sandbox` 贴边且 `HomeView` 之外缺少统一顶层暗色重绑范围**：与 #6 合并，将 `--dbt-*` 统一收口到 `body` 后彻底消灭漏网组件。

### P2（7 项：窄屏细节 / 蒙层 / 空态边距）

16. `.dbt-drawer-header` 标题包裹元素缺 `min-width: 0; flex: 1 1 auto` 且 `.dbt-drawer-title` 缺 `overflow-wrap: anywhere`（`evidence-workbench.ts:364-368`、`styles.ts:682-685`）。
17. `.dbt-overlay-backdrop`（`styles.ts:2648`）浅色模式下混入 72% 白色发灰；`.dbt-router-backdrop`（`styles.ts:2098`）硬编码 `rgba(15,23,42,0.36)` 暗色下偏淡。
18. 右栏窄宽度下 `.dbt-ruler-tag` `translateX(-50%)` + `nowrap` 边缘溢出（[sandbox-view.ts:163-167](../../../../packages/dsh-deals-butler/src/client/sandbox-view.ts#L163-L167)）；EN 模式下 `.dbt-cf-signed-grid` 72px 列宽溢出（`styles.ts:2866`）。
19. `.dbt-v8-tl-item:disabled`（`styles.ts:923-940`、`deal-board-view.ts:344-351`）外观与可点击项完全一致，无置灰或提示。
20. `.dbt-dossier` / `.dbt-sandbox` 冷启动空态直接渲染在无 padding 的根节点上（[cockpit-dock.ts:849-853,1485-1489](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L849-L853)），文字紧贴右栏边线。
21. `CSS` 与 `SHELL_CSS` 存在 `.dbt-btn`/`.dbt-ruler-track`/`.dbt-ruler-wrap`/`.dbt-panel-card`/`.dbt-must-list` 重复定义并相互覆盖（见 P0 #5）。
22. `user-select: none` 仅用于只读锁徽章 `.dbt-ro-perm-badge`（`styles.ts:2264`），无误伤业务文本复制问题。

---

## 三、全量交互控件、选择、焦点与状态同步缺陷台账（25 项）

### P0（7 项：劫持路由 / 丢输入 / 错目标 / 部分重置 / 假成功 / 死按钮）

0. **活跃会话刷新被劫持回首页 + `shared` 模式 5 面劫持**：[index.ts:318-332,1789-1805,1830-1849](../../../../packages/dsh-deals-butler/src/client/index.ts#L1789-L1849)、[session-fusion.ts:797-806](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L797-L806)。`document.title`、favicon、`BrandMark`/`BrandName` 与启动 `selectPanel(PANEL_ID)` 均未检查 `shellMode === 'standalone'` 且未记录刷新前主视图；`hero.brand.mark` 在 `shared` 返回 `null` 抹空官方鲸鱼标志。（详情与 DSH 原生恢复契约见材料 1。）

1. **`SmartRouterModal`「继续原会话」直接丢弃 `rp.prompt`**：[session-fusion.ts:1341-1345](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L1341-L1345) 只调 `onOpenSession(targetId)`，从未将用户刚才动作生成的提示词写入目标会话输入框或暂存；实测跳转后 `composerText: ""`。
2. **右栏/研判台所有「写入左侧对话草稿」按钮零反馈、不聚焦、静默覆盖**：`填入左侧对话草稿`（[cockpit-dock.ts:1502-1517](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1502-L1517)）、`快速追问` ×3（[cockpit-dock.ts:1119-1138](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1119-L1138)）、`引用此表追问`（[cockpit-dock.ts:1324](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1324)）、底栏 `问 AI`（[cockpit-dock.ts:1373,1386,1413](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1373)）。直接调用 `setDraft(text)` 既不 focus 输入框、也不滚动至输入框、若停在研判页也不切回对话、无「已填入」临时提示，且会直接覆盖已有草稿。
3. **`QuoteSandboxPanel` 四个情景预设胶囊漏重置 `personDays` 与 `advancePct`**：[sandbox-view.ts:502-520](../../../../packages/dsh-deals-butler/src/client/sandbox-view.ts#L502-L520)。改过人天（如 `1440`）或首付比例后再点「原报价」或「守 12% 底线价」，旧值残留，导致标称 12.00% 的按钮算出完全不同的毛利甚至卡在 dirty 错误态。
4. **Hero 报价卡片「试算 →」打开了错误的报价单**：[session-fusion.ts:1091-1098](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L1091-L1098) 只调 `setFocusAnchor` + `openTab('deals-sandbox')`，漏调 `store.setSandboxPrefill({ quoteId: card.anchorId })`（对比 `DealsCompanionGuide` [cockpit-dock.ts:1616-1624](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1616-L1624) 是正确的）。`keepMounted` 的沙盒会继续停在上一次查看或 `quotes[0]` 报价单。
5. **`DealCanvasPanel` 在 `onOpenEvidence === undefined` 时仍渲染可点击 `<button>` 证据芯片**：[deal-canvas-view.ts:302-307,471-478,781-787](../../../../packages/dsh-deals-butler/src/client/deal-canvas-view.ts#L302-L307)（由 [toolview.ts:397](../../../../packages/dsh-deals-butler/src/client/toolview.ts#L397) 传入）。在非兼容 `dataDir` 下，所有芯片看起来可点却毫无反应（应与 `DealsToolView` 一样降级为 `<span>`）。
6. **`ConfigBayView` 复制清单按钮未接 Promise 报错且谎报「已复制」**：[config-bay-view.ts:69-76](../../../../packages/dsh-deals-butler/src/client/config-bay-view.ts#L69-L76)（已在实测中触发未捕获 `NotAllowedError` 并误显示「已复制」）。

### P1（12 项：斜杠滞留 / 视口外展开 / 状态泄漏 / 竞态 / 焦点陷阱缺陷）

0. **`/sandbox` 斜杠命令选后 `/sand` 滞留输入框且缺 `matchEnter`**：[cockpit-dock.ts:1854-1864](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L1854-L1864)。实测真 CDP 点击打开了沙盒但 `composerTextAfter` 仍是 `"/sand"`（需将 `'handled'` 改为 `{ text: '' }` 消费 token span）。

7. **`DealsDossierTab` 三连缺陷**：(a) `业务资料` 点击文件行后 `dossier-file-peek` 渲染在列表最底部无 `scrollIntoView`（实测 `y=1292` 在视口外）；(b) 切换 `sessionId`/`anchorId` 不重置 `selectedFile`（[cockpit-dock.ts:834-847](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L834-L847)）；(c) 从 Hero「台账 →」（`session-fusion.ts:1091`）或 Guide 优先卡片（`cockpit-dock.ts:1616`）打开台账时未重置 `rightbarSubView: 'ledger'`，用户若停留在 `业务资料` 会看不到目标单据。
8. **`QuoteSandboxPanel` 状态泄漏**：切换报价或修改输入后，`showBattleCard` 与 `battleCopied`（「已复制」）未重置（[sandbox-view.ts:278-295,480-488](../../../../packages/dsh-deals-butler/src/client/sandbox-view.ts#L278-L295)）。
9. **`DealBriefDrawer` 三处问题**：(a) 进入单层原文视图（[deal-brief-drawer.ts:689](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts#L689)）复用 `bodyRef` 但未重置 `scrollTop = 0`；(b) 点「代入沙盒精算」（`1011`）在上方展开沙盒无 `scrollIntoView`；(c) 关抽屉存在双重焦点恢复（[index.ts:1438-1445](../../../../packages/dsh-deals-butler/src/client/index.ts#L1438-L1445) 与 [deal-brief-drawer.ts:498](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts#L498) 冲突）。
10. **`DealsSessionDeskView` 窄屏与切换问题**：`@container (max-width: 720px)` 下 `InlineEvidenceViewer` 排在底部无 `scrollIntoView`、缺 `Escape` 关闭；自动收起右栏的 `useEffect`（[session-desk-view.ts:448-460](../../../../packages/dsh-deals-butler/src/client/session-desk-view.ts#L448-L460)）依赖数组为空 `[]`，保持在研判页切换会话时不会重新收起右栏。
11. **`ConnectorIntakeView` 与 `ConfigBayView` 弹层/RPC/撤销缺陷**：两弹层点遮罩背景不关闭；`ConnectorIntakeView`（[connector-intake-view.ts:103-120](../../../../packages/dsh-deals-butler/src/client/connector-intake-view.ts#L103-L120)）完全未渲染 `state.rpcError`（失败零反馈）；异步 RPC 按钮未加 in-flight disabled 防连点，删除自定义 MCP 无确认；`ConfigBayView` 撤销栈每一行的按钮都调 `undoLastChange()`，**无论点哪一行永远只弹 `undoStack[0]`**（[config-bay-view.ts:251-260](../../../../packages/dsh-deals-butler/src/client/config-bay-view.ts#L251-L260)）。
12. **`ArchetypeHubView` 状态与校验反馈缺陷**：保存中卡片 `archetype-card-*` 未禁用却在 `pickArchetype` 静默返回；非法阈值缺 `aria-invalid` 与就地错误（只有底端横幅）；把阈值改回原值后 `hasDraftEdits` 仍为 `true`（误亮保存按钮）；窄容器 `<= 820px` 点击流程步骤后 Inspector 在底部无 `scrollIntoView`（[archetype-hub-view.ts:518-527,822-880,1029-1047](../../../../packages/dsh-deals-butler/src/client/archetype-hub-view.ts#L518-L527)）。
13. **`CustomizationStudio` 校验与错误位置**：双列模式下复制按钮在右列而 `copyStatus === 'err'` 显示在左列；`targetBelowFloor === true` 时复制/下载按钮仍可点；输入缺 `aria-invalid`；「恢复默认」始终可点且无反馈（[customization-view.ts:377,435-548](../../../../packages/dsh-deals-butler/src/client/customization-view.ts#L377)）。
14. **`dialog-focus-trap.ts` 焦点圈选盲区**：`listFocusable`（[dialog-focus-trap.ts:41-48,71-83](../../../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts#L41-L48)）漏选 `<summary>`，且未过滤闭合 `<details>` / `[hidden]` / `display: none` 下的不可见元素。
15. **`DealsInputQuickMenu` 与 `DealsNewSessionAction` 菜单键盘与定位**：两处 `role="menu"` 未调用 `focusInitialInsideDialog` 且无上下箭头导航；快捷启动浮层 `top`（[session-fusion.ts:737](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L737)）未按视口高度钳制，也未监听 resize/scroll 更新。
16. **移动端底栏与死分支**：`HomeView` 的 `mobileNavHome` 硬编码 `is-active`，且 `activeView === 'data'` 时隐藏 `bridgeStatus` 错误（[index.ts:1377-1389,1456-1469](../../../../packages/dsh-deals-butler/src/client/index.ts#L1456-L1469)）；`activeView === 'rhythm'` 无任何 UI 入口；`ConfigHubView` 返回按钮条件 `previousPanelId === null` 使 `studioReturnFrontDesk` 分支成死代码，从首页进入无顶栏返回按钮，底栏缺「新问管家」且硬编码高亮（[config-hub-view.ts:61,81-87,162-178](../../../../packages/dsh-deals-butler/src/client/config-hub-view.ts#L61)）。
17. **4 处证据查看器失败均缺重试按钮 + `EvidenceSidebarTab` 空串回退 + `DealsActionCardBody` 静默无 `act`**：[evidence-workbench.ts:196-200](../../../../packages/dsh-deals-butler/src/client/evidence-workbench.ts#L196-L200)、[toolview.ts:320](../../../../packages/dsh-deals-butler/src/client/toolview.ts#L320)（`activeTabObj.content` 为 `""` 时误回落原文 Tab）；[action-card-view.ts:84,137,149-162](../../../../packages/dsh-deals-butler/src/client/action-card-view.ts#L84)（缺 `props.act` 时按钮可点却静默返回，报错用灰色样式）。

### P2（6 项：IME / 无障碍标签 / 重复 ID / 轻反馈）

18. **4 处 Enter 提交漏检 IME `ev.isComposing`**：[deal-brief-drawer.ts:1030-1034](../../../../packages/dsh-deals-butler/src/client/deal-brief-drawer.ts#L1030-L1034)、[session-fusion.ts:1492](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L1492)、[config-bay-view.ts:229](../../../../packages/dsh-deals-butler/src/client/config-bay-view.ts#L229)、[deal-board-view.ts:802](../../../../packages/dsh-deals-butler/src/client/deal-board-view.ts#L802)——拼音输入法按回车确认候选词会误提交。
19. **空输入可点且静默无响应 + 6 处仅 placeholder 无 `aria-label`**：`HomeQuickAskBar`、`ConfigBayView` AI 发送与自定义 MCP 添加（亦缺 Enter 提交）；`v8-search-input`、Day0 textarea、抽屉追问框、首页快问框、AI 输入框、3 个 MCP 输入框。
20. **`MatterReverseBadges` + `SmartRouterModal` 多会话不可选**：关联 3 个会话时只能选最新 1 个或新建（[session-fusion.ts:1438-1452,1340-1372](../../../../packages/dsh-deals-butler/src/client/session-fusion.ts#L1438-L1452)）。
21. **同时挂载多个 `DealCanvasPanel` 或 `QuoteSandboxPanel` 时产生重复 DOM `id`**：`id="lever-${id}"`（`deal-canvas-view.ts:488,492`）、`id="dbt-sb-*-${quote.quoteId}"`（`sandbox-view.ts:530-640`），点击 `<label>` 会聚焦错误实例。
22. **微反馈缺失**：左下角 `↻` 重新读取（[cockpit-dock.ts:520-523](../../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts#L520-L523)）本地 ~20ms 完成无旋转/成功提示；`DealsCompanionToggleButton` 缺 `aria-expanded`；`DealsInputDock` 的 `deals-paste-to-sandbox-btn` 在未解析出条款时静默返回；`ArchetypeHubView` 仅第 1 份 override JSON 有下载按钮、`ConfigBayView` 防火墙配置无复制/下载。
23. **小瑕疵**：`RhythmView` `ok: true` 时渲染空横幅（`session-bridge.ts:227-230`）；`v8-urgent-focus-cards` 缺 `triggerId`；`runInlinePreset` 重复点击无限追加重复回复（`deal-brief-drawer.ts:558-577`）；`studio-save-btn` 与 `intake-toggle-*` 禁用原因缺可见说明；`.dbt-wf-step-btn` 缺 `aria-pressed`。
