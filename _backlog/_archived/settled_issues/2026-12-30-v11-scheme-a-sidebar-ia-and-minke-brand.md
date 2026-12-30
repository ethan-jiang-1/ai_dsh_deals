---
status: 已结
opened: 2026-12-30
---

# V11 方案 A 侧栏四项分层重构与 Minke 品牌/小须鲸 LOGO 升级

> 立卡：2026-12-30 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

**问题与期望结果：** V10 将业务设置收口进左栏单一「管家设置」3 Tab 页后，实机暴露出蓝色 Tab 区三层/四层套娃过挤、5 张未安装灰卡片反客为主压住老板高频必看的「已读资料与账本状态」，而左栏红框 `sidebar.panellist` 只放了 2 项严重闲置；同时原外部代号 `ORCA` 与知名软件冲突。本卡落地用户拍板的 **V11 方案 A 精修版**（左栏 4 项按频次直达：`眼前生意` / `资料账本` / `生意规矩` / `接入与高级`，彻底撤掉蓝框一级 Tab、让已读账本与口径假设翻身居首、将未安装办公软件收为折叠紧凑区、兼容全部历史 `openConfigHub` 深链路由）与 **`Minke` 品牌及小须鲸 LOGO**（`icon.svg`、`FAVICON_SVG`、`BrandMark`/`BrandName`、`HeroBrandMark`、`assets/hero-{dark,light}.svg` 与 `README.md`）。 **当前情况：** 已完成全部代码实现、14 份客户端测试与全部浏览器探针迁移、独立 Fresh-Context `Spec ∥ Standards` 双轴审查并修清全部 5 项 P1 + 5 项 P2、全量门禁与模拟 MCP 实机探针全绿，双归档至 `_archived/settled_issues/` 与 `_archived/research/`。 **未决问题：** 无。 **下一步：** 已结案归档。

## 已知与未决

- **已知事实**：
  - DSH `0.3.0-rc.4` `sidebar.panellist` 原生支持按 `order` 排序的多项一等面板、`aria-current="page"`、56px 窄轨图标 + Tooltip 与 `sidebar.panellist.trailing`（带 `wide: boolean` 参数，展开显示数字计数、56px 窄轨仅异常时亮状态点避免遮挡图标）。
  - 现行 `config-hub-view.ts` 与 `cockpit-dock.ts` 仅注册 1 个动态独立壳面板 `deals-config-hub`（3 Tab），`connector-model.ts` 通过 `openConfigHub(tab, perspective, archetypeId, opts)` 统一驱动跳入与深链返回。
  - `checks/rules/bundle.ts` 锁死 `preset-deals.config.name === '生意管家'` 与 `icon.svg` 合法无脚本 SVG；`checks/rules/client-contracts.ts` 通过 `no-unknown-icon-name`、`no-undefined-dbt-class`、`no-unscoped-standalone-brand`、`no-client-chinese-reverse-translator` 把守客户端不变量。
- **范围边界（绝对不碰）**：
  - 零修改 `presets/deals.patch.yml`、`cordis.patch.yml`、`@local/dsh-deals-butler` 包名、`deals-workspace/生意管家/` 路径与后端只读守卫。
  - `shared` 宿主零污染：3 个新增面板（`deals-ledger` / `deals-rules` / `deals-integrations`）必须全部经 `createStandaloneSlotController` 注册与销毁，`shared` 宿主继续保持 0 新增 `sidebar.panellist` 并保留 `settings.section` 轻量只读摘要。

## 方案与取舍

1. **左栏红框 4 项分层直达（方案 A 精修版）**：
   - `deals`（`order: 5`，`眼前生意` / `Deals`）：既有主页不变。
   - `deals-ledger`（`order: 10`，`资料账本` / `Ledger`）：高频查底。`sidebar.panellist.trailing` 在 `wide !== false` 且健康/演示态显示实时已读总件数（如 `20`），异常/滞后/过期态在展开与窄轨均显示状态点；页面单行页头 + 本机文件夹状态条（含 `+ 接入办公软件 / 企业系统 →` 轻入口）+ 已连云端源管理（有才显示）+ `LineageCardView`（4 KPI、表行数、纪要全量、透明假设/缺项与折叠原始路径）首屏直出；空目录冷启动呈现两步引导卡而非死零数字。
   - `deals-rules`（`order: 15`，`生意规矩` / `Deal Rules`）：中频业务调教。单行页头 + 深链上下文返回条 + `RulesStudioView` / `ArchetypeHubView`（7 类生意带当前在谈单数标记与已定制态）+ 折叠旧版全局规则。
   - `deals-integrations`（`order: 20`，`接入与高级` / `Connections`）：低频接入与 IT 运维。`sidebar.panellist.trailing` 仅在隔离/待授权/过期态亮告警点；页头含 `离线查看缓存模式` 开关；页内仅两档切换（`连接外部来源` ｜ `高级控制台（IT）`），前者收纳已连云端管理 + 只读接入向导（`ConfigBayView` AI 视角）+ **未安装办公软件默认折叠的紧凑列表**（已安装/已连的办公软件仍提升展示，零假能力），后者保留 IT 人群提示条 + Rug-Pull 隔离横幅 + 4 项 IT 子页。
   - **移动端底栏同步升级**：4 格均分 `眼前生意 | 资料账本 | 生意规矩 | 接入`。
