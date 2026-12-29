---
status: 已结
opened: 2026-12-29
---

# 全界面 UX/UI 体检收口：红框剔除、消失图标、全局 Mouse Over、人话与视觉统一及永久门禁

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [全界面 UX/UI 体检收口与全局 Tooltip 体系 Agent Note](../../../notes/implemented/architecture/2026-12-29-full-ui-ux-polish-and-tooltip-system.md)

**问题与期望结果：** 基于 [全界面体检与修复蓝图](../research/full-ui-defect-and-polish-audit/2026-12-29-ux-and-ui-remediation-plan.md) 的 35 张实机截图与 37 文件静态审计，一次性落地全部 4 波 18 项（`FIX-01`–`FIX-18`）：剔除红框太阳形冗余按钮、补齐刷新消失 `'check'` 图标、建设零依赖可访问 `PortalTooltip` 全局 Mouse Over 体系、修复快捷菜单 32px 细缝与右栏横向溢出、清零亮色 WCAG AA 对比度违例、完成 UX 去重与老板人话净化、统一金额口径与排版响应精修、升级 AST 永久门禁与运行态物理探针并重拍 43 屏对照核验。

**当前情况：** 4 波 18 项全部落地，通过独立双轴审查、43 屏隔离 Chrome CDP 复拍（`contrastFailures: 0`、`emptySvgs: 0`、`tinyTargets: 0`、`horizontalOverflow: 0`）与全量 `pnpm check:full` exit 0。 **未决问题：** 无阻断未决（保留 `presets/deals.patch.yml`、根 `AGENTS.md`、全局 `~/.dsh` 与已有 `.gitignore` 不动）。 **下一步：** 已随研究题 [full-ui-defect-and-polish-audit](../research/full-ui-defect-and-polish-audit/README.md) 同变更归档。

## 已知与未决
- 研究依据：[2026-12-29-ux-and-ui-remediation-plan.md](../research/full-ui-defect-and-polish-audit/2026-12-29-ux-and-ui-remediation-plan.md) 与 [2026-12-29-full-ui-scan-methodology-and-findings.md](../research/full-ui-defect-and-polish-audit/2026-12-29-full-ui-scan-methodology-and-findings.md)。
- 兼容护栏：保留 `engine/risks.ts` canonical `item: 'Pipeline 虚高'`、`localizeEvidenceLocator(snapLoc, tEn) === 'opportunities.OPP-1101'`、`arch-param-key-*` `data-testid`、`intake-open-it-btn` `data-testid`、`demoTag` key 与 `.dbt-v8-urgent-card.is-warn .dbt-v8-urgent-meta` 色彩令牌不变。
- 宿主边界：`34-mobile-390-home.png` 左侧栏缩放不自动收起属 DSH 宿主行为，仅诚实记录未越界改动宿主。

## 方案与取舍
- 零外部运行时 npm 包：新增 `createPortalTooltip(React)` 复用现有 `useDocumentPortal()` 与定位夹紧逻辑，同时支持鼠标 hover（150ms 延迟 / 80ms 宽限）与键盘 `:focus-visible`、`Escape`（走 `dialog-focus-trap.ts` 非模态 `escapeDismissibles` 栈且抑制抽屉初始/恢复焦点自动弹出）、`aria-describedby`、亮/暗高对比。
- 红框 `deals-ledger-config-gear` 直接剔除（同步清理 `helpers.ts` 太阳形 `settings`、`dockConfigGear` 与 `interaction-invariants.ts`）。
- 亮色对比度单源化：新增 `--dbt-success-text`，删除 `styles.ts` 重复 `.dbt-btn`/`.dbt-tag`/`.dbt-danger-text` 块，全站徽章与警告文字改用 `--dbt-*-text`。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 不改 `deals_*` 工具 schema/参数/输出；`client-contracts.ts` 新增 `no-unknown-icon-name` 与 `no-unlabeled-icon-button`（规则数 `11`，`gate-negative 114/114`）；保留 `BUG-508`/`BUG-511` 英文契约与 6 条兼容护栏 |
| 状态 | 覆盖快速刷新 `.is-done` 1.6s 瞬态、Tooltip 80ms 宽限防闪烁、抽屉初始/恢复焦点抑制误弹 Tooltip、主动打开 Tooltip 时 `Escape` LIFO 优先关闭 |
| 边界 | 空目录冷启动（友好文案默认可见，仅原始 CSV 诊断折叠）、不完美现实滞后、原表超大裸分整数金额格式化与 `dataDir` 短路径复制、无 portal 回退环境 |
| 多出口 | 覆盖左底栏、首页顶栏/工具栏/看板/时间线/冷启动、单子抽屉与试算台、资料与规程 4 Tab、快捷菜单、活跃会话右栏与决策研判台、设置、英文/暗色/390px 移动端 |
| 信任边界 | 不改 `presets/deals.patch.yml`、根 `AGENTS.md` 与全局 `~/.dsh`；纯图标按钮 `aria-label` + Tooltip；`bay-overlay-details` 折叠防暴露底层细节；英文模式不漏中文诊断 |
| 漂移 | `interaction-invariants.ts` 新增 `.is-done` `emptySvg`、Popover 尺寸、右栏边界与 `home`/`deal-drawer`/`rightbar-dossier` 亮暗 `fullDomContrast`；`page-smoke.ts` 与 `v2-page-e2e.ts` 验证折叠展开闭环（`page-states.ts` 未放宽） |

