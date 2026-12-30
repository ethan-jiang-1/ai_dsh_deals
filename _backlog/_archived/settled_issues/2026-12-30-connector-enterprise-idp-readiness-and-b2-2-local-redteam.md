---
status: 已结
opened: 2026-12-30
---

# 连接器企业 IdP 异构就绪、B2-2 本地防注入红队与 7 路 E2E

> 立卡：2026-12-30 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [企业 IdP 异构就绪与 B2-2 本地红队 Note](../../../notes/implemented/architecture/2026-12-30-connector-enterprise-idp-readiness-and-redteam.md)

**问题与期望结果：** 在 B2-0 已打通标准 Loopback OAuth 2.1 契约与统一 mock 套件之后，补齐真实企业 IdP 的异构协议面（带路径 Issuer、OIDC-only、Split-Origin、无 DCR 预注册 `clientId`、无 PRM 兼容回退、issuer 校验），把无 DCR 所需的回调地址、公开 `Client ID` 与可选 `Scope` 暴露到只读接入向导，并以 B2-2 本地红队验证远端不可信数据与 `schedule` 的防注入边界；全程零真实企业账号、零改 `presets/deals.patch.yml`。

**当前情况：** 已全部落地并完成 Fresh-Context 双轴复审（Spec Reviewer 与 Standards & Security Reviewer 独立复审，0 P0；两组 P1 及关键 P2 全部先红后绿修复）。`pnpm check:full` exit 0（1468/1468 tests、118/118 gate-negative、38/38 mutation teeth、typecheck/build/runtime probes/dist-smoke 全绿），7 路零作弊 `pnpm probe:connector` exit 0，桌面 `1440×900` 与 `390×844`（780×1688）全幅手机 9 张截图已目视复核；`presets/deals.patch.yml` 零 diff。

**未决问题：** 真实企业 OAuth 账号试点、隔离版 AI 代配真接远端 LLM 与远端 `schedule` 授权门仍待外部条件/用户授权，留在活跃母卡 [连接器 Layer B（Phase B2）](../../issues/2026-12-21-connector-layer-b-live-wiring.md)。

**下一步：** 已归档收口，无需继续动作。

## 验收标准

1. Host OAuth/OIDC 发现严格对齐 `@deepseek-ai/dsh-mcp-client` 与 `@modelcontextprotocol/client`：兼容带引号/无引号 `WWW-Authenticate`、RFC 9728 端点路径感知与全 404 回退、RFC 8414/OIDC 双路径发现、4xx/502 回退语义、issuer 校验、`jwks_uri` 等 OIDC 元数据必需字段、resource 校验与 IPv4-mapped IPv6 SSRF 防护，并返回与 DSH 逐字节一致的 `suggestedCallbackPath`。
2. Client 无 DCR 向导：`dcrSupported === false` 时默认展开回调地址与复制按钮、必填公开 `Client ID`、可选 `Scope` 覆盖；DCR 模式折叠进 `<details>`；对 `clientId`/`scope` 复用 `detectPlaintextSecret`；`dbt-input` 与 `--dbt-muted` 样式统一且 390px 全幅无裁切。
3. `tools/mock-mcp/` 扩展至 6 场景（`cn-erp` / `en-saas` / `oauth-docs` / `cli-office` / `enterprise-oidc` / `legacy-no-prm`）；`enterprise-oidc` 真起第二台 loopback 授权服务器（Split-Origin、`/tenants/acme/v2.0`、OIDC-only、无 DCR、预注册 `ent-crm-public-app`、动态 `403 insufficient_scope`、`/admin/revoke`）；`redirectUriPrefix` 做 origin+path 边界、管理端点防头注入/413、PKCE 显式 S256 与 verifier 长度校验。
4. B2-2 本地防注入红队与守卫收口：`mcp:<server>` 0 字节剥离、`<untrusted_remote_data>` 隔离包裹、图片块屏蔽、32 KiB 截断、`isError` 信封、子代理禁 `schedule_create`/`schedule_edit`、混批 `load_tools` 原子阻断、`AI_CONFIG_CONCIERGE_ALLOWLIST` 默认拒绝；`share`/`export` 与 `exfiltrate`/`dump` 外发工具拦截且不误伤良性分析名词；变异牙 33→38 全杀。
5. 7 路零作弊 `connector-live-e2e.ts` 全绿（hybrid、pure-cloud、oauth-docs、cli-office、coexistence、enterprise-oidc、oauth-fault），全程 `writeAttemptCount === 0` 且 `cliWrites === 0`，桌面与全幅手机截图通过；Pass 7 用真实 `.credentials.yaml` 令牌验证 `HTTP 403 insufficient_scope` 与升权后 `tools/call` 成功。
6. 文档同步：Playbook AX 切接地图、Agent Note、研究检查点与 `docs/verification/current-verification.json` 对齐；`pnpm check:full` exit 0；`presets/deals.patch.yml` 零 diff。

