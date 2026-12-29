---
status: 已结
opened: 2026-12-29
---

# V10 导航归位与输入框去噪：左栏「管家设置」3 Tab 页、旧入口退场与原生 `+` 融合

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [V10 导航归位与输入框去噪](../../../notes/implemented/architecture/2026-12-29-v10-navigation-and-composer-ux.md)

**问题与期望结果：** 经用户 2026-12-29 实机截图反馈并拍板全部 4 项决策（见 [V10 研究题](../research/v10-navigation-and-composer-ux/README.md)），把「生意管家」的设置从全局「设置」弹窗二跳广告牌与左下角底栏迁至左侧栏「眼前生意」正下方的「管家设置」入口（对应中间 3 Tab 全幅页）；同时移除会话输入框红框内点不动的 `[🔒 只读保护]` 伪按钮与重复的 `[📖 快捷]`，用老板人话将常用经营动作与多源勾选（方案 A）融入原生 `+` 菜单，并统一 `[◫ 伴读台]` 为原生幽灵按钮。
**当前情况：** 已完成 TDD 红→绿实现、6 个浏览器探针与全量客户端测试更新、独立 Fresh-Context `Spec ∥ Standards` 双轴审查（`5dcc45ee`、`8cc5d1e9`）全部 P1/关键 P2 及 Cordis 惰性 getter 回归修复，`pnpm check:full`（`1394/1394`、`verify ok`、`gate-negative 114/114`、`test-teeth 25/25`、9 运行时探针、`build-dist` 197、`dist-smoke`）与 `pnpm e2e:charters`（16）全部 exit 0；持久 Note 已落盘并完成双归档。
**未决问题：** 无（已知边界与未验证项已诚实列明）。
**下一步：** 已归档，待用户实机体验验收。

## 已知与未决

- **已核实（DSH `0.3.0-rc.4` 源码）**：
  - `dsh-client-ui-sidebar` 支持动态增删 `sidebar.panellist` / `sidebar.panellist.trailing` 且 `harness.patch.yml` 已禁 `entry-customization`（零 Pin/More 噪点）。
  - `dsh-client-ui-settings-general` 订阅 `slots.subscribe('settings.section')` 动态增删设置页签。
  - `dsh-web-app/cordis.patch.yml` 的 `ui-permission` 可在 `tools/harness/harness.patch.yml` 单独禁用（`dsh --dump-config` 已验证退出 0 且后端 `permission.defaultPreset: read-only` 保持锁死）。
  - `dsh-client-ui-commands` `ctx.commandUi.register` 直接合并进原生 `+` 菜单；`PopupSelectController.settle()` 在 `onSelect` 返回后才消费触发 token，因此插草稿型 `popupSelect` 须异步延迟一拍避开 `draftRev` 冲突。
- **未决**：无。

## 方案与取舍

1. **左栏 `管家设置` + 中间 3 Tab 全幅页**：
   - `registerDynamicConfigHubPanel` 在 `createStandaloneSlotController` 内同步挂载/卸载 `main`（`deals-config-hub`）、`sidebar.panellist`（`order: 10`, label `管家设置` / `Butler Settings`）与 `sidebar.panellist.trailing`（仅异常/过期/滞后态显示圆点）。
   - `ConfigHubView` 收口为 3 Tab（`资料来源与清单 | 生意规矩 | 高级接入`），兼容历史 `'lineage'` 归一化到 `'sources'`；Tab 1 同屏渲染 `ConnectorIntakeView` 与 `LineageCardView`（原始文件名与路径收纳至折叠 `<details data-testid="lineage-raw-paths">`）；页头承载只读承诺徽标与 `deals-ledger-quick-refresh` 刷新按钮，仅 `deepLinkOrigin !== null` 时显示轻量上下文返回条。