2. **向后兼容路由与状态单源**：
   - `connector-model.ts` 导出 `LEDGER_PANEL_ID = 'deals-ledger'`、`RULES_PANEL_ID = 'deals-rules'`、`INTEGRATIONS_PANEL_ID = 'deals-integrations'`、`CONFIG_PANEL_IDS`（并保留 `CONFIG_HUB_PANEL_ID = LEDGER_PANEL_ID` 兼容导出），`openConfigHub(tab, perspective, archetypeId, opts)` 按 `tab` 精确路由至对应独立面板，切离全部 3 个面板时自动清空 `deepLinkOrigin`，`setConfigHubMounted` 改为仅在 3 个面板全部挂载/卸载时准确追踪。
3. **Minke 品牌与小须鲸 LOGO 升级**：
   - **双形态协调**：`helpers.ts` `Icon` 注册 `minke`（L1 极简线条小须鲸，在 `16–24px` 侧栏 `BrandMark` 锐利轻盈）与 `plug`（`接入与高级` 图标）；`packages/dsh-deals-butler/icon.svg`、`helpers.ts` `FAVICON_SVG`、`HeroBrandMark` 与 `assets/hero-{dark,light}.svg` 采用 L2 蓝青几何小须鲸徽章（`36px`/`76px` 品牌识别度最强）。
   - **品牌名展示**：侧栏 `brandName` 升级为 `Minke 生意管家`（ZH）/ `Minke`（EN），`README.md` 同步更新标题、徽标与说明；preset 名 `生意管家`、包名与目录路径不变。

## 逃逸面清单

| 维度 | 潜在逃逸 / 失效方式 | 防护层与结构守卫 | 验证命令 | 残余边界 |
|---|---|---|---|---|
| 合同 | 新增 CSS 类未入 `SHELL_CSS`、新 Icon 未注册、SVG 含脚本或测试显式 `any` 突破棘轮 | `checks/rules/client-contracts.ts`（11 规则）+ `bundle.ts` SVG 门禁 + `no-explicit-any` 棘轮 | `pnpm check` | 仅限机械合同校验 |
| 状态 | 切离三面板后 `deepLinkOrigin` 未清空、刷新丢失当前 V11 面板或旧 `panel:deals-config-hub` 卡死 | `connector-model.ts` `isConfigPanelId()` + `dsh-bridge.ts` `createMainViewPersistenceController` 多面板持久化与 V10 平滑升级 | `pnpm test` · `tests/client/dsh-bridge.client.test.ts` | 依赖宿主 `localStorage` 可用 |
| 边界 | 56px 窄轨 `trailing` 多位数字压住图标、390px 四格底栏溢出、暗/亮主题对比度失效 | `wide !== false` 隐藏数字仅异常显点 + `interaction-invariants.ts` 4 视口全 DOM WCAG AA 与零溢出断言 | `pnpm probe:invariants` · `node probes/browser/v2-page-e2e.ts` | 高分屏主观审美需人工复核 |
| 多出口 | 首页、抽屉、ToolView、OAuth 过期提醒与 `Primary+Alt+0` 跳入 `openConfigHub`/`openConfigBay` 落错面板 | `connector-model.ts` 单源 `panelIdForHubTab()` + 全出口路由单测与 `connector-live-e2e` | `pnpm test` · `pnpm probe:connector` | 真实企业 OAuth 回调未跑（Phase B2） |
| 信任边界 | `shared` 宿主污染（独立壳 3 面板、trailing 或 Minke 品牌泄漏到非独立 profile）或老板视图泄漏黑话/中文 | 全部经 `createStandaloneSlotController` 注册与去重销毁；`no-unscoped-standalone-brand` AST 门禁 + `BOSS_BANNED_JARGON` / EN 零 CJK 单测 | `pnpm check` · `pnpm probe:invariants` | 仅覆盖本仓测试与隔离 harness |
| 漂移 | `presets/deals.patch.yml` / `cordis.patch.yml` 意外变更、孤立 V10 CSS/文档滞后或 `README.md` 仍写旧 3 Tab | `git diff` 核对零改 preset/cordis、清理 `.dbt-hub-tab*` 死样式并同步 `README.md`/owning docs/Agent Note | `pnpm verify` · `pnpm backlog:verify` · `pnpm notes:verify` | 真实在线 LLM 多轮会话未验 |