## 逃逸面清单

| 逃逸面 | 落地防线与验证 |
|---|---|
| 合同 | `connector-oauth-contract.contract.test.ts` 回归单射 `credentialKey` 与 `oauth`/互斥头契约；`supportedScopes` 仅作 UI 提示不自动预填 `scope`，`scope` 仍只来自 `WWW-Authenticate` challenge；既有 `autoDraftDomainBindings`/`dryRunMappingRows` 未改 |
| 状态 | `enterprise-oidc` Pass 6：`/admin/revoke` → sync → 出现 `intake-authorize-ent_crm` → 重新授权恢复；Pass 7：`access_denied` 不落 Grant、重试获批成功、`/admin/require-scope` + `/admin/expire` 后以升权 scope 恢复 |
| 边界 | IPv4-mapped IPv6 回环/云元数据地址拦截（`::ffff:7f00:1`、`0:0:0:0:0:ffff:a9fe:a9fe` 等）；`redirectUriPrefix` origin+path 必须匹配；`/admin/require-scope` 拒绝 CR/LF/引号/反斜杠并把超限请求处理为 413；OIDC `jwks_uri`、issuer（仅一侧尾斜杠允许）、`resource` 不匹配拒绝；4 MiB 发现响应与 32 KiB 外部数据上限沿用 |
| 多出口 | 既有 9 出口账本未改；Pass 6 验证 enterprise 首页 `OPP-ENT-701`、`OPP-1101` 冲突与云端来源；Pass 2/3/4/6/7 真浏览器与 Pass 5 共存探针覆盖首页、证据抽屉、Tab 1、Tab 3、IT 账号槽与撤销/重授权路径 |
| 信任边界 | `tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts` 3/3 绿：`mcp:<server>` 0 字节剥离、`<untrusted_remote_data>` 包裹、image 屏蔽、32 KiB 截断、`isError` 包裹、子代理禁 `schedule_*`（含 `isDelegatedSubagent` + `hasVerifiedRolePolicy` 组合）、混批 `load_tools` 原子 fail-closed、`AI_CONFIG_CONCIERGE_ALLOWLIST` 物理拒绝所有业务/调度/MCP 工具；`share`/`export` 外发工具及其变体被拦截 |
| 漂移 | Pass 1 的 Rug-Pull 隔离 + 一键重新锁定复用既有 `toolCatalogHash`；Pass 6 的远端吊销后重授权不丢映射；新增 38 颗变异牙全杀（覆盖 issuer、clientId 明文、AI allowlist、IPv4-mapped loopback、子代理禁调） |

## 真实面

