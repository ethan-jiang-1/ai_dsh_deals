# Agent Note: 连接器 MVP+ — 模拟企业 MCP 实证、托管同步持久化与混合账本全出口闭环

Status: implemented

## Problem

[Phase B1.5 Note](2026-12-21-connector-phase-b1-5-e2e-wiring.md) 停留在「仅接通前端 RPC 壳 + 探针手工 `writeFileSync` 造 `缓存/L0/`」阶段，在 2026-12-30 V10 Base 上暴露出 8 处 Demo 断口：从未真正经 DSH MCP 传输调用 `tools/call` 同步远端数据；`dealBoard`/`overview`/`health`/`quote`/`scan`/`snapshot` 无视远端缓存，纯云端（0 本地 CSV）返 `DATA_EMPTY` 且首页与对话工具脑裂；策略、映射、别名与会话 `+` 开关无法持久化或物理解绑；Tab 3 视角 A 仍为写死 `yonyou_fin` 静态模板；`pnpm start` 独立壳不预装 `dsh-client-ui-connectors`；且存在 `agent/created` 单次 `restrict` 竞态、`mcp:<server>:tools` 描述注入、`isError: true`/图片块穿透与 `toolCatalogHash` 缺锁等 9 项运行态/安全缺口。无外部企业 MCP 账号时，需要一套零依赖、协议保真的模拟企业 MCP 与真实可落地的托管闭环来完整验证线路。

## Decision

1. **内置标准 MCP `2025-03-26` Streamable-HTTP 模拟企业服务（`tools/mock-mcp/server.ts` / `pnpm mcp:sim`）：**
   - 零外部依赖支持 `cn-erp`（异构中文 CRM/ERP/会议纪要）与 `en-saas`（英文嵌套 `{ data: { items }, paging: { nextCursor } }` 2 页游标分页）双 Schema，每套暴露只读查询工具 + 6 个写陷阱工具（实时计数 `writeAttemptCount`），并内置 6 种对抗模式（`--inject-instructions`、`--rug-pull-after` + SSE `notifications/tools/list_changed`、`--fail-mode`、`--require-token`、`--foreign-currency`、`--bad-unit`）。
   - 仅作为独立本地 MCP 测试替身，任何引擎/Host/前端代码不对其做特判，替换真实企业 MCP 零架构改动。
2. **授权扩展 owner-only 同源防 CSRF Host 写入面与单事务回滚（部分取代 [Phase B1.5 Note](2026-12-21-connector-phase-b1-5-e2e-wiring.md)「不开 Host 写路由」旧前提）：**
   - 沿用 [后台工作室保存 Note](2026-12-24-owner-charter-override-persistence.md) 同等级防线（owner-only、严格同源 `Origin`/`Host`、`x-deals-butler-intent`、`application/json`、`<= 64 KiB`、逐级 `lstat` 禁软链与原子替换），新增 `/deals-butler/connector-{runtime,probe,servers,policy,mapping,commit,sync,session-scope,undo}` 路由，持久化 `<dataDir>/定制叠加/connectors/{servers,session-scopes}.json`、`readonly-guard-policy.json`、`数据源映射.json` 及受控镜像缓存 `缓存/{L0,L1}/`（带 `.history/` 单事务整包撤销）。
   - 外部系统、本地原始业务表与 AI/LLM 工具保持 100% 只读；`presets/deals.patch.yml` 零改动。
3. **DSH `0.3.0-rc.4` 原生托管注册与活体安全防线（`src/host/connector-runtime.ts`、`src/tools/{tooling,connector-guard-hooks}.ts`、`src/engine/remote-cache-core.ts`、`src/engine/guard-policy.ts`）：**
   - 直接复用 `dsh-web-app` 必装的 `ctx.mcpManager.register()` 以 `toolLoading: 'eager'` 托管注册 `servers.json`，凭据探针调用 `dsh-credentials` 真实 `creds.resolve(ref)`，零依赖 `dsh-client-ui-connectors`。
   - `probeMcpEndpoint` 复用单源 `validateManagedMcpServerRecord`（禁明文密钥与传输头覆盖）、强制 `redirect: 'error'` 与 4 MiB 流式读取硬顶；`isBlockedSsrfHost` 剥离尾随点并解码 WHATWG 规范十六进制 IPv4 映射 IPv6（阻断 `::ffff:a9fe:a9fe`、`::ffff:0:1`、`metadata.google.internal.`）。
   - `deals-tools` 在活跃 `deals` Agent 上用 `reconcilingRestrict` 守卫先释放旧 `restrict` 再 `getAll()` 重算（失败退回 `{ allow: [] }`），响应 `tools/change` 与 `ctx.inject(['dealsConnectorRuntime'])` 的 `onPolicyChanged`；`agent/disposed` 仅清内存不删持久化 `session-scopes.json`；`system-prompt/assemble` 剥离 `mcp:<server>` 为 0 字节并按白名单重写 `mcp:<server>:tools` 与 `mcp-resource-servers`；`tools/post-execute` 保留下游 `block`/`additionalContexts` 并将全部 MCP 成功/错误/资源输出包裹为非信任边界、剥离图片块并按 UTF-8 截断至 `<= 32 KiB`；`toolCatalogHash` 漂移即时整服熔断。
