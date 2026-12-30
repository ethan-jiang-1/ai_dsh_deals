# Agent Note: 连接器 B2-0 — OAuth 2.1 契约、*:cli 作用域遮蔽、原生账号槽与统一模拟套件

Status: implemented

## Problem

[连接器 MVP+ Note](2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md) 打通了 `auth: 'none' | bearer-ref` 的 MCP Streamable-HTTP 混合账本，但面对真实企业 DSH 连接器仍存在 4 个缺口：缺少 OAuth 2.1 三步授权状态机与撤销语义；共享 profile 下的官方 `cli-account` 会通过 `systemPrompt.refreshContext()` 重新注入 `required: true` 的 `*:cli` Shell 命令提示，击穿仅在 `system-prompt/assemble` 中清理的做法；客户端未透传 `renderFactorySlot` 导致原生 `connector.account` 五态组件无法渲染；且 `tools/mock-mcp/` 尚无零外部账号的 Hosted OAuth 2.1 与 Track 2 CLI 只读桥模拟场景，也缺少共享 profile 共存探针。

## Decision

1. **Engine OAuth 契约与内部拆叶（`src/engine/connectors/lib/server-validation.ts`）：**
   - 保持 `src/engine/connectors` 唯一出口 `<= 57`、`lib/*.ts` `<= 800` 行：将 `validateManagedMcpServerRecord` 拆出到内部叶模块并从 `store.ts` re-export。
   - `ManagedMcpServerRecord` 增加可选 `authMode?: 'none' | 'bearer-ref' | 'oauth'` 与 inline `oauth`，兼容旧 `servers.json` 自动推断；以 `sha256Hex` 生成单射 `mcp-client/deals-<slug>-<sha256_8>` 满足 DSH `parseCredentialKey`（`/^[a-z][a-z0-9-]*$/`），严拒 `oauth` 与 `credentialRef`/`headerName` 并存、明文密钥、控制字符及重复 `credentialKey`。
   - `commitConnectorWizardBundle` 支持 `{ reuseLatestHistory?: boolean }`，将 OAuth Step 1 登记与 Step 3 生效折叠为 1 个 `.history/` 快照实现一键整包撤销。
2. **Host 运行时、`adopt-readonly`、专用只读采样器与撤销双语义（`src/host/connector-{runtime,routes}.ts`）：**
   - 软注入 `ctx.mcpAccounts`（不传 `packageName`，避免 Plugins 页撞名并包裹 `try/catch`）；`serverRegistrationSignature` 纳入 `authMode`/`oauth` 防止未变更 OAuth 服务 reconcile 抖动。
   - `mcpManager.list()` 中已存在的非托管同服名走 `adopt-readonly` 不重复注册；`probeMcpEndpoint` 识别 `401 WWW-Authenticate` 并执行 RFC 9728/8414 预发现（前置 `isBlockedSsrfHost` + DNS + `redirect: 'error'` + 4 MiB）。
   - 新增 `POST /deals-butler/connector-oauth-stage`（保持策略零白名单 fail-closed）与 `POST /deals-butler/connector-inspect-live`（专用有界只读采样器，如实报告 `toolLoading: 'on-demand'` 与 `readTools: []`）；`connector-undo` 默认保留本地 OAuth Grant（`revokeOAuthGrant: false`），显式传 `true` 时先调 `mcpManager.signOut()` 再卸载。
3. **`*:cli` 作用域遮蔽（`src/tools/{tooling,connector-guard-hooks}.ts`）：**
   - 在 `deals` agent scope 动态注册 `agent.ctx.systemPrompt.context({ name, order: 220, required: true, text: '' })` 遮蔽全局 `*:cli` provider（`agent.ctx.effect` 与 `agent/disposed` 幂等清理），并保留 `sanitizeMcpSystemPromptAssembly` 对 `assembly.contexts` 的双保险清空。
