---
topic: connector-data-intake-and-hybrid-ledger
intent: 沉淀无真实企业账号条件下的企业 IdP 异构 OAuth 协议补齐、双端口仿真矩阵、B2-2 本地防注入红队与面向 AI Agent 的 AX 零代码切接地图及实时进度检查点
---

# 企业 IdP 异构就绪、B2-2 本地红队与 AX 零代码切接检查点

> **定位**：承接 [B2-0 架构 Note](../../../notes/implemented/architecture/2026-12-30-connector-b2-0-oauth-unified-mock-suite.md) 与 [Phase B2 深度架构](2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md)，记录 2026-12-30 针对「没有真实企业 OAuth 账号也要做到将来零改代码丝滑切接」与「长线正确 + AX（Agent Experience）友好」的拍板、一手源码缺口与实时执行检查点（中断后可直接从此文档恢复）。

---

## 一、拍板记录（长线正确 + AX 友好）

用户提出两条长期原则：**① 长线做对不短视；② 对未来 AI Agent 定制/调整友好（AX 高）**。据此裁决 **方案 A + 方案 1 + AX 切接地图**：

1. **保持 `presets/deals.patch.yml` 零改动（方案 A）**：不提前往发布包里塞没有真实 LLM 工具回路的空壳 `preset-deals-concierge`。空预设既误导老板，也会让后续 AI Agent 误以为存在已接线代配代理（典型反 AX 陷阱）。改为把单一确定性协议面、企业 IdP 仿真矩阵、`AI_CONFIG_CONCIERGE_ALLOWLIST` 默认拒绝测试与远端源 × `schedule` 防注入红队全部固化为可执行断言。
2. **先一次完成阶段 1–4 补强与验证，再启动实机供浏览器手点（方案 1）**：避免用户在缺无 DCR `clientId`/回调 URI 复制与故障恢复路径的半成品上重复验两遍。
3. **沉淀 AX 零代码切接地图**：在 [MCP-SIMULATOR-PLAYBOOK.md](../../../docs/operations/MCP-SIMULATOR-PLAYBOOK.md) 提供按场景直接可跑的 CLI/curl 检查表，让后续任意 AI Agent 或工程师切换真实企业 IdP 时零猜测。

---

## 二、一手 `@deepseek-ai/dsh@0.3.0-rc.4` / `@modelcontextprotocol/client` 源码发现的 2 处生产缺口

对照安装版 `dsh-mcp-client/src/oauth.ts`、`oauth-credentials.ts`、`server-context.ts` 与 `@modelcontextprotocol/client` `dist/index.mjs`（实读源码），识别并补齐以下 2 处未来一接真实企业 IdP 必踩的缺口：

| 缺口 | 真实企业 IdP 形态与原实现隐患 | 根治方案 |
|---|---|---|
| **1. OAuth/OIDC 发现协议不完整** | 原 `discoverOAuthChallenge` 只请求 `${origin}/.well-known/oauth-protected-resource` 与 `${authServer}/.well-known/oauth-authorization-server`；真实 Entra ID / Okta / Keycloak / 旧版 Hosted MCP 常见 **带路径 Issuer**（如 `/tenants/acme/v2.0`）、**OIDC-only**、**Split-Origin**（资源服 ≠ 授权服）、**路径感知/无 RFC 9728 PRM**、无引号 `WWW-Authenticate` 参数及 `issuer` 不匹配风险 | 在 `packages/dsh-deals-butler/src/host/connector-runtime.ts` 严格镜像 `@modelcontextprotocol/client` `discoverOAuthServerInfo` + `buildDiscoveryUrls`：支持带引号/无引号 `WWW-Authenticate`；RFC 9728 按 header → 端点路径 → 根路径探测，全 404 回退同源 AS（`prmFallbackUsed: true`）；AS 按 RFC 8414 → OIDC（含路径前缀与后缀两种形态）探测；强制校验 `issuer` 尾斜杠归一化相等（不匹配即 `OAUTH_ISSUER_MISMATCH`）；保持 `allowLoopback` + SSRF + `redirect: 'error'` + `cancelResponseBody` |
| **2. 无 DCR 企业应用缺 UI 入口** | 约 90% 企业 IdP 关闭 RFC 7591 动态注册（无 `registration_endpoint`），要求管理员预填回调 URI 并拿到公开 `clientId`。Engine/Host 虽已支持 `oauth.clientId`/`oauth.scope`，但 Wizard Step 1 未透出它们与精确回调 URI | 精确镜像 `dsh-mcp-client/src/oauth.ts:183` 返回 `suggestedCallbackPath = '/mcp/oauth/callback/' + sha256Hex(credentialKey)` 与 `dcrSupported`/`discoveryKind`；Client Wizard Step 1 在 `dcrSupported === false` 时默认展开回调地址（走 `copyTextWithFeedback` 一键复制）、必填 `Client ID`（未填禁用登记按钮）与可选 `Scope`，DCR 模式则折叠进 `<details>` 不打扰老板；`stageOAuthWizardLive` 对 `clientId`/`scope` 复用 `detectPlaintextSecret` 本地 0 字节拦截 |

