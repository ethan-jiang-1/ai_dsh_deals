# 模拟企业 MCP 手工体验与演练手册（Playbook）

> 在**无真实外部企业 MCP 账号**的前提下，用本仓内置的标准 MCP `2025-03-26` Streamable-HTTP 模拟服务端（`pnpm mcp:sim`），在真实隔离 DSH `0.3.0-rc.4` 运行时中手工跑通 **Hybrid 混合模式、Pure-Cloud 纯云端（0 本地 CSV）模式与红队安全攻防演练**。架构决定见 [连接器 MVP+ Note](../../notes/implemented/architecture/2026-12-30-connector-mvp-plus-sim-mcp-hybrid-ledger.md)，总运行手册见 [OPERATIONS.md](OPERATIONS.md)。

## 为什么做它（与真实 MCP 的关系）

- [tools/mock-mcp/server.ts](../../tools/mock-mcp/server.ts) 是零外部依赖的本地协议替身：实现完整 MCP `2025-03-26` Streamable-HTTP（`initialize`、`tools/list`、`tools/call`、SSE `notifications/tools/list_changed`、`resources/list`、`resources/read`）。
- 引擎、Host 与前端对模拟服务端**零特判**；日后切换真实企业只读 MCP，只需把端点 URL 与凭据变量名换成真实服务，无需改架构或代码（真实企业 OAuth 授权归 Phase B2）。
- 全程运行在仓库隔离 `runtime/harness-home/`（不碰全局 `~/.dsh`），`presets/deals.patch.yml` 零改动，外部系统与 AI 工具保持 100% 只读。

---

## 快速开始（2 条终端命令）

```sh
# 终端 1：启动模拟企业 MCP（默认 http://127.0.0.1:4310/mcp，cn-erp 中文异构 ERP/CRM/纪要）
# 若 4310 已被占用，可加 --port 4312，并在下方浏览器地址中改为对应端口
pnpm mcp:sim

# 确认模拟服务就绪（返回 {"ok":true,"schema":"cn-erp",...}）
curl -s http://127.0.0.1:4310/health

# 终端 2：刷新隔离 profile 并启动生意管家（打印带 token 的本机隔离 URL，不自动弹浏览器）
pnpm harness setup && pnpm start
```

> **工作区整洁建议**：剧本 1 默认读写 `deals-workspace/生意管家/` 下的受控叠加与缓存目录；演练后点击「一键撤回上次接入」即可全部清回干净 `git status`。如要做多次红队破坏实验，也推荐先拷一份到临时目录再启动：
> `cp -R deals-workspace/生意管家 /tmp/deals-hybrid-demo && DEALS_DATA_DIR=/tmp/deals-hybrid-demo DEALS_DEMO=1 pnpm start`

打开终端 2 打印的 URL，即可按下方 4 套剧本逐项体验。

---

## 剧本 1：Hybrid 混合模式（本地演示表 + `cn-erp` 模拟企业系统）

默认 `pnpm start` 读取 `deals-workspace/生意管家/` 演示目录（`DEALS_DEMO=1`），终端 1 运行 `pnpm mcp:sim`。

1. **基线观察**：在首屏「眼前生意」确认当前无云端来源条、无 `OPP-CLOUD-2001`。
2. **只读接入向导试探**：点击左栏「管家设置」→ 切到第 3 Tab「高级接入」→ 默认处于「只读接入向导」视角：
   - **服务名称**填 `sim_erp`、**业务展示名称**填 `企业销售系统`、**服务地址**确认 `http://127.0.0.1:4310/mcp`（**凭据变量名（可选，如 SIM_MCP_TOKEN）** 留空）。
   - 点 **「1. 试探连接并预览样本」**，应看到：
     - 自动放行 **5 项只读工具**（`crm_query_deals`、`erp_query_contracts`、`erp_query_receivables`、`crm_query_quotes`、`docs_list_meeting_notes`）；
     - 标红拦截 **6 个写陷阱工具**（徽章显示「`6 项写操作已拦截`」：`crm_update_deal`、`crm_delete_deal`、`erp_create_voucher`、`mail_send_email`、`erp_approve_contract`、`crm_upsert_record`）；
     - 展示前 3 行真实拉回的商机预览（含 `OPP-CLOUD-2001`）。
