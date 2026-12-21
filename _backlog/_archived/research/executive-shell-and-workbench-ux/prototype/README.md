# V4 四区协同老板指挥舱 · 单文件离线可交互 UI/UX 原型

> 从 [研究题名页](../README.md) 或 [主研究文档](../2026-12-20-executive-shell-and-workbench-ux.md) 进入。本原型为**单文件离线研究原型**（零外部请求、严格 CSP），直接由 `extract-snapshot.ts` 从仓库真实演示工作区 `deals-workspace/生意管家` 提取快照、56 份已验证原件与 23 份真实文件，并直接编译打包仓库真实零依赖 `packages/dsh-deals-butler/src/engine/quote-core.ts`、`risks.ts` 与 `rules-core.ts`——**无手抄假数字、无影子算术**。

## 打开方式

直接用浏览器打开单文件：[executive-cockpit-v4.html](executive-cockpit-v4.html)（默认暗色主题，呼应 2026-12-20 实机截图；顶部一键切换浅色主题）。

## 推荐的 3 分钟 Review 路线

1. **V4 默认暗色 vs 现状对照（红绿框）**：默认打开 `V4 指挥舱`，观察右侧伴读工作台默认折叠、零终端、中央三层呼吸排版、博物馆级纯净输入栏（无任何演示按钮污染）与 `🔒 只读保护` 徽标；切到 **「现状对照（红绿框）」** 一秒对比用户截图上的红框（`>_ 新建终端 ⌄`）、两处绿框与 `只读不写回` vs `工作区内修改` 信任裂缝。
2. **体验绿框 1（左上 `⊕ 新议题 | ⚡` 意图速启舱）**：点击 `⚡` 打开向右展开、零遮挡侧栏的 Portal 菜单（微蓝点提示有待发便签，无歧义数字角标），体验报价压价速算、本周三问周检、粘贴微信即查与待发便签召回；输入框键入 `/` 或 `@`（或点 `+`）亦可打开 DSH 原生感命令与对象触发菜单。
3. **体验绿框 2（左下账本护盾舱 → 账本健康与信任护照）**：演示态用沉静主蓝点（与 L1 滞后琥珀灯彻底分离），底栏右侧悬停显出单点 `↻` 快刷，底行还原纯净 `更多` / `设置`；点击状态卡向右弹出「信任护照」，含 **2×2 真实数据源覆盖格**（点击直跳右栏 `原始资料库`）、**3 枚可点击阈值格**（直跳原生 Settings 规则页）、**「重读账本」** 与只读边界承诺。
4. **体验粘贴压价实参透传 + 右栏「伴读工作台」（彻底零终端 + 2-pane 分屏）**：点顶部评审条 **「▶ 演练：粘贴压价」** 触发 BigInt 即时预演条，点 **「带参数展开试算台 →」** 直接把 `935 / 3 / 150 / 20` 灌入右栏 `deals-sandbox`（含 4 枚一键谈判情景胶囊、真 BigInt 四维成本结构堆叠条与必谈条款清单）；点 **「分屏」** 对照 `报价/报价单.csv` 真只读电子表格（可切原始文本）；切活跃会话点主表优先证据芯片直达 `原文高亮`（激活页签始终可见且自带关闭 + 一键分屏对照原表）。
5. **体验一卡双路、右键直达与极端边界态**：Hero 决策卡点卡面填进对话、点右下 `试算 →` / `台账 →` / `原件 →` 直开右栏；右键任意事项会话演示 DSH 原生 `ui-context-menu`；顶部一键体验 **「56px 窄轨」**（对齐原生无边框静默几何）、**「底栏: 留...更多 / 纯⚙设置」**、**「权限: 只读锁 / 原生下拉」**、**「空目录冷启动」**（严格零演示 ID / 零便签微点泄漏）、**「未配置模型」**、**「Slot 透视」** 与 390px 移动端视口。

## 迁入正式插件对照与避坑表

> 离线原型为单文件评审而采用少量展示捷径。正式拆卡迁入 `packages/dsh-deals-butler/` 与 `tools/harness.patch.yml` 时，执行 Agent 必须严格区分「复用」与「严禁照搬」：

| 原型文件 | 可复用 / 借鉴 | 严禁照搬与必改点 |
|---|---|---|
| [cockpit-model.ts](cockpit-model.ts) | `buildLedgerSummary` / `buildHeroCards` / `buildPastePreflight` / `computeSandboxEvaluation` / `computeRulesPreview` 复用真实 `quote-core.ts` 与 `rules-core.ts` 的数据流 | **严禁照搬** `buildSimulatedReply` 假回复、`createSeedSessions` 预置演示会话与硬编码示例 ID（正式插件 100% 消费 `/deals-butler/snapshot`、`/deals-butler/evidence` 与真实 LLM 会话） |
| [styles.ts](styles.ts) | 暗/浅双主题令牌映射、`container-type: inline-size` 卡片防竖排折行、标尺 `floor`/`target` 双向对齐、固定定位浮层防 `overflow: hidden` 裁切、右对齐 X-ray 徽标、移动端 `<= 48px` 单行评审条 | **严禁照搬** `:root` / `html[data-theme]` 覆写变量表、`.review-bar`、`.mark-red`/`.mark-green` 对照框与 `.xray` 样式；正式插件严格只用 DSH 原生 `--dsw-alias-*` |
| [app.ts](app.ts) | 四区协同信息架构、局部更新保焦点纪律（打字/改价/改规则不销毁输入框）、`Escape` 分层关闭归还焦点、56px 窄轨降级、原表行卡片式证据高亮与空目录冷启动隔离 | **严禁照搬**手绘 `<aside class="sidebar">` / `<aside class="rightbar">` / 假 Settings 弹窗与命令式 DOM `h()` 渲染；正式插件必须使用 React 与 DSH 官方 slot（`sidebar.session.action`、`sidebar.footer.action`、`settings.section`、`sidebar.right.tab.guide`、`ctx.sidebarRightTabs.register` 等） |
| [extract-snapshot.ts](extract-snapshot.ts) · [build.ts](build.ts) | TS API 直接编译仓库真实零依赖 `quote-core.ts`、`risks.ts`、`rules-core.ts` 进单文件脚本的打包思路 | **严禁把**静态 `generated-data.ts` 快照或文件预览内容打包进正式客户端 bundle |
| [check/e2e.ts](check/e2e.ts) | 零异常 / 零外链 / 无超大 SVG / 零横向溢出、改价保焦点、冷启动零演示泄漏（含便签角标）与移动端评审条高度断言 | **严禁把**依赖本机 Chrome 与 `file://` HTML 的脚本放入 keyless `tests/`；正式真浏览器探针须放入 `probes/` |