4. **Client 原生账号槽透传、逻辑拆分与 4 触点 UI/UX（Option A，`src/client/connector-oauth-flow.ts`）：**
   - `dsh.client.inject` 补充 `@deepseek-ai/dsh-client-ui-connector-account`；经 `DealsConfigHubPanel`、`DealsConnectorOverlay`、`ConfigHubView` 透传 `renderFactorySlot`。
   - **首页 / `+` 菜单**：`isActiveCustomSource` 纳入 `phase === 'expired'`，OAuth 待授权/过期源保留并附 `reconnectAction: () => openOAuthForServer(serverName)`，不再静默消失。
   - **Tab 1「资料接入」（Option A，零 `BOSS_BANNED_JARGON`）**：`presentation: 'status'` 非空时不渲染重复 `dbt-intake-pill`；待授权/过期显示主按钮「去完成授权」直达 Tab 3 Step 2；隔离显示「前往处理」；外部接管源标「系统已有连接 · 只读」；保留 `state.official` 5 张卡片。
   - **Tab 3 实时连接向导与 IT 系统子页**：清空开发态预填默认值、4 字段补齐可见 `<label>`、OAuth 3 步进度条（Step 1→Step 2 互斥折叠、仅当前步高亮主按钮、`step === 'staged'` 轮询同步、`step === 'inspected'` 自动切绿色「已授权，可检视」与 `3. 一键生效并立即同步`）、`eager`+0 只读工具禁点生效、commit 成功展示 `wizard-go-home-btn`、撤销成功自动复位 `revokeOAuthGrant`；IT 子页区分 `isAdopted`（隐藏启停+删除）与 `inherited`（遵循 `BUG-446` 保留停用开关、隐藏删除），`connector.account` 移入全宽 `.dbt-it-row-account`，`toHostManagedServerInput` 在增删改时保留已有 `authMode`/`oauth`，并加 `wizardEpoch` 防止过期异步响应回写。
5. **独立双轴审查修复（6 P1 + 关键 P2）：**
   - `reconcileManagedServersNow` 跟踪 `disposedManagedThisPass` 避免变更配置被误判 `adopt-readonly`（P1-1）；`connector-undo` 先验快照与还原后再 diff 仅 `signOut` 受影响的托管非接管 OAuth 服务（P1-2）；`connector-oauth-stage` 清理孤儿 `toolCatalogHashes` 并捕获 `saveConnectorGuardPolicy` 异常（含 `EACCES`）回滚 `servers.json` 返回 HTTP 500（P1-3）；Tab 3 IT 增删改保留 `authMode`/`oauth`（P1-4）；OAuth 预发现按 `allowLoopback` 阻断跨源回环 SSRF 并 `res.body?.cancel()` 取消未读错误响应体（P1-5）；共存探针改为先注册外部 `mcpManager`+`mcpAccounts` 后写碰撞 OAuth 配置触发 `reconcileManagedServers()` 并轮询 `adopted === true`（P1-6）。
   - 同时补齐：`sync.ts` `redactErrorText`、`connector-guard-hooks.ts` 克隆 `assembly.contexts`（不原地 mutate）、`invokeReadOnlySampleTool` 硬超时 race 与超限告警、`getRuntimeSnapshot` 中 `isAdopted ? 'unknown' : 'eager'`、`parseRuntimeSnapshot` 经 `parseManagedServerView` 过滤、`mock-mcp` `oauth-provider.ts` 严格校验 `client_id`、`redirect_uri`（仅 `http:/https:`）与 `refresh_token` `client_id`/防复用。
6. **统一 `tools/mock-mcp/` 四场景与 `probes/bundles/connector-coexistence-probe/`：**
   - 将模拟套件模块化为 `lib/{mcp-core,oauth-provider,cli-bridge-runtime}.ts`、`scenarios/{cn-erp,en-saas,oauth-docs,cli-office}.ts` 与 `fixtures/mock-office-cli.ts`；`cli-office` 对外暴露标准 Loopback OAuth 2.1 线协议（零自定义 Host 认证协议），内部经 `execFile(..., { shell: false })` 与参数防选项注入调用模拟 CLI 并独立计数写陷阱。
   - 共享 profile 共存测插件放在 `probes/bundles/connector-coexistence-probe/`（遵守 `repo-layout.ts` 与 `shared-fs.ts` 编译 JS 豁免），绝不改 `presets/deals.patch.yml`。