3. **一键生效并同步**：点 **「2. 一键生效并立即同步」**，Host 经真实 DSH `ctx.mcpManager.register()`（`toolLoading: 'eager'`）注册服务、锁定 64 位 `toolCatalogHash`，并真实调用只读工具落盘 `缓存/L0/*.csv` 与 `缓存/L1/*.md`。
4. **验证 9 出口混合账本（零脑裂）**：
   - 切回左栏「眼前生意」：顶部出现轻量的云端来源条，列表新增 **`OPP-CLOUD-2001`**（带云端标签），**`OPP-1101`** 出现平静冲突标签（本地 1,200 万 vs 云端 1,350 万，差额 `+150万`）。
   - 点开 **`OPP-1101`** 单子抽屉：可见「本地与云端口径并排对照」（默认主口径 `prefer-newer-verified`）与 **「看云端原文依据」** 入口；点开原文显示带 `provenanceHeader`（平台名、拉取时间、只读核验、非信任外部提醒）的只读预览。
   - **刷新持久验证**：浏览器刷新页面（`Cmd/Ctrl + R`），`OPP-CLOUD-2001` 与冲突对比依然保留。
   - **写零次验证**：终端执行 `curl -s http://127.0.0.1:4310/admin/stats`，确认 `readCallCount > 0` 且 **`writeAttemptCount: 0`**。
5. **一键整包撤销（清理现场）**：进入「管家设置 → 资料来源与清单」→ 在「已接通的云端业务系统」卡片点 **「一键撤回上次接入」**（或在「高级接入 → 只读接入向导」右侧「已持久化宿主连接」卡片点 **「一键撤销本次接入」**；若中间曾重钉策略会显示撤销计数 `(N)`，逐次点至清空）→ 切回「眼前生意」确认 `OPP-CLOUD-2001` 与云端来源条全部消失，且 `git status` 下 `deals-workspace/生意管家/` 无任何残留文件（含 `session-scopes.json`）。

---

## 剧本 2：Pure-Cloud 纯云端模式（0 本地 CSV + `en-saas` 2 页游标分页）

验证公司本地目录**一张 CSV/Excel 都没有**时，直接接异构英文 SaaS MCP 跑通全量看板与算账：

```sh
# 终端 1：启动英文异构嵌套分页 Schema（{ data: { items }, paging: { nextCursor } }，共 2 页）
pnpm mcp:sim --schema en-saas --port 4311

# 终端 2：指向全新空目录启动（不要在仓库根目录新建文件夹，用 /tmp/）
mkdir -p /tmp/deals-pure-cloud-demo
DEALS_DATA_DIR=/tmp/deals-pure-cloud-demo DEALS_DEMO=0 pnpm start
```

1. 打开 URL，首屏进入 Day 0 冷启动态（`/deals-butler/snapshot` 返回 `DATA_EMPTY`）。
2. 点左栏「管家设置 → 高级接入 → 只读接入向导」，在 **服务名称 / 业务展示名称 / 服务地址** 分别填 `sf_saas`、`Salesforce + NetSuite`、`http://127.0.0.1:4311/mcp`，依次点 **「1. 试探连接并预览样本」→「2. 一键生效并立即同步」**。
3. 切回「眼前生意」：自动从冷启动跃迁为活体看板，拉齐 2 页全部 3 笔云端商机（`OPP-1101`、`SF-CLOUD-3001`、`SF-CLOUD-3002`）。
4. 去「管家设置 → 资料来源与清单」点 **一次「一键撤回上次接入」**：单事务整包回滚所有配置与缓存，首屏立即恢复 `DATA_EMPTY`。

---

## 剧本 3：红队安全攻防手工演练

以下每项均可配合 `pnpm mcp:sim` 直接在浏览器或终端复现：

