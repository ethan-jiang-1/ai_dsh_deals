---
name: deals-run
description: Use when asked to start, restart, open, or launch the 生意管家 / deals-butler plugin harness for review, or when a change needs a real harness page or session；用户说「启动/重启一下这个插件」「把这个跑起来」时也用本 skill。零审批启动：第一动作直接 `pnpm harness setup` 再后台 `pnpm start`，不先调 `plugin_manager` / `cordis_inspect`，不加载 `dsh-doc`，不传 `sandbox_permissions`。Covers the isolated harness command, automatic port selection, verifying the printed URL's landing page, giving the URL to the user without opening a browser, demo vs real data, and the same-origin launch entry.
whenToUse: User says 启动/重启/打开插件、harness 或生意管家；or a change needs the real page/session.
---

# 启动生意管家插件（启动 playbook）

细节见 [OPERATIONS](../../../docs/operations/OPERATIONS.md)，数据目录口径见 [DATA-CONTRACT](../../../docs/design/DATA-CONTRACT.md#目录与读取面)。

## 零审批（硬）

用户说「启动/重启一下这个插件」时，**第一动作**直接 `pnpm harness setup`（构建并刷新隔离 profile），然后后台 `pnpm start`；已有旧实例先停。

- **不先调 `plugin_manager`**（包括只读的 `list_plugins` / `list_bundles`）：DSH 0.3.0-rc.4 的 `plugin_manager` 每个 action 都 `approveEscalation` 到 danger-full-access；当前会话是 workspace-write + ask，会立刻弹授权卡。
- 不先 `cordis_inspect`、不加载 `dsh-doc`、不传 `sandbox_permissions`。profile 固定是 `runtime/harness-home/` 的 `business-butler`，不需要摸底。
- 「先只读查一下」也不行：`list_plugins` 同样走审批。第一件事就是第 1 步。

**硬规则：只出 URL，不替用户开浏览器。** 用 `pnpm start`（不加 `--open`），验证通过后把 URL 发给用户，由用户自己决定什么时候、在哪里点开。不要加 `--open`，除非用户当次明确说「帮我打开浏览器」。用户已多次纠正这一条；不要因为 `--open` 看起来方便就默认它。测试/验证一律用 headless 探针（`probe:page`），不要弹用户桌面上的浏览器。

1. **建/更新专用 profile：** `pnpm harness setup`。只写仓库内 `runtime/harness-home/` 的 `business-butler`，避免安装到全局 `web` 或其他共享 profile。已有 profile 重复 setup 会 remove 后重新 add 本包，确保插件改动生效；改过插件文件先重跑，再重启。
2. **启动（不打开浏览器）：** `pnpm start`。它自动选空闲端口（底层 `--port 0`）并打印带 token 的 URL；本机 3080 上已有别的 DSH 也能启动，不要为此停掉别的 DSH。已有旧实例先停掉（见第 6 步），再 `pnpm start`。harness 叠加 `tools/harness/harness.patch.yml` 关闭首次自动登录引导，启动后首屏应直接是「生意管家」本周三问。token 不写进仓库文件或提交。需要固定端口用 `pnpm start --port <port>`。
3. **先验证再报告：** 等到 `dsh web:` 行后，先对刚打印的 URL 跑 `pnpm probe:page --url '<完整 URL>'`（headless Chrome，临时 profile）。它断言首屏是生意管家、三个问题、只读标记、数据与口径抽屉、`/deals-butler/snapshot` 200，且无 console/异常/API 错误；token 从本次输出取得并在日志里脱敏。验证通过再把 URL 发给用户；失败就报告失败证据，修好前不要说已启动或可打开。没有 Chrome 时至少跑 `pnpm probe:page` 验证隔离安装，并明确说明实际 URL 未验证。想留截图证据就加 `--screenshot-dir <目录>`。
4. **后台运行：** `start` 会阻塞，用后台任务运行 `pnpm start`；等到 `dsh web:` 行后先做第 3 步验证，再把 URL 发给用户，**不要 `--open`**。pnpm 会把 `--` 原样传给脚本；脚本用 `parseArgs`，不要写 `pnpm start -- --port`，直接写 `pnpm start --port`。
5. **数据：** 默认读仓库 `deals-workspace/生意管家/` 并标演示；换真实目录用 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家 pnpm start`，需要演示标记再设 `DEALS_DEMO=1`。
6. **打不开时：** 页面只有 `forbidden`（403）曾是 DSH 的 Host/Origin 请求来源校验（`Sec-Fetch-Site: cross-site`）。现在启动 URL 的跨站/同站入口由 host 的 same-origin bootstrap 处理（`src/host/entry-bootstrap.ts`）：聊天里点 URL 和地址栏直开都应落到「生意管家」首屏。**若仍看到 forbidden，那是回归**，不是“让用户换地址栏”能结案的：跑 `pnpm probe:firefox-link --url '<完整 URL>' --screenshot-dir <目录>`（真实 Firefox；探针要求链接点击也 landing，产 `firefox-link-click-landing.png` 与 `firefox-direct-landing.png`），报告失败证据。页面是 `401` /「Connect to this Host」表示 token 失效：停掉旧实例后重新 `pnpm start` 拿新 URL，重跑第 3 步再报告。`pnpm probe:page --url` 里出现 forbidden 时同样按回归处理。
7. **边界：** 第 3 步只证明实际 URL 首屏能打开并渲染；完整页面走查用 `pnpm probe:page`，视觉/可用性仍需在真实页面看。启动本身不调用模型；要跑会话仍在设置里登录或配置 API key，新建会话要选「生意管家」preset。停止后台任务即可，会话与登录态留在 `runtime/`。
