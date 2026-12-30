---
topic: connector-data-intake-and-hybrid-ledger
intent: 基于 Post-MVP+ Base（2568bd5 + e455072 门禁加固）与 @deepseek-ai/dsh@0.3.0-rc.4 一手源码及红蓝审计结果，沉淀统一只读连接器平面、模块化 tools/mock-mcp/ 套件（真 Loopback OAuth 2.1 + CLI-office OAuth 包装）、probes/bundles 共存探针与 Phase B2-0..B2-2 落地方案
---

# Post-MVP+ 深度架构：统一只读连接器平面、模块化 `tools/mock-mcp/` 与 Phase B2 准入蓝图

> **定位**：本文档建立在 **2026-12-30 Post-MVP+ Base（`2568bd5` + `e455072` 29 变异牙与 14 条零容忍 AST 门禁加固）** 与本机安装版 `@deepseek-ai/dsh@0.3.0-rc.4` 一手源码及独立红蓝审计之上，承接 [MVP+ 架构 Note](../../../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md) 与 [2026-12-30 Base 同步文档](2026-12-30-base-sync-and-mvp-plus-architecture.md)。
> **状态更新（2026-12-30）**：§七 四项决策已获用户拍板，修订后 **B2-0** 已落地归档（详见 [B2-0 归档卡](../../../_archived/settled_issues/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md) · [B2-0 架构 Note](../../../../notes/implemented/architecture/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md)）；其余真实企业试点与高危 preset/schedule 仍留在 [连接器 Layer B（Phase B2）](../../../issues/2026-12-21-connector-layer-b-live-wiring.md)（`等人拍板`）。

---

## 一、问题重新定锚：为什么有了 `pnpm mcp:sim`，仍需「OAuth + 统一只读接入 + 模块化 `tools/mock-mcp/`」？

`2568bd5` 交付的 `tools/mock-mcp/server.ts`（`pnpm mcp:sim`）已打通 **MCP `2025-03-26` Streamable-HTTP 数据面**（`cn-erp` + 2 页游标分页 `en-saas`、6 写陷阱计数、6 种对抗模式、Host 托管 `ctx.mcpManager.register()`、9 出口混合/纯云端账本、`deals-tools` 四层活体防线与 `.history/` 单事务回滚）。

但面对「真实企业 DSH Connector」，仍有 **4 个尚未覆盖的平面**：

| 平面维度 | `pnpm mcp:sim`（MVP+ 已覆盖） | 真实 DSH Connector 空白（B2-0 待补） | 若不先补底座的后果 |
|---|---|---|---|
| **1. 认证与账号状态机平面** | 仅覆盖 `auth: 'none'` 与静态 Bearer（`${credential:REF}` / `creds.resolve()`） | **OAuth 2.1 全链路**：RFC 9728 / 8414 / 7591 DCR、PKCE S256、浏览器回调、Grant 落盘 `dsh-credentials-local`、`refresh_token` 写锁续期、`expired`/`rejected`/`scope` 降级、`reauthorize` 与 `sign-out`（经 `ctx.mcpAccounts` + `connector.account` Factory） | 第一次接腾讯文档 Hosted MCP 时才踩到授权时序、互斥头、重连抖动与撤销语义缺陷 |
| **2. Track 2 CLI 办公软件接入平面** | 未覆盖（模拟服务端本身就是 MCP） | 飞书（`lark-cli`）、企业微信（`wecom-cli`）、钉钉（`dws`）、腾讯会议（`tmeet`）走 `@deepseek-ai/dsh-cli-account`，会向 `systemPrompt` 注入 `required: true` 的 `<name>:cli` 上下文引导模型跑 Shell，与只读预设禁 `bash` 硬冲突 | 每接一个办公软件都要临时绕行，或在共享 profile 下把 Shell 命令提示漏给模型 |
| **3. 客户端原生账号组件接线** | Tab 3 `hostManagedServers` 与 Tab 1 `state.official` 各自独立，且 `DealsConfigHubPanel` / `DealsConnectorOverlay` 未透传 `renderFactorySlot` | 老板在面板内直接看到 DSH 原生 `connector.account` 五态组件（Tab 1 用紧凑 `'status'` 防泄漏技术文案，Tab 3 用完整 `'section'`）；保留现有 `state.official` 5 张卡片不破坏既有 E2E 与 6 组单测，推迟 `ConnectorProviderProfile` 抽象直到真实厂商 `N>=2` | 提前做抽象层只会制造空转代码并砸碎 `v2-page-e2e.ts` |
| **4. 多部署共存平面** | 仅在独立壳（`pnpm start`，禁 `ui-plugin-manager`）实证 | 共享 profile 可能已安装官方 `@deepseek-ai/dsh-tencent-docs` / `@deepseek-ai/dsh-feishu`，与 `deals-butler` 托管注册存在 **`serverName`/`mcp:<name>` 撞名**与 **`<name>:cli` 动态上下文穿透** | 独立壳正常、一进共享 profile 直接抛错或被 `refreshContext()` 重注 `<name>:cli` |