2. **旧入口彻底退场（零双门）**：
   - 移除 `sidebar.footer.action`（`deals-ledger-dock`），`clearAllTimers` 迁至 `registerCompanionTabs`。
   - `registerSettingsSection` 改用 `createSharedOnlySlotController`——独立壳下系统「设置」弹窗干净回归 4 项，`shared` 模式保留轻量只读摘要。
3. **输入框红框彻底重做 + 多源方案 A**：
   - `tools/harness/harness.patch.yml` 禁 `ui-permission`，保留 `conversation.input.permission`（`priority: -1`）独立壳返回 `null` 双保险。
   - 删除 `conversation.input.left`（`deals-quick-menu`）及重复 `/` 触发器 `deals-commands`；通过 `commandUi.register` 注册 `deals-weekly`、`deals-sandbox`、`deals-anchor`（异步插入避开 `settle` 竞态）与条件可见 `deals-sources`（单源默认隐藏，多源可切换/恢复）。
   - `DealsComposerDock` 在独立壳消费 `inputMenuSourcesSection.items`（`checked === false`），全选返回 `null`，有排除项时渲染可恢复提示条 `deals-excluded-source-chip`。
   - `.dbt-companion-btn` 改为无框幽灵按钮。
- **零改** `presets/deals.patch.yml` 与 bundle `cordis.patch.yml`。

## 逃逸面清单

| 维度 | 风险 / 边界 | 守卫 / 证据 |
|---|---|---|
| 合同 | DSH `0.3.0-rc.4` `sidebar.panellist`/`settings.section`/`ui-permission`/`commandUi.register` 与 11 条 Client AST 规则（`no-undefined-dbt-class`、`no-unscoped-standalone-brand`、`no-unlabeled-icon-button`、`no-unknown-icon-name`） | `dsh-contract-smoke.ts` + `client-contracts` + `pnpm check:full` |
| 状态 | `deals-config-hub` 挂载态、`deepLinkOrigin` 深链/直点分流、`ConfigHubView` 刷新成功/失败与卸载、`deals-anchor` 定时器清理、`clearAllTimers` 迁移与 `registerSettingsSection` 订阅卸载 | 单测卸载验证 + `companion-and-command-ui.client.test.ts` + `config-hub.client.test.ts` |
| 边界 | 冷启动空目录、无远端连接、`openConfigHub('lineage')` 旧入参、单源默认态、禁用（`expired`/`offline`）源不误入排除条、390px 窄屏零溢出 | `executive-cockpit-seams.client.test.ts` + `page-smoke.ts` + `v2-page-e2e.ts` |
| 多出口 | 独立壳 `管家设置` 3 Tab 与 `shared` 只读摘要隔离、中英双语（`<summary>` 与正文零 `BOSS_BANNED_JARGON` 与 EN 零 CJK）、无框 `伴读台` 与原生 `+` 菜单几何/对比度 | `config-hub.client.test.ts` + `connector-intake-and-config-bay.client.test.ts` + `interaction-invariants.ts` + `v2-page-e2e.ts` |
| 信任边界 | 禁用 `ui-permission` 不得降级后端 `permission.defaultPreset: 'read-only'` 与 `deals-guard`；`shared` 壳不得漏出 `管家设置`/`deals-config-hub` 或隐藏原生权限下拉 | `overlay-dump-smoke.ts` + `executive-cockpit-seams.client.test.ts` + `interaction-invariants.ts` (`shared-zero-hijack-and-standard-session`) |
| 漂移 | `MAX_TESTS_EXPLICIT_ANY` 只降不升棘轮收紧（`1580 → 1575`）、历史 `'lineage'` 参数兼容、旧入口（`deals-ledger-dock`、`deals-quick-menu`）零残留 | `verify` + `gate-negative 114/114` + `config-hub.client.test.ts` |

## 真实面

- 隔离真 DSH 安装与挂载：`pnpm probe:harness`
- 隔离真浏览器页面与交互：`pnpm probe:page`、`probes/browser/v2-page-e2e.ts`、`probes/browser/interaction-invariants.ts`、`probes/browser/ledger-quick-refresh.ts`、`probes/browser/connector-live-e2e.ts`（均包含在 `pnpm check:runtime:nobuild` / `pnpm check:full` 内）
- 真实模型多轮会话与真实企业 OAuth 连接器流：未验证（无外部模型凭据与企业试点授权）。

