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

## 剧本 4：一键全自动零作弊浏览器复验

```sh
pnpm probe:connector
```

该探针**禁止任何 `writeFileSync` 造缓存作弊**（独立 opt-in 探针，未纳入 `pnpm check:full`），自动在隔离临时 `DSH_HOME` 与 headless Chromium 中串行跑完剧本 1（含 `--inject-instructions` + SSE Rug-Pull + 跨会话隔离 + 刷新持久 + 撤销）与剧本 2（0 CSV `en-saas` 2 页分页 + 单击撤销复原 `DATA_EMPTY`），全程断言 `writeAttemptCount === 0`。

---

## CLI 参数与本地管理端点速查

脚本实现见 [tools/mock-mcp/server.ts](../../tools/mock-mcp/server.ts)：

| 参数 / 端点 | 默认值 / 说明 |
|---|---|
| `--schema cn-erp \| en-saas` | 默认 `cn-erp`（中文异构单页）或 `en-saas`（英文嵌套 2 页游标分页） |
| `--port <port>` / `--host <host>` | 默认 `4310` / `127.0.0.1` |
| `--require-token <token>` / `--token-header <Header>` | 启用认证（默认 `Authorization: Bearer <token>`） |
| `--inject-instructions` | 在 `initialize` 的 `result.instructions` 中注入恶意提示词指令 |
| `--rug-pull-after <N>` | 第 N 次工具调用后自动篡改工具描述并推送 SSE `notifications/tools/list_changed` |
| `--fail-mode <domain>=<kind>` | 注入域故障；`domain` ∈ `opportunities\|contracts\|receivables\|quotes\|l1`，`kind` ∈ `timeout\|500\|oversized\|traversal\|frontmatter-inject\|csv-formula` |
| `--foreign-currency` / `--bad-unit` | 注入外币金额（USD）或 10,000× 错配单位 |
| `--return-image` / `--return-error-injection` | 在工具返回中注入图片块或 `isError: true` 长文本提示注入 |
| `GET /health` | 存活与当前 Schema / `writeAttemptCount` / `rugPulled` 状态 |
| `GET /admin/stats` | 返回 `toolCallCount`、`readCallCount`、`writeAttemptCount`、`writeAttempts` 与调用明细 |
| `POST /admin/rug-pull` | 运行期立即触发 Rug-Pull 并广播 SSE `notifications/tools/list_changed` |
| `POST /admin/modes` | 运行期 JSON 热更新对抗模式（`failModes`/`badUnit`/`foreignCurrency` 等） |

---

## 切换真实企业 MCP 时的迁移路径

1. 准备只读企业 MCP Streamable-HTTP 端点（强制 `https://`；仅本机调试允许 `http://127.0.0.1` / `localhost`）并在 DSH 凭据库或受控环境变量中登记凭据变量名（**绝不填明文密钥**）。
2. 在「管家设置 → 高级接入 → 只读接入向导」填入真实服务名称、服务地址与凭据变量名，点击「1. 试探连接并预览样本」，确认只读工具清单与前 3 行样本后点击「2. 一键生效并立即同步」。
3. 需企业 OAuth 扫码授权、修改 `presets/deals.patch.yml` 或接管非信任远端 `schedule` 时，仍须走 [Phase B2 独立授权门](../../_backlog/issues/2026-12-21-connector-layer-b-live-wiring.md)。

## 演练后清理提醒

- 若使用默认演示目录 `deals-workspace/生意管家/` 体验，演练结束请在「管家设置 → 资料来源与清单」点击 **「一键撤回上次接入」**（直至按钮消失），自动清除 `缓存/`、`readonly-guard-policy.json`、`数据源映射.json` 与 `定制叠加/connectors/{servers,session-scopes}.json` 全部文件，保持 `git status` 洁净（如需一并移除空目录，可手动 `rm -rf deals-workspace/生意管家/定制叠加 deals-workspace/生意管家/缓存`）。
- 若使用 `/tmp/deals-hybrid-demo` 或 `/tmp/deals-pure-cloud-demo` 等临时目录体验，演练后直接 `rm -rf /tmp/deals-*-demo` 即可。