### 反 Goodhart 铁律

核心包 `packages/dsh-deals-butler/` 保持 **零厂商特判、零 Mock 特判**（严禁 `if (provider === 'feishu')` 或 `if (isMock)`）。全部高保真非 bundle Mock 收敛到 **`tools/mock-mcp/`**，共享 profile 共存测插件放在 **`probes/bundles/connector-coexistence-probe/`**（符合 `checks/rules/repo-layout.ts` 与 `checks/lib/shared-fs.ts` 的编译 JS 豁免目录）；绝不打进发布包。

---

## 二、一手源码核验与红蓝审计裁决（6 项 P0 + 4 项 P1 实码发现）

以下结论均核验自 `@deepseek-ai/dsh@0.3.0-rc.4` 源码与本仓当前 `HEAD`（`e455072`）：

### 发现 1：`dsh-web-app` 开箱已带全套账号基础设施，不受禁 `ui-plugin-manager` 影响

- `@deepseek-ai/dsh-web-app/cordis.patch.yml` 默认挂载 `mcp-manager`、`mcp-account`（`ctx.mcpAccounts`）与 `ui-connector-account`（`ctx.connectorAccounts`）；`dsh-base` 默认挂载 `cli-account`（`ctx.cliAccounts`）。
- `tools/harness/harness.patch.yml` 未禁用上述 4 个服务；`@deepseek-ai/dsh-client-ui-connector-account/src/client/index.ts` 的 `inject` 零依赖 `ui-plugin-manager`，无条件注册 `connector.account` Component Factory。

### 发现 2：DSH 原生 OAuth 2.1 引擎放行 Loopback HTTP，但存在上游 SSRF 边界（**P0-2**）

- `@deepseek-ai/dsh-mcp-client/src/oauth-credentials.ts` 的 `assertOAuthUrl()` 与 `@deepseek-ai/dsh-client-ui-connector-account/src/client/state.ts` 的 `openAuthorizationPage()` 均允许 `https:` 及 `http://localhost`、`http://127.0.0.1`、`http://[::1]`，无需 TLS Hack 即可直连本机 Loopback OAuth 2.1。
- **P0-2 诚实边界**：`@deepseek-ai/dsh-mcp-client/src/oauth-credentials.ts` 的 `assertOAuthUrl()` / `oauthFetch()` 允许**任意 `https://` 主机（无内网 IP/CIDR/DNS 检查）与任意 loopback 端口**。因此 `deals-butler` 在 Step 1 预发现阶段做的 `isBlockedSsrfHost` + DNS 解析 + `redirect: 'error'` + 4 MiB 限制**仅是前置卫生校验**，**无法封闭** DSH 自身 `oauthFetch` / `refresh()` 阶段的 TOCTOU、DNS Rebinding 或 loopback 端口漂移——这属于**上游 DSH 边界**，如实记录而不虚标已根治。

### 发现 3：`parseCredentialKey` 严拒下划线与大写（**P0-3**）