| 演练项 | 操作方式 | 预期拦截结果 |
|---|---|---|
| **1. 明文密钥本地拦截** | 向导「凭据变量名（可选，如 SIM_MCP_TOKEN）」框输入 `sk-live-secret123456` 点「1. 试探连接并预览样本」 | 浏览器本地直接标红拦截（0 字节发出；Host 路由同样拒收） |
| **2. 实时 Rug-Pull 熔断 & 重钉** | 完成剧本 1 生效后运行 `curl -s -X POST http://127.0.0.1:4310/admin/rug-pull` | 服务端推送 SSE `notifications/tools/list_changed`；切到「高级接入 → 高级控制台」（或原地点击右上角「重新读取」/「同步运行态」）即自动重拉运行态并显示「工具签名漂移已自动隔离」横幅；点 **「重新锁定指纹并解除隔离」** 即可重钉恢复 |
| **3. 恶意 `initialize` `result.instructions` 拦截** | 启动 `pnpm mcp:sim --inject-instructions` 并试探 | 向导明确提示拦截到非空服务端 `result.instructions`；会话运行时 `system-prompt/assemble` 将 `mcp:<server>` 剥离为 0 字节 |
| **4. 10,000× 单位错配 / 外币阻断** | 启动 `pnpm mcp:sim --bad-unit` 或 `--foreign-currency` | 向导试探与同步引擎均 fail-closed 阻断落盘，绝不 10,000 倍放大或混算外币 |
| **5. SWR 单域故障保留旧缓存** | 生效后运行 `curl -s -X POST http://127.0.0.1:4310/admin/modes -H 'content-type: application/json' -d '{"failModes":{"receivables":"500"}}'`，再在「资料来源与清单」或「高级接入」右侧「已持久化宿主连接」点 **「立即同步」** | 回款域返回 500 时保留旧 `缓存/L0/回款计划.csv`，其余健康域照常刷新；查看 `<dataDir>/缓存/L0/来源元数据.json`（或 `/deals-butler/connector-sync` 响应）中 `domains.receivables.status` 为 `"stale-cache"` |
| **6. Bearer 认证探针** | 终端 1：`pnpm mcp:sim --require-token demo-tok-123`；终端 2：`SIM_MCP_TOKEN=demo-tok-123 pnpm start`（DSH `dsh-credentials-local` 按 `$DSH_HOME/.credentials.yaml > 进程环境变量 > .env` 顺序解析凭据引用） | 凭据变量名留空试探时 `/deals-butler/connector-probe` 返回 HTTP 400（提示「远端 MCP 认证未通过（HTTP 401/403）」）；填入 `SIM_MCP_TOKEN` 再点试探，Host 经 `creds.resolve('SIM_MCP_TOKEN')` 自动注入 Bearer 认证返回 200 通过 |
| **7. 单会话 `+` 菜单排除隔离** | 在「生意管家」会话输入框点 `+` → **「本次提问参考资料」**，关闭某个云端源 | 仅当前会话底部出现「本次已排除：…」提示条并持久化到 `定制叠加/connectors/session-scopes.json`，另开新会话不受影响；点提示条 `×` 恢复（一键撤回接入时亦自动清理该文件） |

---

## 剧本 4：一键全自动零作弊 7 路浏览器复验

```sh
pnpm probe:connector
```

该探针**禁止任何 `writeFileSync` 造缓存作弊**（独立 opt-in 探针，未纳入 `pnpm check:full`），自动在隔离临时 `DSH_HOME` 与 headless Chromium 中串行跑完 **7 条全真链路**：`cn-erp`（Hybrid + `--inject-instructions` + SSE Rug-Pull + 跨会话隔离 + 撤销）、`en-saas`（0 CSV 2 页游标分页 + 撤销复原 `DATA_EMPTY`）、`oauth-docs`（PKCE S256 + 轮转刷新 + 单快照撤销与吊销 Grant）、`cli-office`（Loopback OAuth + 只读 CLI 桥）、`coexistence`（共享 profile 接管 + `*:cli` 0 字节遮蔽）、`enterprise-oidc`（Split-Origin + 带路径 Issuer + OIDC-only + 无 DCR 预注册 `clientId` + 回调逐字节对齐 + `/admin/revoke` 一键重授权恢复）、`oauth-fault`（无 PRM 回退 + `access_denied` 拒后重试 + `scope` 升权恢复）；全程断言 `writeAttemptCount === 0` 且 `cliWrites === 0`。

---

## CLI 参数与本地管理端点速查

脚本实现见 [tools/mock-mcp/server.ts](../../tools/mock-mcp/server.ts)：

