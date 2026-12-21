---
status: 已结
opened: 2026-12-21
---

# V6.1：全幅「资料与配置中心」主面板、左下角图标直达与设置弹窗瘦身

> 立卡：2026-12-21 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [架构 Note](../../../notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md)

**问题与期望结果：** 2026-12-21 实机走查发现 DSH 原生「设置 → 生意管家」弹窗内容区仅 ~530px 宽，硬塞血缘双列与业务规则产生 3 项明确缺陷（`@media` 在大屏窄弹窗不生效导致右列裁切折行、`.dbt-nav-tab` 样式未入全局 `SHELL_CSS` 退化为原生灰按钮、点击「管理常用资料来源」在设置弹窗之上再叠一层遮罩弹窗且残留旧文案）；同时将全局配置塞进单会话顶栏（`对话 | 决策研判` 旁）会造成作用域错位。期望基于 DSH `0.3.0-rc.4` 原生 `MainPanel`（`main` 槽位）、`sidebar.footer.action` 与 `SettingsSectionOwnerProps.close()`，落地「左下角带图标一步直达 + 满屏 4 Tab 资料与配置中心 + 瘦身版设置桥接」，彻底消除窄弹窗挤压与双层弹窗，且不污染共享 profile 与单会话顶栏。

**当前情况：** 已获用户明确授权并完整落入 `packages/dsh-deals-butler/src/client/` 与 `tests/`/`probes/`/`docs/`/`notes/`，经独立非实现者三轮反例走查（终审 `PASS (0 P0 / 0 P1 / 0 P2)`）、实机深色模式视觉复核与全套 `pnpm check` + 7 项隔离 Harness 实机探针验证通过并归档；对应研究题同步归档至 [V6.1 研究题](../research/v6-1-workspace-config-hub/README.md)。

**未决问题：** 无（真人浏览器最终视觉签收、真实远端 LLM 多轮对话与 Phase B2 按户授权接入保留为诚实未验证边界）。

**下一步：** 本卡已结归档；Phase B2 按户授权接入由活跃卡 [连接器 Layer B：真实运行态接线与按户授权接入](../../issues/2026-12-21-connector-layer-b-live-wiring.md)（`等人拍板`）继续跟踪。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [专属外壳去噪、四区协同老板指挥舱与预留接缝 Note](../../../notes/implemented/architecture/2026-12-21-executive-shell-cockpit-and-seams.md)：继续严守 `shellMode === 'standalone'` 与 `shared` 共享 profile 零污染边界，不给顶部 `sidebar.panellist` 增加低频二级入口。
  - [连接器接入、混合账本与双视角配置舱 Note](../../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md)：保留全部 21 项 `BOSS_BANNED_JARGON` 零黑话门禁、EN/ZH 100% 键对齐、AI 代配物理隔离与零明文密钥拦截、真 `guard-policy.ts` 6 项红队自测与 IT 4 舱功能零缩水。
  - [连接器 Phase B1 实接 Note](../../../notes/implemented/architecture/2026-12-21-connector-phase-b1-live-wiring.md)：保留 Cordis 严格注入 `ctx.inject(['remote.*'])` 与 `snapshot.hybridSources` 接线；Layer 2 开关继续不静默调用 `setBundleEnabled` 触发宿主重载。
- **研究依据：** [V6.1 全幅资料与配置中心研究题](../research/v6-1-workspace-config-hub/README.md) · [设计规格](../research/v6-1-workspace-config-hub/2026-12-21-v6-1-workspace-config-hub.md)。

## 方案与取舍

1. **左下角带图标直达入口（升级现有 `sidebar.footer.action` · `id: 'deals-ledger-dock'`）：**
   - 保留 `deals-ledger-dock` 槽位身份（不叠加第二个底部盒子），升级为一眼可识别的图标按钮：展开侧栏显示 `[配置图标] 资料与配置 · 只读` + 实时数据源/表文档摘要（含过期来源内联重连行与冷启动 `DATA_EMPTY`/`DATA_DIR_NOT_FOUND` 非错误态），收起窄轨（60px）显示干净图标按钮 + 状态点 + Tooltip；处于配置中心时显示激活态高亮；
   - 点击 1 步调用 `openConfigHub('sources')`，记录跳转前的 `previousPanelId`（`null` 代表上次会话，`'deals'` 代表本周三问）并通过 `ctx.layout.selectPanel('deals-config-hub')` 切入全幅配置主面板。
