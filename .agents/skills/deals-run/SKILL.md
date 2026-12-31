---
name: deals-run
description: Use when asked to start, restart, open, or launch the 生意管家 / deals-butler plugin harness for review, or to test the built-in mock enterprise MCP (`pnpm mcp:sim` / 模拟 MCP), or when a change needs a real harness page or session；用户说「启动/重启一下这个插件」「把这个跑起来」「启动模拟 MCP 体验连接器」时也用本 skill。零审批启动：第一动作直接 `pnpm harness setup` 再后台 `pnpm start`，不先调 `plugin_manager` / `cordis_inspect`，不加载 `dsh-doc`，不传 `sandbox_permissions`。Covers the isolated harness command, automatic port selection, verifying the printed URL's landing page, giving the URL to the user without opening a browser, demo vs real data, built-in MCP simulator pairing, and the same-origin launch entry.
whenToUse: User says 启动/重启/打开插件、harness、生意管家或模拟 MCP（mcp:sim）；or a change needs the real page/session.
---

# 启动生意管家插件（启动 playbook）

细节见 [OPERATIONS](../../../docs/operations/OPERATIONS.md)，数据目录口径见 [DATA-CONTRACT](../../../docs/design/DATA-CONTRACT.md#目录与读取面)。

## 零审批与不出浏览器（硬规则）

- **零审批第一动作**：直接 `pnpm harness setup`（刷新仓库隔离 `runtime/harness-home/` 的 `business-butler` profile），再后台 `pnpm start`（有旧实例先停）。不先调 `plugin_manager`（含只读 `list_plugins`，DSH 0.3.0-rc.4 会触发 `danger-full-access` 授权卡），不先 `cordis_inspect`，不加载 `dsh-doc`，不传 `sandbox_permissions`。
- **只出 URL，不替用户开浏览器**：用 `pnpm start`（不加 `--open`），除非用户当次明确要求打开浏览器；验证一律走 headless 探针，把验证通过的 URL 发给用户，由用户自己决定打开方式。

## 步骤

1. **刷新隔离 profile**：`pnpm harness setup`（改过插件文件先重跑）。
2. **后台启动**：用后台任务跑 `pnpm start`（默认端口 3087，`DEALS_RUN_PORT` 或 `--port <port>` 可改；`--port 0` 自动空闲端口，不冲突 3080；不要加多余 `--`）。换真实数据设 `DEALS_DATA_DIR=/abs/path/生意管家 pnpm start`（需演示标记再加 `DEALS_DEMO=1`）。
3. **验证后再回 URL**：等到 `dsh web:` 行后，先跑 `pnpm probe:page --url '<完整 URL>'`（headless Chrome，校验首屏、只读标记、`/deals-butler/snapshot` 200 与零报错；token 日志脱敏；需截图加 `--screenshot-dir <目录>`）。通过后再给用户 URL；失败则报告失败证据。
4. **打不开排障**：出现 `forbidden`（403）属 `src/host/entry-bootstrap.ts` same-origin bootstrap 回归（聊天里点链接与地址栏直开都应直落首屏），跑真实 Firefox 探针 `pnpm probe:firefox-link --url '<完整 URL>' --screenshot-dir <目录>` 取证报告；出现 `401`/「Connect to this Host」说明 token 失效，停旧实例重跑第 2–3 步。
5. **边界**：第 3 步只证明首屏可加载与数据就绪，不证明视觉/可用性；启动不调用模型，默认 `pnpm start` 会按最小 allowlist 优先只读继承本机 `~/.dsh` 内置 DeepSeek 模型（无凭据时再回退默认模型；如本机尚未配置则需在设置中配置模型并选「生意管家」preset）。
6. **可选：联调内置模拟企业 MCP**：当用户希望在无真实外部企业账号下体验连接器/混合账本/纯云端模式或红队演练时，另起后台进程跑 `pnpm mcp:sim`（默认 `http://127.0.0.1:4310/mcp`；若 4310 冲突加 `--port <port>`，英文 2 页分页加 `--schema en-saas --port 4311`），先用 `curl -s http://127.0.0.1:<port>/health` 确认就绪；纯云端（0 本地 CSV）模式配合 `mkdir -p /tmp/deals-pure-cloud-demo && DEALS_DATA_DIR=/tmp/deals-pure-cloud-demo DEALS_DEMO=0 pnpm start`；返回 URL 时附上「管家设置 → 高级接入 → 只读接入向导」入口与 [MCP-SIMULATOR-PLAYBOOK](../../../docs/operations/MCP-SIMULATOR-PLAYBOOK.md) 步骤；自动化零作弊复验跑 `pnpm probe:connector`。
