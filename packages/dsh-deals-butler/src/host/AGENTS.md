# AGENTS.md — Host 路由与连接器托管服务

`src/host/index.ts` 与 `src/host/{connector-runtime,connector-routes}.ts` 共注册 15 条 owner-only 路由：3 条只读精确路由（`/deals-butler/snapshot`、`/deals-butler/evidence`、`/deals-butler/connector-runtime`）+ 12 条仅老板本人在控制台显式触发的同源防 CSRF `WebRoute` POST 路由（`/deals-butler/archetype-override{,/reset}` 与 `/deals-butler/connector-{probe,oauth-stage,inspect-live,servers,policy,mapping,commit,sync,session-scope,undo}`）；注册 `dealsMatter`/`dealsCanvas`/`dealsAudit` 会话投影，提供 `ctx.provide('dealsArchetypes', ...)` 与 `ctx.provide('dealsConnectorRuntime', ...)`（复用 `ctx.mcpManager.register()` `toolLoading: 'eager'`、软注入 `ctx.mcpAccounts` 无 `packageName`、`adopt-readonly` 探测、专用有界只读采样器、`creds.resolve()` 与可选 `revokeOAuthGrant` 撤销），以及可选 `deals_review_action` 确认卡（零 `zod`，无 `writes: true`）。路由不接收请求里的路径/数据目录，不写业务事实表，不向外部写回。

## 规则

- `auth: 'required'`，只允许 `peer.principal.kind === 'owner'`；非 owner 返回 403。
- 数据目录解析：Host 行 `config.dataDir` → `DEALS_DATA_DIR` → 仓库演示目录 → `<cwd>/生意管家` 回退；不要从请求参数取 dataDir。开发 agent 不手改 profile。
- `asOf`/`quarter` 校验失败要 400；目录不存在/不是目录/快照失败要有明确 code 和 message，不伪装成功。
- 响应是公共行为：字段的新增/删除/语义变化需用户授权；改前看 `docs/design/DATA-CONTRACT.md` 与 `docs/design/ARCHITECTURE.md`。
- `/deals-butler/snapshot`、`/deals-butler/evidence` 与 `/deals-butler/connector-runtime` 是只读 GET/HEAD；仅 `/deals-butler/archetype-override{,/reset}` 与 `/deals-butler/connector-{probe,servers,policy,mapping,commit,sync,session-scope,undo}` 允许 POST（必须强验 `owner` + `x-deals-butler-intent` + `sec-fetch-site` + 同源 `origin === host` + `application/json` + `<= 64 KiB`，且绝不开放给 AI 工具）。
- 连接器 Host 守卫：`probeMcpEndpoint` 须经单源 `validateManagedMcpServerRecord`（禁明文密钥与传输头覆盖）、`redirect: 'error'`、4 MiB 流式读取中止与 `creds.resolve(ref)`；`POST /connector-commit` 初始同步失败时须原子回滚全部磁盘配置并注销 `mcpManager`；`POST /connector-sync` 校验 `bindings` 非法返 HTTP 400；`mcpManager` 重载清理须清空 `managedDisposers`；启动期同步水合 `session-scopes.json`（`ensureSessionScopesHydratedSync`）且 `agent/disposed` 不得删除磁盘持久化排除。
- 证据路由只接受 `id`（可带 `asOf`/`quarter`），重算当前首页快照后按 `evidenceId` 解析当前证据集，不接受路径/`dataDir`；错误码和未读原因不能伪装成功。
- 不在 Host 里算业务规则；计算在 `src/engine/home.ts` 与 `src/engine/connectors/`。

## 测试

- `tests/host/host-route.host.test.ts`、`tests/host/route-lifecycle.host.test.ts` 与 `tests/host/connector-runtime-and-routes.host.test.ts`：owner/CSRF 校验、快照、13 路由生命周期、模拟 MCP 探测/提交/同步/回滚/Rug-Pull/撤销；改行为补正反例。
- 真实安装/认证请求仍按 `docs/verification/VERIFICATION.md` 记录边界；`probe:harness` 不等于带认证浏览器请求。