- `@deepseek-ai/dsh-credentials/src/index.ts` 强制 `KEY_SEGMENT_PATTERN = /^[a-z][a-z0-9-]*$/`。
- 本仓向导默认 `serverName` 为 `sim_erp`（`config-bay-view.ts`），若拼成 `mcp-client/deals-sim_erp` 会直接抛 `TypeError`；若简单把 `_` 替换成 `-`，`sim_erp` 与 `sim-erp` 又会撞 key。
- **根治**：复用 `../../guard-policy.ts` 的纯 TS `sha256Hex()` 做**单射编码**：
  - `slug = serverName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20) || 'srv'`
  - `digest = sha256Hex(serverName).slice(0, 8)`
  - 返回 `` `mcp-client/deals-${slug}-${digest}` ``（严格满足 `/^mcp-client\/[a-z][a-z0-9-]*$/` 且不同 `serverName` 不撞）。

### 发现 4：OAuth 3 步生命周期、防抖 Reconcile、只读试拉、单事务 Undo 与 `on-demand` 语义（**P0-4**）

1. **互斥头约束**：`@deepseek-ai/dsh-mcp-client/src/config.ts` 的 `hasOAuthWithAuthorizationHeader()` 硬拒同时配置 `oauth` 与 `Authorization` 头；`ManagedMcpServerRecord` 增加可选 `authMode?: 'none' | 'bearer-ref' | 'oauth'` 与 `oauth?: { credentialKey; clientId?; scope? }`，并兼容历史 `servers.json`（缺 `authMode` 时按有无 `credentialRef` 推断，防止静默丢记录）。
2. **单次 `.history/` 快照折叠**：Step 1（`POST /deals-butler/connector-oauth-stage`）创建 1 份 `.history/` 快照并保持策略 fail-closed（零白名单）；Step 3（`POST /deals-butler/connector-commit` 传入 `reuseStagedHistory: true`）通过 `commitConnectorWizardBundle(..., { reuseLatestHistory: true })` 复用该快照，确保「一次接入 → 一次撤销」。
3. **防抖动 `reconcileManagedServers()`**：`@deepseek-ai/dsh-mcp-manager/src/index.ts` 的 `current.dispose()` 丢弃了异步卸载 Promise；若签名未包含 `authMode` 与 `oauth`，重复 reconcile 会触发 `"configuration for ... is changing"` 并打断 `BrowserAccounts.followed`。**必须把 `authMode` 和 `oauth` 纳入 `serverRegistrationSignature()`**，确保未变更 OAuth 服务零 churn。
4. **独立只读试拉采样器**：现有 `createGuardedSyncInvoker` 强制 `requireToolCatalogHash: true`，无法用于 Step 3 锁定指纹前的 3 行预览；新增受控只读采样调用器（强制 `!isWriteVerbToolName(rawName)` + 8s 超时 + 4 MiB 上限）。
5. **观测与 `adopt-readonly` 真实边界**：`ctx.mcpManager.list()` 仅返回 `{ name, configured, status, authorization? }`（无 `url`/`transport`/`toolLoading`/`packageName`）；`mcpAccounts.register()` 对已注册 `mcp:<name>` 直接抛错且无 `has(key)` 查询，必须 `try/catch` 并告警。外部 `on-demand` 服务在 `ctx.tools` 中仅暴露 `mcp__<server>__load_tools`，`inspectLiveServer` 必须如实返回 `toolLoading: 'on-demand'` 与 `readTools: []`。
6. **Undo 与 `signOut` 双语义**：`connector-undo` 默认保留本地 OAuth Grant（`revokeOAuthGrant: false`）；原生「退出登录」调 `mcpManager.signOut(name)` 删除 Grant；撤销支持可选 `revokeOAuthGrant: true`（在卸载前调用 `signOutManagedServers`）。
7. **共享 profile Step 2 可见性提示**：在共享 profile 中，Step 2 授权完成后 `toolLoading: 'eager'` 会把工具挂到全局 `ctx.tools`（Sibling preset 可见；`preset-deals` 因策略 fail-closed 保持 0 可见）。

### 发现 5：`*:cli` 提示穿透无法仅靠 `system-prompt/assemble` 拦截（**P0-1**）

