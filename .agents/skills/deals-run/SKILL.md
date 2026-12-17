---
name: deals-run
description: Use when asked to start, restart, open, or launch the 生意管家 / deals-butler plugin harness for review, or when a change needs a real harness page or session. Covers the isolated harness command, automatic port selection, browser-closed launch, landing on the home panel, demo vs real data, and reporting the launch URL.
whenToUse: User says 启动/重启/打开插件、harness 或生意管家；or a change needs the real page/session.
---

# 启动生意管家插件

细节见 [OPERATIONS](../../../docs/operations/OPERATIONS.md)，数据目录口径见 [DATA-CONTRACT](../../../docs/design/DATA-CONTRACT.md#目录与读取面)。

1. **建/更新专用 profile：** `pnpm harness setup`。只写仓库内 `runtime/harness-home/` 的 `business-butler`，避免安装到全局 `web` 或其他共享 profile。已有 profile 重复 setup 会 remove 后重新 add 本包，确保插件改动生效；改过插件文件先重跑，再重启。
2. **启动：** `pnpm start`。默认不打开浏览器，只打印 `dsh web: http://127.0.0.1:<port>/?token=...`；把这条完整 URL 交给用户，由用户决定是否点开。需要自动打开浏览器时用 `pnpm start --open`。端口由系统选空闲端口（底层 `--port 0`），本机 3080 上已有别的 DSH 也能启动；不要为此停掉别的 DSH。harness 叠加 `tools/harness.patch.yml` 关闭首次自动登录引导，启动后首屏应直接是「生意管家」本周三问。token 不写进仓库文件或提交。
3. **后台运行：** `start` 会阻塞，agent 用后台任务运行 `pnpm start`；等到 `dsh web:` 行再报告 URL。需要固定端口用 `pnpm start --port <port>`。pnpm 会把 `--` 原样传给脚本；脚本用 `parseArgs`，不要写 `pnpm start -- --open`，直接写 `pnpm start --open`。
4. **数据：** 默认读仓库 `deals-workspace/生意管家/` 并标演示；换真实目录用 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家 pnpm start`，需要演示标记再设 `DEALS_DEMO=1`。
5. **边界：** 启动成功只证明 harness 在跑；页面渲染用 `pnpm probe:page`（现在也断言首屏直接是生意管家且没有登录引导挡住），视觉/可用性仍需在真实页面看。启动本身不调用模型；要跑会话仍在设置里登录或配置 API key，新建会话要选「生意管家」preset。停止后台任务即可，会话与登录态留在 `runtime/`。
