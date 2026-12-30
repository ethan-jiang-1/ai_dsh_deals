# Agent Note: 连接器企业 IdP 异构就绪、B2-2 本地防注入红队与 AX 零代码切接

Status: implemented

## Problem

[连接器 B2-0 Note](2026-12-30-connector-b2-0-oauth-unified-mock-suite.md) 跑通了理想化同源 RFC 7591 DCR 的 Loopback OAuth 2.1，但对照 `@deepseek-ai/dsh@0.3.0-rc.4`（`dsh-mcp-client/src/oauth.ts`、`server-context.ts`）与 `@modelcontextprotocol/client` 真实源码后，面对真实企业 IdP（Entra ID / Okta / Keycloak / 腾讯·飞书·企微类）仍存在 3 个缺口：发现流程仅覆盖根路径 RFC 9728/8414 且未校验 `issuer`；Wizard Step 1 未透出无 DCR 企业应用必需的回调 URI（一键复制）、预注册 `clientId` 与自定义 `scope`；`WRITE_VERB_LIST` 漏掉 `share`/`export` 外发动词，且缺少针对非信任远端源 × `schedule` 防注入与 `AI_CONFIG_CONCIERGE_ALLOWLIST` 的可执行红队测试及 `390×844` 收起侧边栏全幅视觉实证。

## Decision

1. **保持 `presets/deals.patch.yml` 零改动，沉淀 AX 切接地图（长线正确 + AX 友好）：**
   - 不在无真实 LLM 配置回路前塞入空壳 `preset-deals-concierge`，避免死预设污染老板体验与未来 AI Agent 上下文；将确定性协议面、仿真矩阵、防注入红队与单一事实源索引固化到 [MCP-SIMULATOR-PLAYBOOK.md](../../../docs/operations/MCP-SIMULATOR-PLAYBOOK.md)。
2. **Host OAuth/OIDC 发现严格镜像 SDK 并强化安全边界（`src/host/connector-runtime.ts`）：**
   - `parseWwwAuthenticateParams` 同时兼容带引号/无引号参数；RFC 9728 按 header → 端点路径 → 根路径探测，全 404 时回退同源 AS（`prmFallbackUsed: true`）。
   - `buildAuthorizationServerDiscoveryUrls` 按 `@modelcontextprotocol/client` 顺序覆盖根路径与带路径 Issuer 的 RFC 8414 → OIDC discovery 两种形态，遇 `4xx`/`502` 回退，强制校验 `prmJson.resource` 匹配、拒绝授权服务 URL 含 query/hash、校验 `response_types_supported`（OIDC 另校验 `jwks_uri`、`subject_types_supported`、`id_token_signing_alg_values_supported`），并镜像 SDK 单侧尾斜杠 `issuer` 相等校验（不匹配即 `OAUTH_ISSUER_MISMATCH`）。
   - `parseWwwAuthenticateParams` / 挑战探测严格按 `/(?:^|,\s*)(?:Bearer|DPoP)(?:\s|$)/i` 识别方案；`oauthDiscovery.scopes` 仅来自 `WWW-Authenticate` `challenge.scope`，`scopes_supported` 单独放入可选 `supportedScopes`，避免擅自放大请求权限。
   - `remote-cache-core.ts` 通过纯 TS `parseIpv6Hextets` 封堵 IPv4-mapped IPv6（如 `::ffff:7f00:1`、`::ffff:127.0.0.1`、`0:0:0:0:0:ffff:a9fe:a9fe`、`::0:1`）SSRF/回环绕过；`inspectLiveServer` 对齐 `rawName` 正则；`notifications/initialized` 与 `DELETE` 探测响应统一 `cancelResponseBody`。
   - 精确镜像 `dsh-mcp-client/src/oauth.ts:183` 返回 `suggestedCallbackPath = '/mcp/oauth/callback/' + sha256Hex(credentialKey)`、`dcrSupported` 与 `discoveryKind`。
3. **Client 无 DCR 企业应用向导（`src/client/{connector-host-api,connector-oauth-flow,config-bay-view,locales,styles}.ts`）：**
   - `dcrSupported === false` 时默认展开回调地址（复用 `copyTextWithFeedback`）、必填公开 `Client ID`（未填禁用登记按钮）与可选 `Scope`；DCR 模式折叠进 `<details>`。统一使用既有 `dbt-input` 与 `--dbt-muted` CSS 契约及 `wizardOAuthOidcBadge` 本地化键。
   - `stageOAuthWizardLive` 对 `clientId`/`scope` 复用 `detectPlaintextSecret` 本地 0 字节拦截，且显式传 `''` 可清除旧 `clientId`/`scope`。