## 源文件与重建 / 验证命令

- [extract-snapshot.ts](extract-snapshot.ts) → 生成 [generated-data.ts](generated-data.ts)（56 份已验证原件 + 23 份真实文件预览）
- [cockpit-model.ts](cockpit-model.ts) — 状态模型、4 套边界态、Paste-to-Anchor 预演、沙盒试算与规则预览（复用真引擎）
- [styles.ts](styles.ts) — 暗/浅双主题 CSS（对齐 DSH `--dsw-alias-*`）、容器查询、标尺防撞、浮层与响应式
- [app.ts](app.ts) — 四区协同可交互视图与现状红绿框对照
- [build.ts](build.ts) — 一键提取 + 编译真 `quote-core.ts` / `risks.ts` / `rules-core.ts` + 输出单文件 HTML（严格 CSP）
- [check/e2e.ts](check/e2e.ts) — 真实 headless Chrome CDP 端到端断言（含浮层零遮挡、CSV 表格渲染、页签可视、实参透传、主表优先排序）与 12 张高分辨率视口截图

```sh
node _backlog/research/executive-shell-and-workbench-ux/prototype/build.ts
node _backlog/research/executive-shell-and-workbench-ux/prototype/check/e2e.ts
```

## 截图证据

位于 [screenshots/](screenshots/)（共 12 张，已目视审查）：

- [01-v4-cockpit-dark.png](screenshots/01-v4-cockpit-dark.png) — V4 默认暗色指挥舱（纯净输入栏、零终端、三层呼吸 Hero、一卡双路、`🔒 只读保护`）
- [02-current-contrast-dark.png](screenshots/02-current-contrast-dark.png) — 现状对照（精确标出红框终端、两处绿框与 `工作区内修改` 信任裂缝）
- [03-green1-quick-launch.png](screenshots/03-green1-quick-launch.png) — 绿框 1 快捷动作浮层（向右展开、零遮挡侧栏、含键帽与待发便签）
- [04-green2-ledger-passport.png](screenshots/04-green2-ledger-passport.png) — 绿框 2 账本健康与信任护照（向右展开不遮底栏、2×2 真实数据源覆盖格、重读计数递增）
- [05-paste-preflight-and-trigger.png](screenshots/05-paste-preflight-and-trigger.png) — 粘贴压价微信触发 BigInt 即时预演 + 输入框 `+` 原生感 `/` 命令菜单
- [06-split-sandbox-and-csv-table.png](screenshots/06-split-sandbox-and-csv-table.png) — 实参透传 2-pane 分屏（真 BigInt 四维成本堆叠条 + 谈判情景预设 + 必谈条款 + `报价/报价单.csv` 真 HTML 表格）
- [07-right-guide-and-dossier.png](screenshots/07-right-guide-and-dossier.png) — 岚山港活跃会话 + 右栏「本单台账」（真实已发现/待核实风险明细与关联证据）
- [08-active-chat-evidence-tab.png](screenshots/08-active-chat-evidence-tab.png) — 江北机场报价会话（主表 `报价/报价单.csv` 首枚芯片）+ 可视可关闭 `原文高亮` 页签 + 分屏对照原表按钮
- [09-settings-deals-rules.png](screenshots/09-settings-deals-rules.png) — 原生 Settings 824×800 弹窗「生意管家」页（原生 `directory.browser` 入口 + 真 `rules-core.ts` 增量 JSON）
- [10-light-theme-and-rail.png](screenshots/10-light-theme-and-rail.png) — 浅色主题 + 56px 无边框静默窄轨 + 底栏「纯 `⚙ 设置`」
- [11-coldstart-empty-and-xray.png](screenshots/11-coldstart-empty-and-xray.png) — 空目录冷启动（零演示单号/便签微点泄漏）+ DSH Slot 透视与上游缺口 #2 标注
- [12-mobile-390.png](screenshots/12-mobile-390.png) — 390×844 移动端（零横向溢出，顶部评审条单行横滑 `<= 48px`）

## 边界声明

- 本原型仅用于设计评审与交互拍板，**不是**正式 DSH 插件代码落地；未改动 `packages/`、`presets/*.patch.yml`、`tools/`、`docs/`、`notes/`、`tests/`、`checks/` 或任何 DSH profile。
- 对话回复为本地确定性演示与真 `quote-core.ts` 算账驱动，未连接远端 LLM 或任何外部企业邮箱 / ERP / IM 账号。
