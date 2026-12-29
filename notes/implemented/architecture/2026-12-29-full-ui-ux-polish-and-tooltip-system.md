# Agent Note: 全界面 UX/UI 体检收口、全局 PortalTooltip 与防回归门禁

Status: implemented

## Problem

在既有单测、构建和浏览器物理探针全绿的基线上，[全界面体检扫描](../../../_backlog/_archived/research/full-ui-defect-and-polish-audit/2026-12-29-full-ui-scan-methodology-and-findings.md)（37 个客户端源文件静态扫描 + 35 张隔离 Chrome 截图逐图复核）暴露出 **5 项 P0**、**12 类 P1** 与 **6 类 P2** 可肉眼直接察觉的体验缺陷：

1. **红框冗余入口与消失图标**：左底栏并排放置太阳形 `deals-ledger-config-gear` 与可点击进入「资料与规程」的主卡片功能重叠且表意误导；快速刷新成功瞬态 `.is-done` 请求 `Icon("check")`，因映射表缺失渲染为空 `<svg>`。
2. **缺少统一 Mouse Over 解释层**：全站大量纯图标按钮、状态徽章、规则键名与截断文本缺少一致的可访问悬停提示（仅零散原生 `title`，样式割裂且键盘不可达）。
3. **浮层与布局物理缺陷**：输入框 `+` 快捷菜单因 `.dbt-input-popover` 残留 `position: absolute; bottom: calc(...)` 与 `PortalPopover` 的 `fixed` 定位冲突被压成 32px 细缝；活跃会话右栏在 `1440×900` 下横向溢出裁切；样式表中存在重复 `.dbt-btn`/`.dbt-tag`/`.dbt-danger-text` 声明导致亮色状态下多处徽章与右栏数字跌破 WCAG AA（`4.31:1` 等）。
4. **老板人话、金额口径与文案一致性断层**：同阶段商机仍显示「从商务谈判到商务谈判」，界面残留 `Pipeline 虚高`/`bps`/`L1`/源码文件名/Emoji/英文 `(s)` 复数；快照原表裸分整数未格式化为可读金额；冷启动报错与 IT 配置 overlay 原文默认铺开干扰阅读； independent 独立模式顶栏重复「只读」与双「演示数据」。
5. **门禁盲区**：`client-contracts.ts` 未拦截未知 `Icon` 名称与无标签纯图标按钮；`interaction-invariants.ts` 未覆盖 `.is-done` 瞬态空 SVG、`+` 弹出框最小高度、右栏右边界越界与全 DOM 对比度扫描。

## Decision

按 [修复蓝图](../../../_backlog/_archived/research/full-ui-defect-and-polish-audit/2026-12-29-ux-and-ui-remediation-plan.md) 一次性落地 4 波 18 项（`FIX-01`–`FIX-18`），不引入任何外部运行时 npm 包：

1. **剔除红框冗余与补齐图标（`FIX-01`–`FIX-02`）**
   - 删除左底栏 `deals-ledger-config-gear`、`helpers.ts` 中太阳形 `settings` 图标路径及 EN/ZH `dockConfigGear` key，探针统一改走 `.dbt-ledger-dock-trigger`。
   - 补齐 `check` 与 `scale` SVG 图标路径，替换 `archetype-hub-view.ts`、`toolview.ts`、`session-desk-view.ts` 中的原始锁/天平 Emoji。