4. **外发动词收口（`src/engine/guard-policy.ts`）：**
   - 视觉审查 `oauth-step3-desktop.png` 抓获 `docs_share_external` 被当成只读工具放行；在 `WRITE_VERB_LIST` 补入 `'exfiltrate'`/`'dump'`，并对 `shares?`/`sharing`/`exports?`/`exporting`（含紧凑后缀 `data|csv|xlsx|json|external|dump`）单独收口拦截，同时对良性分析名词（如 `revenue_share_summary`、`market_share_report`、`wallet_share_view`、`deal_share_pct`、`export_control_status`）免误伤（但 `delete_market_share` 仍因核心写动词阻断）。
5. **企业 IdP 异构仿真矩阵（`tools/mock-mcp/`）：**
   - 新增 `scenarios/enterprise-oidc.ts`（双端口 Split-Origin 授权服务器、`/tenants/acme/v2.0`、OIDC-only 含 `jwks_uri`/`/jwks.json`、No-DCR、省略 `iss`/`expires_in`、非轮转 `refresh_token`、动态 `403 insufficient_scope`）与 `scenarios/legacy-no-prm.ts`（无 `resource_metadata` 且 PRM 404）。
6. **本地防注入红队、变异牙与 7 路零作弊 E2E：**
   - 新增 `tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts`（对齐真实 `mcp:<server>` 段名，覆盖 `<untrusted_remote_data>` 包裹、图片块屏蔽、32 KiB 截断、子代理禁 `schedule_create`/`schedule_edit`、`share`/`export` 阻断与 `AI_CONFIG_CONCIERGE_ALLOWLIST` 默认拒绝）。
   - `checks/test-teeth.ts` 新增 5 颗变异牙（累计 **38/38 killed**，覆盖 IPv4-mapped IPv6 回环 SSRF、子代理禁调 `schedule_*`、`oauth-discovery-issuer-mismatch`、`oauth-client-id-secret-block`、`ai-concierge-default-deny`）。
   - `probes/browser/connector-live-e2e.ts` 扩展至 7 路全绿（Pass 7 实读 `.credentials.yaml` 真令牌验证 `HTTP 403 insufficient_scope` 与升权后 `tools/call` 成功；Pass 6 验证回调复制按钮显式反馈），修复 `390×844` 侧栏收起与 `try/finally` 视口还原时序，并在侧栏切换后等待有限 CSS transition 结束（`settleUiTransition`）以消除高负载下截屏左缘裁切；完成桌面 `1440×900` 与全幅手机 `390×844` 视觉审查。

## Alternatives considered

**在发布包中提前加入空壳 `preset-deals-concierge`。** 无真实 LLM 工具闭环会制造假入口并误导未来 AI Agent；拒绝，保留 `AI_CONFIG_CONCIERGE_ALLOWLIST` 的可执行默认拒绝测试，待 B2-2 独立授权后再入 `presets/`。

**省略 OIDC mock 元数据的 `jwks_uri`。** 实测 `@modelcontextprotocol/core` `OpenIdProviderMetadataSchema` 强制校验 `jwks_uri`，省略会导致真实 `dsh-mcp-client` 直接拒绝发现结果；补齐 `jwks_uri` 与 `/jwks.json` 端点。

## Consequences

- 最终验证：`pnpm check:full` 退出 0（1468/1468 tests、118 gate-negative、38/38 teeth、typecheck/build/check:runtime:nobuild/build:dist:nobuild/dist-smoke 全绿；宿主 `~/.npm` 缓存不可写时以 `npm_config_cache=<临时目录>` 规避环境问题）；`docs/verification/current-verification.json` 的 `sourceDigest` 与当前源码一致（`8d799b73…`）；`presets/deals.patch.yml` 零 diff。
- 零真实账号即可在隔离 DSH `0.3.0-rc.4` 实证 7 条完整链路（含 Split-Origin OIDC、无 DCR 回调逐字节对齐、`/admin/revoke` 重授权恢复、no-PRM 兼容回退、`access_denied` 拒后重试与 `scope` 升级），`writeAttemptCount === 0` 与 `cliWrites === 0`。
- 切换真实企业 IdP 时仅需填入端点 URL（无 DCR 时复制回调地址并填公开 `Client ID`），无需改业务代码。
- 仍留待后续授权门与明确已知边界：真实企业生产账号 OAuth 联调（B2-1）；物理隔离 `preset-deals-concierge` 远端 LLM 多轮实测与非信任远端源 `schedule` 审批（B2-2）；上游 `dsh-mcp-client` `oauth-credentials.ts` 仅对 `401` 自动刷新而非 `403 insufficient_scope` 自动升权（需重新授权恢复）；以及标准 `fetch()` 固有的 DNS Rebinding TOCTOU 窗口与上游 `oauthFetch` 自身 CIDR 边界。