## 验收标准

1. `standalone` 模式下 `sidebar.panellist` 注册 2 项（`deals` 与 `deals-config-hub`，中文 `管家设置` / 英文 `Butler Settings`）；`shared` 模式仅 1 项且零污染。
2. `standalone` 模式下移除 `sidebar.footer.action`（`deals-ledger-dock`）并卸载 `settings.section`（`deals-butler`）；`shared` 模式保留 `settings.section` 只读摘要。
3. `ConfigHubView` 仅渲染 3 个 Tab（`sources` / `rules` / `advanced`），兼容旧 `'lineage'` 参数归一化至 `'sources'`；Tab 1 同屏渲染 `deals-common-intake`（零 `BOSS_BANNED_JARGON` 与 EN 零 CJK）及 `lineage-card-view`（原始路径折叠至 `lineage-raw-paths`）；页头提供 `deals-ledger-quick-refresh` 并实刷 `HomeView` 快照；常驻假弹窗 `← 返回` 已移除，仅深链跳入时显示上下文返回条与 `config-hub-return-btn`。
4. `tools/harness/harness.patch.yml` 禁用 `ui-permission` 且保持后端 `permission.defaultPreset: 'read-only'`；`standalone` 输入框零 `deals-readonly-permission-badge`、零 `deals-input-plus-btn`、零原生权限下拉；`commandUi.register` 正确注册老板人话命令并融入原生 `+` 菜单，`deals-anchor` 异步插入不丢草稿，移除重复 `/` 触发器 `deals-commands`（保留 `@` `deals-anchors`）。
5. Plan A 多源排除态：`standalone` 全选默认态 `conversation.composer.dock` 返回 `null`；有已连源被取消勾选时显示 `deals-excluded-source-chip` 且点击可恢复。
6. `companion` 按钮统一为无框幽灵风格；`pnpm check:full`、`pnpm probe:harness` 与独立 Fresh-Context `Spec ∥ Standards` 双轴审查全部通过。

## 落地记录