2. **全幅主面板 `deals-config-hub`（仅 `standalone` 模式在 `ctx.slots.inject('main', ...)` 内动态注册 `main` 槽位，共享 profile 零挂载）：**
   - 顶栏展示标题、只读保护徽标与 **`← 返回上次会话 / 返回本周三问`**（调用 `ctx.layout.selectPanel(previousPanelId)`）；
   - 横向 4 大 Tab（1000px+ 满屏宽 + `@container` 容器查询，1440px 与移动端 390px 零溢出）：
     1. **常用资料接入**（内联 `ConnectorIntakeView`，3×2 对称中文办公软件网格、断网缓存开关、21 项零黑话与 EN 零中文、冷启动可用）；
     2. **已读账本与来源**（内联 `LineageCardView`，避开 `BOSS_BANNED_JARGON`「血缘」，4 列满宽 KPI + `@container` 2 列自适应卡片）；
     3. **业务规则口径**（`RulesStudioView` 宽屏左右双栏 + 真 BigInt 实时试算与增量 `规则.json` 导出，同时保留 `CustomizationStudio` 顶层 hooks 兼容浅层测试）；
     4. **高级与 AI 代配**（内联 `ConfigBayView`：AI 代配顾问双栏含明文密钥拦截/确认 3 行验货/撤销/外包一页清单 + IT 控制台完整 4 舱 `systems`/`mapping`/`conflicts`/`firewall`，全部表格包 `.dbt-bay-table-wrap` 横向滚动防 390px 溢出）。
   - **消除双层弹窗与第二事实源：** 会话输入框 `+` 菜单、HomeView 顶栏「规则与血缘」（`fusionState.shellMode === 'standalone'` 订阅守卫）及左下角入口全部统一跳入 `deals-config-hub` 对应 Tab（`shared` 模式与纯组件单测保留兼容回退），不再在原生 Settings 上叠开遮罩层。
3. **原生 `设置 → 生意管家`（`settings.section` · `id: 'deals-butler'`）瘦身桥接：**
   - 清除旧文案「后续云端资料接入入口将统一挂载在此」与窄弹窗内的双列血缘/规则表单；
   - `standalone` 模式下改为清爽摘要卡 + 2×2 KPI + 主按钮 **`打开全幅「资料与配置中心」 →`** 及分区快捷按钮，点击先调用原生 `props.close?.()` 关闭设置弹窗，再调用 `openConfigHub(tab)` 直达全幅工作区；`shared` 模式下展示简洁本机只读摘要，不误导用户存在独立全幅配置面板。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 已同步更新 [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md)（`client UI` 与 `src/client/` 清单）与 [CONTRACT-TEST-MAP.md](../../../docs/verification/CONTRACT-TEST-MAP.md)（AR-01 + 新 SHA-256 指纹 `7f8480ae...`），`pnpm verify` 绿灯 |
