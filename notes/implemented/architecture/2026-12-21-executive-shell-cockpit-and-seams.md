# Agent Note: 独立壳去噪、四区协同指挥舱与连接器 5 条预留接缝

Status: implemented

## Problem

独立生意管家壳（`pnpm start`）虽然已在会话融合阶段默认挂载 `deals` 预设并恢复侧栏搜索，但仍带有开发态外壳噪音：右侧栏「开始」页露出 `>_ 新建终端`、输入框左下显示 `工作区内修改 ⌄`（与只读脚注矛盾）、左上仅是冰冷的新会话按钮、左下底栏只剩含义模糊的 `... 更多`、空白会话 Hero 信息过密且右栏缺乏本单台账与报价试算伴读台。同时，后续连接器接入与双视角配置舱（Issue 02）需要稳定扩展点，若不提前划定接缝就会被迫推倒重画外壳。

## Decision

1. **独立壳除终端与默认只读锁仅写在 `tools/harness/harness.patch.yml`**：
   - 在 [tools/harness/harness.patch.yml](../../../tools/harness/harness.patch.yml) 中禁用 `ui-sidebar-terminal` 与 `terminal-controller`，并完整重申 `permission.config.presets` 将 `defaultPreset` 锁为 `read-only`（经真实 `dsh --profile web --patch --dump-config` 与安装版 Config schema 校验）。
   - **零修改** `packages/dsh-deals-butler/presets/deals.patch.yml` 与 bundle [cordis.patch.yml](../../../packages/dsh-deals-butler/cordis.patch.yml)；客户端 `conversation.input.permission` 仅在 `shellMode === 'standalone'` 时动态注册不可切换的只读保护徽标，共享模式即时卸载并 100% 透传原生下拉。
2. **保留 `... 更多` 账号菜单并在其上方落 Seam #1 信任护照**：
   - 保留 `ui-settings-account` 的 `... 更多` 以保护 DeepSeek OAuth 云登录入口；在其正上方注册 `sidebar.footer.action`（`deals-ledger-dock`），底层消费 `LedgerSourceSummary[]` 数组（Issue 01 仅 1 项本地源，Issue 02 原位追加多源与重连按钮）。
3. **固化 Seam #1–#5 五条零耦合接缝（`src/client/cockpit-seams.ts` + `cockpit-dock.ts`）**：
   - **Seam #1**（`sidebar.footer.action`）：`LedgerSourceSummary[]` 多源护照 + `onOpenCommonIntake` / `onOpenConfigBay` 钩子。
   - **Seam #2**（`conversation.input.left` / `conversation.input.dock`）：分段 `+` 菜单预留 `inputMenuSourcesSection`；空白 Hero 预留 `heroInlinePrompt` 与卡片 `heroCardMetaByAnchor`。
   - **Seam #3**（`sidebar.session.action`）：独立壳分体速启胶囊 `⊕ 新议题 ｜ ⚡`（4 组经营速启 + Draft Tray 便签点亮蓝微点）。
   - **Seam #4**（`sidebar.right.pane.tab` + `deals-evidence`）：右栏 `deals-dossier`（预留 `dossierReconnectByAnchor`）与 `deals-sandbox`（`keepMounted: true` 保试算输入、严检 `normalizeQuoteCalcInput`、无解禁用胶囊、亏损成本条按总成本归一化）；`deals-evidence` 支持可选 `remoteProvenance` 与单 Tab 隐藏切换栏。
   - **Seam #5**（`settings.section`, `id: 'deals-butler'`, `order: -5`）：原生 Settings 一级页承接规则预览与 `settingsDataSourcesEntry`（无外部入口时显示中性「仅本机目录」）。