2. **零依赖可访问 `PortalTooltip` 与非模态 `Escape` 协同（`FIX-03`）**
   - 在 [`interaction-primitives.ts`](../../../packages/dsh-deals-butler/src/client/interaction-primitives.ts) 新增 `createPortalTooltip(React)`（挂于 `createUiPrimitives`），复用 `useDocumentPortal()` 与定位夹紧：150ms hover 延迟、80ms 移入气泡宽限（WCAG 1.4.13）、`placement: 'above' | 'below' | 'right'` 自动翻转、亮/暗高对比 `.dbt-portal-tooltip`（`z-index: 160`），并通过 `cloneElement`（含纯对象 props 回退）将 `aria-describedby` 直接挂载在交互子元素上。
   - 在 [`dialog-focus-trap.ts`](../../../packages/dsh-deals-butler/src/client/dialog-focus-trap.ts) 新增独立于 `modalStack` 的非模态 `escapeDismissibles` 栈（`registerEscapeDismissible` / `handleEscapeDismissibleKeyDown`），消除裸 `ev.key === 'Escape'` 以满足 `no-raw-escape-keydown`，并在 `handleStackedDialogKeyDown` 中让主动打开的 Tooltip 优先拦截首按 `Escape` 而不关闭下层抽屉；同时新增 `runProgrammaticDialogFocus` / `isProgrammaticDialogFocus` 并配合 `:focus-visible` 守卫，防止抽屉打开/关闭恢复焦点时自动弹出 `"关闭"` Tooltip 劫持首按 `Escape`。
   - 修复 `MarginRuler`（[`sandbox-view.ts`](../../../packages/dsh-deals-butler/src/client/sandbox-view.ts)）两处冗余包装：`.dbt-ruler-track` flex 内不可悬停的 `stressMarker` 改用 `aria-label`；`.dbt-ruler-labels-bottom` 直接向 `ui.Tooltip` 传文本以消除嵌套 `<span>` 引发的自重叠。
3. **布局、对比度与人话一致性（`FIX-04`–`FIX-16`）**
   - 修复 `PortalPopover` inline `bottom: 'auto', right: 'auto'` 并清理 `.dbt-input-popover` 冲突定位；修复活跃会话右栏横向溢出；收窄定制输入框、合并 `styles.ts` 重复 `.dbt-btn`/`.dbt-tag`/`.dbt-danger-text` 声明，新增 `--dbt-success-text` 并将徽章与警告文字统一到 `--dbt-*-text`（保留 `.dbt-v8-urgent-card.is-warn .dbt-v8-urgent-meta` 既有令牌）。
   - `health.ts` + `i18n-codes.ts` + `locales.ts` 增加 `risk.detail.pipeline.sameStage` 分支，中文详情改百分比并保留 EN `BUG-508`/`BUG-511` 兼容契约（`en.locatorFmt.snapshot === 'opportunities.{opportunityId}'` 与 `Stage probabilities (bps): {entries}`）；清理 `L1`/源码名/Emoji/语病/EN `(s)`；`session-bridge.ts` 清除全部 `L1 ` 提示词；`index.ts` 本地化风险标签；`evidence-workbench.ts` 复用 `formatCentsBig` 格式化裸分单元格（Tooltip 保留原值）并折叠长 `dataDir` + 提供复制按钮与卸载定时器清理。
   - `Day0ColdStart`（[`deal-board-view.ts`](../../../packages/dsh-deals-butler/src/client/deal-board-view.ts)）保留友好空态指引文案默认可见，仅将原始 CSV 解析诊断折叠入 `<details className="dbt-day0-diag">`（英文模式不漏中文诊断）；`config-bay-view.ts` 将硬化 overlay 卡片折叠为 `<details data-testid="bay-overlay-details">`；独立模式首页去重冗余「只读」与双「演示数据」，统一「资料与规程」主命名、`3×2` 接入网格、单行工具栏、税费紫/蓝去撞色、抽屉 1 主 + 次/幽灵分层与 390px 底部留白。