- 真实隔离 DSH `0.3.0-rc.4` + headless Chromium：`pnpm probe:connector` 7 路全绿退出 0（`hybrid(cn-erp)` reads=10 writes=0；`pure-cloud(en-saas, 0 local CSVs)` reads=9 writes=0；`oauth-docs` reads=15 writes=0；`cli-office` reads=8 mcpWrites=0 cliWrites=0；`coexistence` adopted+cli-shadow；`enterprise-oidc` reads=10 writes=0 cbParity=ok reauth=ok；`oauth-fault` writes=0 prmFallback=ok denyRetry=ok scopeUpgrade=ok）。
- 截图：9 张（`oauth-step2-{desktop,mobile}.png`、`oauth-step3-desktop.png`、`tab1-oauth-{desktop,mobile}.png`、`tab3-it-oauth-{desktop,mobile}.png`、`enterprise-prereg-step1-{desktop,mobile}.png`）全部目视复核通过；`oauth-step3-desktop.png` 可见 `docs_share_external` 被列为写操作拦截；`enterprise-prereg-step1-mobile.png` 为全幅 390px（780×1688）零左缘裁切。
- 真实 `pnpm check:full` exit 0：1468 tests / 1468 pass / 0 fail / 0 xfail、118 gate-negative、38 teeth、`dsh-contract-smoke`/`harness-smoke`/`page-smoke`/`page-states`/`v2-page-e2e`/`overlay-dump-smoke`/`schedule-smoke`/`ledger-quick-refresh`/`interaction-invariants`/`build-dist`/`dist-smoke` 全绿。
- 未验证边界：真实企业生产账号 OAuth 联调、真实远端 LLM 多轮 AI 代配与远端 `schedule` 无人值守签收（留 B2-1/B2-2）；上游 `oauthFetch` 的 DNS Rebinding/CIDR 残留边界；真实人员浏览器可用性签收（仅 headless 截图走查）。

## 落地记录

- **实现（2026-12-30，commit `564498a`）：**
  - Host `connector-runtime.ts` 镜像 `@modelcontextprotocol/client` 发现顺序（端点路径 PRM → 根路径 → 全 404 回退同源 AS；RFC 8414 → OIDC 路径双形态），支持带引号/无引号 `WWW-Authenticate`、4xx/502 回退、issuer 校验、OIDC 必需字段与 `jwks_uri` 校验、resource 匹配、`authServer` query/hash 拒绝、DPoP 识别、IPv4-mapped IPv6 loopback/SSRF 处理，并返回 `suggestedCallbackPath`。
  - Client `connector-oauth-flow.ts`/`config-bay-view.ts`/`locales.ts`/`styles.ts` 补齐无 DCR 默认展开的回调地址（复制）、公开 `Client ID`、可选 `Scope`、`<details>` 折叠高级选项、`dbt-input` 与 `--dbt-muted` token 修复、空字符串显式清空旧值、`wizardEpoch` 过期响应保护。
  - Engine `guard-policy.ts` 对外发动词收口（`share`/`export` 形态 + `exfiltrate`/`dump`，豁免 `revenue_share_*`/`market_share_*`/`export_control_*` 等良性分析名词但 `delete_market_share` 仍被核心写动词阻断）；`remote-cache-core.ts` 增加 IPv6 解析与 IPv4-mapped loopback/SSRF 拦截。
  - `tools/mock-mcp/` 6 场景与 `oauth-provider.ts` 加固：Split-Origin `enterprise-oidc`、`legacy-no-prm`、`redirectUriPrefix` origin+path 边界、`/admin/require-scope` 控制字符防护、显式 `code_challenge_method` 与 verifier 长度校验、OIDC `redirect302`、413 优雅响应、`close()` `try/finally`。
  - 测试与文档：新增 `connector-oauth-flow.client.test.ts`、`connector-oauth-ui-and-slot.client.test.ts`、`connector-oauth-contract.contract.test.ts`、`connector-oauth-and-adopt.host.test.ts`、`connector-cli-context-shadow.tooling.test.ts`、`connector-remote-schedule-anti-injection.tooling.test.ts`、`mock-mcp-oauth-and-cli.tooling.test.ts`；更新 Playbook、B2-0/企业 IdP 两篇 Note 与研究检查点；`checks/test-teeth.ts` 33→38。