## 真实面

- 隔离 DSH `0.3.0-rc.4` 真安装、真挂载、真浏览器渲染与物理不变量：`pnpm check:full`（含 `probe:dsh-contract`、`probe:harness`、`probe:page`、`v2-page-e2e`、`probe:invariants`、`build:dist`、`dist-smoke`）、`pnpm probe:connector`（零作弊模拟企业 MCP Hybrid + Pure-Cloud 双 pass E2E）与 `pnpm e2e:charters`。
- 未验证边界：真实外部企业 OAuth 授权（Phase B2 独立授权门）、真实在线 LLM 多轮会话与人工桌面端视觉终审。

## 验收标准

1. **左栏 4 项分层直达（独立壳）**：`sidebar.panellist` 在独立壳按 `order` 挂载 4 项：`眼前生意`（5）、`资料账本`（10，展开显计数/异常显点、56px 窄轨隐藏数字仅异常显点）、`生意规矩`（15）、`接入与高级`（20，仅异常显点）；`shared` 宿主零挂载且保留 `settings.section` 只读摘要。
2. **蓝框一级 Tab 彻底移除与信息顺位归正**：`deals-ledger` 首屏直接呈现本机资料状态 + 已连云端同步（如有）+ `LineageCardView`（4 KPI、已读清单、口径假设、折叠原始路径），不再被 5 张未安装办公软件灰卡压在折叠线以下；空目录冷启动呈现清晰两步引导。
3. **`deals-rules` 与 `deals-integrations` 清晰分流**：`deals-rules` 呈现 7 类生意（含当前在谈单数标记）与完整规程工作室；`deals-integrations` 仅设「连接外部来源」（已连云端 + 只读接入向导 + 未安装办公软件默认折叠紧凑清单）与「高级控制台（IT）」（含 IT 提示条、Rug-Pull 隔离与 4 项 IT 子页）两档切换。
4. **全量深链路由兼容与零破坏**：`openConfigHub('sources'|'lineage'|'rules'|'advanced')`、`openCommonIntake()`、`openConfigBay()`、`openOAuthForServer()`、单子抽屉深链上下文返回条与 `Primary+Alt+0` 快捷键全部精准路由到对应独立面板。
5. **Minke 品牌与小须鲸 LOGO 全链路一致**：`icon.svg`、`FAVICON_SVG`、`BrandMark`（`Icon('minke')`）、`HeroBrandMark`、`brandName`（`Minke 生意管家` / `Minke`）、`assets/hero-{dark,light}.svg` 与 `README.md` 同步更新且通过 `bundle.ts` SVG 门禁；`presets/deals.patch.yml` 与 `cordis.patch.yml` 零改动。
6. **全量门禁与独立双轴审查通过**：先红后绿，`pnpm check:full`、`pnpm probe:connector`、`pnpm e2e:charters` 全部 exit 0，独立 Fresh-Context `Spec ∥ Standards` 双轴审查通过并修清实证 P0/P1，无显式 `any` 回退。

## 落地记录