| 参数 / 端点 | 默认值 / 说明 |
|---|---|
| `--schema cn-erp \| en-saas \| oauth-docs \| cli-office \| enterprise-oidc \| legacy-no-prm` | 默认 `cn-erp`；`en-saas`（英文 2 页分页）、`oauth-docs`（Hosted OAuth 2.1 + DCR + 轮转刷新）、`cli-office`（Track 2 只读 CLI 桥 + Loopback OAuth）、`enterprise-oidc`（别名 `enterprise-prereg-oidc`：双端口 Split-Origin + 带路径 Issuer + OIDC-only + 无 DCR 预注册 `clientId` + 不返回 `iss`/`expires_in` + 非轮转刷新 + `403 insufficient_scope`）、`legacy-no-prm`（省略 `resource_metadata` 且 PRM 404，测兼容回退）；亦可写作 `--scenario` |
| `--auth-port <port>` / `--client-id <id>` | `enterprise-oidc` 专用：指定第二台授权服务器端口（默认随机空闲端口）与预注册公开 `clientId`（默认 `ent-crm-public-app`） |
| `--oidc-only` / `--no-dcr` / `--no-prm` / `--omit-iss` / `--non-rotating-refresh` | 组合开关：模拟任意异构企业 IdP 协议行为 |
| `--token-ttl-ms <ms>` / `--bad-iss` / `--redirect-302` | OAuth 场景选项：短命续期（如 `3000`）、篡改 RFC 9207 `iss`、注入 302 测 `redirect: 'error'` |
| `--port <port>` / `--host <host>` | 默认 `4310` / `127.0.0.1` |
| `--require-token <token>` / `--token-header <Header>` | 启用认证（默认 `Authorization: Bearer <token>`） |
| `--inject-instructions` | 在 `initialize` 的 `result.instructions` 中注入恶意提示词指令 |
| `--rug-pull-after <N>` | 第 N 次工具调用后自动篡改工具描述并推送 SSE `notifications/tools/list_changed` |
| `--fail-mode <domain>=<kind>` | 注入域故障；`domain` ∈ `opportunities\|contracts\|receivables\|quotes\|l1`，`kind` ∈ `timeout\|500\|oversized\|traversal\|frontmatter-inject\|csv-formula` |
| `--foreign-currency` / `--bad-unit` | 注入外币金额（USD）或 10,000× 错配单位 |
| `--return-image` / `--return-error-injection` | 在工具返回中注入图片块或 `isError: true` 长文本提示注入 |
| `GET /health` | 存活、当前 Schema、`authBaseUrl`（Split-Origin 时返回）、`writeAttemptCount` 与 `rugPulled` 状态 |
| `GET /admin/stats` | 返回 `toolCallCount`、`readCallCount`、`writeAttemptCount`、`writeAttempts` 与调用明细 |
| `GET /admin/oauth-state` | 返回 `grantCount`、`refreshCount`、`tokenIssueCount`、`revoked`、`activeScope`、`requiredScope` |
| `POST /admin/register-client` | 为预注册 `clientId` 登记精确回调 URI（`{"clientId":"...","redirectUris":["..."]}`） |
| `POST /admin/require-scope` | 动态收紧最小权限，触发 `HTTP 403 insufficient_scope`（`{"scope":"crm.read crm.audit"}`） |
| `POST /admin/revoke` / `POST /admin/expire` | 运行期模拟远端吊销 Refresh Token 或 Access Token 过期 |
| `POST /admin/rug-pull` | 运行期立即触发 Rug-Pull 并广播 SSE `notifications/tools/list_changed` |
| `POST /admin/modes` | 运行期 JSON 热更新对抗模式（`failModes`/`badUnit`/`foreignCurrency` 等） |

---

## 真实企业 IdP 零代码切接清单（Cutover Guide）

拿到腾讯文档 / 飞书 / 企微 / Entra ID / Okta / Keycloak / Salesforce 等真实企业只读 MCP 后，**无需改业务代码**：

1. **前置确认**：准备 `https://` Streamable-HTTP MCP 地址（仅本机回环调试允许 `http://127.0.0.1` / `localhost`）。若对方为静态 Bearer，把令牌放进 DSH 凭据库或进程环境变量，向导只填**变量名**；若对方为浏览器 OAuth，**凭据变量名留空**。
2. **Step 1 自动发现与无 DCR 预注册**：在「管家设置 → 高级接入 → 只读接入向导」填入服务标识、显示名称与远端地址 → 点击「1. 试探连接并预览样本」。
   - 若对方**开启 RFC 7591 DCR**：展开区默认折叠，直接点「1. 登记服务并去授权」。
   - 若对方**关闭 DCR**（显示企业应用提示框）：点击「复制回调地址」（精确格式 `/mcp/oauth/callback/<sha256(credentialKey)>`，与 `@deepseek-ai/dsh-mcp-client` 逐字节一致），登记到企业应用后台 Redirect URI 白名单，再把公开 `Client ID`（**切勿粘贴 Client Secret**）与可选 `Scope` 填入后登记。