4. **单源混合账本引擎与 9 出口零脑裂（`src/engine/connectors/` + `src/engine/remote-cache-core.ts`）：**
   - 抽出浏览器安全零依赖叶模块 `remote-cache-core.ts` 打破 `ledger/ <-> remote-cache.ts` 环依赖；`connectors/` 深模块保持 `ledger/` 既有导出宽度不膨胀。
   - 两阶段全量内存校验后落盘（单源复用 `connector-mapping.ts` 的 `classifyAmountHeader`/`classifyRawAmountConflict`/`parseDecimalToScaledBigInt`，覆盖全行 4 域、阻断表头/单元格 10,000× 错配与外币、`quotes.dayRate` 锁定 `yuan`、零静默丢行、防 CSV 公式与 Frontmatter 注入、SWR 分域保留）；失败 commit 全量回滚磁盘配置并注销 `mcpManager`。
   - 统一贯通 `dealBoard`、`DealBriefDrawer`、`deals_scan`/`overview`/`health`/`quote`/`snapshot`、`/deals-butler/evidence`（含 4 张 L0 表、`provenanceHeader` 与前后端一致的 32 KiB 截断提示）与 `ledgerSignature`；默认 `prefer-newer-verified` 并列披露冲突、绝不静默覆盖，纯本地与纯云端（0 本地 CSV）零脑裂。
5. **V10 界面全面接真（零假模板、零黑话）：**
   - 移除 Tab 3 视角 A 的静态 `yonyou_fin` 假模板与重复内存 `undoStack`，升级为实时只读接入向导（`bay-live-wizard`：本地密文拦截 → 实时探针 → 前 3 行真样本预览 → 一键生效同步 → 整包撤销）；Tab 1 展示已连云端源与本地化状态横幅（严过 21 词 `BOSS_BANNED_JARGON` 与 EN 零中文）；`DealsComposerDock` 与 `+` 菜单 `deals-sources` 按 `sessionId` 严格隔离单会话排除状态。

## Alternatives considered

**继续沿用 Phase B1.5 仅依赖 `dsh-client-ui-connectors` 前端 RPC 且不开 Host 持久化路由。** `pnpm start` 独立壳默认不预装 `dsh-client-ui-connectors`，且无 Host 路由就无法托管策略、映射、同步落盘、会话排除持久化与单事务回滚，只能停留在手工造缓存 Demo；拒绝，经用户明确授权扩展 owner-only 同源防 CSRF Host 路由。

**把同步与混合合并代码塞进 `src/engine/ledger/` 或在 `sync-normalize.ts` 保留独立金额正则。** 会撑破 `ledger/` 导出宽基线、引入循环依赖，并在审查中被证实独立正则存在 `元`/`万元` 10,000× 错配绕过；拒绝，拆分零依赖叶模块 `remote-cache-core.ts` 与独立深模块 `src/engine/connectors/`，并单源复用 `connector-mapping.ts` 的校验与 BigInt 解析函数。

**为 Tab 3 视角 A 改动 `presets/deals.patch.yml` 增加独立 AI 代配代理。** 触碰 preset 授权面且引入新的模型工具面风险；按用户拍板方案 A 保持 `presets/deals.patch.yml` 零改动，以确定性只读接入向导实现端到端闭环。

## Consequences

- 无外部企业账号即可通过 `pnpm mcp:sim` + `pnpm start` 或 `pnpm probe:connector` 在真实隔离 DSH `0.3.0-rc.4` 运行时完整验证 Hybrid（`cn-erp`）与 Pure-Cloud（0 CSV、`en-saas` 2 页分页）全链路、Rug-Pull 实时熔断与重钉、指令注入告警、跨会话隔离与一键整包撤销，全程 `writeAttemptCount === 0`。
- `tools/mock-mcp/server.ts` 仅作为本地协议替身与对抗测试工具，不进入发布的插件 bundle（`packages/dsh-deals-butler/` 保持零外部运行时依赖）。
- 保留为 [Phase B2](../../../_backlog/issues/2026-12-21-connector-layer-b-live-wiring.md) 独立授权门的边界：真实外部商业系统 OAuth 联调、真实多轮远端 LLM 会话对非信任 MCP 输出的端到端行为观察、修改 `presets/deals.patch.yml`、写入共享/全局 profile 与对非信任远端源创建 `schedule`。