| 状态 | 覆盖：4 Tab 切换、从「本周三问」vs「具体会话」跳入并返回原位、侧栏宽轨 vs 60px 窄轨、冷启动空目录（`snapshot === null` / `DATA_EMPTY` / `DATA_DIR_NOT_FOUND`）、离线缓存态、AI 方案确认/撤销、IT 4 舱切换与浅/深色切换 |
| 边界 | 1440px 与 390px 实机 `probe:v2` 四 Tab 全过零水平溢出；`@container` + 正确级联顺序的 `@media (max-width: 960px)` 消除窄容器右列裁切；`.dbt-bay-table-wrap` 与 `.dbt-it-row` 断行消除 390px 表格/长工具名溢出；瘦身版 530px 设置窗零溢出且 `props.close` 缺省不抛错；`previousPanelId` 失效安全回退至 `'deals'`；`SHELL_CSS` 补全全部挂载容器暗黑 `--dbt-*` 重绑定，实测暗黑 WCAG ≥ 4.5:1 |
| 多出口 | 左下角图标按钮、瘦身设置窗直达按钮、会话 `+` 菜单与 Home 顶栏「规则与血缘」共享同一 `openConfigHub(tab)` 路由与唯一 `deals-config-hub` 视图；`isColdStartMissingError` 单源共享于 `buildLedgerSources` 与 `DealsFooterLedgerDock`；数据与规则计算仍 100% 共享 `quote-core.ts`/`rules-core.ts`/`connector-mapping.ts`/`guard-policy.ts`（并顺带消除 `computeSandboxPresets` 冗余 `solvePriceAtMarginBig` 调用，全套单测降至 8.2s） |
| 信任边界 | `deals-config-hub` 仅在 `shellMode === 'standalone'` 且于 `ctx.slots.inject('main', ...)` 内动态挂载，`shared` 共享 profile 零注册零污染（`Settings` 同步不展示全幅跳转）；Tab 1 与左下角入口全量过 21 项 `BOSS_BANNED_JARGON` 与 EN 零中文门禁；`git diff 4639249 -- packages/dsh-deals-butler/presets/deals.patch.yml` 为空、零浏览器写盘、零明文密钥落盘、继续严守 Cordis `ctx.inject(['remote.*'])` |
| 漂移 | 已新增 `tests/client/config-hub.client.test.ts`（含 `props.close()` spy、缺失 `close`、`shared` 模式、`DATA_EMPTY`/`DATA_DIR_NOT_FOUND` 与 `SHELL_CSS` 暗黑重绑定/级联顺序回归），并升级 `probes/v2-page-e2e.ts` 强制断言瘦身 Settings 实机跳转、暗黑 WCAG ≥ 4.5:1、窄轨左下图标与 390px 四 Tab 零溢出 |

## 验收标准

1. **左下角带图标直达与全幅 `deals-config-hub` 注册（Standalone-Only）：** `sidebar.footer.action`（`deals-ledger-dock`）在宽轨展示图标+标题+实时只读/源摘要、在 60px 窄轨展示带状态点图标按钮，点击 1 步通过 `ctx.layout.selectPanel('deals-config-hub')` 切入全幅配置面板并高亮激活态；点击顶栏「← 返回」准确回到跳转前的 `本周三问` 或会话；`shellMode === 'shared'` 下零注册零渲染。
2. **4 Tab 满屏内容完整且零功能退化：** `常用资料接入`（3×2 网格 + 断网缓存 + 21 项零黑话 + EN 零中文）、`已读账本与来源`（4 KPI + `@container` 2 列零裁切 + 冷启动空态安全）、`业务规则口径`（宽屏双栏 + 真 `quote-core.ts`/`rules-core.ts` 实时校验与增量 `规则.json` 导出）与 `高级与 AI 代配`（隔离 AI 代配顾问含密钥拦截/确认 3 行干跑/一键撤销/外包清单 + IT 完整 4 舱 `systems`/`mapping`/`conflicts`/`firewall`）全部在满屏空间内零水平溢出渲染（1440px 与 390px 均通过），且单会话顶栏保持清爽 `对话 | 决策研判`。
3. **原生 `设置 → 生意管家` 瘦身与零双层弹窗：** `deals-settings-section` 清除旧文案与窄双列血缘/规则表单，仅保留清爽摘要卡与直达按钮，点击先调用 DSH 原生 `props.close()` 关闭设置弹窗再切入 `deals-config-hub` 目标 Tab；浅/深色下 WCAG ≥ 4.5:1 且无原生未样式化灰按钮。
4. **文档、门禁与实机真浏览器探针全绿：** 同步更新 `ARCHITECTURE.md`、`VERIFICATION.md` 及架构 Note，迁移并扩充 `tests/client/` 与 `probes/v2-page-e2e.ts`，通过 `pnpm check`、`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:page:states`、`pnpm probe:v2`、`pnpm notes:verify`、`pnpm backlog:verify` 及独立非实现者反例走查（`0 P0 / 0 P1 / 0 P2`）。