## 真实面
- 真实 DSH standalone 页面由 `pnpm probe:page`、`probes/browser/page-states.ts`、`probes/browser/v2-page-e2e.ts`、`pnpm probe:invariants` 与 `pnpm probe:dist` 覆盖，并额外重跑隔离 Chrome CDP 43 屏全量复拍对照（43/43 OK、`contrastFailures: 0`）。
- 真实远端大模型多轮会话、真实外部企业 OAuth 连接器流与 DSH 宿主 390px 左侧栏自动收起行为继续未验证。

## 验收标准
- `FIX-01`：底栏移除红框 `deals-ledger-config-gear`，清除太阳形 `settings` 与错位 `dockConfigGear`，`interaction-invariants.ts` 改走 `.dbt-ledger-dock-trigger`。
- `FIX-02`：补齐 `Icon name="check"`，快速刷新完成态 `.is-done` 期间 `emptySvg === 0`。
- `FIX-03`：落地零依赖可访问 `PortalTooltip`（hover 150ms / `:focus-visible` / `Escape` / `aria-describedby` / 自动翻转 / 亮暗高对比），覆盖底栏、顶栏、纯图标按钮、状态芯片、预设数字/规则与截断文本。
- `FIX-04`：修复 `PortalPopover` inline `bottom: 'auto', right: 'auto'` 并清理 `.dbt-input-popover` 冲突定位，快捷菜单完整展示全部命令与锚点。
- `FIX-05`：修复右栏与原表容器横向溢出，活跃会话右栏全部子表面在 `1440×900` 内零裁切并可真实点击到达。
- `FIX-06`：合并 `styles.ts` 重复 `.dbt-tag`/`.dbt-btn`/`.dbt-danger-text` 块并新增 `--dbt-success-text`，亮色/暗色状态徽章与文字对比度 `>= 4.5:1`。
- `FIX-07`：独立模式首页去重冗余「只读」与双「演示数据」，Tab 1 合并重复高级入口，Tab 4 诚实改名「高级接入与预览」，统一主命名「资料与规程」。
- `FIX-08`：同阶段文案判等（不再「从商务谈判到商务谈判」），客户端人话化 `Pipeline 虚高`/`bps`/源码名/Emoji/语病/英文复数/`L1`/快照键名。
- `FIX-09`：全站金额展示口径统一，原表裸分金额格式化为可读元/万（Tooltip 保留原值），已结与未排期卡客户名优先于编号。
- `FIX-10`：修正已读资料与设置 4 KPI 副标题与表行数单位、研判台锚点去重、定制页未改动平静态、冷启动原始报错折叠（友好提示默认可见）、数据抽屉友好路径复制。
- `FIX-11`–`FIX-16`：工具栏单行对齐、看板窄卡防撞字与探索点对比度、时间线箭头与冷启动按钮防拉伸、资料接入真 `3×2` 网格、定制输入框收窄、抽屉按钮主次分层、成本图例紫/蓝去撞色、移动端 390px 底栏留白与孤儿折行保护、样式小触控目标/重复规则与标尺单层 Tooltip 收敛。
- `FIX-17`–`FIX-18`：`client-contracts.ts` 新增 `no-unknown-icon-name` 与 `no-unlabeled-icon-button`（配 `gate-negative.ts` 负例）；`interaction-invariants.ts` 升级瞬态 `emptySvg`/Popover 高度/右栏边界/全 DOM 对比度；43 屏复拍目视通过且 `pnpm check:full` 退出码 `0`。