- **开工**：2026-12-29；预期触及 `tools/harness/harness.patch.yml`、`packages/dsh-deals-butler/src/client/`、`tests/client/`、`probes/browser/`、`probes/e2e/runner.ts` 与 Owning docs/Note；零改 `presets/deals.patch.yml`、`cordis.patch.yml` 与 `probes/e2e/charters.ts`。
- **红证据（改前实跑）**：`node --test tests/client/config-hub.client.test.ts tests/client/executive-cockpit-seams.client.test.ts` → exit 1（`pass 2 / fail 7`：`sidebar.panellist` `1 !== 2`、缺失 `lineage-card-view`、`deals-ledger-dock` 仍注册、`ui-permission` 未禁、重复 `/` 触发器仍在、`deals-config-hub` trailing 缺失）。
- **主要变更**：
  - `tools/harness/harness.patch.yml`：禁 `ui-permission`（保留后端 `permission.defaultPreset: 'read-only'` 与 `deals-guard`）。
  - `packages/dsh-deals-butler/src/client/`：`dsh-bridge.ts`（抽出 `createShellModeSlotController` 与 `createSharedOnlySlotController`）、`connector-model.ts`（`deepLinkOrigin` + 自动清空、`'lineage'→'sources'`、`ensureRemoteSynced()`、`resetTurnSources()`、`deepLinkOrigin ? panelId : previousPanelId`）、`config-hub-view.ts`（3 Tab、合并 `LineageCardView`、注入 `snapshotUrl`、`mountedRef` 与失败不误显绿勾、深链返回条）、`customization-view.ts`（折叠 `lineage-raw-paths`、本地化 EN 冒号）、`deal-brief-drawer.ts`（传 `originLabel`）、`deal-command-ui.ts`（`commandUi.register` 4 项命令、`deals-weekly` `replace`、`deals-anchor` 异步 `setTimeout` + 定时器清理、过滤 `!item.disabled`、惰性 `makeHostCtx()`）、`cockpit-dock.ts`（移除 `registerFooterLedgerDock`、`clearAllTimers` 迁移、`registerSettingsSection` 改为 shared-only、`registerDynamicConfigHubPanel` 同步管理 3 槽位且 `setConfigHubMounted(true)` 留在 `main` 回调内、trailing 圆点 `.dbt-sr-only`、`conversation.input.permission` 双保险 `null`、移除重复 `/` 触发器）、`session-fusion.ts`（方案 A `checked === false && !item.disabled` 排除条）、`index.ts`（`ctx.effect` 包裹 `registerSettingsSection`、传 `snapshotUrl` 与 `originLabel`）、`locales.ts`（`管家设置`/`Butler Settings`、3 Tab 文案、更新 `hubColdLineageDesc`/`hubGoSources`/`mobileNavConfig`）、`styles.ts`（删 V9 `.dbt-ledger-dock*`/`.dbt-ro-perm-badge`/`.dbt-input-plus-btn`、加 `@keyframes dbt-spin` 与 `prefers-reduced-motion`、无框幽灵 `伴读台`、`.dbt-panellist-trailing-status` 与 ≥`24×24px` 恢复热区）。
  - `checks/rules/test-architecture.ts`：`tests/` 显式 `any` 由 `1580` 降至 **`1575`**，同步收紧只降不升棘轮 `MAX_TESTS_EXPLICIT_ANY = 1575`。
  - `tests/client/` 与 `probes/`：同步 13+ 份客户端测试（严控 `<summary>` 参与检查并按精确 fixture 文件名掩码、`DATA_EMPTY` 保持平静无红点、禁用源与 `deals-anchor` 定时器测试、`registerSettingsSection` 卸载测试）与 6 份浏览器探针（原生 `+` 菜单 `mousedown` + 等待 `[role="option"]`、`interaction-invariants.ts` 改点 `[data-deals-new-session-guard="standalone"] button`、`v2-page-e2e.ts` 更新 `管家设置` 底部导航与 EN 命令正则、`runner.ts` `US-V8-06` 深链返回条与 `US-V8-11` 收窄掩码）。
- **逐条验收**：
  | # | 验收标准 | 结果 | 证据 |
  |---|---|---|---|
  | 1 | `standalone` `sidebar.panellist` 2 项（`管家设置`/`Butler Settings`），`shared` 仅 1 项 | pass | `config-hub.client.test.ts`、`navigation-desk-and-rightbar.client.test.ts`、`v2-page-e2e.ts`、`interaction-invariants.ts` (`shared-zero-hijack-and-standard-session`) |
  | 2 | `standalone` 退场 `deals-ledger-dock` 与 `settings.section`；`shared` 保留只读摘要 | pass | `config-hub.client.test.ts`（含卸载不重注册断言）、`v2-page-e2e.ts` 10.1b Settings modal 无 `deals-settings-section` |
  | 3 | 3 Tab、`lineage→sources`、Tab 1 合并并折叠 `lineage-raw-paths`、页头刷新实刷、仅深链显示返回条 | pass | `config-hub.client.test.ts`、`connector-intake-and-config-bay.client.test.ts`、`ledger-quick-refresh.ts`、`page-smoke.ts`、`v2-page-e2e.ts` |
  | 4 | `ui-permission` 禁用且后端 `read-only` 保持、无死胶囊/重复快捷按钮、`commandUi.register` + `deals-anchor` 异步与清理、去 `/` 留 `@` | pass | `dsh --dump-config`、`overlay-dump-smoke.ts`、`companion-and-command-ui.client.test.ts`、`executive-cockpit-seams.client.test.ts`、`v2-page-e2e.ts`、`interaction-invariants.ts` |
  | 5 | 方案 A：`standalone` 全选默认返回 `null`，排除时显可恢复芯片且禁用源不误入 | pass | `executive-cockpit-seams.client.test.ts`（含 `src-toggle-` 前缀与 `expired`/`offline` 禁用源断言）、`companion-and-command-ui.client.test.ts` |
  | 6 | 无框幽灵 `伴读台`、`pnpm check:full`、`pnpm probe:harness` 与双轴审查通过 | pass | `interaction-invariants.ts`（`companionBorderTransparent`）、`pnpm check:full` exit 0、`e2e:charters` exit 0、双轴审查 `5dcc45ee`/`8cc5d1e9` 修清 |