4. **接入 DSH `0.3.0-rc.4` 原生可选服务与严格契约守卫**：
   - 通过 `ctx.inject` 可选注册 `resources`（`dsh-resource://deals-ledger/current`）、`inputTriggers`（`/` 与 `@`，返回合法 `PickOutcome` `'handled' | { text } | undefined`）、`shortcuts`（`Primary+Alt+1/3/0`，避开 `page.close`/`page.refresh` 冲突）与 `contextMenus`（会话右键直达台账/试算）。
   - 依据真实 DSH `0.3.0-rc.4` API：`DealsSandboxTab` 通过 `sessions.scope(sessionId)` 调 `conversation.input.for(actx).setDraft`；所有 `sidebarRight.openTab`/`toggleExpanded` 均守卫 `mounted.getSnapshot() !== undefined`；`.dbt-input-popover` 在 `will-change: transform` 容器内改用 `position: absolute`（不引入被门禁禁止的 `react-dom`）；`buildSessionFileAddress` 对齐 `dsh-util-workspace-path` 的 `sessionFileAddress` / `parseFileAddress` 往返并阻断路径穿越与编码逃逸，`openEvidence` 严用 `dataDir` 而非父目录。
   - `openSettingsSection` 依据 `NormalizedBinding.modifiers`、非 settings dialog 卸载延迟与限定 `AccountMenu` 选择器打开原生设置并切至「生意管家」页签。
5. **诚实保留上游缺口 #1 / #2，绝不做脆弱 DOM hack**：
   - 缺口 #1（`sidebar.right.tab.guide` 未传 `{ sessionId }`）：仅在 `shellMode === 'standalone'` 时匹配整页伴读导览。
   - 缺口 #2（`EmptyHero` 标题无定制 slot）：保留原生标题，不篡改 DOM。

## Alternatives considered

**在 bundle `cordis.patch.yml` 里禁终端或锁 `defaultPreset: read-only`。** 会污染并打残用户已有的共享 DSH profile（开发者编程会话失去终端与写权限）；拒绝，严格限定在 `tools/harness/harness.patch.yml`。

**禁用 `ui-settings-account` 用自定义菜单替代 `... 更多`。** 会丢失 DeepSeek OAuth 云登录入口且与宿主账号体系分裂；拒绝，保留 `... 更多` 并在其上方落 `sidebar.footer.action`。

**引入 `react-dom` `createPortal` 渲染输入框 `+` 菜单。** 违反运行时零外部模块边界（`checks/verify.ts` 拒绝 `react-dom`）；改用容器相对 `position: absolute; bottom: calc(100% + 8px); left: 0`。

**用 DOM / `MutationObserver` hack 篡改 `EmptyHero` 标题或跨模式隐藏终端。** 随 DSH 升级易碎裂且越界；拒绝，仅走官方 slot 与 `shellMode` 隔离。

## Consequences

- `packages/dsh-deals-butler/package.json` 的 `dsh.client.inject` 新增 5 个官方包（`dsh-client-resources`、`dsh-client-ui-input-trigger`、`dsh-client-shortcuts`、`dsh-client-ui-context-menu`、`dsh-client-ui-settings-general`），客户端共注册 30 个官方 slot（卸载后全部归零且无监听器残留）。
- `cockpit-seams.ts` 为纯零依赖共享契约模块（`compactWanLabel`、`buildLedgerSources`、`buildHeroDecisionCards`、`buildQuickLaunchGroups`、`normalizeQuoteCalcInput`、`computeSandboxPresets`、`computeCostBreakdownBars`、`buildSessionFileAddress`），全部 UI 文案经 `t(...)` 双语化且英文模式无中文 UI 泄漏。
- Issue 02 可直接通过 `fusionStore.setSeamExtensions(...)` 纯增量挂载多源接入、单位轻问、会话级开关、远端来源头与配置舱入口，无需推倒重写 Issue 01 界面。
- 未验证边界：真实 DeepSeek OAuth 云端登录全流程、真实远端 LLM 多轮会话表现、跨 macOS/Windows 桌面端原生文件夹弹框及真人老板最终视觉与品味走查。