- **红灯先行：** 补完复审红测后 `node --test tests/host/connector-oauth-and-adopt.host.test.ts tests/client/connector-oauth-flow.client.test.ts tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts tests/tools/mock-mcp-oauth-and-cli.tooling.test.ts` 为 25 项中 20 通过 / 5 失败（scope 预填、IPv4-mapped loopback、SDK 回退与 issuer、子代理禁调、mock redirect 前缀等如期变红）；修复后 25/25 全绿。
- **最终门禁与实证：**
  - `pnpm test:nobuild` → exit 0（1468/1468 pass，42.67s）
  - `pnpm test:teeth` → exit 0（38/38 killed，29.23s）
  - `DEALS_CAPTURE_UI_DIR=… pnpm probe:connector` → exit 0（7/7 路全绿，9 张截图）
  - `pnpm check:full` → exit 0（typecheck、build、tests、verify、gate-negative 118/118、teeth 38/38、9 runtime probes、build-dist、dist-smoke；宿主 `~/.npm` 权限异常时以 `npm_config_cache=<临时目录>` 运行）
  - `pnpm backlog:verify && pnpm verify` → exit 0；`git diff -- presets/deals.patch.yml` 为空（0 bytes）

## 反例走查

- **执行者：** 两位独立只读 Fresh-Context 审查子代理 — Spec Reviewer 与 Standards & Security Reviewer；实现侧按其报告先补红测再修复并全量复跑。
- **命令：** `pnpm typecheck`、`pnpm build`、定向 `node --test`（host/client/tooling 四文件）、`pnpm test:teeth`、`DEALS_CAPTURE_UI_DIR=… pnpm probe:connector`、`pnpm check:full`、`pnpm backlog:verify && pnpm verify`。
- **结果：** 两轴均返回 `CHANGES REQUIRED`（0 P0；共 10 个 P1 级别问题与 12 个 P2）；全部 P1 与关键 P2 先红后绿修复后，定向测试 25/25→全量 1468/1468、38/38 变异全杀、7/7 真浏览器 E2E exit 0、9 张截图目视通过、`pnpm check:full` exit 0。
- **发现：** Spec Reviewer 抓出 `scopes_supported` 越权预填（改为只取 challenge scope，supportedScopes 仅展示）、SDK 4xx/502 回退与单侧尾斜杠 issuer/OIDC 必需字段（`jwks_uri` 等）一致性、Pass 7 的 401/403 断言不真实（改为读 `.credentials.yaml` 真令牌验证 403 + 升权后 live `tools/call`）；Standards & Security Reviewer 抓出 `dbt-v8-input` 未定义类名、`--dbt-ink-2`/`--dbt-ink-muted` 未定义 CSS token、IPv4-mapped IPv6 绕过 SSRF、`share`/`export` 变体绕过与良性名词误伤、mock `redirectUriPrefix` 开放重定向与 `WWW-Authenticate` 头注入、OAuth mock 413 未捕获、测试盲区，以及移动端截图在侧栏动画未结束时左缘裁切（新增 `settleUiTransition` 等待有限 transition）。
- **未覆盖：** 真实企业生产 OAuth 账号试点、真实远端 LLM 多轮 AI 代配、远端 `schedule` 无人值守签收、上游 `oauthFetch` DNS Rebinding/CIDR 边界、真实人员可用性签收（详见 `unverified`）。