**附带一手发现（纠正红队断言路径）**：`dsh-mcp-client/src/server-context.ts:36` 发布的系统提示词段名是 `mcp:${server}`（而非 `mcp:${server}:instructions`）；红队测试已对齐真实段名验证 0 字节剥离。另发现 `checks/test-teeth.ts` 的隔离 temp clone 排除 `node_modules`，因此新增客户端变异牙指向无 `react` 依赖的纯 TS 测试 `tests/client/connector-oauth-flow.client.test.ts`。

---

## 三、企业 IdP 异构仿真矩阵与 B2-2 本地防注入红队

在 `tools/mock-mcp/` 保持零厂商特判、不打进发布包的前提下，扩展至 6 个场景：

- **`enterprise-oidc`（别名 `enterprise-prereg-oidc`）**：真实启动**第二台 loopback HTTP 授权服务器**（Split-Origin `authBaseUrl !== baseUrl`），路径 Issuer `/tenants/acme/v2.0`、RFC 8414 与 `/oauth/register` 返回 404、仅 OIDC discovery 可达、禁用 DCR 强校验预注册 `clientId`（如 `ent-crm-public-app`）与 `POST /admin/register-client` 登记的精确回调 URI、省略 `iss` 与 `expires_in`、非轮转 `refresh_token`、支持 `POST /admin/require-scope` 触发 `HTTP 403 insufficient_scope` 与 `POST /admin/revoke` 触发吊销重授权。
- **`legacy-no-prm`**：`401 WWW-Authenticate` 省略 `resource_metadata` 且 PRM 返回 404，实证同源 RFC 8414 兼容回退及 `access_denied` 拒后重试。
- **B2-2 本地可执行红队（`tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts`）**：覆盖 `mcp:<server>` 0 字节剥离、`<untrusted_remote_data>` 隔离包裹、图片块屏蔽（注意：单测将图片块屏蔽与 40 KiB 超限截断拆成两条断言，避免尾注被 32 KiB 裁切遮蔽）、`isError` 错误文本包裹、子代理禁 `schedule_create`/`schedule_edit`、写动词/混批 `load_tools` fail-closed、`AI_CONFIG_CONCIERGE_ALLOWLIST` 物理屏蔽全部经营原表/文件/调度/群聊工具。

---

## 四、实时进度检查点（中断恢复锚点）

> 最后更新：2026-12-30（双轴复审 P1/P2 修复完成，38/38 变异牙全杀、7/7 E2E 零作弊全绿、`pnpm check:full` 退出 0）

