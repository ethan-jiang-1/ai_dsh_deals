---
name: deals-run
description: Use when asked to start, restart, open, or launch the 生意管家 / deals-butler plugin harness for review, or when a change needs a real harness page or session. Covers the isolated harness command, automatic port selection, direct browser landing with --open, verifying the printed URL's landing page, landing on the home panel, demo vs real data, and reporting the launch URL.
whenToUse: User says 启动/重启/打开插件、harness 或生意管家；or a change needs the real page/session.
---

# 启动生意管家插件

细节见 [OPERATIONS](../../../docs/operations/OPERATIONS.md)，数据目录口径见 [DATA-CONTRACT](../../../docs/design/DATA-CONTRACT.md#目录与读取面)。

1. **建/更新专用 profile：** `pnpm harness setup`。只写仓库内 `runtime/harness-home/` 的 `business-butler`，避免安装到全局 `web` 或其他共享 profile。已有 profile 重复 setup 会 remove 后重新 add 本包，确保插件改动生效；改过插件文件先重跑，再重启。
2. **启动（必须直达浏览器）：** `pnpm start --open`。它让默认浏览器直接打开带 token 的 URL，落到「生意管家」首屏。不要只 `pnpm start` 后把 URL 贴在聊天里让用户点：从 DSH Web 聊天开始的链接/重定向带跨站 Fetch Metadata 或 Origin，DSH 的 Host/Origin fence 会返回 403 纯文本 `forbidden`（Firefox 实测；这不是插件报错）。端口由系统选空闲端口（底层 `--port 0`），本机 3080 上已有别的 DSH 也能启动；不要为此停掉别的 DSH。harness 叠加 `tools/harness.patch.yml` 关闭首次自动登录引导，启动后首屏应直接是「生意管家」本周三问。token 不写进仓库文件或提交。已有旧实例先停掉它（见第 6 步），再 `pnpm start --open`。
3. **先验证再报告：** 等到 `dsh web:` 行后，先对刚打印的 URL 跑 `pnpm probe:page --url '<完整 URL>'`。它不另起 harness，而是用临时 headless Chrome profile 直开这个实际实例，断言首屏是生意管家、三个问题、只读标记、数据与口径抽屉、`/deals-butler/snapshot` 200，且无 console/异常/API 错误；token 从本次输出取得并在日志里脱敏。验证通过再把 URL 交给用户；失败就报告失败证据，修好前不要说已启动或可打开。没有 Chrome 时至少跑 `pnpm probe:page` 验证隔离安装，并明确说明实际 URL 未验证。
4. **后台运行：** `start` 会阻塞，agent 用后台任务运行 `pnpm start --open`；等到 `dsh web:` 行后先做第 3 步验证，再报告 URL。需要固定端口用 `pnpm start --port <port> --open`。pnpm 会把 `--` 原样传给脚本；脚本用 `parseArgs`，不要写 `pnpm start -- --open`，直接写 `pnpm start --open`。想要留截图证据就加 `--screenshot-dir <目录>`（如 `pnpm probe:page --url '<完整 URL>' --screenshot-dir /tmp/deals-start-shots`），不会把 token 写进文件。
5. **数据：** 默认读仓库 `deals-workspace/生意管家/` 并标演示；换真实目录用 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家 pnpm start`，需要演示标记再设 `DEALS_DEMO=1`。
6. **打不开时：** 页面只有 `forbidden` 是 DSH 的 Host/Origin 请求来源校验返回的 403，不是插件报错：最常见的是从 DSH Web 聊天点了带 token 的链接（Firefox 会带跨站标记）。把 URL 直接粘贴到浏览器地址栏打开，或停掉旧实例后 `pnpm start --open` 重新拿到直达的启动页；不要继续让用户点聊天里的链接。页面是 `401` /「Connect to this Host」表示 token 失效：重新 `pnpm start --open` 拿新 URL。问题解决后重跑第 3 步验证再报告。可用 `pnpm probe:firefox-link --url '<完整 URL>' --screenshot-dir <目录>` 在真实 Firefox 里复核这条链接点击 403 / 直开首屏（需要本机 Firefox；产出 `firefox-link-click-403.png` 与 `firefox-direct-landing.png`）。
7. **边界：** 第 3 步只证明实际 URL 首屏能打开并渲染；完整页面走查用 `pnpm probe:page`，视觉/可用性仍需在真实页面看。启动本身不调用模型；要跑会话仍在设置里登录或配置 API key，新建会话要选「生意管家」preset。停止后台任务即可，会话与登录态留在 `runtime/`。