4. **AST 门禁与运行态物理探针升级（`FIX-17`–`FIX-18`）**
   - [`checks/rules/client-contracts.ts`](../../../checks/rules/client-contracts.ts) 新增 Rule 10 `no-unknown-icon-name` 与 Rule 11 `no-unlabeled-icon-button`（检测 `ui.Icon` 并拒空/`undefined` `aria-label`），补入 [`checks/gate-negative.ts`](../../../checks/gate-negative.ts)（增至 `114` 项变异）、[`RULE-ENFORCER-MAP.md`](../../../docs/verification/RULE-ENFORCER-MAP.md) 与 `src/client/AGENTS.md`（规则数 `8 → 11`）。
   - [`probes/browser/interaction-invariants.ts`](../../../probes/browser/interaction-invariants.ts) 新增 `.is-done` 瞬态 `emptySvg === 0`、齿轮已删断言、`+` 弹出框最小高度与视口边界校验、右栏右边界校验及 `home`/`deal-drawer`/`rightbar-dossier` 亮暗 `fullDomContrast`（支持 `color-mix()` canvas 归一化）；同步更新 [`page-smoke.ts`](../../../probes/browser/page-smoke.ts)（验短目录 + 复制按钮 + 展开 `.dbt-data-dir-details`）与 [`v2-page-e2e.ts`](../../../probes/browser/v2-page-e2e.ts)（验 `bay-overlay-details` 默认折叠后展开校验 `dsh-mcp-client` 与 `maxInstructionBytes: 1`），保持 `page-states.ts` 严格不变。

### 审查与兼容护栏

- 独立 Fresh-Context `Spec ∥ Standards` 双轴审查（`0e5635c0`、`082e4c81`）提出的 6 项 P1（`Escape` 冒泡、`aria-describedby` 挂载子元素、`placement: 'right'`、`DataDrawer` 定时器清理、`formatCentsBig` 复用、`archCheck*Tip` 接线、`session-desk-view.ts` Emoji、`session-bridge.ts` `L1`、`index.ts` 风险标签、`overflow` 措辞、`interaction-invariants.ts` 补齐断言）及后续实测捕获的 `no-raw-escape-keydown`、抽屉初始焦点防误弹 Tooltip、冷启动友好文案分层、标尺 Tooltip 单层 `span` 与两处探针折叠展开断言均已全部修清。
- 6 条历史兼容护栏完整保留：`engine/risks.ts` canonical `item: 'Pipeline 虚高'`、`en.locatorFmt.snapshot === 'opportunities.{opportunityId}'`、`arch-param-key-*`、`intake-open-it-btn`、`demoTag` key 与 `.dbt-v8-urgent-card.is-warn .dbt-v8-urgent-meta` 色彩令牌。

## Alternatives considered

- **引入 `@floating-ui` / Radix Tooltip**：违背零外部运行时 npm 包硬约束；基于既有 `useDocumentPortal()` 与定位夹紧函数的 `createPortalTooltip` 已满足 hover/focus/`Escape`/翻转/WCAG 1.4.13。
- **保留原生 `title` 属性代替 `PortalTooltip`**：无法统一亮暗高对比视觉、延迟与键盘可达性，且会与自定义气泡双显。
- **回退 `dataDir` / `Day0ColdStart` / `bay-overlay-details` 折叠或放宽 `page-states.ts`**：牺牲信息层级去噪或削弱门禁；改为分层显示友好指引与折叠技术详情，并让探针验证折叠展开闭环。
- **强行在插件 CSS 内改写 DSH 宿主 390px 侧栏自动收起行为**：属 DSH 宿主壳职责，越界劫持风险高，仅诚实列为宿主边界。

## Consequences

- **收益**：43 屏隔离 Chrome CDP 全界面复拍达到 **43/43 OK、`contrastFailures: 0`、`emptySvgs: 0`、`tinyTargets: 0`、`nestedInteractive: 0`、`runtimeIssues: 0`、零横向溢出**；Client AST 门禁升至 11 条规则（`gate-negative 114/114`），浏览器探针补齐瞬态空图标、浮层尺寸、右栏边界与全 DOM 对比度检查。
- **遗留 P2 与诚实边界**：样式表仍存在少量硬编码紫/Tooltip 色值与历史重复选择器，未做全表重排；`34-mobile-390-home` 左侧栏缩放不自动收起属 DSH 宿主行为；真实远端 LLM 多轮会话与真实企业 OAuth 连接器流保持未验证。零修改 `presets/deals.patch.yml`、根 `AGENTS.md` 与全局 `~/.dsh`。
