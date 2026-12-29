# Agent Note: 原生会话融合、零依赖 `dealsMatter` 投影与 Route C 一期侧栏代谢

Status: implemented

## Problem

生意管家 V0.1 此前在独立启动壳里通过 `SHELL_CSS` 隐藏了原生 Workspaces 头部与搜索框，导致全文检索与归档筛选不可用；新会话入口与老板首页割裂，粘贴客户报价/会议纪要前缺少本地即时锚定与 BigInt 预演；跨轮次同一对象重复开会话缺少防重复路由，旧会话在底表变更后没有非破坏性漂移提示，且没有在官方 slot 边界内呈现侧栏事项徽标与 2 秒悬停摘要。

## Decision

1. **独立壳与共享 profile 严格隔离（`shellMode`）**：
   - 独立启动层 [tools/harness/harness.patch.yml](../../../tools/harness/harness.patch.yml) 设置 `agent-preset-registry.config.default = 'deals'`、禁用 `preset-standard`/`chat`/`ptc`/`minimal`/`cordis`、配置 `session-query-sqlite: { path: ':memory:', openAt: 'first-search' }`（整块覆盖避免丢失 `path`）、并给 Host 传入 `standaloneShell: true`。
   - **不修改** `packages/dsh-deals-butler/presets/deals.patch.yml`；Host `resolveShellMode(config)` 显式返回 `shellMode: 'standalone' | 'shared'`，`sidebar.session.action` HOC 与 `conversation.hero.brand.mark` 仅在 `standalone` 模式接管，共享 profile 完全透传。
   - 移除 `SHELL_CSS` 对 `[data-sidebar-workspace-header]` 与 `[data-row-key^="workspace:"]` 的隐藏规则，恢复原生全文搜索、`ViewOptionsMenu` 归档筛选与窄轨展开搜索。
2. **原生 Blank Hero 意图启动器与 Paste-to-Anchor 即时预演**：
   - 复用官方 `conversation.input.placeholder`（`chain` slot，显式 `select()` 严格限定 `agentPreset === 'deals'`）、`conversation.input.dock`、`conversation.composer.dock`，不造第二套输入框或伪装 Hero。
   - DSH `0.3.0-rc.4` 仅在 `variant === 'composer'` 的活跃会话渲染 `conversation.composer.dock`；因此空白 Hero 态由 `DealsInputDock` 内联渲染同一份只读账本脚注（`data-testid="deals-composer-dock"`），活跃态由 `conversation.composer.dock` 渲染，无重复。
   - [session-matter-core.ts](../../../packages/dsh-deals-butler/src/engine/session-matter-core.ts) 为零外部依赖、零 Node API 纯模块，复用 `quote-core.ts` BigInt 算账实现 `parseWanToCents`、`buildAnchorOptions`、`detectPasteAnchors`、`previewPastedQuote`；草稿便签暂存（`Draft Tray`）与对象优先提示词（`/deals-weekly` 保持前置）取代了工程师向的 `draftMode` 下拉框。
3. **零依赖 `dealsMatter` 投影、`ledgerSignature` 与非破坏性漂移提示**：
   - [ledger/workspace.ts](../../../packages/dsh-deals-butler/src/engine/ledger/workspace.ts)（Wave 4 由原 `ledger-signature.ts` 收敛；重复入口 `ledger/index.ts` 已于 2026-12-29 Wave 1A 移除）导出 `computeLedgerSignature()`，对 `asOf`、`quarter` 与关键表/规则文件算 16 位 SHA-256 指纹，同源写入 `/deals-butler/snapshot` 与 `deals_overview`/`deals_health`/`deals_quote` 的 `output.presentationMeta`（连同可选 `anchorType`/`anchorId`/`anchorLabel`/`verdict`；`output.render` 保持不变）。
   - Host 通过 `ctx.inject(['sessionProjections'], ...)` 注册 `dealsMatter` 投影（`wire: { summary: true }`），使用零依赖 `{ parse }` schema；实机 `probes/dsh/harness-smoke.ts` 已在 DSH `0.3.0-rc.4` 上验证在线注册与快照读取无错（无需引入 `zod`）。
   - 按 DSH 真实 `ToolResultMessage` 契约用 `toolCallId` / `source.callId`（及 `turn/end` `aborted`/`error`/`interrupted` 与 `user/message`）清除 `ask_user_question` 产生的 `pendingAsk`；保持 `Object.is` 引用稳定。
   - 旧会话发现 `lastLedgerSignature !== live.ledgerSignature` 或 `lastAsOf < live.asOf`（且 `evidenceRouteCompatible !== false`）时，仅在输入区上方展示非破坏性 Drift Banner 与可选 `compareRows <= 4` 的 `.dbt-delta-strip`，绝不篡改历史消息。