- `@deepseek-ai/dsh-cli-account/src/context.ts` 用 `ctx.systemPrompt.context()` 注册 `required: true` 的 `<name>:cli` 动态上下文，引导模型运行厂商 CLI。
- `@deepseek-ai/dsh-system-prompt/src/index.ts` 的 **`refreshContext()`**（在 LLM 调用前由 `agent.ts` 触发、**不重跑 `system-prompt/assemble`**）会从 `this.layers.merge()` 重新填入/覆写所有 `required: true` provider，直接击穿仅在 `system-prompt/assemble` 里清空 `assembly.contexts` 的做法。
- **根治**：在 `deals` agent scope 内动态调用 `agent.ctx.systemPrompt.context({ name: entry.name, order: 220, required: true, text: '' })` 注册**作用域遮蔽 provider**（记入 `TrackedDealsAgent.shadowedCliContexts` / `cliShadowDisposers` 防重，并在 `agent.ctx.effect` 与 `agent/disposed` 清理），同时保留 `sanitizeMcpSystemPromptAssembly()` 对 `assembly.contexts` 的置空作为双保险。

### 发现 6：跨进程无法调用 `ctx.connectorAccounts`，客户端需透传 `renderFactorySlot` 并避开大文件膨胀（**P0-5 / P0-6 / P1**）

- **P0-5（统一 Loopback OAuth 2.1 线协议）**：`ctx.connectorAccounts` 是进程内 Cordis 服务，外部 `cli-readonly-mcp-bridge` 子进程无法跨进程调用。**裁决**：`tools/mock-mcp/` 下的 `cli-office` 场景直接暴露标准 **Loopback OAuth 2.1 Streamable-HTTP MCP**（在 `/oauth/authorize` 触发 `mock-office-cli auth login`），**零自定义 Host 认证协议**，复用完全相同的 Host/Client OAuth 管线。
- **P0-6（`renderFactorySlot` 断线与 Tab 1 黑话风险）**：`DealsConfigHubPanel`（`packages/dsh-deals-butler/src/client/cockpit-dock.ts`）与 `DealsConnectorOverlay`（`packages/dsh-deals-butler/src/client/index.ts`）目前丢弃了除 `t` 外的全部 props。必须透传 `renderFactorySlot`，并将 `@deepseek-ai/dsh-client-ui-connector-account` 加入 `dsh.client.inject`；Tab 1 使用 `presentation: 'status'`（避开 `'section'` 硬编码 `"DSH"` 与原始 `failure.details` 击穿 `BOSS_BANNED_JARGON`），Tab 3 使用 `presentation: 'section'`。
- **P1（门禁与体量预算）**：
  - `src/engine/connectors` 出口棘轮已满 **57/57（0 余量）**，`store.ts` 为 **757/800 行**（`DEEP_MODULE_LIB_MAX_LINES = 800`）——需将 `validateManagedMcpServerRecord` 等抽入内部叶模块 `lib/server-validation.ts` 并从 `store.ts` re-export，保持 `connectors/index.ts` 57 个唯一出口且 0 重复。
  - 删除 Tab 1 的 5 张 `state.official` 卡片会砸碎 `probes/browser/v2-page-e2e.ts` 及 6 组 client 单测；B2-0 **保留 `state.official` 原样**。
  - `connector-model.ts` 已达 3,167 行，新增客户端 OAuth 逻辑必须拆出独立模块。
  - `tools/harness/harness.ts` 无 `--patch` 参数，且 `checks/lib/shared-fs.ts` 仅豁免 `packages/*/lib`、`probes/bundles/*/lib` 与 `lib` 的编译 JS，因此共存测插件必须落在 `probes/bundles/connector-coexistence-probe/`。

---

## 三、统一 `tools/mock-mcp/` 架构与 `probes/bundles/` 共存探针

```text
tools/mock-mcp/
  server.ts                      # CLI 入口（保持 pnpm mcp:sim 向后兼容，新增 --scenario oauth-docs | cli-office）
  lib/
    mcp-core.ts                  # 复用原 MCP 2025-03-26 Streamable-HTTP JSON-RPC 底座与对抗开关
    oauth-provider.ts            # 真 Loopback OAuth 2.1（RFC 9728/8414/7591、PKCE S256、state/iss、短命刷新、revoke/expire）
    cli-bridge-runtime.ts        # 生产级只读 CLI-to-MCP 桥模板（静态白名单、execFile shell:false、禁前导 '-' 与控制字符）
  scenarios/
    cn-erp.ts                    # 既有中文 ERP（L0/L1 + 写陷阱）
    en-saas.ts                   # 既有 2 页游标分页英文 SaaS
    oauth-docs.ts                # Hosted OAuth MCP 模拟器（腾讯文档等价物，含 docs 写陷阱与 resources）
    cli-office.ts                # Track 2 CLI 办公软件（飞书/企微等价物）：外包 Loopback OAuth 2.1，内调 mock-office-cli
  fixtures/
    mock-office-cli.ts           # 模拟厂商 CLI（auth status/login/logout、只读业务命令、写陷阱计数文件）

probes/bundles/connector-coexistence-probe/
  package.json / tsconfig.build.json / cordis.patch.yml / src/index.ts
  # 模拟共享 profile 预装官方连接器与 cli-account (<name>:cli required context)，验证 adopt-readonly 与作用域遮蔽
```