| 阶段 | 状态 | 关键证据 / 文件 | 恢复说明 |
|---|---|---|---|
| **阶段 1：Host OAuth 发现对齐 + Client 无 DCR 向导** | **已完成（绿）** | `connector-runtime.ts`、`connector-host-api.ts`、`connector-oauth-flow.ts`、`config-bay-view.ts`、`locales.ts`、`styles.ts`、`remote-cache-core.ts` | 已补齐 SDK `4xx`/`502` 回退、单侧尾斜杠 `issuer`、`resource` 校验、`jwks_uri`、`supportedScopes` 拆分、`dbt-input`/`--dbt-muted`、显式 `''` 清空与 IPv4-mapped IPv6 SSRF 防护 |
| **阶段 2：`enterprise-oidc` & `legacy-no-prm` 仿真矩阵** | **已完成（绿）** | `tools/mock-mcp/lib/{oauth-provider,mcp-core}.ts`、`scenarios/{enterprise-oidc,legacy-no-prm}.ts`、`server.ts` | 已修 `redirectUriPrefix` origin+path 边界、`/admin/require-scope` 防注入、显式 S256 与 verifier 长度、`OIDC redirect302`、413 优雅响应与 `close()` `try/finally` |
| **阶段 3A：B2-2 防注入红队 + 外发动词收口 + 38 颗变异牙** | **已完成（绿）** | `guard-policy.ts`（`exfiltrate`/`dump` + `share`/`export` 良性名词豁免）；`tests/tools/connector-remote-schedule-anti-injection.tooling.test.ts`；`pnpm test:teeth` **38/38 killed（29.23s）** | 无需重做 |
| **阶段 3B：7 路 `connector-live-e2e.ts` + 桌面/`390×844` 全幅截图审查** | **已完成（绿）** | 最终 7 路 `connector-live-e2e.ts` 退出 `0`：7/7 全绿、`writes=0`/`cliWrites=0`（Pass 6 复制回调显式反馈；Pass 7 真令牌 `403 insufficient_scope` + 升权后 `tools/call`）；已目视复审全部 9 张截图（桌面 `1440×900` 与 `780×1688`@390 CSS 全幅零左缘裁切；`dbt-input` 与 `--dbt-muted` 视觉统一，`oauth-step3-desktop.png` 明确列出 `docs_share_external` 已拦截） | 无需重做；高负载下若截屏侧栏切换动画未完会左缘裁切，已在 `captureUiScreenshot` 加入 `settleUiTransition` 等待有限 CSS transition |
| **阶段 4：Playbook AX 切接地图 + Agent Note + 双轴复审 + `pnpm check:full`** | **已完成（绿）** | 已更新 [MCP-SIMULATOR-PLAYBOOK.md](../../../docs/operations/MCP-SIMULATOR-PLAYBOOK.md) 与 [架构 Note](../../../notes/implemented/architecture/2026-12-30-connector-enterprise-idp-readiness-and-redteam.md)（已注明 `403` vs `401` 上游边界及 DNS Rebinding TOCTOU）；`pnpm check:full` **EXIT=0**（typecheck、build、1468/1468 tests、verify、118 gate-negative、38/38 teeth、check:runtime:nobuild、build:dist:nobuild、dist-smoke 全绿；`npm_config_cache` 用临时可写目录规避宿主 `~/.npm` 缓存权限错误）；`current-verification.json` 已对齐 `sourceDigest 8d799b73…` | 确认 `git diff -- presets/deals.patch.yml` 为空（0 bytes）；不自动 `git commit` |
| **阶段 5：启动实机供用户 5 分钟浏览器手点** | **已完成（实机运行中）** | `pnpm harness setup` 已刷新隔离 profile；后台 `pnpm mcp:sim --scenario enterprise-oidc --port 4314 --auth-port 4315`（因 4310/4312 被既有模拟进程占用）→ `http://127.0.0.1:4314/mcp`，Split-Origin IdP `http://127.0.0.1:4315/tenants/acme/v2.0`，`clientId=ent-crm-public-app`；已预登记 live `ent_crm` 精确回调 `http://127.0.0.1:55295/mcp/oauth/callback/e6f671fa02aa0c5725768eb9d25ea307439a96471836c6cf8e946a1d2df14f8d`（Redirect URI 由确定性 `credentialKey` 得出）；后台 `pnpm start` 已通过隔离 `page-smoke --url` 验证（首屏、/deals-butler/snapshot 200、零报错），一次性带 token URL 只发给用户、不写入任何文件 | 实机运行中；token 不入库；需要停止时终止 `pnpm start` 与 `pnpm mcp:sim` 两个后台任务即可 |

---

## 五、收口清扫结果（2026-12-30）

- **本轮已提交**：`564498a feat(connector,sim-mcp): land OAuth 2.1 mock suite, enterprise IdP readiness and B2-2 red-team`（72 files，工作树干净，未 `git push`）。
- **收口时活跃 backlog 清点**：活跃 issue `1` 张（[连接器 Layer B（Phase B2）](../../issues/2026-12-21-connector-layer-b-live-wiring.md)，状态 `等人拍板`）；活跃 bug `0` 张；活跃 research 题 `1` 个（本目录）。
- **可归档判断**：
  - 无已落地/已修但遗留的 issue 或 bug 卡可归档（B2-0、MVP+ 等已归档）。
  - 本 research 题的唯一活跃消费者仍是 Phase B2 卡（其验收标准依赖真实企业 OAuth 账号、真实只读 MCP 端点、远端 LLM 与用户显式授权，**尚未满足**），按 `_backlog/methods/backlog-sweep.md` 不能整目录归档，也不能把 `调研中` 强行改为 `已定性`。
  - 故本轮**未移动任何卡/题**；只同步活跃卡、research 题名页、索引与 `triggers.md` 的现状，并将本地已完成的证据指向本检查点与架构 Note。
- **恢复正常触发口**：[triggers.md](../../triggers.md) 中「连接器 Phase B2」一行已改为“本地准备均完成，仅余真实试点/远端 LLM/schedule 授权门等待拍板”。
- **如用户要彻底收口**：需明确拍板是否将 Phase B2 卡按 `叫停` 归档（表示 V0.1 暂不做真实企业试点）；拍板后 `git mv` 该卡与整目录 research 到 `_archived`、更新双索引并补 `归档：2026-12-30`，再跑 `pnpm backlog:verify`。
- **用户拍板（2026-12-30）**：保持 Phase B2 卡与本题活跃、等待真实企业试点，本轮不归档。