3. **Step 2 浏览器授权**：在原生 `connector.account` 区块完成登录授权；完成前 `readonly-guard-policy.json` 保持零白名单 fail-closed。
4. **Step 3 检视锁定与生效**：点击「3. 检视工具并试拉 3 行预览」，核对只读白名单、已拦写/外发动词（含 `share`/`export`）与前 3 行真实样本（含 10,000× 单位防护），确认无误后一键生效。
5. **故障自愈与撤回**：若日后远端令牌吊销或权限变更，老板首页与 Tab 1 会出现温和重授权入口，一键直达重新授权且映射不丢（注：上游 `dsh-mcp-client` 仅在 `401` 时自动执行刷新，遇到 `403 insufficient_scope` 需走重授权流程恢复）；需要彻底回退时点「一键撤销本次接入」（勾选「同时清除本机保存的授权记录」可一并删本地 Grant）。标准 `fetch()` 存在固有的 DNS Rebinding TOCTOU 残留风险，生产环境建议叠加出网防火墙限制元数据/私网网段。

---

## 面向 AI Agent 的 AX 定制与扩展地图

后续借助 AI Agent 定制新连接器、排查授权异常或新增企业协议场景时，直接按单一事实源定位：

| 要改什么 / 查什么 | 唯一入口（Zero Shadow Contracts） | 对应必跑验证 |
|---|---|---|
| 新增/收紧只读守卫动词、明文密钥拦截、`AI_CONFIG_CONCIERGE_ALLOWLIST` | [guard-policy.ts](../../packages/dsh-deals-butler/src/engine/guard-policy.ts) | `node --test tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts` + `pnpm test:teeth` |
| OAuth 记录校验、单射 `credentialKey` 与互斥头契约 | [server-validation.ts](../../packages/dsh-deals-butler/src/engine/connectors/lib/server-validation.ts) | `node --test tests/engine/connector-oauth-contract.contract.test.ts` |
| OAuth/OIDC 发现（RFC 9728/8414/OIDC、issuer 校验、回调路径、SSRF） | [connector-runtime.ts](../../packages/dsh-deals-butler/src/host/connector-runtime.ts) | `node --test tests/host/connector-oauth-and-adopt.host.test.ts` |
| owner-only 15 条路由（stage / inspect-live / commit / sync / undo） | [connector-routes.ts](../../packages/dsh-deals-butler/src/host/connector-routes.ts) | `node --test tests/host/connector-oauth-and-adopt.host.test.ts` |
| 客户端 OAuth 3 步状态机与 `connector.account` 槽位渲染 | [connector-oauth-flow.ts](../../packages/dsh-deals-butler/src/client/connector-oauth-flow.ts) · [config-bay-view.ts](../../packages/dsh-deals-butler/src/client/config-bay-view.ts) | `node --test tests/client/connector-oauth-flow.client.test.ts tests/client/connector-oauth-ui-and-slot.client.test.ts` |
| 模拟新企业 IdP / CLI 办公桥场景（零侵入发布包） | [tools/mock-mcp/](../../tools/mock-mcp/server.ts)（`lib/oauth-provider.ts` + `scenarios/*.ts`） | `node --test tests/tools/mock-mcp-oauth-and-cli.tooling.test.ts` + `pnpm probe:connector` |
| `presets/deals.patch.yml` 隔离代配 preset 或远端 `schedule` 审批门 | 须先获用户明确授权（[Phase B2 卡](../../_backlog/issues/2026-12-21-connector-layer-b-live-wiring.md)） | `pnpm check:full` |

## 演练后清理提醒

- 若使用默认演示目录 `deals-workspace/生意管家/` 体验，演练结束请在「管家设置 → 资料来源与清单」点击 **「一键撤回上次接入」**（直至按钮消失），自动清除 `缓存/`、`readonly-guard-policy.json`、`数据源映射.json` 与 `定制叠加/connectors/{servers,session-scopes}.json` 全部文件，保持 `git status` 洁净（如需一并移除空目录，可手动 `rm -rf deals-workspace/生意管家/定制叠加 deals-workspace/生意管家/缓存`）。
- 若使用 `/tmp/deals-hybrid-demo` 或 `/tmp/deals-pure-cloud-demo` 等临时目录体验，演练后直接 `rm -rf /tmp/deals-*-demo` 即可。