> **Track 2 CLI 范式裁决（C3 修订版）**：严禁开 `bash`（C1），严禁在 `deals-butler` Host 内直调厂商 CLI（C2）；统一采用 **薄本地只读 CLI-to-MCP Facade + 标准 Loopback OAuth 2.1 线协议**，永不调用 `ctx.cliAccounts` 注入 `<name>:cli` Shell 提示，100% 复用既有 MVP+ 防火墙、64-hex 指纹、Rug-Pull 熔断、SWR 缓存与 9 出口混合账本。

---

## 四、Phase B2 全量安全威胁矩阵（8 项实码级威胁与诚实边界）

| # | 威胁 / 实码定位 | 攻击场景或失真风险 | L1/L2 反制与诚实边界 |
|---|---|---|---|
| **T1** | OAuth 发现阶段 SSRF / DNS Rebinding（`assertOAuthUrl()` 允许任意 `https://` 与 loopback 端口） | 恶意 MCP 的 `WWW-Authenticate` 或 `/.well-known/oauth-*` 指向内网/元数据 IP | `deals-butler` 预发现强制 `isBlockedSsrfHost()` + DNS 解析 + `redirect: 'error'` + 4 MiB 上限；**诚实声明**：DSH 上游 `oauthFetch`/`refresh()` 内部仍无 CIDR/DNS 检查，留作上游边界 |
| **T2** | Step 2 授权后到 Step 3 批准前的工具暴露 | 扫码完成但未确认 3 行样本前，远端工具进模型上下文 | Step 1–2 `readonly-guard-policy.json` 保持零白名单（fail-closed）；`preset-deals` 对该服 0 可见。共享 profile 下 sibling preset 因全局 `eager` 可见，已如实告知 |
| **T3** | `connector-undo` 与 `mcpManager.signOut()` 语义混淆 | 一键撤回误删共用的 OAuth Grant，或以为撤回已删 Grant | 默认 `connector-undo` 保留本地 Grant（`revokeOAuthGrant: false`）；原生「退出登录」调 `mcpManager.signOut()` 删 Grant；撤销支持可选 `revokeOAuthGrant: true` |
| **T4** | 共享 profile 与官方包重名碰撞 | `mcpManager.register` / `mcpAccounts.register` 抛重复错 | 探测 `ctx.mcpManager.list()`，已存在则走 `adopt-readonly` 不重复注册；`mcpAccounts.register` 包裹 `try/catch` 并告警 |
| **T5** | 共享 profile `<name>:cli` 动态上下文穿透（`refreshContext()` 击穿 `system-prompt/assemble`） | 官方飞书/企微插件诱导模型找 Shell | 在 `deals` agent scope 动态注册 `required: true, text: ''` 遮蔽 provider（随 `agent/disposed` 清理），并双保险清洗 `assembly.contexts` |
| **T6** | CLI 只读桥命令/选项注入与大输出 DoS | 前导 `-`、换行、写子命令或 200 MiB 输出 | 静态白名单 + `execFile(..., { shell: false })` + 拒前导 `-` 与控制字符 + `timeout: 10s` + `maxBuffer: 2 MiB` + 沿用 32 KiB 截断 |
| **T7** | 隔离 AI 代配 Preset（`preset-deals-concierge`，**B2-2**） | `mcp__*` 默认挂全局平面；非信任描述诱导越权 | B2-0 不改 `presets/deals.patch.yml`；B2-2 独立授权门硬锁 `AI_CONFIG_CONCIERGE_ALLOWLIST` 与非信任边界 |
| **T8** | 非信任远端源叠加 `schedule`（**B2-2**） | 跨会话 `schedule_edit`、定时回合投毒与外链图片渗出 | B2-0 不创建远端 `schedule`；B2-2 专项红队评审签收 |