## Alternatives considered

**仅在 `system-prompt/assemble` 中删除 `assembly.contexts` 的 `*:cli` 条目。** 安装版 `@deepseek-ai/dsh-system-prompt/src/index.ts` 的 `refreshContext()` 在 LLM 调用前直接重注 `required: true` provider 且不重跑 `system-prompt/assemble`；拒绝，改用 agent scope 动态遮蔽 provider。

**让外部 CLI 桥子进程直接回调 `ctx.connectorAccounts`。** `ctx.connectorAccounts` 为进程内 Cordis 服务，跨进程不可达且迫使 Host 增设私有认证协议；拒绝，`cli-office` 直接复用标准 Loopback OAuth 2.1 线协议。

**删除 Tab 1 的 5 张 `state.official` 卡片并立即抽象 `ConnectorProviderProfile`。** 会破坏 `v2-page-e2e.ts` 与 6 组 client 测试且在真实厂商 `N=0` 时制造空转抽象；拒绝，保留 `state.official` 并推迟抽象至 B2-1。

**新建仓库顶层或 `tools/mock-connector/` 独立目录并存放编译产物。** 违反 `repo-layout.ts` 与 `shared-fs.ts` JS 豁免范围；拒绝，统一收敛至 `tools/mock-mcp/` 与 `probes/bundles/connector-coexistence-probe/`。

## Consequences

- 零外部账号即可在隔离 DSH `0.3.0-rc.4` + headless Chromium 完整实证 5 条链路：Hybrid（`cn-erp`）、Pure-Cloud 0-CSV（`en-saas`）、Loopback OAuth 2.1（`oauth-docs` 含 PKCE S256、`refresh_token` 轮转、单快照撤销与可选吊销 Grant）、Track 2 `cli-office`（`cliWrites === 0`）与共享 profile 共存（`adopt-readonly` `adopted: true` + `refreshContext()` 后 `deals` 0 字节 / `standard` 保留原文）。
- **真浏览器截图走查（1440×900 桌面 4 张已视觉确认）：** `oauth-step2-desktop.png`（4 标签、3 步进度条、次要化 Step 1 按钮、原生授权槽框）、`oauth-step3-desktop.png`（Step 3 预览 + `3. 一键生效并立即同步` + Step 2 绿徽章 `已授权，可检视`）、`tab1-oauth-desktop.png`（单一绿点零重复 pill、零黑话）、`tab3-it-oauth-desktop.png`（`管家托管`/`浏览器 OAuth` 徽章、全宽 `.dbt-it-row-account` 与手工表单提示）全部排版整洁无重叠。390×844 CDP 窄屏截图因上游 DSH 桌面侧栏未随视口自动收起而遮挡左半部，CSS `@media (max-width: 640px)` 单列响应式规则已就位但窄屏真机全幅视觉仍记 `unverified`。
- **上游边界诚实声明：** `@deepseek-ai/dsh-mcp-client/src/oauth-credentials.ts` 的 `assertOAuthUrl()` / `oauthFetch()` 允许任意 `https://` 主机与任意 loopback 端口（无 CIDR/DNS 阻断），Host Step 1 预发现 SSRF 校验仅为前置卫生，无法封闭上游 `oauthFetch`/`refresh()` 内部 TOCTOU 或 DNS Rebinding。
- **共享 profile Step 2 可见性提示：** Step 2 授权完成后 `toolLoading: 'eager'` 会把工具挂到全局 `ctx.tools`（sibling preset 可见；`preset-deals` 因策略零白名单保持 fail-closed）。
- 生产 IdP 异构差异留待 B2-1；物理隔离 `preset-deals-concierge` 与远端 `schedule` 无人值守防注入留待 B2-2（`presets/deals.patch.yml` 本期零改动）。