- **最终门禁实测（`sourceDigest: ddd919ff63d6527b8d3fb011a5412f867409529653757e7c2b07bceb444d2fe7`，`loadavg 4.58 → 9.12`，总耗时 `182s`）**：
  - `pnpm check:full` exit 0（`tsc`、`build` `lib/client/index.js` `1767343B`、`tests 1394/1394` `24.85s`、`verify ok`、`gate-negative 114/114` `24.1s`、`test-teeth 25/25` `5.70s`、`dsh-contract-smoke`、`harness-smoke`、`page-smoke`、`page-states`、`v2-page-e2e`、`overlay-dump-smoke`、`schedule-smoke`、`ledger-quick-refresh`、`interaction-invariants` `22/22` `20.3s`、`build-dist` `197` 文件、`dist-smoke` 全绿）
  - `pnpm e2e:charters` exit 0（`16 charters passed Gate 01 + runner step coverage`）
  - `node probes/browser/connector-live-e2e.ts` exit 1（前置 `remoteCache.conflicts` 审计在进入 UI 导航前失败，属既有夹具/日期偏移，诚实列为未验证）
审查：通过 — 独立 Fresh-Context Spec（`5dcc45ee`）∥ Standards（`8cc5d1e9`）双轴审查完成，2+6 项实证 P1 与关键 P2 及 `v2-page-e2e` 捕获的 Cordis 惰性 getter 回归全部修清并通过最终全量门禁复验。
- **未验证边界**：`connector-live-e2e.ts` 2 行 `管家设置` 导航点击（被前置 `remoteCache.conflicts` 夹具失败阻断）；真实远端 LLM 多轮会话；真实企业 OAuth 连接器流；人类视觉/可用性验收。

````json issue-evidence
{
  "changes": [
    "tools/harness/harness.patch.yml",
    "packages/dsh-deals-butler/src/client/dsh-bridge.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/deal-command-ui.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "checks/rules/test-architecture.ts",
    "tests/client/",
    "probes/browser/",
    "probes/e2e/runner.ts",
    "docs/verification/current-verification.json",
    "docs/verification/VERIFICATION.md",
    "docs/product/ROADMAP.md",
    "packages/dsh-deals-butler/src/client/AGENTS.md",
    "notes/implemented/architecture/2026-12-29-v10-navigation-and-composer-ux.md"
  ],
  "criteria": [
    { "criterion": "standalone panellist 2 items (管家设置/Butler Settings), shared 1 item", "result": "pass", "evidence": "config-hub.client.test.ts + v2-page-e2e.ts + interaction-invariants.ts" },
    { "criterion": "retire deals-ledger-dock and standalone settings.section; keep shared read-only summary", "result": "pass", "evidence": "config-hub.client.test.ts (incl. dispose) + v2-page-e2e.ts 10.1b" },
    { "criterion": "3 tabs, lineage->sources, merged Tab 1 with collapsed raw paths, header refresh, deep-link-only return strip", "result": "pass", "evidence": "config-hub.client.test.ts + connector-intake-and-config-bay.client.test.ts + ledger-quick-refresh.ts + page-smoke.ts + v2-page-e2e.ts" },
    { "criterion": "ui-permission disabled with backend read-only intact, commandUi.register + deferred deals-anchor with cleanup, remove / keep @", "result": "pass", "evidence": "overlay-dump-smoke.ts + companion-and-command-ui.client.test.ts + executive-cockpit-seams.client.test.ts + v2-page-e2e.ts + interaction-invariants.ts" },
    { "criterion": "Plan A composer dock null when all checked, excluded chip only for enabled unchecked items", "result": "pass", "evidence": "executive-cockpit-seams.client.test.ts + companion-and-command-ui.client.test.ts" },
    { "criterion": "borderless ghost companion button, pnpm check:full, pnpm probe:harness, dual-axis review", "result": "pass", "evidence": "pnpm check:full exit 0 (1394/1394, gate-negative 114/114, test-teeth 25/25, 9 runtime probes, dist-smoke) + e2e:charters exit 0 + Spec(5dcc45ee)/Standards(8cc5d1e9) findings fixed" }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm e2e:charters", "exit": 0 }
  ],
  "unverified": [
    "probes/browser/connector-live-e2e.ts blocked by pre-existing remoteCache.conflicts fixture audit before UI navigation",
    "real remote LLM multi-turn sessions",
    "real enterprise OAuth connector streams",
    "human visual and usability acceptance"
  ]
}
````

