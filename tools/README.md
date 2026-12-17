# tools/ · 开发与运行操作

`tools/` 放会启动进程或改变本地运行状态的操作脚本。

| 文件 | 作用 |
|---|---|
| [harness.mjs](harness.mjs) | 建/启动独立 harness：默认 `runtime/harness-home` + 专用 `business-butler` profile，不触碰全局 DSH profile |
| [demo.mjs](demo.mjs) | 用 `deals-workspace/生意管家/` 在终端打印三问结果 |

常用入口：`pnpm harness setup`、`pnpm harness start`、`pnpm demo -- --asOf 2026-12-17`。默认 harness 的会话状态、模型登录与临时文件都在 `runtime/`（gitignored）。

`setup` 永远拒绝 shipped profile（`web`、`desktop`、`sdk` 等）。在共享 DSH home 中复用已存在的 profile 必须显式传 `--reuse-existing`；默认的仓库隔离 home（`runtime/harness-home/`）重复 `setup` 只更新自己的 profile。可用 `--home <dir>` 指向另一个专用 home。

`start` 在 `DEALS_DATA_DIR` 未设置时把首页面板的数据默认指向本仓 `deals-workspace/生意管家/`；看真实数据时设置 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家` 后再启动。

`start` 是前台长驻服务，会阻塞当前终端直到 Ctrl+C；自动化和 agent 请在后台任务或另一个终端运行，不要等待它自行退出。

默认 harness 和临时 `DSH_HOME` 的验证可直接使用；对已有、共享或全局 DSH profile 的写入（含 `--home ~/.dsh`、`--reuse-existing`）必须获得用户明确授权，边界见 [AGENTS.md 的操作权限矩阵](../AGENTS.md#操作权限矩阵)。