- **开工（2026-12-30）**：用户作为授权方明确拍板方案 A 与 Minke 品牌/LOGO 方向并授权静默自主落地。
- **先红后绿（TDD）**：
  - **红样例**：先建 `tests/client/sidebar-ia-and-minke-brand.client.test.ts`（首跑 `0/4` FAIL：缺少 `deals-ledger`/`deals-rules`/`deals-integrations` 面板、`L1` 横向 Tab 仍存在、未安装灰卡未折叠、`icon.svg`/`brandName`/`BrandMark` 仍为旧品牌）。
  - **最小实现与打磨**：升级 `packages/dsh-deals-butler/icon.svg`、`assets/hero-{dark,light}.svg`、`README.md` 及 `src/client/{helpers,locales,connector-model,connector-intake-view,config-bay-view,config-hub-view,cockpit-dock,dsh-bridge,session-fusion,session-desk-view,index,styles}.ts`；同步迁移 14 份客户端测试与全部浏览器/E2E 探针。
  - **审查与修清**：独立 Fresh-Context `Spec`（`95e4d2c2`）∥ `Standards`（`2e074782`）双轴审查检出 5 项实证 P1 与 5 项 P2（`createMainViewPersistenceController` 多面板持久化与旧 `panel:deals-config-hub` 平滑迁移、`HeroBrandMark` L2 `MinkeBadgeIcon` + `data-icon` 语义属性、`quiet-office-connectors` 过滤 `uninstalledApps`、过期官方源 `reconnectAction` 指向 `openConfigBay('ai')`、`probes/e2e/runner.ts` 迁移与 `openConfigHubFromSidebar('advanced')`、`registerDynamicConfigHubPanel` 去重销毁、`ConfigBayView` 内联去重标题、`ledgerColdStep1Desc` 措辞对齐 `重新读取`、删除孤立 `.dbt-hub-tab*` CSS、收紧 `interaction-invariants.ts` `body-y-jump <= 2` / `bay-void <= 32` 与 `v2-page-e2e.ts` `Minke` 负向断言、`README.md` 文案同步及补齐 EN 零 CJK / `DealsIntegrationsNavTrailing` 状态单测），全部修清并经构建、类型检查、定向单测（15/15）、`interaction-invariants`（22/22）、`v2-page-e2e`（demo + session-fusion）与全量门禁复验通过。
  - **逐条验收**：
    1. 左栏 4 项分层直达（独立壳 40 活跃槽位、`wide=false` 隐藏计数、`shared` 27 槽位零污染）：**pass**（`sidebar-ia-and-minke-brand.client.test.ts` + `dsh-bridge.client.test.ts` + `interaction-invariants`）。
    2. 蓝框一级 Tab 移除、已读账本首屏直出、空目录两步引导：**pass**（`sidebar-ia-and-minke-brand.client.test.ts` + `config-hub.client.test.ts` + `page-states`）。
    3. `deals-rules` 与 `deals-integrations` 分流、未安装办公软件默认折叠、IT 人群提示条：**pass**（`sidebar-ia-and-minke-brand.client.test.ts` + `v2-page-e2e` + `connector-live-e2e`）。
    4. 全量深链路由与 V10→V11 主视图持久化兼容：**pass**（`dsh-bridge.client.test.ts` + `connector-overlay.client.test.ts` + `config-hub.client.test.ts`）。
    5. Minke 品牌与双形态小须鲸 LOGO 全链路一致且零改 `presets/deals.patch.yml`/`cordis.patch.yml`：**pass**（`sidebar-ia-and-minke-brand.client.test.ts` + `pnpm verify` `bundle` SVG 门禁 + `git diff` 核对）。
    6. 全量门禁与独立双轴审查通过、零显式 `any` 回退：**pass**（`pnpm check:full` + `pnpm probe:connector` + `pnpm e2e:charters` 全绿）。

审查：通过 — 独立 Fresh-Context `Spec`（`95e4d2c2`）∥ `Standards`（`2e074782`）双轴审查，实证 5 项 P1 与 5 项 P2 全部修清并通过 `pnpm check:full` / `pnpm probe:connector` / `pnpm e2e:charters` 复验（2026-12-30）