## 落地记录

- **完成日期：** 2026-12-21
- **先红后绿：** 先写 `tests/client/config-hub.client.test.ts` 运行得红（`0/3 pass, 3/3 fail`, exit 1：缺少 `deals-config-hub` 主面板、`settings-open-config-hub-btn` 及 4 Tab 视图）；落地后转绿（`3/3 pass`），并随审查回归扩展至覆盖 `props.close()` spy、`DATA_EMPTY`/`DATA_DIR_NOT_FOUND`、`shared` Settings 文案与 `SHELL_CSS` 暗黑令牌重绑定；全套 `pnpm test` 355/355 通过（8.2s）。

审查：通过 — 独立非实现者三轮反例走查（首轮 3 P1 + 5 P2 及实机深色截图对比度缺陷全部先红后绿修复；二轮 1 P2 + 2 P3 全部修复；三轮终审 `PASS (0 P0 / 0 P1 / 0 P2)`）。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "tests/client/config-hub.client.test.ts",
    "tests/client/connector-intake-and-config-bay.client.test.ts",
    "tests/client/executive-cockpit-seams.client.test.ts",
    "probes/v2-page-e2e.ts",
    "docs/design/ARCHITECTURE.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/product/ROADMAP.md",
    "notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md"
  ],
  "criteria": [
    { "criterion": "1. 左下角带图标直达与全幅 deals-config-hub 注册（Standalone-Only）", "result": "pass", "evidence": "tests/client/config-hub.client.test.ts (standalone main slot register + previousPanelId round-trip + shared dispose + wide/rail dock + DATA_EMPTY/DATA_DIR_NOT_FOUND cold-start); probes/v2-page-e2e.ts (live 1-click dock jump, narrow-rail data-rail=true check, return button, shared profile zero-slot isolation)" },
    { "criterion": "2. 4 Tab 满屏内容完整且零功能退化（1440px & 390px 零溢出）", "result": "pass", "evidence": "tests/client/config-hub.client.test.ts & tests/client/connector-intake-and-config-bay.client.test.ts (4 tabs inline without overlay backdrop, 21-term zero-jargon, EN zero-CJK, cold-start null safety); probes/v2-page-e2e.ts (live 4-tab 1440px & 390px mobile zero-horizontal-overflow including IT mapping tables, AI secret block + 3-row dry-run + undo + IT 4 tabs + offline + menu grey-out)" },
    { "criterion": "3. 原生 设置 → 生意管家 瘦身与零双层弹窗（props.close() + 暗黑 WCAG >= 4.5）", "result": "pass", "evidence": "tests/client/config-hub.client.test.ts (props.close() spy across all 4 jump buttons + close=undefined safety + shared mode local-only copy + SHELL_CSS dark-mode token re-bindings); probes/v2-page-e2e.ts (non-hollow live Settings modal -> deals-settings-section -> props.close() closes modal & opens deals-config-hub, plus dark-mode WCAG >= 4.5:1 on return/IT buttons & dock title with screenshot verification)" },
    { "criterion": "4. 文档、门禁与实机真浏览器探针全绿与独立反例走查", "result": "pass", "evidence": "pnpm check (355/355 tests, strict tsc 0 errors, verify ok, gate-negative 16/16), pnpm notes:verify (27 notes), pnpm backlog:verify, pnpm probe:harness, pnpm probe:overlay, pnpm probe:page, pnpm probe:page:states, pnpm probe:v2, pnpm probe:schedule, pnpm probe:dist all exit 0; 3-round independent adversarial review PASS (0 P0 / 0 P1 / 0 P2); git diff presets/deals.patch.yml empty" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:overlay", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm probe:page:states", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 },
    { "command": "pnpm probe:schedule", "exit": 0 },
    { "command": "pnpm probe:dist", "exit": 0 }
  ],
  "unverified": [
    "真人浏览器下的最终视觉手感、多分辨率手工操作与可用性签收",
    "真实远端 LLM 多轮对话与 Phase B2 按户企业 OAuth 凭据联调",
    "Safari / Firefox 完整交互走查（自动化浏览器探针基于本机无头 Chrome CDP）"
  ]
}
```

## 反例走查

- **执行者：** 独立只读非实现者 `V6.1 Config Hub Adversarial Reviewer`（`9012315a-d10b-4a6e-9c3d-61bdb19fbfa1`）与 `Round 2 V6.1 Config Hub Reviewer`（`fe9e1eca-f67a-4e96-ae4c-675d64b8578f`，含 Round 3 终审）
- **命令 / 核查面：** 逐行核对全部 V6.1 客户端/引擎改动、新鲜构建的 `lib/client/index.js`、`tests/client/config-hub.client.test.ts`、`probes/v2-page-e2e.ts`、1,728 组 `evaluateQuoteVerdictOnly` vs `evaluateSingleQuote` 差分矩阵、`ARCHITECTURE.md`/`CONTRACT-TEST-MAP.md` 与 `presets/deals.patch.yml` 零改动约束，结合实机深色模式截图复核（`15`/`16`/`17`/`18`）
- **结果：** 三轮终审 `PASS (0 P0 / 0 P1 / 0 P2)`；实机截图与独立审查捕获的全部缺陷均已先红后绿修复并固化永久回归断言
- **发现与处置：** ① 实机暗黑截图捕获 `.dbt-hub-root`/`.dbt-ledger-dock`/`.dbt-settings-section` 等未在主题子树重绑定 `--dbt-*` 导致暗黑按钮/输入框/左下角标题继承浅色 `:root` 计算值，已补全 `SHELL_CSS` 作用域重绑定并在 `probe:v2` 新增暗黑 WCAG ≥ 4.5:1 断言；② 首轮审查捕获并修复：`SHELL_CSS` 补入 `.dbt-metrics-row`/`.dbt-q-label`/`.dbt-tabs`/`.dbt-nav-tab` 并修正 `.dbt-lineage-grid` 与 `@media (max-width: 960px)` 级联顺序（P1-1）、`probe:v2` 移除瘦身 Settings 空心 `if` 并修正 `设置 ⌘,` 菜单匹配、新增 390px 四 Tab 零溢出与 `.dbt-bay-table-wrap`/`.dbt-it-row` 断行及单测 `props.close()` spy（P1-2）、补齐 `ARCHITECTURE.md` 与合同指纹（P1-3）、`DATA_EMPTY` 非报错态（P2-1）、`shared` 模式 Settings 文案（P2-2）、`HomeView` 订阅 `fusionState.shellMode`（P2-3）、`setConfigHubMounted` 迁入 `ctx.slots.inject('main', ...)` 回调（P2-4）、`.dbt-settings-sources-card` 改为纵向 grid（P2-5）；③ 同步根治 `computeSandboxPresets` 冗余求解导致 `HomeView` SSR 超时（`evaluateQuoteVerdictOnly` + `solvePriceAtMarginBig` 循环不变量提升，355 项单测降至 8.2s）；④ 二轮审查捕获同类冷启动 `DATA_DIR_NOT_FOUND`（P2-1）及两项 P3 清理，已抽离 `isColdStartMissingError` 共享单源并补回归单测；三轮全部复验通过
- **未覆盖：** 真人浏览器视觉与跨屏手感签收、真实远端 LLM 会话与 Phase B2 按户企业 OAuth 授权联调

## 关闭条件

- 4 条验收标准全部 `pass`，补齐红/绿证据、`json issue-evidence`、六格 `## 逃逸面清单`、`## 反例走查` 与 `审查：通过`；
- 持久决定落入 `notes/implemented/architecture/2026-12-21-v6-1-fullwidth-workspace-config-hub.md` 并通过 `pnpm notes:verify`；
- `pnpm check` 与实机探针（含 `probe:v2`）全绿后归档本卡并同步归档研究题 `v6-1-workspace-config-hub`。