4. **双向链接、Smart Router 与 Route C 一期侧栏代谢**：
   - `conversation.session.header.actions`（回首页锚点胶囊，`evidenceRouteCompatible === false` 时隐藏）、`conversation.session.panel.section`（`本单账本` 与同对象关联会话）经 `focusAnchorId` 跳回首页并展开/高亮对应卡片。
   - 首页增加 `HomeActivityBar`、`HomeQuickAskBar`、`MatterReverseBadges` 与 `SmartRouterModal`：检测到同对象已有未归档 `deals` 会话时默认推荐续聊，避免重复新建且自动保护未发草稿进 Draft Tray。
   - 侧栏一期仅使用 4 个官方非交互 slot：`sidebar.panellist.trailing`（与 `HomeActivityBar` 共享 `summarizeSessionActivity` + `archivedSessionIds`，零交互控件，窄轨降为圆点）、`sidebar.session.row.leading`（事项字标，非 `deals` 返回 `null`）、`sidebar.session.row.trailing`（`底表变` 徽标）、`sidebar.session.row.hover`（2 秒业务摘要；底表已结案时仅提示手动归档，绝不自动归档）。
5. **上游缺口留档**：`EmptyHero` 标题文案与 `SidebarRoot` 品牌按钮在 DSH `0.3.0-rc.4` 中没有公开定制 slot，本仓不做脆弱 DOM hack，留作上游能力需求记录。

## Alternatives considered

**修改 `presets/deals.patch.yml` 隐藏内置 preset 或写入共享 `~/.dsh`。** 违反操作权限矩阵与隔离边界；拒绝，改为仅放在 `tools/harness/harness.patch.yml` 并以 `shellMode` 门控。

**引入 `zod` 满足 `sessionProjections` 类型定义。** 违反运行时零外部 npm 依赖硬约束；实读 DSH 源码与实机 `harness-smoke.ts` 均证实运行期仅调用 `.parse()`，零依赖 `{ parse }` schema 可正常工作。

**用 CSS/DOM hack 重写侧栏实现二期「事项文件夹」或自动归档已结案会话。** 耦合 DSH 内部 DOM、易随升级碎裂且越权代老板归档；拒绝，采用 Route C 一期官方 slot 与只提示不自动归档。

## Consequences

- `packages/dsh-deals-butler/package.json` 的 `dsh.client.inject` 新增 `@deepseek-ai/dsh-client-ui-conversation` 与 `@deepseek-ai/dsh-client-ui-session-panel`；客户端共注册 20 个官方 slot（卸载后全部归零且可重入）。
- `probes/dsh/harness-smoke.ts` 新增在线 `dealsMatter` 投影断言；`probes/browser/v2-page-e2e.ts` 新增原生侧栏头部可见性、首页快捷追问、空白 `deals` 会话 Intent Launcher + Paste-to-Anchor BigInt 预演 + 内联只读脚注 + 回跳首页与空目录冷启动启动器零泄漏断言。
- 未验证边界：真实远端 LLM 多轮回合下的 `dealsMatter` 状态流转与 `compareRows` 实机展示、人类老板视觉/可用性走查与真实业务数据/凭证。