去向：implemented — [V11 架构 Note](../../../notes/implemented/architecture/2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md)

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/icon.svg",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/dsh-bridge.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "assets/hero-dark.svg",
    "assets/hero-light.svg",
    "README.md",
    "tests/client/sidebar-ia-and-minke-brand.client.test.ts",
    "tests/client/dsh-bridge.client.test.ts",
    "probes/browser/interaction-invariants.ts",
    "probes/browser/v2-page-e2e.ts",
    "probes/e2e/runner.ts",
    "notes/implemented/architecture/2026-12-30-v11-scheme-a-sidebar-ia-and-minke-brand.md"
  ],
  "criteria": [
    { "criterion": "左栏 4 项分层直达（独立壳 40 槽位 / 56px 窄轨隐藏计数 / shared 零污染）", "result": "pass", "evidence": "tests/client/sidebar-ia-and-minke-brand.client.test.ts + tests/client/dsh-bridge.client.test.ts + probes/browser/interaction-invariants.ts" },
    { "criterion": "蓝框一级 Tab 移除、已读账本首屏直出、空目录两步引导", "result": "pass", "evidence": "tests/client/sidebar-ia-and-minke-brand.client.test.ts + tests/client/config-hub.client.test.ts + probes/browser/page-states.ts" },
    { "criterion": "deals-rules 与 deals-integrations 清晰分流、未安装办公软件默认折叠与 IT 提示条", "result": "pass", "evidence": "tests/client/sidebar-ia-and-minke-brand.client.test.ts + probes/browser/v2-page-e2e.ts + pnpm probe:connector" },
    { "criterion": "全量深链路由与 V10->V11 持久化兼容", "result": "pass", "evidence": "tests/client/dsh-bridge.client.test.ts + tests/client/connector-overlay.client.test.ts" },
    { "criterion": "Minke 品牌与双形态小须鲸 LOGO 全链路一致且零改 preset/cordis", "result": "pass", "evidence": "tests/client/sidebar-ia-and-minke-brand.client.test.ts + pnpm verify (bundle SVG gate)" },
    { "criterion": "全量门禁与独立双轴审查通过", "result": "pass", "evidence": "pnpm check:full + pnpm probe:connector + pnpm e2e:charters + Spec(95e4d2c2) || Standards(2e074782)" }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm probe:connector", "exit": 0 },
    { "command": "pnpm e2e:charters", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 }
  ],
  "unverified": [
    "真实外部企业 OAuth 授权联调（Phase B2 独立授权门）",
    "真实在线 LLM 多轮会话实测",
    "人工高分屏视觉审美终审"
  ]
}
```

## 反例走查

- **执行者**：独立 Fresh-Context `Spec` 审查代理（`95e4d2c2`）与 `Standards` 审查代理（`2e074782`）+ 主实现者复验。
- **命令**：`pnpm build && pnpm typecheck`、`node --test tests/client/sidebar-ia-and-minke-brand.client.test.ts tests/client/dsh-bridge.client.test.ts tests/client/config-hub.client.test.ts tests/client/connector-overlay.client.test.ts`、`node probes/browser/interaction-invariants.ts`、`node probes/browser/v2-page-e2e.ts`、`pnpm check:full`、`pnpm probe:connector`、`pnpm e2e:charters`。
- **结果**：首轮双轴发现 5 项 P1（刷新不持久化 V11 三面板与旧 `panel:deals-config-hub`、空会话 `HeroBrandMark` 仍沿用旧几何标、折叠办公软件未过滤 `uninstalledApps`、过期官方源 `reconnectAction` 回跳旧入口、`probes/e2e/runner.ts` 残留 V10 Tab 点击）与 5 项 P2（`cockpit-dock.ts` 潜在双重销毁、`ConfigBayView` 内联重复标题、`ledgerColdStep1Desc` 措辞与孤立 `.dbt-hub-tab*` CSS、探针放宽阈值与 `Minke` 负向正则、`README.md` 旧文案与 EN 零 CJK / trailing 状态单测缺口）；全部先红后绿修清并全绿复验。
- **发现**：强化 EN 零 CJK 单测额外确认 `deals-rules` 与 `deals-integrations` 仅保留字面工作区文件名 `规则.json`，零其他中文泄漏；`interaction-invariants` 实机暗色主题另检出 `.dbt-companion-btn[aria-expanded="true"]` 与亮色 `.dbt-panellist-count` 对比度不足（均已修清并通过全 DOM WCAG AA 审计）。
- **未覆盖**：真实外部企业 OAuth 授权（Phase B2）、真实远端 LLM 多轮会话与人工视觉审美终审。

## 关闭条件

- 6 条验收标准全部达到 `pass`（并如实记录 `unverified` 边界且无 `fail`/`blocked`）。
- 写入 `json issue-evidence` 与 `审查：通过 — ...`（Fresh-Context `Spec ∥ Standards` 双轴审查）。
- 落地 V11 Agent Note、同步 `docs/product/ROADMAP.md#当前阶段`、`docs/verification/VERIFICATION.md`、`packages/dsh-deals-butler/src/client/AGENTS.md`，并同变更归档本卡与支撑研究 [v11-sidebar-ia-and-settings-tiering](../research/v11-sidebar-ia-and-settings-tiering/README.md)。
