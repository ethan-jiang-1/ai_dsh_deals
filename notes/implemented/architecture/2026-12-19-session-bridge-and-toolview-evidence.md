# Agent Note: 首页→会话桥接、`output.presentationMeta` 与右栏证据联动

Status: implemented

## Problem

老板在首屏看完简报或调完报价沙盒后，需要带着当前上下文直接进入「生意管家」会话追问；在会话里调用 `deals_overview`、`deals_health`、`deals_quote` 后，希望看到结构化摘要卡片并一键打开右栏原文证据，同时避免把重负荷工具 JSON 塞进上下文或让刷新后的空白右栏标签误导用户。

## Decision

1. **`evidenceIdOf` 单一事实源**：把 `EVIDENCE_ID_PATTERN`、`evidenceIdOf`、`decorateEvidenceIds` 下沉到 [ledger/io.ts](../../../packages/dsh-deals-butler/src/engine/ledger/io.ts)（Wave 4 由原 `evidence.ts` 收敛），由 `home.ts` 与 `src/tools/presentation-meta.ts` 共用，确保会话工具卡片的证据 ID 与 `/deals-butler/evidence` 完全一致。
2. **有界 `output.presentationMeta`**：只在 `deals_overview`、`deals_health`、`deals_quote` 上挂 `output.presentationMeta(args, value)`，输出 `schemaVersion: 1`、`asOf`、`quarter`、`dataDir`、`evidenceRouteCompatible`、`rows <= 8`、`evidenceChips <= 12`、`excerpt <= 160` 字符。`output.render` 保持不变，防止未经修剪的 `ToolResultNode.meta` 膨胀会话日志。
3. **非默认目录显式降级**：工具调用了与当前 Host 默认数据目录不一致的 `dataDir` 时，`evidenceRouteCompatible` 置为 `false`，`tool.call.toolview` 将证据标签渲染为不可点击文本，杜绝跳到错误目录或假 404。
4. **DSH `0.3.0-rc.4` 原生联动**：
   - `tool.call.toolview` 从 `block.meta` / `block.isError` 读取，遇到缺失、错误或未知 `schemaVersion` 回退纯文本。
   - 证据标签通过 `ctx.sidebarRight.openContent('deals-evidence', params, { key: evidenceId })` 打开右栏瞬态标签（不用 `openTab`，避免刷新后空参数白屏）；`sidebarRightTabs` 通过响应式 `ctx.inject(['sidebarRightTabs'], ...)` 注册并补齐 `sidebar.right.pane.tab.title`；`sidebar.right.pane.tab` 仍对 `navigation.params === undefined` 与 404/`EVIDENCE_NOT_FOUND` 做友好降级。
   - `/deals-butler/snapshot` 经单源 [data-dir.ts](../../../packages/dsh-deals-butler/src/engine/data-dir.ts) 返回 `workspaceBinding: { dataDir, sharedViaEnv, expectedWorkspaceDir, autoCreateAllowed }`（仅 `basename === '生意管家'` 时取父目录，否则保持为 `dataDir` 自身；对 `/`、`$HOME`、`/tmp`/`/var/tmp`/`tmpdir()` 及指向它们的符号链接置 `autoCreateAllowed: false`）；`launchDealsSession` 先核对工作区并阻断高危根路径（`WORKSPACE_UNSAFE_ROOT`）与非共享目录不匹配（`WORKSPACE_MISMATCH`），共享目录缺失且允许自动创建时调用 `workspaces.create({ path })`，然后调用 `uiWorkspace.startSession(workspaceId, { agentPreset: 'deals', prompt, whenDraftExists })`，并提供 `keep`/`append`/`replace` 草稿冲突策略。
   - `周报节奏` 视图只预填 `/deals-weekly` 会话草稿，绝不自动调用 `schedule_create`。

## Alternatives considered

**在 `tool.call.toolview` 中解析 `output.render` 文本。** 脆弱且耦合中文文案，改一句提示就损坏 UI；拒绝。

**用 `sidebarRight.openTab` 打开证据标签。** DSH 会把 `openTab` 布局持久化到 `localStorage` 却丢弃 `navigation.params`，浏览器 F5 后必现空白标签；拒绝。

**在首页直接调 Host 接口创建 `schedule`。** 违反只读与授权边界；定时任务必须在用户明确的会话确认后创建；拒绝。

## Consequences

- `packages/dsh-deals-butler/package.json` 的 `dsh.client.inject` 声明 `ui-workspace`、`ui-tool`、`ui-sidebar-right` 元数据（移除未用的 `ui-theme`，纯用 `--dsw-alias-*` 跟随宿主主题）；运行时仍以 `inject: ['slots', 'locale', 'layout']` 启动并通过 `ctx.inject` / `ctx.get?.(...)` 优雅访问可选宿主服务。
- 实机 `v2-page-e2e.ts` 已在隔离 DSH `0.3.0-rc.4` 中验证点击沙盒「带入会话核查」后会拉起真实 `deals` 会话并把 `BJ-2026-1201` 写入 `[data-composer-input]`。
- `tool.call.toolview` 在真实多轮 LLM 会话中的渲染与 `sidebarRight.openContent` 实机交互尚未用真实 API Key 验证，单列为 `unverified`。