## 落地记录
- 落地日期：2026-12-29。
- **红 → 绿与真实探针闭环证据**：
  - 静态扫描基线 35 张截图与 37 文件确认 5 P0 / 12 P1 / 6 P2 → 分 4 波 18 项落地，新增 `tests/client/full-ui-polish-and-tooltip.client.test.ts` 覆盖 `FIX-01`–`FIX-15`、`PortalTooltip` `Escape`/子元素 `aria-describedby`/初始焦点抑制/非 `:focus-visible` 守卫、`formatRawCentsCell`、去 Emoji 与去 `L1` 断言（10/10 通过）。
  - 门禁与探针真实捕获并逐一修复：`locales.ts` 恢复 EN `BUG-508`/`BUG-511` 契约、`session-bridge.ts:191` 清零残留 `L1`、`dialog-focus-trap.ts` 新增非模态 `escapeDismissibles` 解决 `no-raw-escape-keydown` 及抽屉打开时初始焦点误弹 Tooltip 劫持首按 `Escape`、`deal-board-view.ts` 分离友好空态文案与折叠原始 CSV 诊断、`sandbox-view.ts` 移除 `MarginRuler` 多余嵌套 `<span>` 与 `stressMarker` flex 包装、`config-bay-view.ts` 增补 `bay-overlay-details` 折叠 `data-testid`、`page-smoke.ts`/`v2-page-e2e.ts` 验证折叠展开闭环（`page-states.ts` 保持严格未改）。
  - 43 屏隔离 Chrome CDP 复拍（`scratch/cdp-full-ui-crawl.ts`，`59.7s`）：**43/43 OK、`contrastFailures: 0`、`emptySvgs: 0`、`tinyTargets: 0`、`nestedInteractive: 0`、`runtimeIssues: 0`、零横向溢出**；目视复核 `05`/`07`/`16`/`23`/`37` 等关键屏幕。

审查：通过 — 独立 Fresh-Context `Spec ∥ Standards` 双轴审查（`0e5635c0` Spec、`082e4c81` Standards）；6 项 P1 及后续 `no-raw-escape-keydown`、抽屉初始焦点防误弹 Tooltip、`page-smoke` 折叠路径、冷启动分层、标尺 Tooltip 单层 `span`、IT 防火墙 overlay 折叠断言全部修复复验。