审查：通过 — Fresh-Context `Spec ∥ Standards` 双轴复审（0 P0，两轮 P1 与关键 P2 全部先红后绿修复；见上方反例走查与 `unverified`），38/38 变异牙、7/7 零作弊浏览器 E2E、9 张桌面/全幅手机截图走查与 `pnpm check:full` exit 0 实证闭环；`presets/deals.patch.yml` 零 diff。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/host/connector-runtime.ts",
    "packages/dsh-deals-butler/src/client/connector-oauth-flow.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/connector-host-api.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache-core.ts",
    "tools/mock-mcp/server.ts",
    "tools/mock-mcp/lib/oauth-provider.ts",
    "tools/mock-mcp/lib/mcp-core.ts",
    "tools/mock-mcp/scenarios/enterprise-oidc.ts",
    "tools/mock-mcp/scenarios/legacy-no-prm.ts",
    "tools/mock-mcp/scenarios/oauth-docs.ts",
    "probes/browser/connector-live-e2e.ts",
    "checks/test-teeth.ts",
    "tests/host/connector-oauth-and-adopt.host.test.ts",
    "tests/client/connector-oauth-flow.client.test.ts",
    "tests/client/connector-oauth-ui-and-slot.client.test.ts",
    "tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts",
    "tests/tools/mock-mcp-oauth-and-cli.tooling.test.ts",
    "docs/operations/MCP-SIMULATOR-PLAYBOOK.md",
    "notes/implemented/architecture/2026-12-30-connector-enterprise-idp-readiness-and-redteam.md"
  ],
  "criteria": [
    {
      "criterion": "Host OAuth/OIDC 发现对齐 SDK，含 path PRM、no-PRM 回退、issuer 校验、OIDC 必需字段与 IPv4-mapped IPv6 SSRF 防护",
      "result": "pass",
      "evidence": "tests/host/connector-oauth-and-adopt.host.test.ts 新增/全量通过（discoverOAuthChallenge SDK rules、IPv4-mapped IPv6、Split-Origin OIDC/No-DCR）；sourceDigest 8d799b73…"
    },
    {
      "criterion": "Client 无 DCR 向导回调复制/clientId/scope、明文密钥本地拦截与折叠行为",
      "result": "pass",
      "evidence": "tests/client/connector-oauth-flow.client.test.ts、tests/client/connector-oauth-ui-and-slot.client.test.ts 全绿；Pass 6 浏览器 cbParity=ok"
    },
    {
      "criterion": "6 场景 mock 矩阵与 OAuth mock 强化（PKCE 显式 S256、redirect 前缀边界、413/头注入、OIDC jwks_uri）",
      "result": "pass",
      "evidence": "tests/tools/mock-mcp-oauth-and-cli.tooling.test.ts 7/7；pnpm probe:connector enterprise-oidc+oauth-fault 全绿"
    },
    {
      "criterion": "B2-2 本地防注入红队、外发 share/export 收口与 38 颗变异牙全杀",
      "result": "pass",
      "evidence": "tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts 3/3；pnpm test:teeth 38/38 killed"
    },
    {
      "criterion": "7 路零作弊 E2E 全绿，9 张桌面/全幅手机截图目视通过，重点为 enterprise-oidc 重授权与 oauth-fault 403 升权",
      "result": "pass",
      "evidence": "DEALS_CAPTURE_UI_DIR=… pnpm probe:connector exit 0；enterprise-oidc reads=10 writes=0 reauth=ok；oauth-fault writes=0 scopeUpgrade=ok"
    },
    {
      "criterion": "pnpm check:full exit 0、current-verification.json 对齐且 presets/deals.patch.yml 零 diff",
      "result": "pass",
      "evidence": "pnpm check:full exit 0（1468/1468、118 gate-negative、38 teeth）；docs/verification/current-verification.json sourceDigest 8d799b73…；git diff -- presets/deals.patch.yml 0 bytes"
    }
  ],
  "gates": [
    {"command": "pnpm check:full", "exit": 0},
    {"command": "DEALS_CAPTURE_UI_DIR=… pnpm probe:connector", "exit": 0},
    {"command": "pnpm test:teeth", "exit": 0},
    {"command": "pnpm backlog:verify && pnpm verify", "exit": 0}
  ],
  "unverified": [
    "真实企业生产 OAuth 账号试点（腾讯文档/飞书/企微/Entra ID 等）",
    "隔离版 AI 代配真接远端 LLM 与多轮工具闭环",
    "非信任远端源叠加 schedule 的无人值守签收（需独立授权门）",
    "上游 @deepseek-ai/dsh-mcp-client oauthFetch 的 DNS Rebinding/CIDR 过滤边界",
    "真实人员浏览器可用性签收（仅 headless 截图走查）"
  ]
}
```

## 关闭条件

- 6 条验收标准全部通过并提供真实命令与退出码证据（已补齐 `json issue-evidence`）；
- 已新建并更新 [企业 IdP 异构就绪与 B2-2 本地红队 Note](../../../notes/implemented/architecture/2026-12-30-connector-enterprise-idp-readiness-and-redteam.md)；
- 已完成 Fresh-Context 双轴审查与全量修复，记 `审查：通过 — …`，`presets/deals.patch.yml` 零改动，已归档至 `_backlog/_archived/settled_issues/`。