## 反例走查

- **执行者**：独立 Fresh-Context `Spec Reviewer`（`5dcc45ee`）与 `Standards Reviewer`（`8cc5d1e9`），加真实浏览器探针 `v2-page-e2e.ts` / `interaction-invariants.ts` / `ledger-quick-refresh.ts`。
- **命令**：只读源码与 `git diff HEAD` 审查 + `pnpm check:full` + `pnpm e2e:charters`。
- **结果**：首轮双轴审查检出 2+6 项 P1 及 5 项 P2（全部当场修清）；复跑 `v2-page-e2e.ts` 进一步抓到 `deal-command-ui.ts` 提前读取 Cordis getter、`[data-trigger-menu] [role="option"]` 异步渲染竞态与 390px 底部导航旧标签；修清后最终 `pnpm check:full` 与 `pnpm e2e:charters` 全绿。
- **发现**：① `expired`/`offline` 禁用源因漏判 `!item.disabled` 误显排除芯片且点 `×` 反转 `sourceToggleOverrides`（已修）；② `index.ts:1923` 丢弃 `registerSettingsSection` disposer 导致卸载后订阅泄漏（已修）；③ `ConfigHubView` 刷新失败仍误显绿勾、缺卸载守卫并硬编码 URL（已修）；④ 缺 `@keyframes dbt-spin` 与 `.dbt-panellist-trailing-status`（已修）；⑤ `deals-anchor` `setTimeout` 未清理（已修）；⑥ `setConfigHubMounted(true)` 越过 `main` 注入回调（已修）；⑦ 测试/探针剥离 `<summary>` 与过宽中文掩码、EN 命令正则错误（已修）；⑧ `deal-command-ui.ts` `attach()` 提前触发 Cordis service getter 中断命令注册（已改为惰性 `makeHostCtx()`）；⑨ `interaction-invariants.ts` 误点共享 `aria-label="新建会话"` 的品牌 Logo（已改点 `[data-deals-new-session-guard="standalone"] button`）。
- **未覆盖**：`connector-live-e2e.ts` UI 步（前置 `remoteCache.conflicts` 夹具失败）、真实远端 LLM 会话、真实企业 OAuth 连接器流、人工视觉/可用性验收；`styles.ts`/`locales.ts` 少量未引用 V9 旧规则/键名留待后续按需清理。

## 关闭条件

- 6 条验收标准全部有真实证据（无 fail/blocked）
- `pnpm check:full`、`pnpm probe:harness`、`pnpm e2e:charters` 退出 0
- Fresh-Context `Spec ∥ Standards` 双轴审查通过且实证 P0/P1 清零
- 持久架构 Note 已落盘、受影响研究题与 issue 同步归档、隔离插件已重启并经 `page-smoke.ts` 验证