```json issue-evidence
{
  "changes": [
    "checks/gate-negative.ts",
    "checks/rules/client-contracts.ts",
    "docs/verification/RULE-ENFORCER-MAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "notes/implemented/architecture/2026-12-29-full-ui-ux-polish-and-tooltip-system.md",
    "packages/dsh-deals-butler/archetypes/01-fixed-delivery/economics.json",
    "packages/dsh-deals-butler/src/client/AGENTS.md",
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/src/client/client-types.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/deal-board-view.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/dialog-focus-trap.ts",
    "packages/dsh-deals-butler/src/client/evidence-workbench.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/interaction-primitives.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/client/session-bridge.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "packages/dsh-deals-butler/src/engine/i18n-codes.ts",
    "probes/browser/interaction-invariants.ts",
    "probes/browser/page-smoke.ts",
    "probes/browser/page-states.ts",
    "probes/browser/v2-page-e2e.ts",
    "tests/checks/client-contracts.contract.test.ts",
    "tests/client/connector-intake-and-config-bay.client.test.ts",
    "tests/client/deal-desk.client.test.ts",
    "tests/client/deal-drawer-and-config-hub.client.test.ts",
    "tests/client/full-ui-polish-and-tooltip.client.test.ts",
    "tests/helpers/client-hooks.ts"
  ],
  "criteria": [
    { "criterion": "FIX-01 红框齿轮与太阳图标彻底剔除", "result": "pass", "evidence": "helpers.ts/cockpit-dock.ts/locales.ts/interaction-invariants.ts + full-ui-polish-and-tooltip.client.test.ts" },
    { "criterion": "FIX-02 刷新完成态 check 图标可见且瞬态 emptySvg === 0", "result": "pass", "evidence": "helpers.ts check path + interaction-invariants.ts .is-done assertion + 43/43 CDP emptySvgs=0" },
    { "criterion": "FIX-03 零依赖可访问 PortalTooltip 与 Escape/焦点协同", "result": "pass", "evidence": "interaction-primitives.ts + dialog-focus-trap.ts escapeDismissibles/runProgrammaticDialogFocus + 10/10 unit tests + 43/43 CDP" },
    { "criterion": "FIX-04 快捷菜单弹出层几何修复", "result": "pass", "evidence": "interaction-primitives.ts + styles.ts + interaction-invariants.ts popMetrics green" },
    { "criterion": "FIX-05 活跃会话右栏零横向溢出并可真实点击到达", "result": "pass", "evidence": "interaction-invariants.ts rightbar-dossier/files/evidence-split/guide/sandbox all ok + 43/43 CDP horizontalOverflow=false" },
    { "criterion": "FIX-06 重复样式合并与亮暗双主题 WCAG AA", "result": "pass", "evidence": "styles.ts --dbt-success-text + deleted dup .dbt-danger-text + interaction-invariants.ts fullDomContrast + 43/43 CDP contrastFailures=0" },
    { "criterion": "FIX-07 独立模式去重与诚实命名", "result": "pass", "evidence": "index.ts/locales.ts/connector-intake-view.ts + v2-page-e2e.ts ok" },
    { "criterion": "FIX-08 同阶段文案与老板人话净化（保留 EN 契约）", "result": "pass", "evidence": "health.ts/i18n-codes.ts/locales.ts/session-bridge.ts/session-desk-view.ts + en-locale-and-a11y-contracts 7/7" },
    { "criterion": "FIX-09 金额口径统一与原表裸分可读化", "result": "pass", "evidence": "locales.ts formatRawCentsCell (formatCentsBig) + cockpit-dock.ts/session-fusion.ts" },
    { "criterion": "FIX-10 KPI 副标题、冷启动分层与友好路径复制", "result": "pass", "evidence": "deal-board-view.ts + evidence-workbench.ts + page-smoke.ts ok + page-states.ts ok" },
    { "criterion": "FIX-11–FIX-16 工具栏/看板/时间线/3×2 网格/抽屉主次/紫蓝配色/390px 留白/标尺单层 Tooltip", "result": "pass", "evidence": "styles.ts + sandbox-view.ts + v2-page-e2e.ts ok + 43/43 CDP visually verified" },
    { "criterion": "FIX-17–FIX-18 AST Rule 10–11、负例、运行态探针、43 屏复拍与 pnpm check:full exit 0", "result": "pass", "evidence": "client-contracts 11 rules + gate-negative 114/114 + test-teeth 25/25 + 43/43 CDP + pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 }
  ],
  "unverified": [
    "真实远端大模型多轮会话（无凭据）",
    "真实企业外部 OAuth 连接器流",
    "DSH 宿主 390px 左侧栏自动收起行为（宿主职责，未越界修改）"
  ]
}
```

## 反例走查
- **执行者：** 独立 Fresh-Context 只读 `research` 子代理（`0e5635c0` Spec、`082e4c81` Standards）及真实 Chrome CDP 运行态探针（`page-smoke`、`page-states`、`v2-page-e2e`、`interaction-invariants`、43 屏 `cdp-full-ui-crawl.ts`）。
- **命令：** 全量 `git diff` 审查 + `node checks/rules/code-invariants.ts` + `node checks/rules/client-contracts.ts` + `pnpm check:full` + `cdp-full-ui-crawl.ts`。
- **结果：** 双轴首轮 0 P0 / 6 P1（全部修复）+ 后续门禁/探针实测捕获 6 处真实缺陷（`no-raw-escape-keydown`、抽屉初始焦点误弹 Tooltip、`page-smoke` 折叠路径、`page-states` 冷启动文案、`MarginRuler` 嵌套 `<span>`、`v2-page-e2e` overlay 折叠断言），全部先修后验转绿，最终 43/43 CDP 零 WCAG 违例且 `pnpm check:full` exit 0。
- **发现：** `PortalTooltip` 在真实抽屉内初始焦点自动弹出并劫持首按 `Escape` 的交互缺陷被 43 屏复拍命中，已通过 `runProgrammaticDialogFocus` + `:focus-visible` 根治。
- **未覆盖：** 真实远端大模型多轮会话、真实企业 OAuth 连接器流、DSH 宿主 390px 左侧栏自动收起行为与样式表剩余历史重复选择器/硬编码紫与 Tooltip 色值（P2）。

## 关闭条件
- `FIX-01`–`FIX-18` 全部达成并通过红→绿验证与 43 屏复拍目视核验。
- `pnpm check:full` 退出码 `0`，`current-verification.json` 与 `VERIFICATION.md` 同步更新。
- Fresh-Context `Spec ∥ Standards` 双轴审查通过，Agent Note 过 `pnpm notes:verify`。
- 卡与支撑研究 `full-ui-defect-and-polish-audit` 同变更归档。
