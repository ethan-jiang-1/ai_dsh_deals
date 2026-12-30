# Agent Note: 连接器 Layer B · Phase B1.5 无外部 OAuth 门槛的端到端运行态闭环

Status: implemented

## Problem

[Phase B1](../../../_backlog/_archived/settled_issues/2026-12-21-connector-layer-b-phase-b1-live-wiring.md) 与 [V6.1 全幅配置中心](../../../_backlog/_archived/settled_issues/2026-12-21-v6-1-fullwidth-workspace-config-hub.md) 落地后，实码审计暴露 4 处无需企业 OAuth 即可补齐的运行态断口：配置中心 Tab 1/Tab 4 视图按钮仍调用纯内存方法且未接入 DSH `remote.connectors.saveServer`/`removeServer`/`setServerEnabled` 与 `remote.connectorAccounts`；引擎与 Host 未只读消费 `<dataDir>/缓存/L0/` 远端缓存表（冲突面板仍拿本地 `weekOverWeek` 模拟）；`/deals-butler/evidence` 未返回带 `provenanceHeader` 与 32 KiB 截断的远端缓存原文；尚缺直连本地只读 Mock MCP Server 的真实隔离 Harness 端到端探针。

## Decision

1. **受控只读远端缓存消费与真实跨源对账（`src/engine/remote-cache.ts` + `home.ts` + `ledger-signature.ts`）：**
   - 新增零依赖 `remote-cache.ts`，严格通过 `lstat` + `realpath` + `isPathInside`（拒绝任何符号链接与目录穿越）只读消费可选 `<rootDir>/缓存/L0/商机表.csv`、`缓存/L0/来源元数据.json` 与 `缓存/L1/*.md|*.txt`；
   - 复用 `connector-mapping.ts`（`arbitrateL0Conflict`、`evaluateSourceFreshnessAndSwr`、`dryRunMappingRows`）产出纯 BigInt 整数分跨源 L0 冲突并挂入 `buildHomeSnapshot().remoteCache`，绝不静默覆盖或求平均；
   - `computeLedgerSignature()` 纳入 `缓存/L0/商机表.csv` 与 `缓存/L0/来源元数据.json`。
2. **远端缓存证据 `provenanceHeader` 与 32 KiB 非信任截断（`src/engine/evidence-view.ts` + `client/toolview.ts`）：**
   - `/deals-butler/evidence` 在解析快照中经 `evidenceIdOf` 编号的 `remote-table` / `remote-document` 证据时，返回带 `provenanceHeader`（`providerLabel`/`fetchedAt`/`sourceUri`/`readOnlyVerified`/`untrustedExternal: true`/`truncated`）的只读正文，并按 UTF-8 字节边界确定性截断至 `<= 32 KiB`；
   - 前端 `DealsEvidenceTab` 自动消费响应中的 `provenanceHeader` 并展示非信任外部证据提醒与截断提示。
3. **配置中心全量真实 DSH `0.3.0-rc.4` RPC 接线（`src/client/connector-model.ts` + `connector-intake-view.ts` + `config-bay-view.ts`）：**
   - 严格通过 `ctx.inject(['remote.connectorAccounts'], ...)` 注入 `connectorAccounts.watch(signal)` 并在首帧后中止流；
   - 实现 `enableConnectorsBundleLive()`、`saveCustomMcpLive()`、`setCustomMcpEnabledLive()`、`removeCustomMcpLive()`，严格对齐 DSH Typert `connectors/saveServer(draft, revision, undefined)` 3 参数 arity 与 `ServerDraft` 契约，本地阻断明文密钥与非回环明文 `http://`；在真 Harness 中若 `connectors` 服务未启用，诚实提示先启用 `@deepseek-ai/dsh-client-ui-connectors` 而绝不静默假存；
   - `probeCustomMcp()` 成功后把真实 `McpProbeResult.toolNames` 回填进该服务，防火墙 Tab 立即按真实工具列表运行 `evaluateGuardDecision()`；冲突 Tab 优先展示真实 `snapshot.remoteCache.conflicts`。
4. **本地只读 Mock MCP 实机端到端探针（`probes/browser/connector-live-e2e.ts` / `pnpm probe:connector`）：**
   - 零外部依赖启动本地 `http://127.0.0.1:<freePort>/mcp` Streamable-HTTP MCP 服务（2 读工具 + 3 写陷阱工具），在隔离 `DSH_HOME` 中通过真浏览器走完启用 `@deepseek-ai/dsh-client-ui-connectors` → `saveServer` → `mcpManager.probe` → 防火墙 2 允许/3 拦截 → `缓存/L0/` 冲突 → `setServerEnabled` → `removeServer` → Tab 1 21 项零黑话闭环。

## Alternatives considered

**在 Host 上自建写路由持久化自定义 MCP 配置或 `缓存/L0/`。** 违反 [V0.1 只读边界 Note](2026-12-17-read-only-until-v1.md)（Host 只提供 owner-only 只读 GET/HEAD 路由）；拒绝，所有自定义 MCP 增删启停均走 DSH 原生 `remote.connectors` RPC。

**在探针中手写 profile 的 `cordis.patch.yml` 强制启用 `dsh-client-ui-connectors`。** 违反 `AGENTS.md` 硬约束 6（不手写 profile 文件）；拒绝，改为通过真实 UI 按钮调用 DSH 原生 `remote.pluginManager.setBundleEnabled('@deepseek-ai/dsh-client-ui-connectors', true)` 启用。

## Consequences

- **2026-12-30 演进注：** 本篇中「不开 Host 写路由」的旧前提与探针手工写盘缓存已由经用户授权落地的 [连接器 MVP+ Note](2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md) 正式演进取代（新增 owner-only 同源防 CSRF 托管路由、`pnpm mcp:sim` 模拟企业 MCP、`src/engine/connectors/` 真同步与 9 出口混合账本及零作弊 `pnpm probe:connector`）；本篇的 `remote-cache.ts` 只读安全边界、`provenanceHeader` 与 DSH `remote.connectors` RPC 契约继续成立。
- 本地到 DSH RPC、`缓存/L0/`、`provenanceHeader`、只读防火墙与本地 Mock MCP 的端到端链路在真实隔离 DSH `0.3.0-rc.4` 运行时全部焊实并通过自动探针固化。
- 实机探针顺带捕获并永久固化了两项真实 DSH 运行态边界：`connectors/saveServer` Typert 3 参数 arity 硬约束，以及真 Harness 中 `connectors` 未启用时禁止静默回退假存。
- 未验证边界（保留为 Phase B2 按户独立授权门）：真实企业 OAuth 凭据（腾讯文档 Hosted MCP OAuth + 真实只读 CRM/财务 MCP + Tier 2 飞书/企微/钉钉/腾讯会议受控只读包装）、修改 `presets/deals.patch.yml`、写入已有/共享 profile、真实远端 LLM 驱动的隔离版 AI 代配多轮会话与非信任远端源 `schedule` 的 Prompt Injection 专项评审。