---

## 五、分阶段落地路线

| 子段 | 范围与授权状态 | 核心交付物与门禁 |
|---|---|---|
| **B2-0 · OAuth 契约、`*:cli` 遮蔽、原生账号槽与统一 `tools/mock-mcp/`**（**已落地归档，零改 `presets/deals.patch.yml`、零碰 `~/.dsh`**） | [2026-12-30-connector-b2-0-oauth-unified-mock-suite.md](../../../_archived/settled_issues/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md) | Engine `authMode` + 单射 `credentialKey` + `store.ts` 拆叶；Host OAuth/`mcpAccounts`/`adopt-readonly`/只读采样器/单快照撤销；`*:cli` 作用域遮蔽；Client 透传 `renderFactorySlot` + Tab 1 `'status'` / Tab 3 `'section'` + Option A 4 触点 UI/UX + OAuth 逻辑拆出 `connector-model.ts`；`tools/mock-mcp/` 4 场景 + `probes/bundles/connector-coexistence-probe/`；零作弊 E2E + `pnpm check:full` + 双轴复审 |
| **B2-1 · 首家真实企业试点** | 外部账号就绪后按户授权 | 腾讯文档 Hosted MCP OAuth + 1 家真实企业 CRM/财务 MCP + 按需真实 CLI 桥 |
| **B2-2 · 隔离 AI 代配 Preset 与远端 `schedule` 签收** | 独立高危授权门 | 物理隔离 `preset-deals-concierge` + 远端 LLM 多轮代配 + `schedule` 防注入评审 |

---

## 六、已拍板决策记录（2026-12-30 用户批准修订版 B2-0）

1. **决策 1（先拆 B2-0 落地）**：**已批准**——零外部账号先落地 B2-0 底座与统一 `tools/mock-mcp/`，真实企业试点留给 B2-1。
2. **决策 2（Track 2 CLI 范式）**：**已批准（按 P0-5 修订）**——薄本地只读 CLI-to-MCP Facade + **标准 Loopback OAuth 2.1 线协议**（零自定义 Host 认证协议、永不开 `bash`、永不注 `<name>:cli`）。
3. **决策 3（`connector-undo` 与 OAuth Grant 语义）**：**已批准选项 A**——`connector-undo` 默认保留本地 Grant（`revokeOAuthGrant: false`），原生「退出登录」调 `mcpManager.signOut()` 删 Grant，撤销支持可选 `revokeOAuthGrant: true`。
4. **决策 4（`presets/deals.patch.yml` 与 `schedule` 保持 B2-2）**：**已批准**——B2-0 期间 `presets/deals.patch.yml` 零改动，隔离 `preset-deals-concierge` 与远端 `schedule` 保留在 B2-2 独立授权门。

---

## 七、验证边界诚实声明

| B2-0 能够真实证明 | B2-0 不能替代（留待 B2-1 / B2-2 / 上游 / 真人） |
|---|---|
| 真实 `@deepseek-ai/dsh-mcp-client/src/oauth.ts` 全套状态机（RFC 9728/8414/7591、PKCE S256、32 字节 `state`、`iss` 校验、callback、`dsh-credentials-local` 落盘、短命刷新与 `401` 恢复、`signOut`） | 生产 IdP 异构 OAuth 细微差异与上游 `oauthFetch` 自身 SSRF/DNS Rebinding 限制（P0-2） |
| 真实 `connector.account` Factory 五态渲染（独立壳禁 `ui-plugin-manager`）、Tab 1 `'status'` 无黑话泄漏、Tab 3 `'section'` | 真实企业内网代理/TLS 证书链与跨洲网络抖动 |
| `cli-office` 只读白名单、防选项注入、写陷阱 `=== 0`、`adopt-readonly` 共存与 `refreshContext()` 后 `*:cli` 0 字节遮蔽 | 真实远端 LLM 多轮会话防注入与老板人工视觉/交互验收 |
